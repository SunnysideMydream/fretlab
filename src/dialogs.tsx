import { useState, useRef, useEffect } from "react";
import { X, Download, Upload, Check } from "lucide-react";
import { Icon, time, Slider } from "./ui";
import { labels, names, tuning, type Chord } from "./music";
import type { Studio } from "./studio";
import models from "./models.json";
import { mobile } from "./store";
export function Dialogs({
  s,
  pick,
  index,
  t,
}: {
  s: Studio;
  pick: (quick?: boolean) => void;
  index: number;
  t: number;
}) {
  const p = s.p,
    songZip = useRef<HTMLInputElement>(null),
    m = s.modal,
    c = p.chords[index],
    n = p.notes[index],
    dialog = useRef<HTMLDialogElement>(null);
  const [selected, select] = useState<number[]>([]),
    [storage, stats] = useState(""),
    [ready, offline] = useState(false);
  const close = () => {
    s.relink = undefined;
    s.show();
  };
  useEffect(() => {
    if (m || s.stage) dialog.current?.showModal();
    else dialog.current?.close();
    if (m === "Export") select([0, 1, 2, 3, 4, 5]);
    if (m === "Settings") {
      navigator.storage
        ?.estimate?.()
        .then((v) =>
          stats(
            Math.floor(((v.quota || 0) - (v.usage || 0)) / 1e6) +
              " MB available (estimate)",
          ),
        );
      navigator.serviceWorker
        ?.getRegistration()
        .then(async (r) =>
          offline(
            !!r?.active &&
              !!(await caches.match(import.meta.env.BASE_URL + "index.html")),
          ),
        );
    }
  }, [m, !!s.stage]);
  function exportBtn(label: string, kind: string) {
    return (
      <button key={kind} onClick={() => s.export(kind, selected)}>
        <Download />
        {label}
      </button>
    );
  }
  function changeChord(i: number, change: Partial<Chord>) {
    const old = p.chords[i];
    return {
      ...old,
      ...change,
      source: "manual",
      revision: old.revision + 1,
      evidence: 1,
    };
  }
  function apply(chords: Chord[]) {
    s.edit(chords);
    close();
  }
  const track = s.trackIndex,
    setting = p.mix[track],
    adjust = (x: Partial<typeof setting>) =>
      s.patch({ mix: p.mix.with(track, { ...setting, ...x }) });
  const notes = p.notes.length > 0,
    stems = s.bank.slice(0, 6).some(Boolean);
  return (
    <>
      {(s.error || s.info) && !s.stage && (
        <div className="toast" role="alert">
          {s.error || s.info}
          <Icon
            label="Dismiss"
            icon={X}
            action={() => {
              s.error = s.info = "";
              s.notify();
            }}
          />
        </div>
      )}
      <dialog
        ref={dialog}
        onCancel={(e) => {
          e.preventDefault();
          if (!s.stage) close();
        }}
        onClick={(e) => {
          if (e.target === dialog.current && !s.stage) close();
        }}
      >
        <div className="sheet" key={m}>
          <div className="row">
            <h2>{s.stage ? "Processing" : m}</h2>
            {!s.stage && <Icon icon={X} label="Close" action={close} />}
          </div>
          {s.stage ? (
            <>
              <strong role="status">{s.stage}</strong>
              <p>
                {time((Date.now() - s.started) / 1000)} elapsed · Keep this
                window open.
              </p>
              <button onClick={s.cancel}>Cancel</button>
            </>
          ) : (
            <>
              {m === "Track settings" && (
                <>
                  <h2>{names[track]}</h2>
                  <label>Volume · {Math.round(setting.vol * 100)}%</label>
                  <Slider
                    value={setting.vol}
                    set={(vol) => adjust({ vol })}
                    label="Track level"
                  />
                  <button onClick={() => adjust({ mute: !setting.mute })}>
                    {setting.mute ? "Unmute" : "Mute"}
                  </button>
                  {track !== 6 && (
                    <button onClick={() => adjust({ solo: !setting.solo })}>
                      {setting.solo ? "Clear solo" : "Solo"}
                    </button>
                  )}
                  {exportBtn("Export WAV", track + "." + names[track] + ".wav")}
                </>
              )}
              {m === "Import MIDI" && (
                <>
                  <p>
                    Replace the suggested notes with a local Standard MIDI File.
                    Timing is relative to the start of this song.
                  </p>
                  <input
                    type="file"
                    accept=".mid,.midi"
                    onChange={(e) =>
                      e.target.files?.[0] && s.importNotes(e.target.files[0])
                    }
                  />
                </>
              )}
              {m === "Import audio" && (
                <>
                  <p>
                    Choose authorized audio or a .fretlab.zip from Files. Audio
                    stays on this device. WAV, MP3, AAC and other
                    browser-supported formats. Up to {mobile() ? 25 : 50} MiB
                    and 5 minutes. Native decoding loads the full file.
                  </p>
                  <button className="primary" onClick={() => pick()}>
                    <Upload />
                    Quick Chords
                  </button>
                  <button onClick={() => pick(false)}>
                    Practice Only · Audio or bundle
                  </button>
                  <button onClick={() => songZip.current?.click()}>
                    Import song ZIP
                  </button>
                  <input
                    type="file"
                    hidden
                    ref={songZip}
                    accept=".zip,application/zip"
                    aria-label="Choose song ZIP"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) s.import(file, true);
                      event.target.value = "";
                    }}
                  />
                  <small>
                    Song greyed out? In Files, press and hold the song and
                    choose Compress. Use Import song ZIP to open the new .zip
                    file with Quick Chords. The audio stays on this device.
                  </small>
                </>
              )}
              {m === "Relink source" && (
                <>
                  <p>
                    Choose the original file for {s.relink?.project.title}.
                    We’ll verify the SHA-256 match.
                  </p>
                  <button onClick={() => pick(false)}>Choose source</button>
                </>
              )}
              {m === "Settings" && (
                <>
                  <strong>
                    {ready
                      ? "Offline shell cached"
                      : "Offline shell not confirmed"}
                  </strong>
                  <p>
                    {storage} · Browser storage can be evicted. Keep backups.
                    Installed apps may have separate storage.
                  </p>
                  <button
                    onClick={async () =>
                      stats(
                        (await navigator.storage.persist?.())
                          ? "Persistent storage granted"
                          : "Best-effort storage",
                      )
                    }
                  >
                    Request persistent storage
                  </button>
                  <label>
                    Separation backend
                    <select
                      defaultValue={s.backend}
                      onChange={(e) => (s.backend = e.target.value)}
                    >
                      {["auto", "wasm", "webgpu"].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                  <p>
                    Auto tests WebGPU then single-thread WASM. Each run checks a
                    real fixture. Last project engine ·{" "}
                    {p.engine || "Practice Only"}
                  </p>
                  {(["demucs", "pitch"] as const).map((k) => (
                    <div key={k} className="model">
                      <b>
                        {models[k].name} · {k === "pitch" ? "917 KB" : "124 MB"}
                      </b>
                      <small>
                        v1 · {models[k].license} · {models[k].runtime}
                      </small>
                      {s.models[k] ? (
                        <button onClick={() => s.remove(k).catch(s.fail)}>
                          <Check />
                          Verified cache · Remove
                        </button>
                      ) : (
                        <>
                          <button onClick={() => s.install(k)}>
                            <Download />
                            Download and verify
                          </button>
                          {k === "demucs" && (
                            <label>
                              Import web.onnx
                              <input
                                type="file"
                                accept=".onnx"
                                onChange={(e) =>
                                  e.target.files?.[0] &&
                                  s.install(k, e.target.files[0])
                                }
                              />
                            </label>
                          )}
                        </>
                      )}
                    </div>
                  ))}
                  <a
                    href={import.meta.env.BASE_URL + "notices.txt"}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Third-party licenses ↗
                  </a>
                  <p>
                    Only static assets are fetched. Updates take effect after
                    closing all tabs and reopening.
                  </p>
                </>
              )}
              {m === "Process audio" && (
                <>
                  <button onClick={() => s.analyze(6)}>
                    Quick Chords · Original
                  </button>
                  {s.bank[1] && (
                    <button onClick={() => s.analyze(1)}>
                      Quick Chords · Guitar
                    </button>
                  )}
                  <p>
                    Reruns preserve manually edited chord regions. Transcription
                    replaces notes. Mixed audio can include other instruments.
                  </p>
                  <button disabled={!s.models.pitch} onClick={s.pitch}>
                    Basic Pitch · {s.bank[1] ? "Guitar" : "Mixed audio"}
                  </button>
                  <p>
                    Experimental separation can use several GB, drain battery or
                    close this tab. Keep the app foregrounded. Expect bleed. On
                    limited devices import a processed bundle instead.
                  </p>
                  <button
                    disabled={!s.models.demucs}
                    onClick={() => s.separate(true, false)}
                  >
                    Mobile Lite · Up to 15 s from {time(t)}
                  </button>
                  <button
                    disabled={!s.models.demucs}
                    onClick={() => s.separate(false, s.models.pitch)}
                  >
                    Full Studio · Six stems {s.models.pitch ? "+ tab" : ""}
                  </button>
                  <p>
                    {s.models.pitch
                      ? ""
                      : "Install Basic Pitch for transcription. "}
                    {!s.models.demucs && "Install HTDemucs for separation."}
                  </p>
                  <button
                    className="primary"
                    onClick={() => s.show("Settings")}
                  >
                    Manage models
                  </button>
                </>
              )}
              {m === "Song details" && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const d = new FormData(e.currentTarget);
                    s.patch(
                      {
                        title: String(d.get("title")),
                        key: String(d.get("key")),
                        bpm: Number(d.get("bpm")),
                      },
                      true,
                    );
                    close();
                  }}
                >
                  <input
                    aria-label="Song name"
                    name="title"
                    defaultValue={p.title}
                    required
                    maxLength={160}
                  />
                  <label>
                    BPM
                    <input
                      type="number"
                      name="bpm"
                      min="0"
                      max="300"
                      defaultValue={p.bpm}
                    />
                  </label>
                  <label>
                    Concert key
                    <select name="key" defaultValue={p.key}>
                      {labels.map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                    </select>
                  </label>
                  <p>
                    {p.engine} · {p.report || "44.1 kHz"} ·{" "}
                    {p.channels === 1 ? "Mono" : "Stereo"} · Revision{" "}
                    {p.revision}
                  </p>
                  <button className="primary">Save changes</button>
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      s.delete(p).catch(s.fail);
                    }}
                  >
                    Delete {p.sample != null ? "demo edits" : "project"}
                  </button>
                </form>
              )}
              {m === "Practice settings" && (
                <>
                  <p>
                    Standard tuning · Capo and transpose change chord shapes
                    only. Tab uses the capo. Speed is rendered locally with
                    pitch preservation.
                  </p>
                  {(["capo", "transpose", "grid"] as const).map((k) => (
                    <label key={k}>
                      {k === "grid" ? "Beat offset (s)" : k}
                      <input
                        type="number"
                        value={p[k]}
                        min={k === "transpose" ? -12 : 0}
                        max={k === "grid" ? p.duration : 12}
                        step={k === "grid" ? 0.01 : 1}
                        onChange={(e) =>
                          e.target.validity.valid &&
                          s.patch({ [k]: +e.target.value }, true)
                        }
                      />
                    </label>
                  ))}
                  {(["count", "click", "follow"] as const).map((k, i) => (
                    <label key={k}>
                      {["Count in 4 beats", "Metronome", "Auto-scroll"][i]}
                      <input
                        type="checkbox"
                        checked={p[k]}
                        onChange={() => s.patch({ [k]: !p[k] }, true)}
                      />
                    </label>
                  ))}
                  <button
                    onClick={() =>
                      s.patch({ a: 0, b: p.duration, loop: false }, true)
                    }
                  >
                    Clear A–B loop
                  </button>
                  <button
                    onClick={() => {
                      const title = prompt("Section name");
                      if (title)
                        s.patch({
                          markers: [
                            ...p.markers,
                            { title: title.slice(0, 80), time: t },
                          ],
                        });
                    }}
                  >
                    Mark section at {time(t)}
                  </button>
                  {p.markers.map((x, i) => (
                    <button
                      key={i}
                      onClick={() => {
                        s.seek(x.time);
                        close();
                      }}
                    >
                      {time(x.time)} · {x.title}
                    </button>
                  ))}
                </>
              )}
              {m === "Edit chord" && c && (
                <>
                  <p>
                    {c.startSec.toFixed(2)} – {c.endSec.toFixed(2)} s ·{" "}
                    {c.source} ·{" "}
                    {c.source.startsWith("chroma")
                      ? "Heuristic gap " +
                        c.evidence.toFixed(2) +
                        " · ? means uncertain"
                      : "Score or manual label"}
                  </p>
                  <label>
                    Concert chord
                    <select
                      value={c.label}
                      onChange={(e) =>
                        apply(
                          p.chords.with(
                            index,
                            changeChord(index, { label: e.target.value }),
                          ),
                        )
                      }
                    >
                      {labels.map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                    </select>
                  </label>
                  {c.alternatives.map((label) => (
                    <button
                      key={label}
                      onClick={() =>
                        apply(
                          p.chords.with(index, changeChord(index, { label })),
                        )
                      }
                    >
                      Use alternative · {label}
                    </button>
                  ))}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const at = Number(
                          new FormData(e.currentTarget).get("at"),
                        ),
                        updated = p.chords.with(
                          index,
                          changeChord(index, { endSec: at }),
                        );
                      if (
                        (e.nativeEvent as SubmitEvent).submitter?.id ===
                        "resize"
                      ) {
                        apply(
                          updated.with(
                            index + 1,
                            changeChord(index + 1, { startSec: at }),
                          ),
                        );
                        return;
                      }
                      if (at >= c.endSec)
                        return s.fail("Choose a time within this chord.");
                      updated.splice(
                        index + 1,
                        0,
                        changeChord(index, { startSec: at }),
                      );
                      apply(updated);
                    }}
                  >
                    <label>
                      Boundary (s)
                      <input
                        type="number"
                        step="any"
                        name="at"
                        min={c.startSec + 0.001}
                        max={(p.chords[index + 1] || c).endSec - 0.001}
                        defaultValue={
                          t > c.startSec && t < c.endSec
                            ? t
                            : (c.startSec + c.endSec) / 2
                        }
                      />
                    </label>
                    <button>Split</button>
                    <button id="resize" disabled={!p.chords[index + 1]}>
                      Resize into next chord
                    </button>
                  </form>
                  <button
                    disabled={!p.chords[index + 1]}
                    onClick={() => {
                      const a = p.chords.slice();
                      a.splice(
                        index,
                        2,
                        changeChord(index, {
                          endSec: p.chords[index + 1].endSec,
                        }),
                      );
                      apply(a);
                    }}
                  >
                    Merge with next
                  </button>
                  <button
                    disabled={!p.history.length}
                    onClick={() => {
                      s.patch({
                        chords: p.history.at(-1)!,
                        history: p.history.slice(0, -1),
                        redo: [...p.redo, p.chords],
                      });
                      close();
                    }}
                  >
                    Undo
                  </button>
                  <button
                    disabled={!p.redo.length}
                    onClick={() => {
                      s.patch({
                        chords: p.redo.at(-1)!,
                        redo: p.redo.slice(0, -1),
                        history: [...p.history, p.chords],
                      });
                      close();
                    }}
                  >
                    Redo
                  </button>
                </>
              )}
              {m === "Edit note" && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const d = new FormData(e.currentTarget),
                      string = Number(d.get("string")),
                      value = {
                        time: Number(d.get("time")),
                        midi: Number(d.get("midi")),
                        duration: Number(d.get("duration")),
                        strength: 1,
                        string: string < 0 ? undefined : string,
                      };
                    s.patch({
                      notes: [
                        ...p.notes.filter((_, i) => i !== index),
                        value,
                      ].sort((a, b) => a.time - b.time),
                    });
                    close();
                  }}
                >
                  <p>? indicates a weak note or no playable position.</p>
                  {(["time", "duration", "midi"] as const).map((k, i) => (
                    <label key={k}>
                      {k}
                      <input
                        name={k}
                        type="number"
                        step={i === 2 ? 1 : "any"}
                        min={i === 1 ? 0.001 : 0}
                        max={i === 2 ? 127 : p.duration}
                        required
                        defaultValue={n?.[k] ?? [t, 0.3, 60][i]}
                      />
                    </label>
                  ))}
                  <label>
                    String
                    <select name="string" defaultValue={n?.string ?? -1}>
                      <option value="-1">Automatic</option>
                      {tuning.map((_, i) => (
                        <option key={i} value={i}>
                          {6 - i} · {"EADGBe"[i]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button>Save note</button>
                  {n && (
                    <button
                      type="button"
                      onClick={() => {
                        s.patch({
                          notes: p.notes.filter((_, i) => i !== index),
                        });
                        close();
                      }}
                    >
                      Delete note
                    </button>
                  )}
                </form>
              )}
              {m === "Export" && (
                <>
                  <strong>Audio · 16-bit WAV · Original speed</strong>
                  {exportBtn("Current mix", "mix.wav")}
                  {s.bank[1] &&
                    stems &&
                    exportBtn("Guitar minus · unity gains", "backing.wav")}
                  {s.bank.map(
                    (b, i) =>
                      b &&
                      i !== 6 &&
                      exportBtn(names[i], i + "." + names[i] + ".wav"),
                  )}
                  <strong>Practice material</strong>
                  {[
                    "chords.csv",
                    "chords.json",
                    ...(notes ? ["tab.txt", "tab.json", "notes.mid"] : []),
                  ].map((k) => exportBtn(k, k))}
                  <strong>Portable project</strong>
                  <p>
                    Full includes the source and checked stems. Analysis only
                    requires a matching source. Limit {mobile() ? 80 : 240} MB.
                  </p>
                  {s.bank.map(
                    (b, i) =>
                      b &&
                      i !== 6 && (
                        <label key={i}>
                          {names[i]}
                          <input
                            type="checkbox"
                            checked={selected.includes(i)}
                            onChange={() =>
                              select(
                                selected.includes(i)
                                  ? selected.filter((x) => x !== i)
                                  : [...selected, i],
                              )
                            }
                          />
                        </label>
                      ),
                  )}
                  {exportBtn("Full bundle", "full.fretlab.zip")}
                  {exportBtn("Analysis only", "analysis.fretlab.zip")}
                </>
              )}
              {m === "Save file" && s.output && (
                <>
                  <p>
                    {s.output.name} · {(s.output.size / 1e6).toFixed(2)} MB
                    <br />
                    On Apple devices choose Share → Save to Files, iCloud Drive
                    or AirDrop.
                  </p>
                  <button
                    className="primary"
                    onClick={() => {
                      const a = document.createElement("a");
                      a.href = URL.createObjectURL(s.output!);
                      a.download = s.output!.name;
                      a.click();
                      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
                    }}
                  >
                    Download
                  </button>
                  {navigator.canShare?.({ files: [s.output] }) && (
                    <button
                      onClick={() =>
                        navigator.share({ files: [s.output!] }).catch(s.fail)
                      }
                    >
                      Share
                    </button>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
