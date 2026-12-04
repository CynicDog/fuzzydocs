// SPDX-License-Identifier: Apache-2.0
// A stream's filters (ISO 32000-1, section 7.4), undone in order: FlateDecode (by the browser's own decompressor,
// with the PNG and TIFF predictors), ASCIIHexDecode and ASCII85Decode. A filter not here (an image's, LZW) leaves the
// stream unread.

/** Bytes inflated by a DecompressionStream of `format`, written and read directly (a Blob's stream cannot be loaded
 * in a page opened from a file, in WebKit); what came out before an error, when `partial`. */
async function run(format, data, partial) {
  const ds = new DecompressionStream(format), w = ds.writable.getWriter(), r = ds.readable.getReader(), parts = [];
  w.write(data).catch(() => {});
  w.close().catch(() => {});
  try {
    for (;;) { const { value, done } = await r.read(); if (done) break; parts.push(value); }
  } catch (e) { if (!partial) throw e; }
  const n = parts.reduce((t, p) => t + p.length, 0), out = new Uint8Array(n);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
/** Bytes inflated from zlib's format; without its head, raw; cut short, what can be read. */
async function inflate(data) {
  try { return await run("deflate", data, false); } catch (_e) {
    try { return await run("deflate-raw", data.subarray(2), false); } catch (_e2) { return run("deflate", data, true); }
  }
}

/** Undoes the PNG predictors (10 to 15) and TIFF's (2) on rows of `columns` samples. */
function unpredict(data, parms) {
  const pred = (parms && parms.Predictor) || 1;
  if (pred < 2) return data;
  const colors = (parms && parms.Colors) || 1, bpc = (parms && parms.BitsPerComponent) || 8, columns = (parms && parms.Columns) || 1;
  const bpp = Math.max(1, Math.ceil((colors * bpc) / 8)), row = Math.ceil((colors * bpc * columns) / 8);
  if (pred === 2) {
    const out = Uint8Array.from(data);
    for (let r = 0; r < out.length; r += row) for (let i = bpp; i < row && r + i < out.length; i++) out[r + i] = (out[r + i] + out[r + i - bpp]) & 255;
    return out;
  }
  const rows = Math.floor(data.length / (row + 1)), out = new Uint8Array(rows * row);
  let prev = new Uint8Array(row);
  for (let r = 0; r < rows; r++) {
    const type = data[r * (row + 1)], src = data.subarray(r * (row + 1) + 1, (r + 1) * (row + 1)), cur = out.subarray(r * row, (r + 1) * row);
    for (let i = 0; i < row; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      let v = src[i];
      if (type === 1) v += a;
      else if (type === 2) v += b;
      else if (type === 3) v += (a + b) >> 1;
      else if (type === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      cur[i] = v & 255;
    }
    prev = cur;
  }
  return out;
}

function asciiHex(data) {
  const out = [];
  let hi = -1;
  for (const c of data) {
    if (c === 62) break;
    const v = c >= 48 && c <= 57 ? c - 48 : c >= 65 && c <= 70 ? c - 55 : c >= 97 && c <= 102 ? c - 87 : -1;
    if (v < 0) continue;
    if (hi < 0) hi = v;
    else { out.push(hi * 16 + v); hi = -1; }
  }
  if (hi >= 0) out.push(hi * 16);
  return Uint8Array.from(out);
}

function ascii85(data) {
  const out = [];
  let group = [];
  const flush = (n) => {
    while (group.length < 5) group.push(84);
    let v = 0;
    for (const g of group) v = v * 85 + g;
    const bytes = [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
    out.push(...bytes.slice(0, n));
    group = [];
  };
  for (let i = 0; i < data.length; i++) {
    const c = data[i];
    if (c === 126) break;
    if (c === 122 && !group.length) { out.push(0, 0, 0, 0); continue; }
    if (c < 33 || c > 117) continue;
    group.push(c - 33);
    if (group.length === 5) flush(4);
  }
  if (group.length) flush(group.length - 1);
  return Uint8Array.from(out);
}

/**
 * A stream's bytes with its filters undone; null when one of them is not read here.
 * @param {{ dict: object, data: Uint8Array }} stream
 * @param {(v: unknown) => unknown} resolve
 */
export async function decodeStream(stream, resolve) {
  const f = resolve(stream.dict.Filter), p = resolve(stream.dict.DecodeParms);
  const filters = Array.isArray(f) ? f.map(resolve) : f ? [f] : [];
  const parms = Array.isArray(p) ? p.map(resolve) : [p];
  let data = stream.data;
  for (const [k, name] of filters.entries()) {
    if (name === "/FlateDecode" || name === "/Fl") data = unpredict(await inflate(data), parms[k] || null);
    else if (name === "/ASCIIHexDecode" || name === "/AHx") data = asciiHex(data);
    else if (name === "/ASCII85Decode" || name === "/A85") data = ascii85(data);
    else return null;
  }
  return data;
}
