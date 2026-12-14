class Pulse extends AudioWorkletProcessor {
  constructor() {
    super();
    this.port.onmessage = (e) => (this.config = e.data);
  }
  process(_, outputs) {
    const c = this.config,
      out = outputs[0][0];
    if (c)
      for (let i = 0; i < out.length; i++) {
        let t = currentTime + i / sampleRate - c.start;
        if ((t < 0 && !c.count) || (t >= 0 && !c.click)) continue;
        let song = c.offset + t * c.speed;
        if (c.loop && song >= c.b) song = c.a + ((song - c.b) % (c.b - c.a));
        const beat = ((t < 0 ? t * c.speed : song - c.grid) * c.bpm) / 60;
        const age = ((beat - Math.floor(beat)) * 60) / c.bpm / c.speed;
        if (age < 0.05)
          out[i] =
            0.23 *
            Math.sin(age * (Math.floor(beat) % 4 ? 5200 : 7600)) *
            Math.exp(-90 * age);
      }
    return true;
  }
}
registerProcessor("pulse", Pulse);
