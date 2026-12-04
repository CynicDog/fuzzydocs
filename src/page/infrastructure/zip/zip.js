// SPDX-License-Identifier: Apache-2.0
// A zip archive read from its central directory (APPNOTE 6.3.10), as Office Open XML packages are. The central
// directory at the end lists every entry with its size and where its local header is; an entry's bytes are read only
// when asked for, and only the stored (0) and deflated (8) methods are read, which are the two Office writes. Zip64 is
// read, for an archive of more than 65,535 entries or 4 GB.
//
// An entry is inflated with the browser's own DecompressionStream("deflate-raw"), and its output is cut off past the
// size the directory gives, so a small file cannot unpack into gigabytes.

import { ReadRefusal } from "../../domain/document/index.js";
import { Unreadable } from "../../domain/vocabulary/index.js";

const EOCD = 0x06054b50, ZIP64_LOCATOR = 0x07064b50, ZIP64_EOCD = 0x06064b50, CENTRAL = 0x02014b50, LOCAL = 0x04034b50;
/** An entry larger than this, unpacked, is refused: no part of a document the page reads is this large. */
export const ZIP_ENTRY_MAX = 512 * 1024 * 1024;

/**
 * One entry of the archive.
 * @typedef {{ name: string, method: number, flags: number, size: number, compressedSize: number, localOffset: number }} ZipEntry
 */

/** A little-endian 64-bit number, refused past what a double holds exactly. */
function u64(view, at) {
  const lo = view.getUint32(at, true), hi = view.getUint32(at + 4, true);
  if (hi >= 0x200000) throw new ReadRefusal(Unreadable.TOO_LARGE, "a zip64 field past 2^53");
  return hi * 0x100000000 + lo;
}

/** Where the end-of-central-directory record starts: the last signature with room for its comment. */
function findEnd(bytes, view) {
  const last = bytes.length - 22;
  for (let at = last; at >= 0 && at >= last - 0xffff; at--) {
    if (view.getUint32(at, true) === EOCD && at + 22 + view.getUint16(at + 20, true) <= bytes.length) return at;
  }
  throw new ReadRefusal(Unreadable.DAMAGED, "no end of central directory");
}

const utf8 = new TextDecoder("utf-8");

/**
 * Reads the archive's directory. The entries' bytes are read later, by `zipRead`.
 * @param {Uint8Array} bytes
 * @returns {{ bytes: Uint8Array, entries: ZipEntry[], byName: Map<string, ZipEntry> }}
 */
export function zipOpen(bytes) {
  if (bytes.length < 22) throw new ReadRefusal(Unreadable.DAMAGED, "shorter than a zip's end record");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = findEnd(bytes, view);
  let count = view.getUint16(end + 10, true);
  let cdSize = view.getUint32(end + 12, true);
  let cdOffset = view.getUint32(end + 16, true);
  if (count === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    const loc = end - 20;
    if (loc < 0 || view.getUint32(loc, true) !== ZIP64_LOCATOR) throw new ReadRefusal(Unreadable.DAMAGED, "zip64 fields with no zip64 locator");
    const at = u64(view, loc + 8);
    if (at + 56 > bytes.length || view.getUint32(at, true) !== ZIP64_EOCD) throw new ReadRefusal(Unreadable.DAMAGED, "no zip64 end record");
    count = u64(view, at + 32);
    cdSize = u64(view, at + 40);
    cdOffset = u64(view, at + 48);
  }
  if (cdOffset + cdSize > bytes.length) throw new ReadRefusal(Unreadable.DAMAGED, "the central directory runs past the end");
  const entries = [], byName = new Map();
  let at = cdOffset;
  for (let i = 0; i < count; i++) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== CENTRAL) throw new ReadRefusal(Unreadable.DAMAGED, "entry " + i + " of the central directory");
    const flags = view.getUint16(at + 8, true), method = view.getUint16(at + 10, true);
    let compressedSize = view.getUint32(at + 20, true), size = view.getUint32(at + 24, true);
    const nameLen = view.getUint16(at + 28, true), extraLen = view.getUint16(at + 30, true), commentLen = view.getUint16(at + 32, true);
    let localOffset = view.getUint32(at + 42, true);
    const name = utf8.decode(bytes.subarray(at + 46, at + 46 + nameLen));
    /* the zip64 extra field holds, in this order, only the sizes and offset whose 32-bit field is all ones */
    for (let x = at + 46 + nameLen, xEnd = x + extraLen; x + 4 <= xEnd;) {
      const id = view.getUint16(x, true), len = view.getUint16(x + 2, true);
      if (id === 0x0001) {
        let f = x + 4;
        if (size === 0xffffffff) { size = u64(view, f); f += 8; }
        if (compressedSize === 0xffffffff) { compressedSize = u64(view, f); f += 8; }
        if (localOffset === 0xffffffff) localOffset = u64(view, f);
      }
      x += 4 + len;
    }
    const entry = { name, method, flags, size, compressedSize, localOffset };
    entries.push(entry);
    if (!byName.has(name)) byName.set(name, entry);
    at += 46 + nameLen + extraLen + commentLen;
  }
  return { bytes, entries, byName };
}

