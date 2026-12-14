# FretLab Studio · Personal Web Edition

A static React, TypeScript and Web Audio studio for authorized, personal, non-commercial music. No account, backend, database service, API key or PC companion. The primary product specification is [project.md](project.md). See [VALIDATION.md](VALIDATION.md) for measured results and feature limits. This build has **not been published**.

## Run locally

Use Node 24 (tested with 24.22.3), npm and curl. From this folder run

```sh
npm ci
npm run models
npm run dev
```

Open the local Vite address with the **/fretlab/** suffix. The development server is for development only. The deployed site serves static files over HTTPS. Opening index.html from disk does not support the required browser features.

`npm install` also works. The optional `npm run models` is a **build-time** download of a pinned 136,428,532-byte source from Hugging Face. It verifies and converts the graph locally, then writes two static files into ignored public/weights. Run it once before a full build. With an existing upstream file, use `node scripts/models.mjs /path/to/htdemucs_6s_fp16weights.onnx`. With neither, the light build still includes all tools except the hosted separation weights. Settings accepts the verified **converted** private/web.onnx from a prepared build.

```sh
npm run typecheck
npm run lint
npm test
npm run build
npm run preview
```

Preview at **http://localhost:4173/fretlab/**. Only dist/ is needed on a static host. Production uses a service worker, development does not. Use different origins for development and production preview. The scripts copy Basic Pitch from the locked npm distribution. No inference or conversion runs in CI at playback time.

## Use the studio

- The initial demo and three other pieces are original procedurally composed instrument parts, including a synthesized vocal melody. Their audio buffers generate the peak displays. The chords, BPM and guitar events are the compositions' scores. These provide a playable mixer before any model installation.
- Use **Import audio**, select Quick Chords or Practice Only, then choose a file. Desktop drops default to Quick Chords. On iPhone, tap Library first. WAV, MP3, AAC/M4A, FLAC or Ogg depend on the browser decoder. No streaming-service import or DRM removal. Decode may allocate the full source before duration checks. Start with a short clip. Limits are 25 MiB on small/touch devices, 50 MiB elsewhere, 300 s, mono or stereo. Web Audio converts the working copy to 44.1 kHz. The source bytes are retained separately.
- If Files greys out a song on iPhone, press and hold that single track in Files and select Compress. In FretLab choose Library → Import audio → Import song ZIP. Select the new ZIP without opening it first. FretLab checks the file size and checksum and extracts the song locally. This works for one unencrypted audio track, with the same duration and size limits as a direct import.
- **Quick Chords** uses spectral peaks, chroma templates with low-frequency weighting, smoothing, onset autocorrelation and major/minor key profiles. Labels cover major/minor and N.C. The question mark means weak heuristic separation between candidates. Edit concert key, BPM or title through the title menu. Tap a chord to seek and use the pencil to relabel, resize, split, merge or undo/redo. Rerunning protects edited chord spans. Estimates can have half/double tempo and wrong key or boundaries.
- **Settings** shows model sizes, cache and storage information. Download only the models you want. Select auto, WASM or WebGPU. Auto attempts adapter and device creation in a worker and real fixture inference, then retries on single-thread WASM after a reported failure. WebGPU remains experimental. A browser killed by its OS cannot retry automatically. Explicit WASM is the measured choice. A model requires substantial working memory beyond its download size.
- **Process** offers Mobile Lite for the next 15 seconds from the cursor or Full Studio for the song. Both make a separate project with six stems. Full Studio also transcribes if Basic Pitch is installed. Full separation over 60 s is blocked on small/touch layouts. Both modes are experimental on phones and tablets. Stay foregrounded and keep the screen awake. Cancellation discards unfinished inference. The original project survives. A completed separation is saved before transcription. Expect instrument bleed, particularly piano and guitar. There is no four-stem substitution.
- **Mixer** supports mute, solo, per-track level, master level, zoom, pan, original comparison, guitar-only and guitar-minus. Tap an instrument name for larger controls. The shared AudioContext starts sources at a common future time. Space toggles playback and arrows seek five seconds when focus is outside controls. Zoom pan disables follow. Enable auto-scroll in Practice settings to restore it.
- **Tab** accepts a local MIDI or Basic Pitch estimation. The latter uses the guitar stem when present, otherwise the mix. Import or transcription replaces current notes. Export a backup first. Notes support edits and manual string constraints. The solver uses EADGBE, relative capo frets, a 22-fret limit and a bounded dynamic search across active strings. A question mark can mean a weak event or impossible position. This is suggested fingering. Capo affects diagram shapes and tab positions. Transposition changes displayed chords independently of audio and MIDI.
- **Practice** shows the current and next shape. Tap the shape to switch voicings. Set A and B at the cursor, then enable repeat. Check BPM and beat offset before using the click or count-in. Speed changes stop playback to render aligned WSOLA audio locally. Press Play again. Short windows can smear transients. Long projects may be restricted to 1×.
- **Export** provides isolated WAV, current mix, unity-gain guitar-minus, chord CSV/JSON, tab text/JSON, MIDI and project bundles. WAV exports use original speed, stereo or source channel count, 44.1 kHz and 16-bit quantization. Check the peak warning. For a clipped backing track use Guitar minus in the mixer, lower master gain and export Current mix.
- **Portable projects** travel manually via Downloads, Share, AirDrop or Files including iCloud Drive where supported. Choose Full bundle for the source and selected stems. Analysis only requires the byte-identical original. Import a .fretlab.zip through the same picker. A fresh project ID prevents overwrites. No automatic sync. Share support varies by browser and file type. Save to Files when the native share option is unavailable.

## Storage and privacy

Static requests target the app origin. No audio, filenames or analysis are sent to a service. Hosting providers can log ordinary requests for the public site and its static weights. No tracker, external JS, font service or remote inference endpoint is required. Do not host untrusted scripts on the same origin. Browser storage is origin-scoped and unencrypted. Projects are local to a device and browser profile.

The service worker caches the versioned shell, workers, runtime binaries, icons and notices. Explicit model installs use a separate SHA-256-addressed cache and verify contents before inference. To install on iOS or iPadOS, open the HTTPS site in Safari, choose Share → Add to Home Screen, open from the new icon online and install any desired models there. Check Settings and test reopening in airplane mode. A separate Home Screen storage partition is possible. First use needs connectivity. Close all windows to apply a waiting update. Storage estimates, persistence grants and cached status are best-effort. Quota, eviction, private mode or clearing browser data can lose projects. Keep backups outside the app.

Metadata lives in IndexedDB. Audio uses OPFS with IndexedDB Blob fallback. Identical source hashes reopen saved projects. Analysis results live in project revisions. Waveform levels are derived on reopen. A v1 ZIP stores a bounded JSON manifest with project state, concert chords, notes and string overrides, settings, engine and SHA-256 audio digests, optional source.audio and numbered WAV stems. Tab is regenerated deterministically from the note and capo data. Only uncompressed, flat, allowlisted entries with matching central and local headers are accepted. Export/import currently materializes archives in memory. Caps are 80 MB on mobile and 240 MB elsewhere. Mobile also limits decoded track-seconds to 570. Export fewer stems or an analysis bundle if necessary.

## GitHub Pages preparation

**Wait for explicit owner approval before publishing the source, enabling Pages or dispatching the workflow.** No deployment was requested or performed. The supplied workflow has no push trigger. It requires manual dispatch with the approval text PUBLISH.

1. After approval, use a public repository named **fretlab** for GitHub Free. A different repository name requires changing Vite base and the browser test paths. Keep .github at the repository root. Review the public source and model licenses. Exclude dist, private, public/weights, user files and secrets. Do not upload the release ZIP to the repository.
2. In Settings → Pages select GitHub Actions as the source. In Actions run Publish FretLab Studio manually. The build job checks the lockfile, types, formatting and tests, prepares models from the pinned source, builds the static artifact, checks file names, size, known private strings and model integrity, then uploads dist. Only the deployment job requests Pages write and OIDC token permissions.
3. Use the URL reported by the approved deployment. Check manifest scope, hard refresh, offline reload, actual Safari and installed PWA behavior and model installation. No server-side routing, shared memory, COOP/COEP, service worker header hacks, paid domain or Git LFS are needed.

The prepared build is about 172 MB before transport compression. The largest generated chunk is 64,000,000 bytes. GitHub documents a [100 MiB regular Git limit](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github), [1 GB published Pages site and 100 GB/month soft bandwidth limit](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits). Avoid repeated public downloads. GitHub Free public Pages provides no authentication. Hosting policies and allowances can change.

See [third-party notices](THIRD_PARTY_NOTICES.md). The generated notices.txt also includes installed dependency license texts. Model hashes, origins and tensor contracts are in [src/models.json](src/models.json).
