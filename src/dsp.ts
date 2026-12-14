import FFT from "fft.js";
import { rate, labels, type PCM, type Chord } from "./music.ts";
export function peaks(ch: PCM) {
  let p = new Float32Array(Math.ceil(ch[0].length / 128));
  for (const c of ch)
    for (let i = 0; i < c.length; i++)
      if (Math.abs(c[i]) > p[i >> 7]) p[i >> 7] = Math.abs(c[i]);
  const levels = [p];
  while (p.length > 512) {
    const low = new Float32Array(Math.ceil(p.length / 4));
    for (let i = 0; i < p.length; i++)
      low[i >> 2] = Math.max(low[i >> 2], p[i]);
    levels.push(low);
    p = low;
  }
  return levels;
}
export function analyze(ch: PCM) {
  const audio = ch[0],
    dur = audio.length / rate,
    env = [];
  let prev = 0;
  for (let i = 0; i < audio.length; i += 441) {
    let e = 0;
    for (let j = i; j < i + 441 && j < audio.length; j++) e += audio[j] ** 2;
    e = Math.sqrt(e);
    env.push(Math.max(0, e - prev));
    prev = e;
  }
  let best = 0,
    bpm = 0;
  for (let lag = 30; lag <= 100; lag++) {
    let score = 0;
    for (let i = lag; i < env.length; i++) score += env[i] * env[i - lag];
    if (score > best) {
      best = score;
      bpm = Math.round(6000 / lag);
    }
  }
  const n = 4096,
    fft = new FFT(n),
    s = fft.createComplexArray(),
    buf = new Float32Array(n),
    sum = new Float64Array(12),
    frames: Chord[] = [];
  const dt = 0.5;
  for (let start = 0; start < dur; start += dt) {
    const chroma = new Float64Array(12);
    for (let j = 0; j < n; j++) {
      let v = 0;
      for (const c of ch)
        for (let k = 0; k < 4; k++)
          v += c[Math.round(start * rate) + j * 4 + k] || 0;
      buf[j] =
        (v * (0.5 - 0.5 * Math.cos((2 * Math.PI * j) / n))) / (4 * ch.length);
    }
    fft.realTransform(s, buf);
    for (let k = 23; k < 450; k++) {
      const mag = (i: number) => Math.hypot(s[2 * i], s[2 * i + 1]);
      let m = mag(k);
      if (m < mag(k - 1) || m < mag(k + 1)) continue;
      const midi = Math.round(69 + 12 * Math.log2((k * rate) / (4 * n * 440)));
      chroma[midi % 12] += m ** 0.8 * (midi < 49 ? 1.2 : 1);
    }
    const total = chroma.reduce((a, b) => a + b, 0);
    chroma.forEach((v, i) => (sum[i] += v));
    const scores = labels
      .slice(0, 24)
      .map((label, i) => {
        const r = i % 12,
          t = [
            chroma[r],
            chroma[(r + (i < 12 ? 4 : 3)) % 12],
            chroma[(r + 7) % 12],
          ];
        return {
          label,
          score:
            (t[0] * 1.05 + t[1] + t[2] + Math.min(...t) * 0.6) / (total || 1),
        };
      })
      .sort((a, b) => b.score - a.score);
    frames.push({
      startSec: start,
      endSec: Math.min(start + dt, dur),
      label: total < 1 || scores[0].score < 0.34 ? "N.C." : scores[0].label,
      evidence: total < 1 ? 0 : scores[0].score - scores[1].score,
      alternatives: scores.slice(1, 3).map((x) => x.label),
      source: "chroma-v1",
      revision: 1,
    });
  }
  const chords: Chord[] = [];
  for (const [i, c] of frames.entries()) {
    if (i && frames[i - 1].label === frames[i + 1]?.label && c.evidence < 0.15)
      c.label = frames[i - 1].label;
    let last = chords.at(-1);
    if (last?.label === c.label) last.endSec = c.endSec;
    else chords.push(c);
  }
  const key = labels
    .slice(0, 24)
    .map((key, i) => {
      const profile =
        i < 12
          ? [
              6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29,
              2.88,
            ]
          : [
              6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34,
              3.17,
            ];
      return {
        key,
        score: profile.reduce(
          (a, v, k) => a + (v - (i < 12 ? 3.4825 : 3.709)) * sum[(i + k) % 12],
          0,
        ),
      };
    })
    .sort((a, b) => b.score - a.score)[0];
  return { bpm, key: key.score ? key.key : "N.C.", chords };
}
