import { get, set, del, keys } from "idb-keyval";
import { z } from "zod";
import { strToU8, zipSync } from "fflate";
import { labels, names, type Chord, rate } from "./music.ts";
import { hash } from "./assets.ts";
const time = z.number().min(0).max(301),
  label = z.enum(labels),
  digest = z.string().regex(/^[a-f0-9]{64}$/);
const chord = z.object({
  startSec: time,
  endSec: time,
  label,
  evidence: z.number(),
  alternatives: z.array(label).max(5),
  source: z.string().max(50),
  revision: z.number().int(),
});
const note = z.object({
  time,
  duration: time,
  midi: z.number().int().min(0).max(127),
  strength: z.number(),
  string: z.number().int().min(0).max(5).optional(),
});
const schema = z.object({
  version: z.literal(1),
  title: z.string().min(1).max(160),
  created: z.number(),
  modified: z.number(),
  duration: time.positive(),
  sampleRate: z.literal(rate),
  channels: z.number().int().min(1).max(2),
  hash: digest,
  chords: z.array(chord).max(4000),
  notes: z.array(note).max(5000),
  key: label,
  bpm: z.number().min(0).max(300),
  capo: z.number().int().min(0).max(12),
  transpose: z.number().int().min(-12).max(12),
  grid: time,
  a: time,
  b: time,
  loop: z.boolean(),
  click: z.boolean(),
  count: z.boolean(),
  master: z.number().min(0).max(1),
  original: z.boolean(),
  mix: z
    .array(
      z.object({
        vol: z.number().min(0).max(1),
        mute: z.boolean(),
        solo: z.boolean(),
      }),
    )
    .length(7),
  markers: z.array(z.object({ time, title: z.string().max(80) })).max(200),
  report: z.string().max(500),
  engine: z.string().max(80),
  revision: z.number(),
  speed: z.number().min(0.5).max(1.25),
  follow: z.boolean(),
});
export type Data = z.infer<typeof schema>;
type Asset = { id: string; opfs: boolean; hash: string };
export type Project = Data & {
  id: string;
  files: (Asset | null)[];
  sample?: number;
  history: Chord[][];
  redo: Chord[][];
};
export const freshMix = () =>
  names.map(() => ({ vol: 1, mute: false, solo: false }));
export function create(title: string, duration: number): Project {
  return {
    version: 1,
    title: title.slice(0, 160) || "Untitled",
    duration,
    created: Date.now(),
    modified: Date.now(),
    id: crypto.randomUUID(),
    files: Array(7).fill(null),
    hash: "",
    sampleRate: rate,
    channels: 1,
    chords: [
      {
        startSec: 0,
        endSec: duration,
        label: "N.C.",
        source: "blank",
        revision: 0,
        alternatives: [],
        evidence: 0,
      },
    ],
    notes: [],
    key: "N.C.",
    bpm: 0,
    capo: 0,
    transpose: 0,
    grid: 0,
    a: 0,
    b: duration,
    loop: false,
    click: false,
    count: false,
    master: 0.8,
    original: true,
    mix: freshMix(),
    markers: [],
    report: "",
    engine: "",
    revision: 1,
    speed: 1,
    follow: true,
    history: [],
    redo: [],
  };
}
const directory = async () =>
  (await navigator.storage.getDirectory()).getDirectoryHandle("fretlab-v1", {
    create: true,
  });
export async function saveAsset(blob: Blob): Promise<Asset> {
  const id = crypto.randomUUID(),
    h = await hash(await blob.arrayBuffer());
  try {
    const file = await (await directory()).getFileHandle(id, { create: true });
    const stream = await file.createWritable();
    await stream.write(blob);
    await stream.close();
    return { id, opfs: true, hash: h };
  } catch (e) {
    try {
      await (await directory()).removeEntry(id);
    } catch {}
    if ((e as Error).name === "QuotaExceededError")
      throw Error(
        "Storage full. Export a backup and free space before retrying.",
      );
    await set("audio:" + id, blob);
    return { id, opfs: false, hash: h };
  }
}
export async function read(a: Asset): Promise<Blob> {
  const file = a.opfs
    ? await (await (await directory()).getFileHandle(a.id)).getFile()
    : await get<Blob>("audio:" + a.id);
  if (!file || (await hash(await file.arrayBuffer())) !== a.hash)
    throw Error("Missing or damaged audio. Reimport the source or bundle.");
  return file;
}
export async function discard(files: Project["files"]) {
  for (const a of files)
    if (a)
      try {
        if (a.opfs) await (await directory()).removeEntry(a.id);
        else await del("audio:" + a.id);
      } catch {}
}
export const list = async () =>
  Promise.all(
    (await keys<string>())
      .filter((key) => key.startsWith("project:"))
      .map(async (key) => (await get<Project>(key))!),
  );
