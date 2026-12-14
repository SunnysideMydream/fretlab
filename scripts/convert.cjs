const fs = require("node:fs"),
  crypto = require("node:crypto");
const {
  onnx,
} = require("../node_modules/onnxruntime-web/lib/onnxjs/ort-schema/protobuf/onnx.js");
const bytes = fs.readFileSync(process.argv[2]);
if (
  crypto.createHash("sha256").update(bytes).digest("hex") !==
  require("../src/models.json").demucs.assets[0].hash
)
  throw Error("Invalid weights");
const model = onnx.ModelProto.decode(bytes),
  g = model.graph;
// Fixed 340-frame Hann window sum-of-squares. Fold in fp64 before the original fp32 cast.
const envelope = new Float64Array(339 * 1024 + 4096);
let count = 0;
for (const n of g.node) {
  const raw = n.attribute[0]?.t;
  if (
    n.name.startsWith("/real_istft/") &&
    raw?.dataType === 11 &&
    raw.rawData.length === 32768
  ) {
    for (let j = 0; j < 4096; j++)
      envelope[count * 1024 + j] += raw.rawData.readDoubleLE(j * 8);
    count++;
  }
}
if (count !== 340) throw Error(String(count));
const divisor = Float32Array.from(envelope.subarray(2048, 0x55400));
const name = "/real_istft/Cast_1_output_0";
g.initializer.push(
  onnx.TensorProto.create({
    dataType: 1,
    name,
    dims: [divisor.length],
    rawData: new Uint8Array(divisor.buffer),
  }),
);
// Prune the now-unreachable fp64 ScatterND chain from the pinned topological graph.
const needed = new Set(g.output.map((v) => v.name));
g.node = g.node
  .reverse()
  .filter((n) => {
    if (n.output.includes(name) || !n.output.some((o) => needed.has(o)))
      return false;
    n.input.forEach((i) => needed.add(i));
    return true;
  })
  .reverse();
g.initializer = g.initializer.filter((i) => needed.has(i.name));
const result = onnx.ModelProto.encode(model).finish();
console.log(
  result.length,
  crypto.createHash("sha256").update(result).digest("hex"),
);
fs.writeFileSync(process.argv[3], result);
