# FretLab Studio — Personal Web Edition

Version 3.0 | Supersedes all earlier specifications | Target: GitHub Pages, iPhone, iPad and desktop browsers | Personal, non-commercial use

## 1. Product objective and hard constraints

Build a polished personal music deconstruction and guitar-practice PWA that can be opened from a GitHub Pages URL anywhere, even when the owner's PC is switched off. Import authorized music from the current device, estimate chords, separate instrument stems when hardware permits, transcribe guitar notes, practice and export. Retain the premium studio UI of v2 while replacing its Windows-only backend with browser-native processing.

- Zero paid runtime services: no paid APIs, subscriptions, hosting, remote inference, cloud GPU, database server or always-on PC. Existing hardware, electricity, internet and optional development tools are outside this target. GitHub free hosting is subject to usage limits and policy changes.
- GitHub Pages is static HTTPS hosting, not a compute service. All user audio, inference, exports and project data stay on the current device; never transmit audio or project content. Fetch only static app/model assets from documented sources. No analytics, tracking, ads, external fonts, AI API, credentials, remote media scraping or DRM bypass.
- Personal use is not private hosting: GitHub Free Pages normally needs a public repository and the site is public. No fake authentication, hardcoded password or secrets in JS. Do not commit music, generated projects, private paths or API keys. If owner later needs actual access control, reassess hosting separately. No publishing or enabling Pages until explicit owner approval; prepare deployable workflow and artifacts only.
- First use needs internet for app/model downloads; offline is conditional on successful caching and browser retention. No claim of permanent storage, automatic sync, guaranteed mobile inference or background execution. Never require PC for mobile playback, chord estimation or any feature marked supported on mobile.
- Preserve source files. Work only with authorized files and original/synthetic test fixtures. Do not invent chords, stems, progress, notes, timings or capabilities. Missing features must be visibly unavailable, with actionable alternatives.

## 2. Browser-first stack and repository

- React, TypeScript, Vite, Tailwind CSS, accessible components, Motion (optional), system/bundled licensed fonts. npm lockfile, pinned tested versions, no CDN JS at runtime. Static SPA with hash routing or equivalent subpath-safe navigation.
- ONNX Runtime Web (`onnxruntime-web`), verified Demucs ONNX export and matching DSP pre/post processing. Prefer `htdemucs_6s` where tested. No Python, FastAPI, SQLite server, CUDA server, Redis or Docker in deployed runtime. Python allowed only as optional offline developer tooling for model conversion/validation, never needed by phone.
- Basic Pitch TypeScript (`@spotify/basic-pitch`, verify package/export and supported browser backend); JS/TS harmonic DSP and chord estimation; optional validated WASM FFT/resampler. Web Audio API + AudioWorklet where supported. Optional small local encoders; ffmpeg.wasm single thread only if benchmarked and necessary, never default heavy mobile dependency.
- IndexedDB for metadata/preferences and project revisions; OPFS for large binary data where supported, IndexedDB Blob fallback. Cache Storage for immutable app/model assets, with explicit management. Service worker and web manifest, icons incl. maskable and Apple touch icon. Native file picker, drag/drop desktop, share/download with feature detection on iOS.
- Web Workers for processing and transferable typed arrays. One processing job per app instance; coordinate tabs if supported or warn on another active job. Avoid blocking rendering/audio. Do not assume WebGPU in workers or SharedArrayBuffer. Use a main-thread GPU orchestration fallback only when tested and responsive.

Suggested structure:
```
fretlab/
  src/app/                 # routes, layout, stores
  src/features/library/
  src/features/studio/
  src/features/chords/
  src/features/tab/
  src/features/practice/
  src/features/settings/
  src/audio/               # decode, resample, mixer, waveform, export, stretch
  src/ml/                  # capability probe, model manifest, demucs, basic-pitch
  src/dsp/                 # harmonic analysis, tempo, key, chord templates
  src/workers/             # processing and cancellation protocol
  src/storage/             # idb/opfs, job checkpoints, backup
  src/pwa/                 # SW registration/update, offline status
  public/icons/
  public/models/           # manifests, only redistributable assets/chunks
  scripts/                 # model verification, build, dev diagnostics
  tests/fixtures/          # tiny authorized or synthetic fixtures only
  tests/unit/
  tests/e2e/
  .github/workflows/pages.yml
  vite.config.ts
  project.md
  README.md
  THIRD_PARTY_NOTICES.md
  package-lock.json
```

