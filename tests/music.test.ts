import { test } from "node:test";
import assert from "node:assert/strict";
import { analyze } from "../src/dsp.ts";
import {
  shift,
  tab,
  rate,
  stretch,
  tuning,
  labels,
  voicing,
  wav,
} from "../src/music.ts";
import { pack, unpack, create } from "../src/store.ts";
import { hash } from "../src/assets.ts";
import { zipSync } from "fflate";
test("noisy C / Am / inverted G / silence", () => {
  const x = Float32Array.from({ length: rate * 4 }, (_, i) => {
    const notes = [[60, 64, 67], [57, 60, 64], [59, 62, 67], []][
      Math.floor(i / rate)
    ];
    return notes.reduce(
      (a, m) =>
        a +
        0.2 * Math.sin((i * 2 * Math.PI * 440 * 2 ** ((m - 69) / 12)) / rate),
      0.00001 * Math.sin(i * 17),
    );
  });
  assert.deepEqual(
    analyze([x]).chords.map((c) => c.label),
    ["C", "Am", "G", "N.C."],
  );
});
test("WSOLA preserves A4 and stereo phase at every offered speed", () => {
  const x = Float32Array.from({ length: rate * 2 }, (_, i) =>
    Math.sin((i * 2 * Math.PI * 440) / rate),
  );
  for (const speed of [0.5, 0.75, 0.9, 1.1, 1.25]) {
    const [a, b] = stretch([x, x.map((v) => -v)], speed);
    assert.equal(a.length, Math.round(x.length / speed));
    assert.ok(a.every((v, i) => Math.abs(b[i] + v) < 1e-6));
    let crossings = 0;
    for (let j = 1000; j < a.length - 1000; j++)
      if (a[j - 1] < 0 && a[j] >= 0) crossings++;
    const freq = (crossings * rate) / (a.length - 2000);
    assert.ok(Math.abs(freq - 440) < 2, String(freq));
  }
});
test("capo, playable tab, impossible notes and triad voicings", () => {
  assert.equal(shift("D", -2), "C");
  const notes = tab(
    [42, 47, 1].map((midi) => ({ midi, time: 0, duration: 1, strength: 1 })),
    2,
  );
  assert.deepEqual(
    notes.map((n) => n.s),
    [0, 1, -1],
  );
  for (const [i, n] of labels.slice(0, 24).entries())
    for (const alt of [true, false]) {
      const pitches = voicing(n, alt).flatMap((f, j) =>
        f < 0 ? [] : [(f + tuning[j] - i + 24) % 12],
      );
      assert.deepEqual(new Set(pitches), new Set([0, i >= 12 ? 3 : 4, 7]));
    }
});
test("portable project roundtrip and malicious inputs", async () => {
  const p = create("Test", 1),
    b = wav([new Float32Array(rate)]).blob;
  p.hash = await hash(await b.arrayBuffer());
  const f = new File(
    [await pack(p, [b, null, null, null, null, null, b])],
    "test.zip",
  );
  assert.equal((await unpack(f)).project.hash, p.hash);
  const bytes = new Uint8Array(await f.arrayBuffer());
  bytes[110] ^= 1;
  await assert.rejects(unpack(new File([bytes], "bad.zip")));
  for (const path of ["../unsafe", "manifest.json"]) {
    const bad = zipSync({ [path]: new Uint8Array(5000) });
    await assert.rejects(
      unpack(new File([bad as Uint8Array<ArrayBuffer>], "bad.zip")),
    );
  }
});

import { songFromZip } from "../src/songZip.ts";
test("single-song ZIP handles metadata and rejects corrupt, unsafe or oversized archives", async () => {
  const data = Uint8Array.from({ length: 60000 }, (_, i) => i % 91);
  const archive = (files: Record<string, Uint8Array>, level: 0 | 6 = 6) =>
    new File(
      [zipSync(files, { level }) as Uint8Array<ArrayBuffer>],
      "archive.zip",
    );
  for (const level of [0, 6] as const) {
    const file = archive(
      { "__MACOSX/._demo.mp3": new Uint8Array(20), "demo.mp3": data },
      level,
    );
    const song = await songFromZip(file, 65000);
    assert.equal(song.name, "demo.mp3");
    assert.deepEqual(new Uint8Array(await song.arrayBuffer()), data);
    await assert.rejects(songFromZip(file, 50000));
  }
  const invalid = await archive({ "track.mp3": data }, 0).arrayBuffer();
  new Uint8Array(invalid)[50] ^= 1;
  await assert.rejects(songFromZip(new File([invalid], "bad.zip"), 65000));
  for (const name of [
    "../bad.mp3",
    "folder/nested.mp3",
    "other.zip",
    "script.js",
  ]) {
    await assert.rejects(songFromZip(archive({ [name]: data }), 65000));
  }
  await assert.rejects(
    songFromZip(archive({ "A.mp3": data, "B.mp3": data }), 65000),
  );
});
