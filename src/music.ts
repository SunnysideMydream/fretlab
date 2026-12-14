export const rate = 44100;
export const names = [
  "Vocals",
  "Guitar",
  "Bass",
  "Drums",
  "Piano",
  "Other",
  "Original",
];
export const colors = [
  "#bc9aff",
  "#95e8b6",
  "#85aff6",
  "#f7b66c",
  "#ef96b6",
  "#9caabe",
  "#a8e5bd",
];
export const pitches = "C C# D D# E F F# G G# A A# B".split(" ");
export const labels = [...pitches, ...pitches.map((n) => n + "m"), "N.C."];
export const tuning = [40, 45, 50, 55, 59, 64];
export const mod = (v: number) => ((v % 12) + 12) % 12;
export function shift(name: string, by: number) {
  const n = labels.indexOf(name);
  return n < 0 || n === 24 ? name : labels[mod(n + by) + (n >= 12 ? 12 : 0)];
}
export type Chord = {
  startSec: number;
  endSec: number;
  label: string;
  evidence: number;
  alternatives: string[];
  source: string;
  revision: number;
};
export type Note = {
  time: number;
  duration: number;
  midi: number;
  strength: number;
  string?: number;
};
export function voicing(name: string, alternate = false) {
  const basic: Record<string, string> = {
    C: "x32010",
    D: "xx0232",
    E: "022100",
    F: "133211",
    G: "320003",
    A: "x02220",
    Am: "x02210",
    Em: "022000",
    Dm: "xx0231",
    Bm: "x24432",
  };
  if (!alternate && basic[name])
    return [...basic[name]].map((x) => (x === "x" ? -1 : +x));
  let i = labels.indexOf(name),
    e = mod(i - 4),
    a = mod(i - 9);
  if (i === 24) return [];
  return (alternate ? e >= a : e < a)
    ? [e, e + 2, e + 2, e + (i < 12 ? 1 : 0), e, e]
    : [-1, a, a + 2, a + 2, a + (i < 12 ? 2 : 1), a];
}
export function tab(notes: Note[], capo: number) {
  // Beam-search dynamic program. Carry ringing strings and hand position between attacks.
  type Path = {
    cost: number;
    pos: number;
    until: number[];
    frets: number[];
    last?: Path;
    s: number;
  };
  let paths: Path[] = [
    {
      cost: 0,
      pos: 3,
      until: tuning.map(() => 0),
      frets: tuning.map(() => 0),
      s: -1,
    },
  ];
  for (const n of notes) {
    let next: Path[] = [];
    for (const p of paths) {
      let valid = false;
      for (let s = 0; s < 6; s++) {
        const f = n.midi - tuning[s] - capo;
        if (
          (n.string != null && n.string !== s) ||
          f < 0 ||
          f + capo > 22 ||
          p.until[s] > n.time + 0.0001
        )
          continue;
        if (
          f &&
          p.frets.some(
            (v, i) => p.until[i] > n.time && v && Math.abs(v - f) > 4,
          )
        )
          continue;
        const until = p.until.slice(),
          frets = p.frets.slice();
        until[s] = n.time + n.duration;
        frets[s] = f;
        next.push({
          cost: p.cost + Math.abs((f || p.pos) - p.pos) + f * 0.18,
          pos: f || p.pos,
          until,
          frets,
          last: p,
          s,
        });
        valid = true;
      }
      if (!valid) next.push({ ...p, cost: p.cost + 100, last: p, s: -1 });
    }
    paths = next.sort((a, b) => a.cost - b.cost).slice(0, 10);
  }
  let p = paths[0];
  return notes
    .slice()
    .reverse()
    .map((n) => {
      let s = p.s;
      p = p.last!;
      return { ...n, s, f: s < 0 ? -1 : n.midi - tuning[s] - capo };
    })
    .reverse();
}
export function tabText(notes: Note[], capo: number) {
  const t = tab(notes, capo);
  return (
    "Standard tuning • Capo " +
    capo +
    " • ? = unassigned\n" +
    [5, 4, 3, 2, 1, 0]
      .map(
        (s) =>
          "EADGBe"[s] +
          "|" +
          t
            .map((n) =>
              n.s === s
                ? String(n.f).padStart(3, "-")
                : n.s < 0
                  ? "--?"
                  : "---",
            )
            .join(""),
      )
      .join("\n")
  );
}
export type PCM = Float32Array[];
export function wav(ch: PCM) {
  const length = ch[0].length * ch.length * 2,
    b = new ArrayBuffer(44 + length),
    d = new DataView(b);
  function str(i: number, s: string) {
    for (const c of s) d.setUint8(i++, c.charCodeAt(0));
  }
  function u(i: number, v: number) {
    d.setUint32(i, v, true);
  }
  str(0, "RIFF");
  u(4, length + 36);
  str(8, "WAVEfmt ");
  u(16, 16);
  u(20, 1 + 65536 * ch.length);
  u(24, rate);
  u(28, rate * 2 * ch.length);
  u(32, 2 * ch.length + 16 * 65536);
  str(36, "data");
  u(40, length);
  let peak = 0;
  for (let j = 0, i = 44; j < ch[0].length; j++)
    for (const c of ch) {
      peak = Math.max(peak, Math.abs(c[j]));
      d.setInt16(
        i,
        Math.min(32767, Math.max(-32768, Math.round(c[j] * 32768))),
        true,
      );
      i += 2;
    }
  return { blob: new Blob([b], { type: "audio/wav" }), peak };
}
export function stretch(ch: PCM, speed: number) {
  const len = Math.round(ch[0].length / speed),
    out = ch.map(() => new Float32Array(len)),
    hop = 1024;
  // Shared WSOLA alignment across the entire mix.
  const guide = new Float32Array(ch[0].length);
  for (const c of ch) for (let j = 0; j < c.length; j++) guide[j] += c[j];
  let prev = 0;
  for (let j = 0; j < len; j += hop) {
    const center = Math.round(j * speed);
    let best = center,
      score = -2;
    if (j)
      for (
        let i = Math.max(0, center - 500);
        i <= center + 500 && i + hop < ch[0].length;
        i += 2
      ) {
        let a = 0,
          b = 0,
          dot = 0;
        for (let k = 0; k < hop; k += 8) {
          const x = guide[prev + hop + k] || ch[0][prev + hop + k] || 0,
            y = guide[i + k] || ch[0][i + k];
          a += x * x;
          b += y * y;
          dot += x * y;
        }
        const v =
          dot / Math.sqrt(1e-15 + a * b) - 0.00002 * Math.abs(center - i);
        if (v > score) {
          score = v;
          best = i;
        }
      }
    for (let c = 0; c < ch.length; c++)
      for (let k = 0; k < hop && j + k < len; k++) {
        const w = j ? k / hop : 1;
        out[c][j + k] =
          (ch[c][prev + hop + k] || 0) * (1 - w) + (ch[c][best + k] || 0) * w;
      }
    prev = best;
  }
  return out;
}
