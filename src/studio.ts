import { audio, Player, pcm, render, type Bank } from "./player";
import {
  tab,
  tabText,
  rate,
  wav,
  type PCM,
  type Chord,
  type Note,
} from "./music";
import {
  create,
  list,
  save,
  saveAsset,
  discard,
  read,
  erase,
  mobile,
  unpack,
  pack,
  type Project,
} from "./store";
import { hash, weights, has, remove, type Model } from "./assets";
import { songs } from "./samples";
import { get, set } from "idb-keyval";
export const demos = songs.map((title, i) => ({
  ...create(title, (96 * 60) / [96, 120, 100, 80][i]),
  bpm: [96, 120, 100, 80][i],
  key: ["Am", "Em", "D", "C"][i],
  id: "demo" + i,
  sample: i,
}));
export class Studio {
  player = new Player();
  p: Project = demos[0];
  projects: Project[] = [];
  bank: Bank = [];
  playback: Bank = [];
  waves: Float32Array[][] = [];
  models = { demucs: false, pitch: false };
  stage = "";
  error = "";
  info = "";
  modal = "";
  trackIndex = 0;
  backend = "auto";
  started = 0;
  abort?: AbortController;
  output?: File;
  relink?: { project: Project; blobs: (Blob | null)[] };
  notify = () => {};
  show = (modal = "") => {
    this.modal = modal;
    this.output = undefined;
    this.notify();
  };
  fail = (e: unknown) => {
    this.error = String(e);
    this.notify();
  };
  async init() {
    try {
      this.projects = await list();
      this.models = { demucs: await has("demucs"), pitch: await has("pitch") };
      const id = await get<string>("last");
      const interrupted = !!sessionStorage.processing;
      delete sessionStorage.processing;
      await this.open(
        this.projects.find((p) => p.id === id) ||
          this.projects.find((p) => p.id === "demo0") ||
          demos[0],
      );
      if (interrupted)
        this.fail(
          "Last job was interrupted. Retry from the last saved project.",
        );
    } catch (e) {
      this.fail(e);
      this.open(demos[0]);
    }
  }
  work(task: string, ch: PCM = [], option?: unknown): Promise<any> {
    return new Promise((resolve, reject) => {
      const w = new Worker(new URL("./engine.ts", import.meta.url), {
        type: "module",
      });
      const signal = this.abort!.signal;
      const watch = () =>
        setTimeout(
          () => stop(Error("Worker timed out. Retry with a shorter clip.")),
          600000,
        );
      let timer = watch();
      const cancel = () => stop(Error("Cancelled"));
      function stop(e?: unknown, value?: unknown) {
        clearTimeout(timer);
        signal.removeEventListener("abort", cancel);
        w.terminate();
        if (e) reject(e);
        else resolve(value);
      }
      if (signal.aborted) return cancel();
      signal.addEventListener("abort", cancel);
      w.onerror = (e) =>
        stop(Error(e.message || "Worker stopped. Try a smaller file."));
      w.onmessage = ({ data }) => {
        clearTimeout(timer);
        if (data.stage) {
          timer = watch();
          this.status(data.stage);
        } else stop(data.error, data.result);
      };
      w.postMessage({ task, ch, option });
    });
  }
  status = (v: string) => {
    this.stage = v;
    this.notify();
  };
  async job(stage: string, fn: () => Promise<void>) {
    if (this.stage) return;
    this.abort = new AbortController();
    this.started = Date.now();
    this.error = "";
    this.info = "";
    this.player.stop();
    this.show();
    this.status(stage);
    try {
      sessionStorage.processing = stage;
      if (navigator.locks)
        await navigator.locks.request(
          "fretlab-job",
          { ifAvailable: true },
          async (lock) => {
            if (!lock) throw Error("Another tab is processing.");
            await fn();
          },
        );
      else await fn();
    } catch (e) {
      this.fail(e);
    } finally {
      delete sessionStorage.processing;
      this.status("");
    }
  }
  cancel = () => this.abort?.abort();
  async commit(p: Project) {
    await save(p);
    this.projects = [p, ...this.projects.filter((x) => x.id !== p.id)];
    this.notify();
  }
  patch(change: Partial<Project>, restart = false) {
    const p = {
      ...this.p,
      ...change,
      revision: this.p.revision + 1,
      modified: Date.now(),
    };
    this.p = p;
    if (restart && this.player.playing)
      this.player.start(this.playback, p).catch(this.fail);
    else this.player.update(p);
    this.notify();
    this.commit(p).catch(this.fail);
  }
  edit(chords: Chord[]) {
    this.patch({
      chords,
      history: [...this.p.history.slice(-14), this.p.chords],
      redo: [],
    });
  }
  async activate(p: Project, bank: Bank) {
    this.status("Reading waveforms");
    const waves = [];
    for (const b of bank) waves.push(b ? await this.work("peaks", pcm(b)) : []);
    let playback = bank;
    if (p.speed !== 1)
      try {
        playback = await this.stretched(p.speed, bank);
      } catch (e) {
        this.abort!.signal.throwIfAborted();
        p.speed = 1;
        this.info = "Opened at original speed. " + String(e);
      }
    this.abort!.signal.throwIfAborted();
    await this.commit(p);
    this.p = p;
    this.bank = bank;
    this.playback = playback;
    this.waves = waves;
    this.player.offset = 0;
    await set("last", p.id).catch(this.fail);
  }
  async decode(file: Blob) {
    if (file.size > 55e6) throw Error("File too large. Choose a shorter clip.");
    let b: AudioBuffer;
    try {
      b = await new OfflineAudioContext(2, 1, rate).decodeAudioData(
        await file.arrayBuffer(),
      );
    } catch {
      throw Error(
        "Cannot decode this file. Try an unprotected WAV, MP3 or AAC.",
      );
    }
    if (b.numberOfChannels > 2 || b.duration > 300 || b.duration < 0.1)
      throw Error("Choose 0.1–300 seconds of mono or stereo audio.");
    return b;
  }
  open = (item: Project) =>
    this.job("Opening " + item.title, async () => {
      let p = { ...item },
        bank: Bank = [];
      if (p.sample !== undefined) {
        const { tracks, ...data } = await this.work("sample", [], p.sample);
        bank = tracks.map(audio);
        if (!p.hash)
          p = {
            ...p,
            ...data,
            original: false,
            engine: "Original demo • synthesized tracks",
            hash: await hash(await wav(tracks[6]).blob.arrayBuffer()),
          };
      } else {
        for (const a of p.files)
          bank.push(a ? await this.decode(await read(a)) : null);
      }
      await this.activate(p, bank);
    });
  delete = async (p: Project) => {
    if (!confirm("Permanently delete " + p.title + " and its local audio?"))
      return;
    await erase(p);
    this.projects = this.projects.filter((x) => x.id !== p.id);
    if (p.id === this.p.id)
      this.open(this.projects.find((x) => x.sample === 0) || demos[0]);
    this.notify();
  };
  import = (file: File, quick = true) =>
    this.job("Reading local file", async () => {
      const audioLimit = (mobile() ? 25 : 50) * 1024 ** 2;
      const zip = /\.zip$/i.test(file.name);
      // v1 writes manifest.json last, immediately before the 22-byte ZIP footer.
      // Detect renamed bundles without mistaking an ordinary "1.wav" for a stem.
      const isProject =
        zip &&
        (/\.fretlab\.zip$/i.test(file.name) ||
          (await file.slice(-35, -22).text()) === "manifest.json");
      if (isProject) {
        this.relink = undefined;
        const bundle = await unpack(file);
        if (!bundle.blobs[6]) {
          this.relink = bundle;
          this.show("Relink source");
          return;
        }
        await this.receive(bundle);
        return;
      }
      if (zip) {
        this.status("Extracting song on this device");
        file = await this.work("songZip", [], { file, limit: audioLimit });
      }
      if (file.size > audioLimit && !this.relink)
        throw Error("Try a smaller audio file.");
      if (this.relink) {
        if (file.size > 55e6) throw Error("Source exceeds size limit.");
        if (
          (await hash(await file.arrayBuffer())) !== this.relink.project.hash
        ) {
          this.relink = undefined;
          throw Error(
            "Source SHA-256 mismatch. Import the bundle again and choose its original file.",
          );
        }
        const bundle = this.relink;
        this.relink = undefined;
        bundle.blobs[6] = file;
        await this.receive(bundle);
        return;
      }
      const b = await this.decode(file),
        p = create(file.name.replace(/\.[^.]+$/, ""), b.duration);
      p.channels = b.numberOfChannels;
      const h = await hash(await file.arrayBuffer()),
        existing = this.projects.find((x) => x.hash === h);
      if (existing && existing.sample === undefined) {
        this.info = "Matching source found. Opening cached project.";
        const bank: Bank = [];
        try {
          for (const a of existing.files)
            bank.push(a ? await this.decode(await read(a)) : null);
        } catch {
          this.info =
            "Missing audio. Restored edits with the matching source only.";
          Object.assign(p, {
            chords: existing.chords,
            notes: existing.notes,
            bpm: existing.bpm,
            key: existing.key,
            capo: existing.capo,
            markers: existing.markers,
          });
          quick = false;
        }
        if (bank.length === 7) {
          if (quick && existing.chords[0].source === "blank")
            Object.assign(existing, await this.work("analysis", pcm(b)), {
              engine: "Quick Chords v1",
            });
          return this.activate(existing, bank);
        }
      }
      if (quick) {
        this.status("Estimating harmony");
        Object.assign(p, await this.work("analysis", pcm(b)), {
          engine: "Quick Chords v1",
        });
      }
      p.files[6] = await saveAsset(file);
      p.hash = h;
      try {
        await this.activate(p, [null, null, null, null, null, null, b]);
      } catch (e) {
        await discard(p.files);
        throw e;
      }
    });
  async receive({
    project: p,
    blobs,
  }: {
    project: Project;
    blobs: (Blob | null)[];
  }) {
    const bank: Bank = [];
    if (mobile() && p.duration * blobs.filter(Boolean).length > 570)
      throw Error("Memory limit. Export fewer stems or a shorter project.");
    try {
      for (const [i, f] of blobs.entries()) {
        if (!f) {
          bank.push(null);
          continue;
        }
        this.abort?.signal.throwIfAborted();
        const b = await this.decode(f);
        if (Math.abs(b.duration - p.duration) > 0.001)
          throw Error("Bundle duration mismatch");
        bank.push(b);
        p.files[i] = await saveAsset(f);
      }
      p.original = p.original || !bank.slice(0, 6).some(Boolean);
      p.mix = p.mix.map((m, i) => (bank[i] ? m : { ...m, solo: false }));
      await this.activate(p, bank);
    } catch (e) {
      await discard(p.files);
      throw e;
    }
  }
  analyze = (i: number) =>
    this.job("Estimating harmony", async () => {
      const result = await this.work("analysis", pcm(this.bank[i]!));
      const old = this.p.chords.filter((c) => c.source === "manual");
      const boundaries = [
        ...new Set(
          [...old, ...result.chords].flatMap((c) => [c.startSec, c.endSec]),
        ),
      ].sort((a, b) => a - b);
      const chords: Chord[] = [];
      for (let j = 1; j < boundaries.length; j++) {
        const startSec = boundaries[j - 1],
          endSec = boundaries[j];
        const find = (c: Chord) =>
          c.startSec <= startSec && c.endSec > startSec;
        const c = old.find(find) || result.chords.find(find);
        if (!c) continue;
        if (c.source === "manual" && c.startSec !== startSec) continue;
        chords.push(c.source === "manual" ? c : { ...c, startSec, endSec });
      }
      this.edit(chords);
      this.patch({ bpm: result.bpm, key: result.key });
    });
  install = (m: Model, local?: File) =>
    this.job("Verifying model", async () => {
      await weights(m, this.status, local, this.abort!.signal);
      this.models[m] = true;
      this.show("Settings");
    });
  async remove(m: Model) {
    await remove(m);
    this.models[m] = false;
    this.notify();
  }
  pitch = () =>
    this.job("Transcribing", async () => {
      const notes: Note[] = await this.work(
        "pitch",
        pcm((this.bank[1] || this.bank[6])!),
      );
      if (notes.length > 5000)
        throw Error("Too many notes. Transcribe a shorter section.");
      this.patch({ notes });
      this.info =
        notes.length +
        " notes • Basic Pitch CPU • " +
        (this.bank[1] ? "guitar" : "mixed audio");
    });
  separate = (lite: boolean, withPitch: boolean) =>
    this.job("Preparing stereo audio", async () => {
      const parent = this.p,
        start = lite ? Math.round(this.player.offset * rate) : 0;
      const ch = pcm(this.bank[6]!).map((c) =>
        lite ? c.slice(start, start + rate * 15) : c,
      );
      if (ch[0].length < rate * 0.1) throw Error("Seek to an earlier point.");
      if (!lite && mobile() && parent.duration > 60)
        throw Error("Choose Mobile Lite or import a processed bundle.");
      let result;
      if (this.backend === "auto") {
        try {
          result = await this.work("separate", ch, "webgpu");
        } catch (e) {
          this.abort!.signal.throwIfAborted();
          this.info =
            "WebGPU failed • " + String(e).slice(0, 100) + " • using WASM";
          result = await this.work("separate", ch, "wasm");
        }
      } else result = await this.work("separate", ch, this.backend);
      const { tracks, backend, report } = result;
      const p = create(
        parent.title +
          (lite ? " • " + (start / rate).toFixed(1) + "s" : " • Studio"),
        ch[0].length / rate,
      );
      if (lite) Object.assign(p, await this.work("analysis", ch));
      else
        Object.assign(p, {
          chords: parent.chords,
          bpm: parent.bpm,
          key: parent.key,
          notes: parent.notes,
          capo: parent.capo,
          markers: parent.markers,
        });
      p.original = false;
      p.engine = "HTDemucs 6s v1 • " + backend;
      p.report = report;
      p.channels = ch.length;
      const bank: Bank = [];
      try {
        for (let i = 0; i < 7; i++) {
          this.status("Saving track " + (i + 1) + " / 7");
          const f =
            i === 6 && !lite
              ? await this.file(6)
              : (await this.work("wav", i === 6 ? ch : tracks[i])).blob;
          p.files[i] = await saveAsset(f);
          bank.push(await this.decode(f));
        }
        p.hash = p.files[6]!.hash;
        await this.activate(p, bank);
      } catch (e) {
        await discard(p.files);
        throw e;
      }
      this.info = [this.info, p.engine, report].filter(Boolean).join(" • ");
      if (withPitch) {
        this.status("Transcribing guitar");
        const notes = await this.work("pitch", pcm(bank[1]!));
        if (notes.length > 5000)
          throw Error("Too many notes. Transcribe a shorter section.");
        this.patch({ notes });
      }
    });
  importNotes = (file: File) =>
    this.job("Importing MIDI", async () => {
      if (file.size > 2e6) throw Error("Choose a MIDI smaller than 2 MB.");
      const { Midi } = await import("@tonejs/midi");
      const midi = new Midi(await file.arrayBuffer());
      const notes = midi.tracks
        .flatMap((track) =>
          track.notes.map((n) => ({
            time: n.time,
            midi: n.midi,
            duration: n.duration,
            strength: n.velocity,
          })),
        )
        .filter(
          (n) =>
            n.time >= 0 &&
            n.time < this.p.duration &&
            n.duration > 0 &&
            n.duration <= 300,
        )
        .sort((a, b) => a.time - b.time);
      if (!notes.length || notes.length > 5000)
        throw Error("Choose a MIDI with 1 to 5000 notes in this track.");
      this.patch({ notes });
    });
  async stretched(speed: number, bank: Bank) {
    if (speed === 1) return bank;
    if (
      bank
        .filter(Boolean)
        .reduce((s, b) => s + b!.length * b!.numberOfChannels * 4, 0) /
        speed >
      (mobile() ? 110e6 : 400e6)
    )
      throw Error("Use original speed or a shorter section.");
    const channels = bank.flatMap((b) => (b ? pcm(b) : []));
    const out: PCM = await this.work("speed", channels, speed);
    return bank.map((b) =>
      b ? audio(out.splice(0, b.numberOfChannels)) : null,
    );
  }
  speed = (speed: number) =>
    this.job("Rendering pitch-preserving audio", async () => {
      this.playback = await this.stretched(speed, this.bank);
      this.patch({ speed });
    });
  async file(i: number) {
    const a = this.p.files[i];
    return a ? read(a) : wav(pcm(this.bank[i]!)).blob;
  }
  export = (kind: string, selected: number[]) =>
    this.job("Preparing export", async () => {
      const p = this.p;
      let blob: Blob;
      if (kind.endsWith("zip")) {
        const files = [];
        for (let i = 0; i < 7; i++)
          files.push(
            kind === "full.fretlab.zip" &&
              this.bank[i] &&
              (i === 6 || selected.includes(i))
              ? await this.file(i)
              : null,
          );
        blob = await pack(p, files);
      } else if (kind.endsWith("wav")) {
        const idx = Number(kind.split(".")[0]);
        const { blob: b, peak } = await this.work(
          "wav",
          Number.isInteger(idx)
            ? pcm(this.bank[idx]!)
            : render(this.bank, p, kind.startsWith("backing")),
        );
        blob = b;
        this.info =
          "Peak " +
          peak.toFixed(3) +
          (peak > 1
            ? " • clipping detected. Lower gains and export the mix."
            : "");
      } else if (kind === "notes.mid") {
        const { Midi } = await import("@tonejs/midi"),
          m = new Midi();
        m.header.setTempo(p.bpm || 120);
        const t = m.addTrack();
        for (const n of p.notes)
          t.addNote({
            time: n.time,
            duration: n.duration,
            midi: n.midi,
            velocity: Math.min(1, Math.max(0.01, n.strength)),
          });
        blob = new Blob([m.toArray() as Uint8Array<ArrayBuffer>], {
          type: "audio/midi",
        });
      } else {
        blob = new Blob(
          [
            kind === "chords.csv"
              ? "start,end,chord\n" +
                p.chords
                  .map((c) => [c.startSec, c.endSec, c.label].join(","))
                  .join("\n")
              : kind === "tab.txt"
                ? tabText(p.notes, p.capo)
                : JSON.stringify(
                    kind === "tab.json" ? tab(p.notes, p.capo) : p.chords,
                    null,
                    2,
                  ),
          ],
          { type: "text/plain" },
        );
      }
      this.show("Save file");
      this.output = new File(
        [blob],
        p.title.replace(/[^\w -]/g, "_") + "." + kind,
        { type: blob.type },
      );
    });
  seek = (t: number) => {
    const playing = this.player.playing;
    this.player.stop();
    this.player.offset = Math.min(this.p.duration, Math.max(0, t));
    if (playing) this.player.start(this.playback, this.p).catch(this.fail);
    this.notify();
  };
  toggle = () => {
    if (this.stage || !this.bank.length) return;
    if (this.player.playing) this.player.stop();
    else
      this.player.start(this.playback, this.p, this.p.count).catch(this.fail);
    this.notify();
  };
}