## 3. Compatibility-first AI engine (mandatory technical spike)

Target actual Safari on iPhone and iPad (including iPad Pro M1), installed Home Screen PWA, and Chrome/Edge on Windows (Ryzen 3 2200G, GTX 1650, 24 GB RAM). Do not assume device/browser memory, drivers or OS based on marketing names. Desktop browser and mobile share the same application. Use capability detection instead of hardcoding device labels.

Before implementing elaborate UI, validate static build under a GitHub Pages-like subpath, offline app shell, audio decode, browser-worker messaging, OPFS fallback, and real 6-stem inference on a short authorized fixture. Test pinned runtime/model pair with correct model input/output shapes, sample rate, channel order, tensor types, graph ops, source mapping, overlap and normalization. Reference existing browser Demucs implementations; audit their code and licenses. Confirm guitar is actually an isolated output, not `other` renamed. Compare against an independently validated reference implementation on desktop when feasible. Record test device, browser version, runtime/backend, model hash, wall time, audio length, peak memory where observable, failure and output checks. Never estimate mobile performance from a desktop benchmark.

ONNX Runtime Web's published compatibility table lists WASM on iOS Safari but does not list WebGPU as supported there; newer browser WebGPU support does not guarantee this specific runtime/model works. Probe `navigator.gpu` and adapter/device creation, then execute a short real model inference before reporting WebGPU usable. Feature detection alone is insufficient. Auto: verified WebGPU -> tested WASM -> unsupported/alternative. Explicit backend settings expose actual backend and failures. GitHub Pages does not normally supply custom COOP/COEP headers: default to single-threaded WASM (`ort.env.wasm.numThreads = 1` when not cross-origin isolated) and do not depend on SharedArrayBuffer or service-worker header hacks. Bundle matching runtime WASM files; avoid worker proxy options incompatible with selected backend. Handle GPU device loss, unsupported operators, memory allocation errors and worker termination gracefully.

Profiles:
- **Quick Chords**: full-mix lightweight DSP, no separation model needed. Default mobile entry point. BPM, key, basic chords and editing; tested on Safari.
- **Mobile Lite**: opt-in short selection (initial suggested 15–30 seconds), conservative decode limit, low memory chunked processing, no parallel inference. Use 6-stem if it passes the actual capability/fixture check; 4-stem only as a clearly labeled alternative (vocals/drums/bass/other, NO distinct guitar/piano). No fake guitar-only fallback. Expand duration only based on measurements. Warn about time, heat, battery and keeping the app foreground. Allow cancel and safe retry.
- **Full Studio**: six stems (vocals, guitar, bass, drums, piano, other) on verified devices. Default proposed maximum 5 minutes / 50 MiB encoded file for initial testing, adjustable within proven memory limits. Desktop can opt into more after benchmarking. Model-native segment sizes and overlap, not arbitrary incompatible sizes. Use one inference session at a time. Downmix only if the selected model actually supports it; never silently degrade stereo. Persist completed chunks only with correct overlap reconstruction state and integrity checks; otherwise restart stage honestly.
- **Practice Only**: no inference needed. Open prior projects or import portable project bundles, mix, loop, display chords/tab, edit and export. Must work on mobile without PC or large model downloads. All devices also support original-only practice with manual chord timeline.

Benchmark a synthetic 15–30s clip, then a user-authorized representative 3-minute song per supported device/profile before marking full-song support verified. Browser memory caps vary; no guaranteed maximum/latency. Catch quota errors and memory errors where possible; if OS kills the tab, recover from last committed checkpoint on next launch. Never promise continued work while screen locks or Safari backgrounds. Preserve responsiveness, progress by completed chunks/stages, elapsed time, and actual selected backend. Only show ETA from measured data.

## 4. Model acquisition and distribution