/** Collects a stream's chunks into one array, refusing past `limit` bytes. */
async function collect(readable, limit) {
  const reader = readable.getReader(), chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) {
      await reader.cancel().catch(() => {});
      throw new ReadRefusal(Unreadable.TOO_LARGE, "unpacks past " + limit + " bytes");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

/**
 * Raw deflate data unpacked, at most `limit` bytes of it.
 * @param {Uint8Array} data
 * @param {number} limit
 */
export async function inflateRaw(data, limit) {
  const ds = new DecompressionStream("deflate-raw");
  const writer = ds.writable.getWriter();
  writer.write(data).catch(() => {});
  writer.close().catch(() => {});
  try {
    return await collect(ds.readable, limit);
  } catch (e) {
    if (e instanceof ReadRefusal) throw e;
    throw new ReadRefusal(Unreadable.DAMAGED, "deflate data: " + (e && e.message));
  }
}

/**
 * One entry's bytes, unpacked.
 * @param {{ bytes: Uint8Array, byName: Map<string, ZipEntry> }} zip
 * @param {string | ZipEntry} which a name or an entry
 * @returns {Promise<Uint8Array>}
 */
export async function zipRead(zip, which) {
  const e = typeof which === "string" ? zip.byName.get(which) : which;
  if (!e) throw new ReadRefusal(Unreadable.DAMAGED, "no part " + which);
  if (e.flags & 1) throw new ReadRefusal(Unreadable.ENCRYPTED, e.name);
  if (e.size > ZIP_ENTRY_MAX) throw new ReadRefusal(Unreadable.TOO_LARGE, e.name + " is " + e.size + " bytes");
  const { bytes } = zip;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const at = e.localOffset;
  if (at + 30 > bytes.length || view.getUint32(at, true) !== LOCAL) throw new ReadRefusal(Unreadable.DAMAGED, "the local header of " + e.name);
  const start = at + 30 + view.getUint16(at + 26, true) + view.getUint16(at + 28, true);
  if (start + e.compressedSize > bytes.length) throw new ReadRefusal(Unreadable.DAMAGED, e.name + " runs past the end");
  const data = bytes.subarray(start, start + e.compressedSize);
  if (e.method === 0) return data;
  if (e.method === 8) return inflateRaw(data, e.size);
  throw new ReadRefusal(Unreadable.UNSUPPORTED, e.name + " uses compression method " + e.method);
}

/**
 * One entry as text, UTF-8, its byte order mark dropped.
 * @param {{ bytes: Uint8Array, byName: Map<string, ZipEntry> }} zip
 * @param {string | ZipEntry} which
 */
export async function zipText(zip, which) {
  const b = await zipRead(zip, which);
  return utf8.decode(b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf ? b.subarray(3) : b);
}
