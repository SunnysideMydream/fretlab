import { Inflate } from "fflate";

const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++)
    value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  return value;
});

function check(ok: boolean): asserts ok {
  if (!ok)
    throw Error(
      "Choose a ZIP made by compressing one audio file in Files. Encrypted or damaged archives cannot be imported.",
    );
}

// Read only the audio member. Files can include AppleDouble metadata and
// use data descriptors, so size and CRC come from the central directory.
export async function songFromZip(file: File, limit: number) {
  if (file.size > limit + 1024 * 1024)
    throw Error("The song ZIP is too large. Compress a shorter clip.");
  const data = await file.arrayBuffer();
  const d = new DataView(data);
  const u16 = (i: number) => d.getUint16(i, true),
    u32 = (i: number) => d.getUint32(i, true);
  const text = (i: number, n: number) =>
    new TextDecoder().decode(new Uint8Array(data, i, n));
  const end = data.byteLength - 22;
  check(
    end >= 0 &&
      u32(end) === 0x06054b50 &&
      u32(end + 4) === 0 &&
      u16(end + 20) === 0,
  );
  const count = u16(end + 10),
    directory = u32(end + 16);
  check(
    count > 0 &&
      count <= 8 &&
      count === u16(end + 8) &&
      directory + u32(end + 12) === end,
  );
  let pos = directory;
  let song:
    | {
        name: string;
        offset: number;
        compressed: number;
        size: number;
        crc: number;
        method: number;
      }
    | undefined;
  for (let j = 0; j < count; j++) {
    check(pos + 46 <= end && u32(pos) === 0x02014b50);
    const length = u16(pos + 28),
      next = pos + 46 + length + u16(pos + 30) + u16(pos + 32);
    check(next <= end && length > 0 && length <= 1024);
    const name = text(pos + 46, length),
      flags = u16(pos + 8),
      method = u16(pos + 10),
      local = u32(pos + 42);
    const size = u32(pos + 24),
      compressed = u32(pos + 20),
      crc = u32(pos + 16);
    check(
      !name.startsWith("/") &&
        !name.split("/").includes("..") &&
        !/[\\:\x00]/.test(name),
    );
    check(
      !(flags & 1) &&
        [0, 8].includes(method) &&
        size <= limit &&
        local + 30 <= directory &&
        u32(local) === 0x04034b50,
    );
    check(
      u16(local + 6) === flags &&
        u16(local + 8) === method &&
        u16(local + 26) === length &&
        text(local + 30, length) === name,
    );
    const offset = local + 30 + length + u16(local + 28);
    check(offset + compressed <= directory);
    pos = next;
    if (
      name.startsWith("__MACOSX/") ||
      name.startsWith("._") ||
      name === ".DS_Store"
    )
      continue;
    check(
      !song &&
        !name.includes("/") &&
        /\.(mp3|wav|m4a|aac|ogg|flac|aiff?|mp4|opus|caf)$/i.test(name) &&
        size > 0,
    );
    song = { name, offset, compressed, size, crc, method };
  }
  check(pos === end && !!song);
  const { name, offset, compressed, size, crc, method } = song;
  const src = new Uint8Array(data, offset, compressed);
  let result: Uint8Array<ArrayBuffer>;
  if (method === 0) {
    check(size === compressed);
    result = src;
  } else {
    result = new Uint8Array(size);
    let written = 0;
    const inflater = new Inflate((chunk) => {
      check(written + chunk.length <= size);
      result.set(chunk, written);
      written += chunk.length;
    });
    // Small input slices bound transient output even if the size was forged.
    const step = 4096;
    for (let i = 0; i < compressed; i += step)
      inflater.push(src.subarray(i, i + step), i + step >= compressed);
    check(written === size);
  }
  let value = 0xffffffff;
  for (const byte of result)
    value = (value >>> 8) ^ crcTable[(value ^ byte) & 255];
  check((value ^ 0xffffffff) >>> 0 === crc);
  return new File([result], name, {
    type: /\.mp3$/i.test(name) ? "audio/mpeg" : "",
  });
}