- Use a versioned manifest: identifier, model origin/upstream, immutable revision, license for code AND weights, SHA-256, expected byte size, tensor metadata, asset paths, preprocessing version, compatible runtime and tested backends. Validate redistribution rights and provenance before including any model. No unreviewed weights, executable remote code or unofficial download scripts. Provide user-supplied verified model import if redistribution is unclear.
- Example browser Demucs documentation lists `htdemucs_6s_fp16weights.onnx` around 136 MB; compressed weight storage is not proof of fp16 compute or low RAM. It exceeds GitHub's ordinary 100 MiB per-file Git push limit. Do not blindly commit it or use Git LFS on Pages. Prefer licensed, pinned static model chunks under the file limit or CI assembly from pinned verified source into the Pages artifact, only if site/artifact limits and redistribution permit. Account for the published site size (1 GB limit) and soft bandwidth limit; avoid unnecessary duplicate versions. Verify exact limits in current GitHub docs during implementation.
- Alternative: explicit first-use download from a trusted pinned public model host with tested CORS, no token or user audio, hash verification and local caching. If download fails, offer local model import. Do not embed a paid dependency or assume remote availability. No invisible model download on app launch; show size, version, license, free storage and consent. Cache on successful verification; avoid duplicate full-sized in-memory copies during load, assemble only as needed. Pin ORT and matching WASM asset versions. Support deleting/reinstalling models independent of project data.
- Quick Chords and library/practice features must remain usable without downloading the large separation model. Lazy load engines and keep assets modular. Optional Basic Pitch model downloaded separately when requested. Show Offline Ready only when app and necessary selected model assets are verified available locally; do not cache unbounded data. Never send user audio as part of a model request.

## 5. Music library and audio pipeline

### Import and persistence
- Files picker on iOS/iPadOS (including Files/iCloud Drive files selected by user), desktop drag/drop. Use Web Audio decoding for WAV, MP3, M4A/AAC, FLAC, OGG where actual browser supports format/codec. Provide actionable rejection for DRM, unsupported or corrupt files. No Spotify/Apple Music URL imports or streaming-service ripping. Validate file size, decoded duration and memory footprint; encoded size alone is insufficient. On mobile, warn that native decode may decode entire file before slicing; avoid claiming streaming decode unless implemented. Limit input or offer a tested chunked decoder.
- Store source copy with project UUID, hash, title, duration, sample rate/channel metadata, analysis status, creation/modification dates. Cache results by source hash + engine/model revision + settings. Support project search, sorting, reopen, rename, deletion, storage status, and import/export. Maintain source separately from processed audio.
- Normalize/resample only as required by validated model; preserve exact mapping to source timeline. Worker handles segmentation, model inference, overlap-add and trimming, stores real stems with identical start, frame count and sample rate. Use lossless WAV or chunked PCM; release intermediate buffers promptly. Guitar/piano stem bleed is expected and must be disclosed. Do not claim lead/rhythm isolation or exact artist performance. Compare reconstruction sum vs input and report clipping/offset rather than silently normalize independently.
- Precompute actual multiresolution waveform peak data per track in worker. Render using Canvas/SVG only visible bins, with shared ruler, playhead, zoom and pan. No decorative waveforms in real sessions.

### Synchronized mixer and practice
- Single master transport clock with Web Audio AudioContext and aligned tracks. Start buffers from common future audio time, recreate source nodes for seek/resume, maintain original-time cursor. Individual GainNodes, mute, solo, master gain, reset, original/stems A/B, guitar-only/guitar-minus presets. Avoid independent HTMLAudio timers as sync clock. Resume context after user gesture; handle interruptions, headphone route changes and suspended context. Do not promise background playback; test actual Safari/PWA behavior. Bounded decode/buffer strategy; avoid holding all full-length float copies on low-memory devices. If memory limit reached, offer selected tracks/short range or pre-render backing mix.
- Pitch-preserving speed 0.5–1.25x only with tested multichannel time-stretch (AudioWorklet/WASM or offline render/cache). Apply identical time mapping across stems; maintain chord/loop original-time alignment. Ordinary playbackRate changes pitch and must be labeled, not marketed as pitch-preserving. If unavailable, provide original speed plus A-B loop. Count-in/metronome based on actual BPM and user-correctable beat grid, not assumed exact beat. Auto scroll, click chord/tab to seek, current and next chord, repeat, keyboard shortcuts. Save mix and practice settings.
- Export isolated WAV and guitar-minus WAV, selected stems, chord CSV/JSON, tab text/JSON, MIDI and portable project ZIP. Optional MP3/FLAC only if tested and resource-bounded. Build exports incrementally when possible; avoid large all-in-memory ZIP on iOS. Native Share where file share supported, download fallback with visible Save to Files instructions. Ensure object URL cleanup after use, not before browser finishes saving. Preserve headroom and disclose clipping; never overwrite original.

