import models from "./models.json" with { type: "json" };
export const base = new URL(
  import.meta.env?.BASE_URL || "/",
  globalThis.location?.origin || "https://example.invalid",
).href;
export type Model = "demucs" | "pitch";
const cacheName = "fretlab-weights-v1";
export async function hash(data: ArrayBuffer) {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", data)),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
}
const assets = (m: Model) =>
  m === "pitch" ? models.pitch.assets : [models.demucs.converted];
const key = (h: string) => base + "cache/" + h;
export async function remove(m: Model) {
  const c = await caches.open(cacheName);
  await Promise.all(assets(m).map((a) => c.delete(key(a.hash))));
}
export async function has(m: Model) {
  const c = await caches.open(cacheName);
  const keys = await c.keys();
  return assets(m).every((a) => keys.some((r) => r.url === key(a.hash)));
}
export async function weights(
  m: Model,
  progress?: (v: string) => void,
  local?: File,
  signal?: AbortSignal,
) {
  const c = await caches.open(cacheName),
    result = [];
  for (const a of assets(m)) {
    const cached = await c.match(key(a.hash));
    let data: ArrayBuffer;
    if (cached) data = await cached.arrayBuffer();
    else if (local && local.size === a.size) data = await local.arrayBuffer();
    else {
      if (!progress || local)
        throw Error(
          "Install the verified model in Settings first. Local import requires web.onnx.",
        );
      const target = new Uint8Array(a.size);
      let index = 0;
      for (const path of m === "pitch"
        ? [a.url]
        : [a.url + "0.bin", a.url + "1.bin"]) {
        const res = await fetch(base + path, {
          signal,
          cache: "no-store",
          credentials: "omit",
          redirect: "error",
        });
        if (!res.ok || !res.body)
          throw Error(
            "Missing weights. Build with npm run models or import web.onnx.",
          );
        const reader = res.body.getReader();
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          target.set(value, index);
          index += value.length;
          progress(
            "Downloading " +
              (index / 1e6).toFixed(1) +
              " / " +
              (a.size / 1e6).toFixed(1) +
              " MB",
          );
        }
      }
      data = target.buffer;
    }
    if (data.byteLength !== a.size || (await hash(data)) !== a.hash) {
      await c.delete(key(a.hash));
      throw Error(
        "Model failed SHA-256 verification. Reinstall from a prepared build.",
      );
    }
    if (!cached) await c.put(key(a.hash), new Response(data));
    result.push(data);
  }
  return result;
}
