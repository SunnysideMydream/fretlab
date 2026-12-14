# Validation record · 2026-12-14

Tests used generated material owned by this project. No private recording or target hardware was supplied. Results describe a Linux cloud container with an 8 GiB cgroup memory budget and headless Chromium 156.0.8078.79. No cross-origin isolation, COOP/COEP or remote inference. Timings are single observations under varying load.

| Area | Linux Chromium | Windows Chrome / Edge | iPhone Safari / installed | M1 iPad Safari / installed |
|---|---|---|---|---|
| Picker, WAV, Quick Chords, edited project | Passed on synthetic input | Untested | Untested | Untested |
| Playback, seek, mixer, practice controls | Smoke passed | Untested | Untested | Untested |
| HTDemucs six stems, CPU WASM | 15 s passed, experimental | Untested | Untested | Untested |
| Basic Pitch TFJS CPU | 15 s passed | Untested | Untested | Untested |
| WebGPU inference | Unverified, unavailable adapter fallback exercised | Untested | Untested | Untested |
| Offline app and cached weights | Passed in browser tab | Untested | Untested | Untested |
| Full bundle export and fresh-ID reimport | Same-browser pass | Untested | Untested | Untested |
| Three-minute recording | Untested | Untested | Untested | Untested |

## Inference measurements