## 6. Chord intelligence and guitar tablature

- Quick Chords: mono analysis copy from authorized song, harmonic spectral/chroma features (FFT or CQT-like validated DSP), bass evidence, tempo/key estimation, beat-aligned or time-window chord template matching, temporal smoothing, silence/N.C. Initial major/minor plus N.C.; add 7ths, sus, slash chords only with tests and appropriate bass evidence. No LLM dependency. Compare full mix and isolated guitar separately if available. Distinguish song harmony from played voicing; guitar isolation optional for chord estimation.
- Store chord segments `{startSec,endSec,label,evidence,alternatives,source,revision}`. Evidence is heuristic, not calibrated confidence probability. Low evidence visible; allow unknown rather than forcing label. Editable timeline: click to seek, split/merge, resize, relabel, alternative, undo/redo, save revisions. Rerun analysis without overwriting manual corrections. Correct tempo/key and manual section markers. Test on known generated chord sequence with noise/silence and inversions; no accuracy promise without measured evaluation.
- Chord diagrams: validated voicing library, EADGBE standard tuning, open/mute, fret and finger indicators, alternate voicings. Capo transforms displayed chord shapes while preserving concert harmony; transpose display independent of audio. Easy Chord is labeled simplified arrangement. Do not claim inferred capo/tuning/fingering is exact. Save user settings.
- Basic Pitch TS: validate actual browser model loading, required mono sample rate, resampling, backend and inference output against authorized clip. Prefer isolated guitar or user-provided clean guitar track; if unavailable, allow explicitly labeled mixed-audio transcription with bleed warning. Output timestamped note events, evidence, optional bends and MIDI; allow note edits. Use local model assets and no API. Defer on memory-limited device; imported MIDI/tab should still work.
- Suggested guitar tab: feasible string/fret candidates given tuning/capo and fret limit; pitch=open MIDI+capo+relative fret. Dynamic programming for continuity, hand span and unique string per overlapping note. Mark impossible/uncertain notes rather than inventing exact original fingering. Six-line readable tab, click seek, edit, export. Optional lead/rhythm and technique inference experimental only. Deterministic local theory hints rather than chat assistant.

## 7. PWA, cross-device use and project portability

- Installable manifest with subpath-relative start_url, scope and icons. HTTPS Pages. Service worker scoped to repository path; versioned app shell, static asset caching, safe update prompts, no caching user files in HTTP cache. Preserve project storage across releases; migrate schemas atomically and keep previous data if migration fails. Never force reload during processing/playback. Offline first-run impossible: show clear preflight and offline readiness state. App usable offline only when necessary files retained. iOS Home Screen storage may differ from normal Safari; test both and do not assume shared state.
- IndexedDB metadata and OPFS audio are device/browser/origin specific, not automatic cloud sync. Storage API estimate/persist requests where available; report actual success or best effort, never promise permanence. Quota exhaustion, eviction, private browsing, clearing website data and separate installed-app storage are explicit risks. On missing audio, show relink/import instead of broken silent tracks. Cache cleanup must never erase original projects without confirmation.
- Portable `.fretlab.zip` project bundle: versioned `manifest.json`, source WAV/original, optional selected stems, chord/note JSON, waveform cache optional, practice settings and checksums. Provide lightweight analysis-only bundle (requires matching source re-import) and full bundle (works without separation). Import from Files / AirDrop / user's own iCloud Drive or other manually chosen storage; no automatic remote sync or iCloud API. User explicitly chooses destination. Verify schema, source hash, checksums, sizes, file counts, safe paths, decompression caps; no executable content, path traversal, zip bombs or HTML execution. Resolve ID collisions without overwriting. Export and reimport between desktop and iPad/iPhone must preserve timing, chords, edits, mix and selected stems. Test large bundle limits, warn and offer split/selected exports if unsupported. 
- Keep large model download/caches per device; transfer processed bundle to mobile to avoid rerunning heavy inference. Owner's PC can remain off after transfer. No required bridge/server. Optional future desktop accelerator may produce compatible bundles but is not part of MVP or runtime dependency.

## 8. UI and responsive design

