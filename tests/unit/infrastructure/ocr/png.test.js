// SPDX-License-Identifier: Apache-2.0
// The page's own PNG decoder, on PNGs written here: RGB with each of the five row filters, a palette with a
// transparent entry over white, grey at 8 bits; an interlaced one not read; bytes that are no PNG not taken.

import assert from "node:assert/strict";
import { test } from "node:test";
import { deflateSync } from "node:zlib";
import { decodePng, isPng } from "../../../../src/page/infrastructure/ocr/png.js";

const crcTable = Array.from({ length: 256 }, (_v, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (kind, data) => { const len = Buffer.alloc(4), body = Buffer.concat([Buffer.from(kind, "latin1"), data]), sum = Buffer.alloc(4); len.writeUInt32BE(data.length); sum.writeUInt32BE(crc(body)); return Buffer.concat([len, body, sum]); };
/** A PNG of rows of samples, each row with its filter applied here. */
function png(w, h, type, rows, filters, extra = [], interlace = 0) {
  const bpp = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type], stride = w * bpp, raw = [];
  let prev = new Array(stride).fill(0);
  rows.forEach((row, y) => {
    const f = filters[y % filters.length];
    raw.push(f);
    row.forEach((v, i) => {
      const a = i >= bpp ? row[i - bpp] : 0, up = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      const pred = f === 1 ? a : f === 2 ? up : f === 3 ? (a + up) >> 1 : f === 4 ? (() => { const p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? up : c; })() : 0;
      raw.push((v - pred) & 255);
    });
    prev = row;
  });
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = type; ihdr[12] = interlace;
  return new Uint8Array(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), ...extra, chunk("IDAT", deflateSync(Buffer.from(raw))), chunk("IEND", Buffer.alloc(0))]));
}

test("RGB through each row filter, read back as grey", async () => {
  const rows = Array.from({ length: 5 }, (_v, y) => Array.from({ length: 4 * 3 }, (_x, i) => (y * 40 + i * 17) & 255));
  const out = await decodePng(png(4, 5, 2, rows, [0, 1, 2, 3, 4]));
  assert.equal(out.w, 4);
  assert.equal(out.h, 5);
  for (let y = 0; y < 5; y++) for (let x = 0; x < 4; x++) {
    const [r, g, b] = rows[y].slice(x * 3, x * 3 + 3);
    assert.equal(out.gray[y * 4 + x], Math.round((r * 299 + g * 587 + b * 114) / 1000), `${x},${y}`);
  }
});

test("a palette, its transparent entry white; grey at 8 bits; interlaced not read; not a PNG not taken", async () => {
  const plte = chunk("PLTE", Buffer.from([0, 0, 0, 255, 0, 0])), trns = chunk("tRNS", Buffer.from([0]));
  const pal = await decodePng(png(2, 1, 3, [[0, 1]], [0], [plte, trns]));
  assert.deepEqual([...pal.gray], [255, 76]);
  const grey = await decodePng(png(3, 1, 0, [[0, 128, 255]], [1]));
  assert.deepEqual([...grey.gray], [0, 128, 255]);
  assert.equal(await decodePng(png(1, 1, 0, [[9]], [0], [], 1)), null);
  assert.equal(isPng(new Uint8Array([1, 2, 3])), false);
});
