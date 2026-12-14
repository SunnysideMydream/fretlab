import { rate, type PCM } from "./music";
import type { Project } from "./store";
import { base } from "./assets";
export type Bank = (AudioBuffer | null)[];
export function pcm(b: AudioBuffer): PCM {
  return Array.from({ length: b.numberOfChannels }, (_, i) =>
    b.getChannelData(i),
  );
}
export function audio(ch: PCM) {
  const b = new AudioBuffer({
    sampleRate: rate,
    numberOfChannels: ch.length,
    length: ch[0].length,
  });
  ch.forEach((c, i) => b.getChannelData(i).set(c));
  return b;
}
export function gain(p: Project, i: number) {
  const m = p.mix[i];
  return (i === 6) !== p.original ||
    m.mute ||
    (!p.original && p.mix.slice(0, 6).some((x) => x.solo) && !m.solo)
    ? 0
    : m.vol;
}
export function render(bank: Bank, p: Project, minus = false) {
  const out = [
    new Float32Array(Math.round(p.duration * rate)),
    new Float32Array(Math.round(p.duration * rate)),
  ];
  bank.forEach((b, i) => {
    const g = minus ? +(i !== 1 && i !== 6) : gain(p, i) * p.master;
    if (!b || !g) return;
    for (let c = 0; c < 2; c++) {
      const src = b.getChannelData(c % b.numberOfChannels);
      for (let j = 0; j < src.length; j++) out[c][j] += g * src[j];
    }
  });
  return out;
}
export class Player {
  private generation = 0;
  ctx?: AudioContext;
  master?: GainNode;
  nodes: { s: AudioBufferSourceNode; g: GainNode; i: number }[] = [];
  playing = false;
  offset = 0;
  startTime = 0;
  click?: AudioWorkletNode;
  worklet?: Promise<void>;
  settings?: Project;
  async unlock() {
    const ctx = (this.ctx ??= new AudioContext());
    await ctx.resume();
    if (!this.master) {
      this.master = ctx.createGain();
      this.master.connect(ctx.destination);
    }
  }
  position() {
    const p = this.settings;
    if (!this.playing || !p) return this.offset;
    let t =
      this.offset +
      Math.max(0, this.ctx!.currentTime - this.startTime) * p.speed;
    if (p.loop && t >= p.b) t = p.a + ((t - p.b) % (p.b - p.a));
    return Math.min(t, p.duration);
  }
  stop() {
    this.generation++;
    this.offset = this.position();
    this.playing = false;
    for (const { s, g } of this.nodes) {
      s.stop();
      s.disconnect();
      g.disconnect();
    }
    this.nodes = [];
    this.click?.disconnect();
    this.click = undefined;
  }
  update(p: Project) {
    this.settings = p;
    if (this.master)
      this.master.gain.setTargetAtTime(p.master, this.ctx!.currentTime, 0.008);
    for (const { g, i } of this.nodes)
      g.gain.setTargetAtTime(gain(p, i), this.ctx!.currentTime, 0.008);
  }
  async start(bank: Bank, p: Project, count = false) {
    this.stop();
    const token = this.generation;
    await this.unlock();
    if (token !== this.generation) return;
    const ctx = this.ctx!;
    if (p.click || count) {
      if (!p.bpm) throw Error("Set BPM in the song details first.");
      if (!ctx.audioWorklet)
        throw Error("AudioWorklet unavailable. Turn off click and count-in.");
      await (this.worklet ??= ctx.audioWorklet.addModule(base + "click.js"));
      if (token !== this.generation) return;
      this.click = new AudioWorkletNode(ctx, "pulse");
      this.click.connect(this.master!);
    }
    if (this.offset >= p.duration) this.offset = 0;
    if (p.loop && (this.offset < p.a || this.offset >= p.b)) this.offset = p.a;
    this.startTime =
      ctx.currentTime + 0.05 + (count ? 240 / p.bpm / p.speed : 0);
    this.click?.port.postMessage({
      speed: p.speed,
      bpm: p.bpm,
      a: p.a,
      b: p.b,
      loop: p.loop,
      grid: p.grid,
      click: p.click,
      start: this.startTime,
      offset: this.offset,
      count,
    });
    bank.forEach((b, i) => {
      if (!b) return;
      const s = ctx.createBufferSource(),
        g = ctx.createGain();
      s.buffer = b;
      s.loop = p.loop;
      s.loopStart = p.a / p.speed;
      s.loopEnd = p.b / p.speed;
      g.gain.value = gain(p, i);
      s.connect(g);
      g.connect(this.master!);
      s.start(this.startTime, this.offset / p.speed);
      this.nodes.push({ s, g, i });
    });
    this.playing = true;
    this.update(p);
  }
}