Preserve FretLab brand: `fretlab.` premium DAW-inspired minimal studio, not generic admin dashboard. Dark graphite + mint, stem color identity, deliberate smooth motion and strong visual hierarchy. CSS tokens: background #101217, panel #191C23, elevated #232730, border #30343B, text #F0F2F5, muted #9CA3AF, accent #A8E5BD. Vocals #B7A0E8, guitar #A8E5BD, bass #88A9DB, drums #E5B879, piano #E0A0B5, other #939AA7. Light mode optional. Color never sole state indicator. Respect reduced motion, focus, contrast, labels and keyboard access.

- Desktop: library sidebar, multitrack waveform center, chord timeline below, collapsible chord/tab inspector, fixed transport. Use smooth panel transitions, visible current/next chord, model/device/status indicator. Library search, recent projects, storage usage and import CTA. Avoid fake charts/metrics or unnecessary decorative cards.
- iPad: landscape split studio, portrait collapsible inspector and library drawer. Touch gestures and zoom without stealing page scroll. Responsive layouts for split view and rotation. iPhone: single column with bottom navigation Library / Studio / Practice / Settings, segment Mixer / Chords / Tab, sticky mini-player above safe-area, full screen Practice Mode, large chord diagram, next chord, A-B loop, speed, accessible bottom sheet for track settings. Support small screens, 44px touch targets, safe area insets, dynamic viewport units, file-picker button instead of drag-only interaction. Don't hide crucial export, cancel or fallback behind hover.
- Model manager shows download progress/size/verified status, offline readiness, actual backend, profile and storage. Processing page shows completed stages and chunks, elapsed, cancel/retry, meaningful error, warning to keep app open. No indefinite spinner or fake percentages. Graceful no-model/no-file/no-stem states. On failed six-stem run keep source and chord analysis usable.

## 9. Data model, workers and reliability

Versioned types: Project (id, source hash, metadata, revision, asset references); ModelManifest; StemAsset (name, sampleRate, channels, frames, hash, location); AnalysisRevision (chords, notes, tempo, key, provenance); Job (id, profile, engine, status, stage, progress, checkpoint, error); PracticeSettings; BundleManifest. Use stable IDs, schema migration, transactional metadata writes, temporary files followed by committed manifest, cleanup orphaned partials. Do not persist user content in source tree, console logs or deploy artifacts.

Worker message protocol: start/cancel, model status, stage, chunk progress, result asset refs, typed errors, heartbeat. Terminate stuck workers; cancel cooperative between chunks and abandon partial write safely. Maintain one job queue with reload recovery; `running` at reload becomes `interrupted` and resumes only if compatible verified checkpoint exists. If not, restart stage. Browser backgrounding/OS tab kill may stop execution without notice. No promise of background processing. Resource cleanup: dispose ONNX sessions/tensors, TFJS tensors, AudioNodes, object URLs, typed buffers, and workers; test memory growth on repeated processing.

## 10. GitHub Pages build and deployment

- Set Vite `base` for project subpath (e.g. `/fretlab/`) using explicit build config; use `import.meta.env.BASE_URL` for worker, model, WASM and manifest assets. No absolute `/assets/...` mistakes. HashRouter or static route fallback; verify hard-refresh and deep links. For PWA use relative manifest icons/start_url/scope under base, scoped SW. Test local production build served under `/fretlab/` without custom isolation headers or dev proxy. No localhost URLs or Python server in build.
- GitHub Actions workflow: checkout -> pinned Node -> `npm ci` -> typecheck/lint/unit -> build -> check artifact contains no user data/secrets and size within limits -> upload Pages artifact -> deploy with minimal permissions (`contents: read`, deploy job `pages: write`, `id-token: write`). Prefer official actions pinned to trusted versions/commits; configure concurrency and environment. Initially use manual workflow_dispatch and do not enable/run deployment without owner consent. CI test/build can be separate. README explains creating a public repo on Free, selecting Pages GitHub Actions source and deployment steps. No custom paid domain. Actual URL depends on owner and repository slug; do not invent it.
- GitHub Free Pages public source/site is acceptable for personal-use code only when owner approves publication; source code, models and public test fixtures visible. User audio and browser state never included. Real access control is not provided. No commercial SaaS use or public service billing. Avoid quota abuse; respect published site and bandwidth limits. Build artifact contains only static app and reviewed redistributable dependencies/assets. Add ignore rules for model caches where appropriate, recordings, exports, private fixtures, env files and local data. Audit network requests with browser DevTools and tests: only app and approved static model fetches, no audio transfer. Avoid external unpinned JS and dangerous HTML injection. No credentials or secrets stored client-side.

