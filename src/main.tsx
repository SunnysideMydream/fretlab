import { createRoot } from "react-dom/client";
import {
  useState,
  useEffect,
  useRef,
  useMemo,
  type CSSProperties,
} from "react";
import { motion, MotionConfig } from "motion/react";
import {
  AudioLines,
  Plus,
  Search,
  Settings2,
  HardDrive,
  Download,
  GraduationCap,
  Mic2,
  Guitar,
  Drum,
  Piano,
  Waves,
  SlidersHorizontal,
  Grid2X2,
  Music2,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  ChevronDown,
  Repeat2,
  SkipBack,
  SkipForward,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Timer,
  Library,
  X,
  PanelLeft,
  ChartNoAxesColumn,
  ChevronRight,
  Clock3,
  ChevronLeft,
  ArrowUpDown,
  AudioWaveform,
  SquarePen,
  Ellipsis,
  Disc3,
} from "lucide-react";
import { Cover, Wave, Diagram } from "./visuals";
import { Icon, Slider, time } from "./ui";
import { Studio, demos } from "./studio";
import { gain } from "./player";
import { colors, names, shift, tab, tuning, type Chord } from "./music";
import { freshMix, type Project } from "./store";
import { Dialogs } from "./dialogs";
import "./style.css";
const s = new Studio();
const icons = [Mic2, Guitar, AudioWaveform, Drum, Piano, Waves, Disc3];
const tabs = ["Mixer", "Chords", "Tab"];
function App() {
  const [, render] = useState(0),
    [view, setView] = useState(0),
    [library, setLibrary] = useState(false),
    [practice, setPractice] = useState(false),
    [query, search] = useState(""),
    [zoom, setZoom] = useState(1),
    [pan, setPan] = useState(0),
    [sort, setSort] = useState(false),
    [side, setSide] = useState(false),
    [alternate, alt] = useState(false),
    [inspect, inspector] = useState(true);
  const [editIndex, setEdit] = useState(0),
    picker = useRef<HTMLInputElement>(null);
  const quick = useRef(true);
  function pick(analyze = true) {
    quick.current = analyze;
    picker.current?.click();
  }
  useEffect(() => {
    s.notify = () => render((v) => v + 1);
    s.init();
    const interrupt = () => {
      if (s.player.ctx?.state !== "running" && s.player.playing) {
        s.player.stop();
        s.info = "Audio paused. Press Play to resume.";
        s.notify();
      }
    };
    document.addEventListener("visibilitychange", interrupt);
    navigator.mediaDevices?.addEventListener?.("devicechange", () => {
      if (s.player.playing) {
        s.player.stop();
        s.info = "Audio route changed. Press Play to resume.";
        s.notify();
      }
    });
    const timer = setInterval(() => {
      if (s.player.playing || s.stage) {
        interrupt();
        if (s.player.position() >= s.p.duration && !s.p.loop) s.player.stop();
        s.notify();
      }
    }, 50);
    function key(e: KeyboardEvent) {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement
      )
        return;
      if (e.key === "Escape") {
        s.show();
        setPractice(false);
        setLibrary(false);
      }
      if (s.modal || s.stage) return;
      if (e.target instanceof HTMLButtonElement) return;
      if (e.code === "Space") {
        e.preventDefault();
        s.toggle();
      }
      if (e.key === "ArrowRight" || e.key === "ArrowLeft")
        s.seek(s.player.position() + (e.key === "ArrowLeft" ? -5 : 5));
    }
    window.addEventListener("keydown", key);
    return () => {
      clearInterval(timer);
      window.removeEventListener("keydown", key);
    };
  }, []);
  const p = s.p,
    t = s.player.position(),
    playing = s.player.playing;
  useEffect(() => {
    setPan(0);
    setZoom(1);
    setView(0);
    setLibrary(false);
  }, [p.id]);
  const ratio = t / p.duration,
    left =
      zoom === 1
        ? 0
        : p.follow && playing
          ? Math.min(1 - 1 / zoom, Math.floor(ratio * zoom) / zoom)
          : Math.min(pan, 1 - 1 / zoom);
  const idx = Math.max(
      0,
      p.chords.findLastIndex((c) => c.startSec <= t),
    ),
    current = p.chords[idx],
    next = p.chords[idx + 1],
    shape = (c: Chord) => shift(c.label, p.transpose - p.capo);
  const tracks = s.bank
    .map((b, i) => (b ? i : -1))
    .filter((i) => i >= 0 && (i === 6) === p.original);
  const stems = s.bank.slice(0, 6).some(Boolean);
  const projects = [
    ...s.projects,
    ...demos.filter((d) => !s.projects.some((p) => p.id === d.id)),
  ]
    .filter((p) => p.title.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) =>
      sort ? a.title.localeCompare(b.title) : b.modified - a.modified,
    );
  const notes = useMemo(() => tab(p.notes, p.capo), [p.notes, p.capo]);
  const nowNote = Math.max(
    0,
    notes.findLastIndex((n) => n.time <= t),
  );
  function mix(i: number, change: Partial<Project["mix"][number]>) {
    s.patch({ mix: p.mix.map((m, j) => (i === j ? { ...m, ...change } : m)) });
  }
  function preset(v: string) {
    s.patch({
      original: v === "Original",
      mix: freshMix().map((m, i) => ({
        ...m,
        mute: v === "Guitar minus" && i === 1,
        solo: v === "Guitar only" && i === 1,
      })),
    });
  }
  function openChord(i: number) {
    if (idx !== i) s.seek(p.chords[i].startSec);
    setEdit(i);
    s.show("Edit chord");
  }
  const toggleLoop = () => s.patch({ loop: !p.loop }, true);
  const songCover = <Cover id={p.sample ?? parseInt(p.hash[0] || "1", 16)} />;
  const pane = (
    <div className="chordpane">
      <div className="flex items-center justify-between">
        <strong>Chord shapes</strong>
        <button onClick={() => s.show("Practice settings")}>
          Capo {p.capo}
          <ChevronDown />
        </button>
      </div>
      <div className="flex gap-3">
        {[current, next].map(
          (c, k) =>
            c && (
              <button
                key={k}
                className={"shape " + (!k ? "lit" : "")}
                onClick={() => (k ? s.seek(c.startSec) : alt(!alternate))}
              >
                <small>{k ? "NEXT" : "NOW"}</small>
                <b>{shape(c)}</b>
                <Diagram label={shape(c)} alt={alternate} />
              </button>
            ),
        )}
      </div>
      <button onClick={() => alt(!alternate)}>
        Alternate voicing <ChevronRight />
      </button>
    </div>
  );
  const timeline = (
    <div className="timeline">
      <div className="flex items-center gap-2">
        <Grid2X2 />
        <strong>Chord timeline</strong>
        <span className="grow" />
        <Icon
          icon={SquarePen}
          label="Edit chord"
          action={() => openChord(idx)}
        />
        <Icon
          icon={ChevronLeft}
          label="Previous chord"
          action={() => s.seek(p.chords[Math.max(0, idx - 1)].startSec)}
        />
        <Icon
          icon={ChevronRight}
          label="Next chord"
          action={() => next && s.seek(next.startSec)}
        />
      </div>
      <div className="sequence">
        {p.chords.map((c, i) => (
          <button
            key={i}
            ref={(el) => {
              if (el && p.follow && i === idx && el.parentElement) {
                const a = el.parentElement;
                if (
                  el.offsetLeft < a.scrollLeft ||
                  el.offsetLeft + el.offsetWidth > a.scrollLeft + a.clientWidth
                )
                  a.scrollLeft = el.offsetLeft;
              }
            }}
            onClick={() => s.seek(c.startSec)}
            onDoubleClick={() => openChord(i)}
            className={idx === i ? "selected" : ""}
          >
            <b>
              {shift(c.label, p.transpose)}
              {c.source.startsWith("chroma") && c.evidence < 0.08 ? " ?" : ""}
            </b>
            <small>{time(c.startSec)}</small>
          </button>
        ))}
      </div>
    </div>
  );
  const notation = (
    <div className="notation">
      <div className="flex items-center gap-3">
        <strong>Suggested tab</strong>
        <small>E A D G B e · Capo {p.capo}</small>
        <span className="grow" />
        <button onClick={() => s.show("Import MIDI")}>MIDI</button>
        <button
          onClick={() => {
            setEdit(-1);
            s.show("Edit note");
          }}
        >
          + Note
        </button>
      </div>
      {!notes.length ? (
        <button className="outline" onClick={() => s.show("Process audio")}>
          Transcribe guitar
        </button>
      ) : (
        <div className="strings">
          <div>
            {[..."eBGDAE"].map((l) => (
              <span key={l}>{l}</span>
            ))}
          </div>
          <div className="noteScroll">
            {notes.map((n, i) => (
              <button
                key={i}
                className={i === nowNote ? "lit" : ""}
                ref={(el) => {
                  if (el && i === nowNote && p.follow && el.parentElement)
                    el.parentElement.scrollLeft =
                      el.offsetLeft - el.parentElement.clientWidth * 0.35;
                }}
                onClick={() => s.seek(n.time)}
                onDoubleClick={() => {
                  setEdit(i);
                  s.show("Edit note");
                }}
              >
                {tuning.map((_, k) => (
                  <span key={k}>
                    {n.s === 5 - k ? n.f : n.s < 0 && k === 0 ? "?" : ""}
                  </span>
                ))}
                <small>{n.strength < 0.25 ? "?" : time(n.time)}</small>
              </button>
            ))}
          </div>
        </div>
      )}
      {!!notes.length && (
        <button
          onClick={() => {
            setEdit(nowNote);
            s.show("Edit note");
          }}
        >
          Edit current note
        </button>
      )}
    </div>
  );
  const speed = (
    <select
      aria-label="Playback speed"
      value={p.speed}
      onChange={(e) => s.speed(+e.target.value)}
    >
      {[0.5, 0.75, 0.9, 1, 1.1, 1.25].map((v) => (
        <option key={v} value={v}>
          {v === 1 ? "1.0" : v}×
        </option>
      ))}
    </select>
  );
  const loopTools = (
    <div className="tools">
      <button onClick={() => s.patch({ a: Math.min(t, p.b - 0.05) }, true)}>
        A · {time(p.a)}
      </button>
      <Icon
        icon={Repeat2}
        active={p.loop}
        label="Loop A–B"
        action={toggleLoop}
      />
      <button onClick={() => s.patch({ b: Math.max(t, p.a + 0.05) }, true)}>
        B · {time(p.b)}
      </button>
      {speed}
      <button onClick={() => s.show("Practice settings")}>
        <Settings2 />
        Practice settings
      </button>
    </div>
  );
  return (
    <MotionConfig reducedMotion="user">
      <div
        className={
          "app " +
          (side || practice ? "hideSide " : "") +
          (practice ? "practice " : "") +
          (library ? "drawer" : "")
        }
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (!s.modal && e.dataTransfer.files[0])
            s.import(e.dataTransfer.files[0]);
        }}
      >
        {/* iOS Files can grey out MP3s when an audio wildcard is mixed with ZIP extensions.
            Leave this picker unrestricted and validate bytes locally in Studio.import. */}
        <input
          hidden
          type="file"
          ref={picker}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) s.import(f, quick.current);
            e.target.value = "";
          }}
        />
        {library && (
          <button
            aria-label="Close library"
            className="veil"
            onClick={() => setLibrary(false)}
          />
        )}
        <aside>
          <div className="brand">
            <AudioLines />
            fretlab<span>.</span>
            <div className="grow" />
            <Icon
              icon={PanelLeft}
              label="Collapse library"
              action={() => {
                setSide(true);
                setLibrary(false);
              }}
            />
          </div>
          <button
            className="primary import"
            onClick={() => s.show("Import audio")}
          >
            <Plus />
            Import audio
          </button>
          <div className="search">
            <Search />
            <input
              placeholder="Search library"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </div>
          <div className="row caption">
            Library <span>{projects.length}</span>
            <div className="grow" />
            <Icon
              label="Sort library"
              icon={ArrowUpDown}
              active={sort}
              action={() => setSort(!sort)}
              size={15}
            />
          </div>
          <div className="library">
            {projects.map((item) => (
              <button
                key={item.id}
                className={item.id === p.id ? "chosen" : ""}
                onClick={() => {
                  setLibrary(false);
                  s.open(item);
                }}
              >
                <Cover id={item.sample ?? parseInt(item.hash[0], 16)} />
                <div>
                  <b>{item.title}</b>
                  <small>
                    {time(item.duration)} · {item.bpm || "—"} BPM
                  </small>
                </div>
                {item.id === p.id && <ChartNoAxesColumn />}
              </button>
            ))}
            {!projects.length && <small>No matching songs</small>}
          </div>
          <div className="bottom">
            {p.engine.includes("Demucs") && <small>{p.engine}</small>}
            <button onClick={() => s.show("Settings")}>
              <Settings2 />
              Settings
              <ChevronRight className="ml-auto" />
            </button>
            <button onClick={() => s.show("Settings")}>
              <HardDrive />
              <Storage />
            </button>
          </div>
        </aside>
        <main>
          <header>
            <Icon
              icon={PanelLeft}
              label="Show library"
              action={() => {
                setSide(false);
                setLibrary(innerWidth < 1050);
              }}
            />
            {songCover}
            <div className="title">
              <div className="row">
                <h1>{p.title}</h1>
                <Icon
                  icon={Ellipsis}
                  label="Song details"
                  action={() => s.show("Song details")}
                />
              </div>
              <button onClick={() => s.show("Song details")}>
                <Clock3 />
                {time(p.duration)}
                <i />
                <Timer />
                {p.bpm || "—"} BPM
                <i />
                <Music2 />
                {p.key}
                {p.sample != null && <em>Demo</em>}
              </button>
            </div>
            <div className="actions">
              <button
                className="outline"
                onClick={() => s.show("Export")}
                aria-label="Export"
              >
                <Download />
                <span>Export</span>
              </button>
              <button
                className="primary"
                onClick={() => {
                  setPractice(!practice);
                  setLibrary(false);
                }}
              >
                {practice ? <X /> : <GraduationCap />}
                <span>{practice ? "Exit practice" : "Practice"}</span>
              </button>
            </div>
          </header>
          {practice ? (
            <div className="practiceBody">
              {pane}
              {loopTools}
              {timeline}
              {notation}
            </div>
          ) : (
            <>
              <div className="toolbar">
                <div className="tabs">
                  {tabs.map((v, i) => {
                    const I = [SlidersHorizontal, Grid2X2, Guitar][i];
                    return (
                      <button
                        key={v}
                        className={view === i ? "active" : ""}
                        onClick={() => setView(i)}
                      >
                        <I />
                        {v}
                        {view === i && <motion.div layoutId="line" />}
                      </button>
                    );
                  })}
                </div>
                <div className="row ml-auto">
                  {view === 0 && stems && (
                    <>
                      <select
                        aria-label="Mix preset"
                        value={
                          p.original
                            ? "Original"
                            : p.mix[1].solo
                              ? "Guitar only"
                              : p.mix[1].mute
                                ? "Guitar minus"
                                : "Full mix"
                        }
                        onChange={(e) => preset(e.target.value)}
                      >
                        {[
                          "Full mix",
                          "Original",
                          ...(s.bank[1] ? ["Guitar only", "Guitar minus"] : []),
                        ].map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                      <Icon
                        icon={RotateCcw}
                        label="Reset mix"
                        action={() => preset("Full mix")}
                      />
                    </>
                  )}
                  <button
                    className="process"
                    aria-label="Process audio"
                    onClick={() => s.show("Process audio")}
                  >
                    <AudioLines />
                    <span>Process</span>
                  </button>
                </div>
              </div>
              {view === 0 ? (
                <motion.section
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                >
                  <div className="mixer">
                    <div className="track ruler">
                      <div className="ctrl">
                        <Icon
                          icon={ZoomOut}
                          label="Zoom out"
                          action={() => setZoom(Math.max(1, zoom / 2))}
                          disabled={zoom === 1}
                        />
                        <span>{zoom}×</span>
                        <Icon
                          icon={ZoomIn}
                          label="Zoom in"
                          action={() => setZoom(Math.min(16, zoom * 2))}
                          disabled={zoom === 16}
                        />
                        {zoom > 1 && (
                          <Slider
                            label="Pan"
                            max={1 - 1 / zoom}
                            value={left}
                            set={(v) => {
                              setPan(v);
                              s.patch({ follow: false });
                            }}
                          />
                        )}
                      </div>
                      <div className="ticks">
                        {Array.from({ length: 8 }, (_, i) => (
                          <small key={i}>
                            {time((left + i / 8 / zoom) * p.duration)}
                          </small>
                        ))}
                      </div>
                    </div>
                    {tracks.map((i) => {
                      const I = icons[i],
                        m = p.mix[i];
                      return (
                        <div
                          key={i}
                          className="track"
                          style={{ "--color": colors[i] } as CSSProperties}
                        >
                          <div className="ctrl">
                            <I />
                            <div className="grow">
                              <div className="row">
                                <button
                                  className="trackName"
                                  aria-label={names[i] + " settings"}
                                  onClick={() => {
                                    s.trackIndex = i;
                                    s.show("Track settings");
                                  }}
                                >
                                  {names[i]}
                                </button>
                                <button
                                  aria-label={"Mute " + names[i]}
                                  aria-pressed={m.mute}
                                  onClick={() => mix(i, { mute: !m.mute })}
                                >
                                  M
                                </button>
                                {i !== 6 && (
                                  <button
                                    aria-label={"Solo " + names[i]}
                                    aria-pressed={m.solo}
                                    onClick={() => mix(i, { solo: !m.solo })}
                                  >
                                    S
                                  </button>
                                )}
                              </div>
                              <Slider
                                label={names[i] + " volume"}
                                value={m.vol}
                                color={colors[i]}
                                set={(vol) => mix(i, { vol })}
                              />
                            </div>
                          </div>
                          <div
                            className="lane"
                            style={{ opacity: gain(p, i) ? 1 : 0.25 }}
                          >
                            <Wave
                              levels={s.waves[i]}
                              color={colors[i]}
                              left={left}
                              zoom={zoom}
                            />
                          </div>
                        </div>
                      );
                    })}
                    <div
                      className="scrub"
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId);
                        s.seek(
                          (left +
                            e.nativeEvent.offsetX /
                              e.currentTarget.clientWidth /
                              zoom) *
                            p.duration,
                        );
                      }}
                      onPointerMove={(e) => {
                        if (
                          e.buttons &&
                          e.currentTarget.hasPointerCapture(e.pointerId)
                        )
                          s.seek(
                            (left +
                              e.nativeEvent.offsetX /
                                e.currentTarget.clientWidth /
                                zoom) *
                              p.duration,
                          );
                      }}
                    >
                      <div
                        style={{ left: (ratio - left) * zoom * 100 + "%" }}
                      />
                    </div>
                  </div>
                  {timeline}
                  {!stems && (
                    <button
                      className="outline"
                      onClick={() => s.show("Process audio")}
                    >
                      Separate instruments
                    </button>
                  )}
                </motion.section>
              ) : view === 1 ? (
                <>
                  {timeline}
                  <button
                    className="outline"
                    onClick={() => inspector(!inspect)}
                  >
                    Chord inspector <ChevronDown />
                  </button>
                  {inspect && pane}
                  {loopTools}
                </>
              ) : (
                <>
                  {notation}
                  {loopTools}
                </>
              )}
            </>
          )}
        </main>
        <footer>
          <div className="summary">
            {songCover}
            <div>
              <b>{p.title}</b>
              <small>
                {p.original ? "Original audio" : tracks.length + " tracks"} ·{" "}
                {p.key}
              </small>
            </div>
          </div>
          <div className="transport">
            <div className="buttons">
              <Icon
                icon={Repeat2}
                label="Loop"
                active={p.loop}
                action={toggleLoop}
              />
              <Icon
                icon={SkipBack}
                label="Back 5 seconds"
                action={() => s.seek(t - 5)}
              />
              <button
                className="play"
                aria-label={playing ? "Pause" : "Play"}
                onClick={s.toggle}
              >
                {playing ? <Pause /> : <Play />}
              </button>
              <Icon
                icon={SkipForward}
                label="Forward 5 seconds"
                action={() => s.seek(t + 5)}
              />
              <Icon
                icon={Timer}
                label="Metronome"
                active={p.click}
                action={() =>
                  p.bpm
                    ? s.patch({ click: !p.click }, true)
                    : s.show("Song details")
                }
              />
            </div>
            <div className="row">
              <small>{time(t)}</small>
              <Slider label="Seek" max={p.duration} value={t} set={s.seek} />
              <small>{time(p.duration)}</small>
            </div>
          </div>
          <div className="master">
            {speed}
            <Icon
              label="Master mute"
              action={() => s.patch({ master: p.master ? 0 : 0.8 })}
              icon={p.master ? Volume2 : VolumeX}
            />
            <Slider
              label="Master volume"
              value={p.master}
              set={(master) => s.patch({ master })}
            />
          </div>
        </footer>
        <nav>
          {["Library", "Studio", "Practice", "Settings"].map((n, i) => {
            const I = [Library, SlidersHorizontal, GraduationCap, Settings2][i];
            return (
              <button
                className={
                  (library ? 0 : practice ? 2 : 1) === i ? "active" : ""
                }
                key={n}
                onClick={() => {
                  if (i === 3) return s.show("Settings");
                  setLibrary(!i);
                  setPractice(i === 2);
                }}
              >
                <I />
                {n}
              </button>
            );
          })}
        </nav>
        <Dialogs s={s} pick={pick} index={editIndex} t={t} />
      </div>
    </MotionConfig>
  );
}
function Storage() {
  const [used, setUsed] = useState("Local storage");
  useEffect(() => {
    navigator.storage
      ?.estimate?.()
      .then((v) => setUsed(((v.usage || 0) / 1e6).toFixed(1) + " MB on device"))
      .catch(() => {});
  }, [s.projects.length, s.stage]);
  return used;
}
createRoot(document.getElementById("root")!).render(<App />);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker
    .register(import.meta.env.BASE_URL + "sw.js")
    .then((reg) => {
      function check() {
        if (reg.waiting && navigator.serviceWorker.controller) {
          s.info =
            "Update ready. Close all FretLab windows after saving, then reopen.";
          s.notify();
        }
      }
      check();
      reg.addEventListener("updatefound", () =>
        reg.installing?.addEventListener("statechange", check),
      );
    })
    .catch(s.fail);
