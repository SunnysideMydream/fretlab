import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import manifest from "../src/models.json" with { type: "json" };
function verify(data, asset) {
  if (
    data.length !== asset.size ||
    createHash("sha256").update(data).digest("hex") !== asset.hash
  )
    throw Error("Bad hash " + asset.url);
}
fs.mkdirSync("public/pitch", { recursive: true });
for (const asset of manifest.pitch.assets) {
  const data = fs.readFileSync(
    "node_modules/@spotify/basic-pitch/model/" + asset.url.split("/")[1],
  );
  verify(data, asset);
  fs.writeFileSync("public/" + asset.url, data);
}
if (process.argv[2]) {
  fs.mkdirSync("private", { recursive: true });
  let input = process.argv[2];
  if (input === "fetch") {
    input = "private/original.onnx";
    execFileSync("curl", [
      "-fsSL",
      "--retry",
      "3",
      manifest.demucs.assets[0].url,
      "-o",
      input,
    ]);
  }
  process.argv = [process.execPath, "convert", input, "private/web.onnx"];
  await import("./convert.cjs");
  let data = fs.readFileSync("private/web.onnx");
  verify(data, manifest.demucs.converted);
  fs.mkdirSync("public/weights", { recursive: true });
  for (let i = 0; i < 2; i++)
    fs.writeFileSync(
      "public/weights/6s-v1-" + i + ".bin",
      data.subarray(i * 64000000, (i + 1) * 64000000),
    );
}