## 11. Implementation order and acceptance

Phase 0: inspect existing repo and preserve unrelated files, validate toolchain and licenses, prototype real browser six-stem on short clip, test no-isolation subpath build, verify mobile capability where hardware available. Document blockers; no fake success. If six-stem not compatible on Safari, ship mobile Quick Chords + Practice + bundle import while keeping mobile separation experimental, not disabled silently. Continue improving full six-stem where feasible. Do not introduce remote compute to hide failure.

Phase 1: library, device storage, file decoder, Quick Chords, editable timeline, chord diagrams, original playback and baseline responsive UI. Model manager and diagnostics. Phase 2: real six-stem engine and synchronized mixer, progress/cancel/retry, waveform, backing export, mobile safe profiles. Phase 3: Basic Pitch TS, note edits, tab solver and practice features; pitch-preserving speed only when validated. Phase 4: bundle portability, PWA caching, offline mode, mobile performance and accessibility. Phase 5: Pages static deploy workflow, README, tests, license and security audit; deployment only on explicit approval.

Acceptance checklist (record pass/fail/not tested per device):
- `npm ci`, typecheck, tests and production build succeed; static subpath navigation, workers, WASM, manifests and model loading work without server runtime/custom headers.
- Real six-stem fixture: correct six labels, equal sample rate/frame count/timeline, nonempty real output, guitar not aliased from other; compare output/reference and quantify reconstruction and cross-talk on known synthetic mixtures where meaningful. 4-stem mode distinct and labeled. No mocked inference in production paths.
- Quick Chords works without separation download; known chord sequence with silence, evidence and editing; manual edits survive rerun and reload. Tab feasibility and capo transposition tests, timing and MIDI export.
- Mixer seek/play/pause/loop/solo/mute and original comparison remain aligned; test at start/middle/end, repeated seek and long playback. Stretch output preserves pitch and timing if shipped, otherwise explicit unavailable state.
- iPhone and iPad actual Safari + Home Screen PWA tests for import, playback gesture, touch UI, file export/import, orientation, quota handling and background/foreground interruptions. Desktop Playwright Chromium/WebKit tests useful but emulation is not real iOS verification; record untested physical devices honestly. Test one full 3-minute song on each claimed supported inference profile. Do not label mobile full-stem stable until demonstrated.
- Portable bundle roundtrip desktop -> iOS -> desktop; full bundle practice without source PC or model download; light bundle verifies source match. Reject malicious/malformed archives. No automatic sync claims.
- Offline after app/model caching; network-disabled reload and use, cache miss and update UX, migration and storage eviction recovery, no external audio requests. Public artifact audit and actual Pages smoke test only after owner-approved deployment.
- Responsive at 375px, tablet portrait/landscape, desktop; keyboard, touch, reduced motion, readable labels. Error/cancel/retry/storage full, interrupted job, unsupported WebGPU and single-thread WASM fallback. No mock success, no paid service.

Deliver source, locked dependencies, local dev/build commands (`npm install`/`npm ci`, `npm run dev`, `npm run build`, `npm run preview`), deployment workflow and instructions, model asset manifest and verification script, tests, compatibility matrix and measured benchmarks, limitations and privacy notes. Clearly separate implemented/tested from planned. Do not publish or deploy until explicitly approved. If prior v2 implementation exists, migrate incrementally, preserve user data, do not delete prior work without approval.

## 12. Technical references (verify current versions and licenses before adopting)

- GitHub Pages creation/Free and static hosting: https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site
- GitHub Pages limits: https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits
- GitHub large files: https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github
- ONNX Runtime Web and browser support: https://onnxruntime.ai/docs/get-started/with-javascript/web.html
- Demucs ONNX browser integration/model examples: https://stemsplit.github.io/demucs-onnx/browser/ ; https://github.com/StemSplit/demucs-onnx (third-party reference; verify license, exact model behavior and provenance)
- Browser separation reference: https://github.com/HRSadeghi/demucs-onnx (evaluate, not a guaranteed dependency)
- Basic Pitch TS: https://github.com/spotify/basic-pitch-ts
- WebKit storage persistence: https://webkit.org/blog/14403/updates-to-storage-policy/
- OPFS: https://webkit.org/blog/12257/the-file-system-access-api-with-origin-private-file-system/
- Storage quota and eviction: https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
- Pages header constraint discussion: https://github.com/orgs/community/discussions/13309
