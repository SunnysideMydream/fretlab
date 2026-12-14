import { weights } from "../src/assets";
import { compose } from "../src/samples";
async function test() {
  const { tracks } = compose(0, 6);
  for (const task of ["pitch", "separate"]) {
    await weights(task === "pitch" ? "pitch" : "demucs", () => {});
    await new Promise<void>((resolve) => {
      let w = new Worker(new URL("../src/engine.ts", import.meta.url), {
        type: "module",
      });
      const start = performance.now();
      w.onmessage = ({ data: { result, stage, error } }) => {
        if (stage) {
          console.log(stage);
          return;
        }
        console.log(
          task,
          performance.now() - start,
          error ||
            JSON.stringify(
              result?.report
                ? [
                    result.report,
                    result.tracks.map((t: any) => [
                      t[0].length,
                      t[0].reduce((a: number, b: number) => a + b * b, 0),
                    ]),
                  ]
                : result?.slice(0, 3),
            ),
        );
        w.terminate();
        resolve();
      };
      w.onerror = (e) => {
        console.log(e.message);
        resolve();
      };
      w.postMessage({
        task,
        ch: tracks[task === "pitch" ? 1 : 6],
        option: "wasm",
      });
    });
  }
}
test();
