// SPDX-License-Identifier: Apache-2.0
// The browser's part of reading text in images: the image decoded by the browser (createImageBitmap) and drawn in grey
// on a canvas off screen, at most 2,400 pixels wide, enlarged when its lines are short (fewer than 36 pixels high), as
// small print is read better large; the reference glyphs drawn from the computer's own fonts (sans serif and serif) on
// such a canvas and described as domain/ocr describes a box, each with its script (Latin, Hangul, or either): the printable ASCII, common punctuation, and the
// 2,350 Hangul syllables of KS X 1001 (the EUC-KR table, decoded by the browser). The set is made once a worker.

import { ReadRefusal } from "../../domain/document/index.js";
import { COARSE, describe, FINE, inkAtoms, inkLines, inkOf, readImage } from "../../domain/ocr/index.js";
import { Unreadable } from "../../domain/vocabulary/index.js";
import { decodePng } from "./png.js";

const OCR_SIZE = 48, OCR_PAD = 12, OCR_MAX_WIDTH = 2400, OCR_MAX_PIXELS = 24e6;
let glyphSet = null;

/** Whether this browser (or worker) can draw off screen; the page reads no image text where it cannot. */
export function canOcr() {
  return typeof OffscreenCanvas === "function";
}

/** A grey image scaled by `scale`, smoothly. */
function scaled(src, scale) {
  const w = Math.max(1, Math.round(src.w * scale)), h = Math.max(1, Math.round(src.h * scale));
  const from = new OffscreenCanvas(src.w, src.h), fctx = from.getContext("2d"), data = new ImageData(src.w, src.h);
  for (let i = 0; i < src.gray.length; i++) { const v = src.gray[i]; data.data[i * 4] = v; data.data[i * 4 + 1] = v; data.data[i * 4 + 2] = v; data.data[i * 4 + 3] = 255; }
  fctx.putImageData(data, 0, 0);
  const to = new OffscreenCanvas(w, h), ctx = to.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(from, 0, 0, w, h);
  const out = ctx.getImageData(0, 0, w, h).data, gray = new Uint8Array(w * h);
  for (let i = 0; i < gray.length; i++) gray[i] = out[i * 4];
  return { gray, w, h };
}

/** The characters of the reference set. */
function characters() {
  const out = [];
  for (let c = 33; c < 127; c++) out.push(String.fromCharCode(c));
  out.push("·", "…", "‘", "’", "“", "”", "○", "●", "□", "■", "※", "→", "₩");
  try {
    const dec = new TextDecoder("euc-kr");
    for (let hi = 0xb0; hi <= 0xc8; hi++) for (let lo = 0xa1; lo <= 0xfe; lo++) {
      const s = dec.decode(Uint8Array.of(hi, lo));
      if (/^[가-힣]$/.test(s)) out.push(s);
    }
  } catch (_e) { /* no EUC-KR table here: Latin only */ }
  return out;
}

/** The reference glyphs, each described within the line box its font gives (from "Agjy가힣" drawn alike). */
export function referenceGlyphs() {
  if (glyphSet) return glyphSet;
  const w = OCR_SIZE * 2 + OCR_PAD * 2, h = OCR_SIZE + OCR_PAD * 2, canvas = new OffscreenCanvas(w, h), ctx = canvas.getContext("2d", { willReadFrequently: true });
  let family = "sans-serif";
  const inkFor = (text) => {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#000";
    ctx.font = `${OCR_SIZE}px ${family}`;
    ctx.textBaseline = "alphabetic";
    ctx.fillText(text, OCR_PAD, OCR_PAD + OCR_SIZE * 0.8);
    const data = ctx.getImageData(0, 0, w, h).data, gray = new Uint8Array(w * h);
    for (let i = 0; i < gray.length; i++) gray[i] = data[i * 4];
    return inkOf(gray);
  };
  glyphSet = [];
  const chars = characters();
  for (family of ["sans-serif", "serif"]) {
    const ref = inkLines(inkFor("Agjy가힣"), w, h)[0];
    for (const ch of chars) {
      const ink = inkFor(ch), at = (x, y) => ink[y * w + x];
      const atoms = inkAtoms(ink, w, { top: 0, bottom: h });
      if (!atoms.length) continue;
      const box = { left: atoms[0].left, right: atoms[atoms.length - 1].right, top: Math.min(...atoms.map((a) => a.top)), bottom: Math.max(...atoms.map((a) => a.bottom)) };
      const script = /[가-힣]/.test(ch) ? "hangul" : /[A-Za-z]/.test(ch) ? "latin" : "common";
      glyphSet.push({ ch, script, coarse: describe(at, box, ref, COARSE), fine: describe(at, box, ref, FINE) });
    }
  }
  return glyphSet;
}

/**
 * The text of an image's bytes: its lines; null when the image is too large to read here.
 * @param {Uint8Array} bytes
 */
export async function ocrImage(bytes) {
  /* a PNG by the page's own decoder, alike in every browser; other kinds by the browser's (which WebKit cannot reach
     from a page opened as a file) */
  let src = await decodePng(bytes);
  if (src && src.w * src.h > OCR_MAX_PIXELS) return null;
  if (!src) try {
    const bitmap = await createImageBitmap(new Blob([bytes]));
    if (bitmap.width * bitmap.height > OCR_MAX_PIXELS) { bitmap.close(); return null; }
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height), ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, bitmap.width, bitmap.height);
    ctx.drawImage(bitmap, 0, 0);
    const data = ctx.getImageData(0, 0, bitmap.width, bitmap.height).data, gray = new Uint8Array(bitmap.width * bitmap.height);
    for (let i = 0; i < gray.length; i++) gray[i] = (data[i * 4] * 299 + data[i * 4 + 1] * 587 + data[i * 4 + 2] * 114) / 1000;
    src = { gray, w: bitmap.width, h: bitmap.height };
    bitmap.close();
  } catch (_e) {
    throw new ReadRefusal(Unreadable.UNSUPPORTED, "an image this browser cannot decode here");
  }
  let img = src.w > OCR_MAX_WIDTH ? scaled(src, OCR_MAX_WIDTH / src.w) : src;
  /* short lines read better large: up to three times, as wide as allowed */
  const heights = inkLines(inkOf(img.gray), img.w, img.h).map((l) => l.bottom - l.top).sort((a, b) => a - b);
  const typical = heights.length ? heights[Math.floor(heights.length / 2)] : 0;
  if (typical && typical < 36) {
    const up = Math.min(3, 40 / typical, OCR_MAX_WIDTH / img.w);
    if (up > 1.2) img = scaled(img, up);
  }
  return readImage(img.gray, img.w, img.h, referenceGlyphs());
}
