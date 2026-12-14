import type * as ORT from "onnxruntime-web";
let ort: typeof ORT;
export const N = 343980;
export async function session(bytes: Uint8Array, backend: string) {
  ort =
    backend === "webgpu"
      ? await import("onnxruntime-web/webgpu")
      : await import("onnxruntime-web/wasm");
  ort.env.wasm.numThreads = 1;
  return ort.InferenceSession.create(bytes, {
    executionProviders: [backend],
    enableCpuMemArena: false,
    enableMemPattern: false,
  });
}
export async function run(s: ORT.InferenceSession, data: Float32Array) {
  const x = new ort.Tensor("float32", data, [1, 2, N]);
  try {
    const out = (await s.run({ mix: x })).stems;
    if (out.dims.join() != [1, 6, 2, N].join() || out.type != "float32")
      throw Error("Unexpected output");
    const y = (out.data as Float32Array).slice();
    out.dispose();
    if (!y.every(Number.isFinite)) throw Error("Nonfinite output");
    return y;
  } finally {
    x.dispose();
  }
}
import type { PCM } from "./music";
export async function separate(
  bytes: Uint8Array,
  ch: PCM,
  backend: string,
  stage: (v: string) => void,
) {
  stage("Testing " + backend + " • 7.8 s fixture");
  const s = await session(bytes, backend);
  try {
    const probe = await run(
      s,
      Float32Array.from(
        { length: N * 2 },
        (_, i) => 0.3 * Math.sin((2 * Math.PI * 220 * i) / 44100),
      ),
    );
    if (
      !probe.subarray(2 * N, 4 * N).some((v) => Math.abs(v) > 0.01) ||
      !probe.subarray(8 * N, 10 * N).some((v, i) => v !== probe[i + 4 * N])
    )
      throw Error("Backend fixture failed");
    const len = ch[0].length,
      overlap = N / 4,
      stride = N - overlap,
      count = Math.max(1, Math.ceil((len - N) / stride) + 1);
    const tracks = Array.from({ length: 6 }, () => [
      new Float32Array(len),
      new Float32Array(len),
    ]);
    const x = new Float32Array(N * 2);
    for (let j = 0; j < count; j++) {
      stage(backend + " • " + j + " / " + count + " segments complete");
      const offset = j * stride;
      x.fill(0);
      for (let c = 0; c < 2; c++)
        x.set((ch[c] || ch[0]).subarray(offset, offset + N), c * N);
      const y = await run(s, x);
      for (const [k, idx] of [3, 4, 1, 0, 5, 2].entries())
        for (let c = 0; c < 2; c++) {
          const dst = tracks[k][c];
          for (let i = 0; i < N && i + offset < len; i++) {
            const w = j && i < overlap ? i / (overlap - 1) : 1;
            dst[offset + i] =
              dst[offset + i] * (1 - w) + w * y[(idx * 2 + c) * N + i];
          }
        }
    }
    let peak = 0,
      err = 0,
      energy = 0;
    for (let i = 0; i < len; i++)
      for (let c = 0; c < 2; c++) {
        let total = 0;
        for (const t of tracks) {
          total += t[c][i];
          peak = Math.max(peak, Math.abs(t[c][i]));
        }
        const input = (ch[c] || ch[0])[i];
        err += (total - input) ** 2;
        energy += input ** 2;
      }
    return {
      tracks,
      backend,
      report:
        "Stem peak " +
        peak.toFixed(3) +
        " • relative RMS error " +
        Math.sqrt(err / (energy || 1)).toFixed(3),
    };
  } finally {
    await s.release();
  }
}
