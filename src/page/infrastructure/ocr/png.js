// SPDX-License-Identifier: Apache-2.0
// A PNG decoded to grey in the page's own code (the PNG specification, ISO/IEC 15948), for where the browser's decoder
// cannot be reached (WebKit cannot read a Blob into an image from a page opened as a file): its chunks, its IDAT data
// inflated by the browser's DecompressionStream, each row's filter undone (None, Sub, Up, Average, Paeth), and its
// pixels made grey whatever their colour type (grey, RGB, palette, with or without alpha over white) at 8 or 16 bits.
// An interlaced PNG is not read here.

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

/** Whether the bytes are a PNG. */
export function isPng(b) {
  return SIGNATURE.every((v, i) => b[i] === v);
}

async function pngInflate(data) {
  const ds = new DecompressionStream("deflate"), w = ds.writable.getWriter(), r = ds.readable.getReader(), parts = [];
  w.write(data).catch(() => {});
  w.close().catch(() => {});
  for (;;) { const { value, done } = await r.read(); if (done) break; parts.push(value); }
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/**
 * @param {Uint8Array} b
 * @returns {Promise<{ gray: Uint8Array, w: number, h: number } | null>} null for a PNG not read here
 */
export async function decodePng(b) {
  if (!isPng(b)) return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), idat = [];
  let w = 0, h = 0, depth = 8, type = 0, interlace = 0, palette = null, trns = null;
  for (let at = 8; at + 8 <= b.length;) {
    const len = dv.getUint32(at), kind = String.fromCharCode(b[at + 4], b[at + 5], b[at + 6], b[at + 7]), data = b.subarray(at + 8, at + 8 + len);
    if (kind === "IHDR") { w = dv.getUint32(at + 8); h = dv.getUint32(at + 12); depth = b[at + 16]; type = b[at + 17]; interlace = b[at + 20]; }
    else if (kind === "PLTE") palette = data;
    else if (kind === "tRNS") trns = data;
    else if (kind === "IDAT") idat.push(data);
    else if (kind === "IEND") break;
    at += 12 + len;
  }
  if (!w || !h || interlace || (depth !== 8 && depth !== 16 && !(type === 3 && depth <= 8) && !(type === 0 && depth <= 8))) return null;
  const all = new Uint8Array(idat.reduce((n, p) => n + p.length, 0));
  let off = 0;
  for (const p of idat) { all.set(p, off); off += p.length; }
  const raw = await pngInflate(all);
  const channels = type === 0 ? 1 : type === 2 ? 3 : type === 3 ? 1 : type === 4 ? 2 : 4, bits = depth * channels;
  const bpp = Math.max(1, bits >> 3), stride = Math.ceil((w * bits) / 8), px = new Uint8Array(stride * h);
  let prev = new Uint8Array(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), cur = px.subarray(y * stride, (y + 1) * stride);
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0, up = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      let v = src[i] || 0;
      if (f === 1) v += a;
      else if (f === 2) v += up;
      else if (f === 3) v += (a + up) >> 1;
      else if (f === 4) { const p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? up : c; }
      cur[i] = v & 255;
    }
    prev = cur;
  }
  /* a sample at x of channel k, scaled to 0..255 */
  const sample = (row, x, k) => {
    if (depth === 16) return row[(x * channels + k) * 2];
    if (depth === 8) return row[x * channels + k];
    const per = 8 / depth, byte = row[Math.floor(x / per)], shift = 8 - depth * ((x % per) + 1);
    return (byte >> shift) & ((1 << depth) - 1);
  };
  const gray = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = px.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < w; x++) {
      let r, g, bl, alpha = 255;
      if (type === 3) {
        const i = sample(row, x, 0);
        r = palette ? palette[i * 3] : i; g = palette ? palette[i * 3 + 1] : i; bl = palette ? palette[i * 3 + 2] : i;
        if (trns && i < trns.length) alpha = trns[i];
      } else if (type === 0 || type === 4) {
        r = g = bl = depth < 8 ? (sample(row, x, 0) * 255) / ((1 << depth) - 1) : sample(row, x, 0);
        if (type === 4) alpha = sample(row, x, 1);
      } else {
        r = sample(row, x, 0); g = sample(row, x, 1); bl = sample(row, x, 2);
        if (type === 6) alpha = sample(row, x, 3);
      }
      const v = (r * 299 + g * 587 + bl * 114) / 1000;
      gray[y * w + x] = Math.round((v * alpha + 255 * (255 - alpha)) / 255);
    }
  }
  return { gray, w, h };
}
