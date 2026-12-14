import * as tf from "@tensorflow/tfjs";
import {
  BasicPitch,
  noteFramesToTime,
  outputToNotesPoly,
} from "@spotify/basic-pitch";
import type { PCM } from "./music";
import { weights } from "./assets";
export async function transcribe(ch: PCM, stage: (v: string) => void) {
  const [json, weightData] = await weights("pitch");
  const { modelTopology, weightsManifest } = JSON.parse(
    new TextDecoder().decode(json),
  );
  await tf.setBackend("cpu");
  const model = await tf.loadGraphModel(
    tf.io.fromMemory({
      modelTopology,
      weightSpecs: weightsManifest[0].weights,
      weightData,
    }),
  );
  try {
    const bp = new BasicPitch(Promise.resolve(model)),
      frames: number[][] = [],
      onsets: number[][] = [];
    const mono = Float32Array.from(
      { length: Math.floor(ch[0].length / 2) },
      (_, i) =>
        ch.reduce(
          (sum, c) =>
            sum + ((c[2 * i - 1] || 0) + 2 * c[2 * i] + c[2 * i + 1]) / 4,
          0,
        ) / ch.length,
    );
    await bp.evaluateModel(
      mono,
      (f, o) => {
        frames.push(...f);
        onsets.push(...o);
      },
      (v) => stage("Basic Pitch • CPU • " + Math.round(v * 100) + "%"),
    );
    return noteFramesToTime(
      outputToNotesPoly(frames, onsets, 0.3, 0.25, 6, true, 1320, 79),
    )
      .map((n) => ({
        time: n.startTimeSeconds,
        duration: n.durationSeconds,
        midi: n.pitchMidi,
        strength: n.amplitude,
      }))
      .sort((a, b) => a.time - b.time);
  } finally {
    model.dispose();
  }
}