- Raw StemSplit FP16-weight graph failed ORT Web on the double-valued ConstantOfShape in real_istft. Inspection of the larger FP32 graph found the same fp64 construction. The full-precision export was inspected only. The web build uses the smaller export. The exact [upstream revision](https://huggingface.co/StemSplitio/htdemucs-6s-onnx/tree/49df9b6989cf2150840ea65b0bef77a2e471b678), hashes and runtime are pinned in src/models.json. The MIT [StemSplit reference](https://github.com/StemSplit/demucs-onnx) and model card informed the integration. No third-party executable download script is run.
- scripts/convert.cjs sums the graph's 340 fixed 4096-value window contributions in fp64 at 1024-frame strides, applies the graph's fixed center crop, casts to fp32, replaces the divisor and prunes unreachable nodes. Learned weights remain unchanged. Locked ORT's protobuf schema is a private build-time dependency. Revalidate on upgrades. Clean acquisition reproduced the 124,202,246-byte graph SHA-256 aaa358cc5a6f80ce5c5a03039607d61662bf829281e3d392c83d5d7d20730743.
- ORT Web 1.31.1, one WASM thread. 7.8 s stereo 220 Hz sine, 2.02 s to create session, 23.08 s including inference. Six finite nonzero outputs with distinct energy. The fixed input is float32 [1,2,343980]. Mono is duplicated, stereo stays LR. No per-stem normalization. A 25% linear crossfade combines zero-padded segments and preserves boundary samples. Raw order is drums, bass, other, vocals, guitar, piano. The mixer maps vocals to index 3 and guitar to index 4 of the graph. Guitar is checked against other in the live fixture.
- Initial 15 s synthesized arrangement, three overlapping segments plus a warm-up fixture, 87.15 s. Six stereo buffers, each 661,500 frames at 44.1 kHz. Maximum stem magnitude 0.393 and relative RMS reconstruction error 0.157. Guitar energy was very low. Synthesis does not accurately reproduce recorded instruments. No independent PyTorch parity, offset or cross-talk measurement. No accuracy claim.
- Spotify Basic Pitch TS 1.0.1, TFJS 3.21.0 CPU in a disposable worker, mono 22.05 kHz smoothed decimation. The original synthesized guitar part took 25.94 s for 15 s. The first predicted pitches included MIDI 57 and 69.
- End-to-end production UI test on revised demo dynamics. Imported a 15 s mono WAV. Quick Chords returned Am, F, C, G, Am, F in order. After explicit cache installation, disabled network, reloaded and ran Full Studio with WebGPU disabled. The Auto branch fell back to WASM. First segment began around 24.4 s, saves around 85 s, transcription around 86 s, finished at 111.4 s including UI polling. Stem peak 0.355, relative RMS error 0.196, 78 predicted notes. Independent visual inspection of pitch and fingering accuracy on real guitar remains necessary.
- Sampled renderer RSS reached roughly 2.9 GB in the end-to-end run. This is a lower bound on peak, not a hardware requirement or a Safari estimate. Short sections reduce storage and output allocations. They still require the full model graph. Prefer a preprocessed bundle on constrained hardware.

## Reproduce

From the project root, use the commands in README to prepare a production preview at port 4173. The tests expect Chromium at /usr/bin/chromium or CHROME set to the executable. Run these commands from another shell.

```sh
npm run smoke
IDB_ONLY=1 npm run smoke
node tests/inference.mjs
```

The browser tests use a fresh Playwright context each run. They disable Chromium sandboxing for this container, so run only trusted local test builds in an isolated test environment. The optional raw worker harness uses BENCH=1 with Vite build and preview in private/bench, and tests/benchmark.mjs. It is excluded from the release build.

- Clean npm ci using the local package cache, verified acquisition from pinned remote source, strict tsc, Prettier format check, four Node tests, production subpath build and size/allowlist checks passed. npm audit reported zero known vulnerabilities during this build. npm warned that core-js and protobufjs postinstall scripts were not approved. Neither was needed here.
- Unit checks cover noisy C, Am, G inversion and silence, all major/minor voicing pitch classes, simultaneous string assignments, impossible notes, capo, checksum failure, malformed archives and bundle roundtrip. WSOLA tests check duration, opposite-channel phase and 440 Hz within 2 Hz for 0.5, 0.75, 0.9, 1.1 and 1.25×. Listening tests for musical quality across sources remain open.
- Desktop screenshot sweeps at 1440×900, 1280×800, 820×1180 and 375×812. The narrow layout test opens a track sheet and practice navigation. Desktop mobile widths do not verify iOS. Browser smoke exercised clock advancement, seek, solo, mute, repeat, click, edit, full ZIP download/reimport, offline reload, restored solo/edit, MIDI file preparation, practice, speed and playback. Repeated with OPFS unavailable to exercise IndexedDB audio. Browser request checks observed only local static GETs and blob downloads in tested paths.
- No public deployment or GitHub workflow run. No physical-device tests, three-minute representative recording, sustained playback drift measurements, native AirDrop/iCloud sharing, real quota/eviction, forced tab death, GPU loss, Safari interruptions, screen reader audit or major-version migration. Codec support beyond the tested WAV is browser dependent.

## Known limits and next device checks

- Verify real Safari and installed apps separately. Start with Practice Only and Quick Chords. Check rotation, split view, small controls, gesture unlock, output-route changes, lock/unlock, Files downloads, a light and full bundle roundtrip with a second device, cache eviction and persistence. Test authorized 15 s and three-minute inputs before relying on full-song performance. Mobile Lite is a section starting at the cursor. It does not stream decode.
- Long inputs can exhaust memory before JavaScript can catch the failure. WAV and ZIP generation and playback use bounded but in-memory copies. A cancelled inference terminates its worker. File decoding and synchronous archive operations may finish before cancellation takes effect. On unexpected termination, restart from the last committed project. No partial-overlap checkpoint recovery. Interrupted writes can leave orphaned audio. Back up before clearing site data.
- Local metadata version 1 includes a bounded undo history for chord edits. Portable v1 stores current edits, not undo history, runtime caches or model weights. No legacy migrations or automatic sync. Duplicate-source matching reopens an existing project. Rerunning a processing stage is explicit. Separate projects preserve the source. Manual chord labels survive chord reruns. BPM and key estimates can be replaced by a rerun.
- Model cache indicators reflect retained entries and integrity checks at installation and use. A missing shell asset, OS eviction or storage partition can invalidate offline access. An update waits for existing windows to close. Browser storage and a successful installation are never a permanent backup.
