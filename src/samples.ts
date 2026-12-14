import { rate, labels, type Note, type Chord } from "./music.ts";
export const songs = [
  "Amber Skies",
  "Midnight Drive",
  "Coastal Lines",
  "Afterglow",
];
export function compose(id: number, bars = 24) {
  const bpm = [96, 120, 100, 80][id],
    beat = 60 / bpm,
    duration = beat * 4 * bars;
  const tracks = Array.from(
    { length: 7 },
    () => new Float32Array(Math.round(rate * duration)),
  );
  const notes: Note[] = [],
    chords: Chord[] = [];
  let seed = 39;
  function noise() {
    seed = (seed * 16807) % 2147483647;
    return seed / 1073741824 - 1;
  }
  function hit(
    track: number,
    time: number,
    midi: number,
    length: number,
    vol: number,
  ) {
    const freq = 2 * Math.PI * 440 * 2 ** ((midi - 69) / 12);
    const offset = Math.round(time * rate);
    for (let j = 0; j < length * rate && offset + j < tracks[0].length; j++) {
      const t = j / rate,
        u = t / length,
        p = t * freq;
      let sound = 0;
      switch (track) {
        case 0:
          sound =
            Math.sin(p + Math.sin(t * 33) * 0.19) +
            0.32 * Math.sin(2 * p) +
            0.19 * Math.sin(3 * p);
          sound *= Math.sin(Math.PI * u) ** 0.75;
          break;
        case 1:
          sound =
            (Math.sin(p) +
              0.42 * Math.sin(2.003 * p) +
              0.26 * Math.sin(3 * p) +
              0.12 * Math.sin(4 * p) +
              noise() * 0.08 * Math.exp(-120 * t)) *
            Math.exp(-3 * u);
          break;
        case 2:
          sound = (Math.sin(p) + 0.24 * Math.sin(p * 2)) * Math.exp(-u * 1.6);
          break;
        case 3:
          sound =
            (midi === 0
              ? Math.sin(t * 310 + 8 * (1 - Math.exp(-t * 60)))
              : noise()) * Math.exp(-u * 6);
          break;
        case 4:
          sound =
            (Math.sin(p) + 0.45 * Math.sin(2 * p) + 0.2 * Math.sin(3.01 * p)) *
            Math.exp(-u * 4);
          break;
        default:
          sound = Math.sin(p) + Math.sin(p * 1.004);
      }
      tracks[track][offset + j] +=
        sound *
        vol *
        Math.min(
          1,
          t * (track === 0 ? 10 : track === 5 ? 2 : 500),
          (1 - u) * 12,
        );
    }
  }
  for (let bar = 0; bar < bars; bar++) {
    const label = [
      ["Am", "F", "C", "G", "Am", "F", "C", "G", "F", "G", "Am", "Em"],
      ["Em", "C", "G", "D"],
      ["D", "A", "Bm", "G"],
      ["C", "Em", "Am", "F"],
    ][id][bar % (id ? 4 : 12)];
    const root = 48 + (labels.indexOf(label) % 12),
      a = [root, root + (label.endsWith("m") ? 3 : 4), root + 7, root + 12],
      start = bar * 4 * beat;
    chords.push({
      label,
      startSec: start,
      endSec: start + 4 * beat,
      source: "score",
      revision: 1,
      evidence: 1,
      alternatives: [],
    });
    const dyn = 0.48 + 0.49 * Math.sin(bar * 0.48) ** 2;
    for (let step = 0; step < 8; step++) {
      const t = start + (step * beat) / 2,
        m = a[[0, 1, 2, 1, 3, 2, 1, 2][step]];
      if (bar % 8 !== 6 || step < 3) {
        hit(
          1,
          t,
          m,
          0.82,
          0.16 * dyn * (0.7 + 0.3 * noise() ** 2) * (step % 2 ? 0.6 : 1),
        );
        notes.push({ time: t, duration: 0.6, midi: m, strength: 1 });
      }
      if (bar % 8 !== 0 || step === 0) {
        if (step % 2 === 0)
          hit(
            2,
            t,
            root - 12 + (step === 6 ? 7 : 0),
            beat,
            0.15 * dyn * (step === 0 ? 1 : 0.75),
          );
        if (step % 4 === 0 || step === 5) hit(3, t, 0, 0.32, 0.32 * dyn);
        if (step % 4 === 2) hit(3, t, 1, 0.24, 0.26 * dyn);
        hit(3, t, 1, 0.1, 0.08);
      }
      if (bar % 4 !== 0 && [0, 3, 5].includes(step))
        hit(
          0,
          t,
          a[(bar + step) % 4] + 12,
          beat * (step === 3 ? 0.72 : 1.24),
          0.125 * dyn * (0.55 + 0.45 * noise() ** 2),
        );
      if (step === 0 || (step === 5 && bar % 3))
        for (const p of a.slice(0, 3)) hit(4, t, p, beat * 2, 0.073 * dyn);
      if (!step && bar % 6 !== 4)
        for (const p of a.slice(0, 2))
          hit(5, t, p + 12, beat * 4, 0.034 * dyn * (0.4 + 0.6 * noise() ** 2));
    }
  }
  for (const c of tracks.slice(0, 6))
    for (let i = 0; i < c.length; i++) tracks[6][i] += c[i];
  return {
    tracks: tracks.map((c) => [c]),
    chords,
    notes,
    bpm,
    key: ["Am", "Em", "D", "C"][id],
  };
}