export const save = (p: Project) => set("project:" + p.id, p);
export async function erase(p: Project) {
  await del("project:" + p.id);
  await discard(p.files);
}
export const mobile = () =>
  typeof window !== "undefined" &&
  (matchMedia("(pointer: coarse)").matches || innerWidth < 700);
const limit = () => (mobile() ? 80e6 : 240e6);
const manifest = z.object({
  format: z.literal("fretlab/1"),
  project: schema,
  assets: z.array(digest.nullable()).length(7),
});
const paths = names.map((_, i) => (i === 6 ? "source.audio" : i + ".wav"));
export async function pack(p: Project, files: (Blob | null)[]) {
  if (files.reduce((a, v) => a + (v?.size || 0), 0) > limit() - 2e6)
    throw Error("Bundle too large. Select fewer stems or use analysis only.");
  const contents: Record<string, Uint8Array> = {},
    assets = Array(7).fill(null);
  for (const [i, f] of files.entries())
    if (f) {
      const b = await f.arrayBuffer();
      assets[i] = await hash(b);
      contents[paths[i]] = new Uint8Array(b);
    }
  const project = schema.parse(p);
  contents["manifest.json"] = strToU8(
    JSON.stringify(manifest.parse({ format: "fretlab/1", project, assets })),
  );
  return new Blob(
    [zipSync(contents, { level: 0 }) as Uint8Array<ArrayBuffer>],
    { type: "application/zip" },
  );
}
// v1 accepts stored entries only. Never decompress or follow paths supplied by a file.
export async function unpack(file: File) {
  if (file.size > limit())
    throw Error("Use a smaller bundle or export selected stems.");
  const d = new DataView(await file.arrayBuffer()),
    decoder = new TextDecoder(),
    files = new Map<string, Blob>();
  let pos = 0;
  function check(ok: boolean) {
    if (!ok) throw Error("Invalid FretLab v1 archive");
  }
  while (d.getUint32(pos, true) === 0x04034b50) {
    const u = (i: number) => d.getUint16(pos + i, true),
      size = d.getUint32(pos + 18, true);
    check(
      u(6) === 0 &&
        u(8) === 0 &&
        size === d.getUint32(pos + 22, true) &&
        u(26) <= 32 &&
        u(28) === 0,
    );
    const name = decoder.decode(new Uint8Array(d.buffer, pos + 30, u(26)));
    pos += 30 + u(26);
    check(
      !files.has(name) &&
        [...paths, "manifest.json"].includes(name) &&
        size <= (name === "manifest.json" ? 2e6 : 55e6) &&
        pos + size < file.size,
    );
    files.set(name, file.slice(pos, pos + size));
    pos += size;
  }
  check(
    d.getUint32(pos, true) === 0x02014b50 &&
      d.getUint32(file.size - 22, true) === 0x06054b50 &&
      d.getUint16(file.size - 12, true) === files.size,
  );
  // Match the central directory to the local headers. Ignore no hidden entries.
  const centralStart = pos;
  check(d.getUint32(file.size - 6, true) === centralStart);
  let local = 0;
  for (const [name, blob] of files) {
    check(
      d.getUint32(pos, true) === 0x02014b50 &&
        d.getUint16(pos + 8, true) === 0 &&
        d.getUint16(pos + 10, true) === 0 &&
        d.getUint32(pos + 42, true) === local &&
        d.getUint32(pos + 20, true) === blob.size &&
        d.getUint32(pos + 24, true) === blob.size,
    );
    const n = d.getUint16(pos + 28, true);
    check(
      n === name.length &&
        decoder.decode(new Uint8Array(d.buffer, pos + 46, n)) === name &&
        d.getUint32(pos + 30, true) === 0,
    );
    pos += 46 + n;
    local += 30 + n + blob.size;
  }
  check(pos === file.size - 22 && centralStart === local);
  const { project: p, assets } = manifest.parse(
    JSON.parse(await files.get("manifest.json")!.text()),
  );
  check(
    p.a < p.b &&
      p.b <= p.duration &&
      !!p.chords.length &&
      p.chords.every(
        (c, i) =>
          c.startSec === (p.chords[i - 1]?.endSec ?? 0) &&
          c.endSec > c.startSec &&
          c.endSec <= p.duration,
      ) &&
      p.chords.at(-1)!.endSec === p.duration,
  );
  const blobs = paths.map((k) => files.get(k) || null);
  for (const [i, f] of blobs.entries()) {
    check((f ? await hash(await f.arrayBuffer()) : null) === assets[i]);
    if (f && i < 6) check((await f.slice(0, 4).text()) === "RIFF");
  }
  if (blobs[6]) check(assets[6] === p.hash);
  return { project: { ...create(p.title, p.duration), ...p }, blobs };
}
