import { analyze, peaks } from "./dsp";
import { stretch, wav, type PCM } from "./music";
import { compose } from "./samples";
import { weights } from "./assets";
const stage = (stage: string) => postMessage({ stage });
onmessage = async ({
  data: { task, ch, option },
}: {
  data: { task: string; ch: PCM; option: any };
}) => {
  try {
    let result: any,
      transfer: ArrayBuffer[] = [];
    switch (task) {
      case "songZip": {
        const { songFromZip } = await import("./songZip");
        result = await songFromZip(option.file, option.limit);
        break;
      }
      case "sample":
        result = compose(option);
        break;
      case "analysis":
        result = analyze(ch);
        break;
      case "peaks":
        result = peaks(ch);
        break;
      case "wav":
        result = wav(ch);
        break;
      case "speed":
        result = stretch(ch, option);
        break;
      case "pitch":
        result = await (await import("./transcribe")).transcribe(ch, stage);
        break;
      case "separate": {
        let gpu = option === "webgpu";
        if (gpu) {
          const adapter = await (navigator as any).gpu?.requestAdapter();
          if (!adapter) throw Error("WebGPU adapter unavailable");
          const device = await adapter.requestDevice();
          device.destroy();
        }
        const { separate } = await import("./demucs");
        result = await separate(
          new Uint8Array((await weights("demucs"))[0]),
          ch,
          option,
          stage,
        );
        break;
      }
    }
    if (result.tracks)
      transfer = result.tracks.flat().map((c: Float32Array) => c.buffer);
    (self as any).postMessage({ result }, transfer);
  } catch (e) {
    postMessage({ error: String(e) });
  }
};
