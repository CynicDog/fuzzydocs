// SPDX-License-Identifier: Apache-2.0
// A PDF file read for its text, in this page's own code (ISO 32000-1):
// - its objects: every `n g obj` in the file, in order, a later one of a number standing (an incremental update),
//   with those packed in object streams; its trailer (or cross-reference stream) for the catalog and the info;
// - its pages, in the order of the page tree, each with its resources (inherited when not its own);
// - each page's content: the text operators (Tj, TJ, ' and ") through each font's decoder, lines broken where the
//   text moves down, a space where it moves right or a TJ gap is wide, form XObjects followed; then lines made into
//   paragraphs where the gap between them is wider than the page's usual (its lower quartile of gaps).
// Each page becomes a section of the document. An encrypted file is refused; a page whose fonts cannot be read as
// text (no ToUnicode map) says so, as does a page with no text (a scan, which needs OCR).

import { ReadRefusal } from "../../domain/document/index.js";
import { Unreadable } from "../../domain/vocabulary/index.js";
import { decodeStream } from "./filters.js";
import { fontDecoder } from "./fonts.js";
import { PdfLexer, pdfDate, textString } from "./syntax.js";

const PAGES_MAX = 2000, LINES_MAX = 200000;

/** Whether the bytes begin as a PDF does (within its first kilobyte). */
export function isPdf(b) {
  const head = String.fromCharCode(...b.subarray(0, Math.min(1024, b.length)));
  return head.includes("%PDF-");
}

/** Every object of the file by number, and the trailers found. */
async function objectsOf(b) {
  const objects = new Map(), trailers = [];
  const text = new TextDecoder("latin1").decode(b);
  const re = /(\d+)\s+(\d+)\s+obj\b/g;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const lx = new PdfLexer(b, m.index + m[0].length);
    let v;
    try { v = lx.object(); } catch (_e) { continue; }
    objects.set(Number(m[1]), v);
    if (v && v.dict && v.dict.Type === "/XRef") trailers.push(v.dict);
    re.lastIndex = Math.max(re.lastIndex, lx.pos);
  }
  for (let at = text.indexOf("trailer"); at >= 0; at = text.indexOf("trailer", at + 7)) {
    try { const d = new PdfLexer(b, at + 7).object(); if (d && typeof d === "object") trailers.push(d); } catch (_e) { /* a broken trailer */ }
  }
  const resolve = (v, depth = 0) => (v && typeof v === "object" && "ref" in v && depth < 32 ? resolve(objects.get(v.ref), depth + 1) : v);
  /* the objects packed in object streams, where no plain object of the number stands */
  for (const v of [...objects.values()]) {
    if (!v || !v.dict || v.dict.Type !== "/ObjStm") continue;
    const data = await decodeStream(v, resolve);
    if (!data) continue;
    const n = resolve(v.dict.N) || 0, first = resolve(v.dict.First) || 0, head = new PdfLexer(data);
    const pairs = [];
    for (let k = 0; k < n; k++) { const num = head.token(), off = head.token(); if (typeof num === "number" && typeof off === "number") pairs.push([num, off]); }
    for (const [num, off] of pairs) {
      if (objects.has(num)) continue;
      try { objects.set(num, new PdfLexer(data, first + off).object()); } catch (_e) { /* a broken entry */ }
    }
  }
  return { objects, trailers, resolve };
}

/** The pages in order, each with its resources. */
function pagesOf(root, resolve) {
  const out = [], seen = new Set();
  const walk = (node, inherited, depth) => {
    const n = resolve(node);
    if (!n || typeof n !== "object" || seen.has(n) || depth > 64 || out.length >= PAGES_MAX) return;
    seen.add(n);
    const resources = resolve(n.Resources) || inherited;
    if (n.Type === "/Pages" || Array.isArray(resolve(n.Kids))) { for (const k of resolve(n.Kids) || []) walk(k, resources, depth + 1); return; }
    out.push({ page: n, resources });
  };
  walk(resolve(root && root.Pages), null, 0);
  return out;
}

/** The text of one content stream: lines, each with the height it sits at. */
async function textOfContent(data, resources, ctx, depth = 0) {
  const { resolve } = ctx;
  const fonts = resolve(resources && resources.Font) || {}, xobjects = resolve(resources && resources.XObject) || {};
  const lines = [];
  /* the size text is drawn at: the font's size by the text matrix's scale; where the pen is across, where the line
     began, and where the last text ended, so a gap between runs is a space and glyphs side by side are a word */
  let line = "", y = null, tfSize = 12, scale = 1, size = 12, lead = 0, decoder = null, lastY = null;
  let x = 0, lineX = 0, endX = null;
  const breakLine = () => { if (line.trim()) lines.push({ text: line.replace(/\s+/g, " ").trim(), y: lastY ?? y ?? 0 }); line = ""; endX = null; };
  const moveTo = (ny) => { if (y !== null && Math.abs(ny - y) > size * 0.45) breakLine(); y = ny; };
  const show = (bytes) => {
    if (!decoder) return;
    const text = decoder.decode(bytes);
    if (line && endX !== null && !line.endsWith(" ") && !text.startsWith(" ") && (x - endX > size * 0.18 || x < endX - size * 1.5)) line += " ";
    line += text;
    x += (decoder.width(bytes) / 1000) * size;
    endX = x;
    lastY = y;
  };
  const lx = new PdfLexer(data), ops = [];
  for (let t = lx.token(); t !== null && lines.length < LINES_MAX; t = lx.token()) {
    if (t === "[") { lx.pos--; ops.push(lx.object()); continue; }
    if (t === "<<") { lx.pos -= 2; ops.push(lx.object()); continue; }
    if (!t.kw) { ops.push(t); continue; }
    const op = t.kw;
    if (op === "BI") {
      /* an inline image: skipped to its EI */
      const at = new TextDecoder("latin1").decode(data.subarray(lx.pos)).search(/\sEI(\s|$)/);
      lx.pos = at < 0 ? data.length : lx.pos + at + 3;
    } else if (op === "Tf") {
      tfSize = Math.abs(ops[ops.length - 1]) || tfSize;
      size = tfSize * scale;
      const name = ops[ops.length - 2];
      decoder = await ctx.decoderOf(typeof name === "string" ? resolve(fonts[name.slice(1)]) : null);
    } else if (op === "Td" || op === "TD") {
      const tx = ops[ops.length - 2] || 0, ty = ops[ops.length - 1] || 0;
      if (op === "TD") lead = -ty * scale;
      if (ty) moveTo((y ?? 0) + ty * scale);
      lineX += tx * scale;
      x = lineX;
    } else if (op === "Tm") {
      const e = ops[ops.length - 2], f = ops[ops.length - 1], a = ops[ops.length - 6], d = ops[ops.length - 3];
      if (typeof a === "number" && typeof d === "number") { scale = Math.abs(d) || Math.abs(a) || 1; size = tfSize * scale; }
      if (typeof f === "number") moveTo(f);
      if (typeof e === "number") { lineX = e; x = e; }
    } else if (op === "TL") lead = (ops[ops.length - 1] || 0) * scale || lead;
    else if (op === "T*") { moveTo((y ?? 0) - (lead || size)); x = lineX; }
    else if (op === "Tj") show(ops[ops.length - 1] instanceof Uint8Array ? ops[ops.length - 1] : new Uint8Array(0));
    else if (op === "'" || op === '"') { moveTo((y ?? 0) - (lead || size)); x = lineX; const s = ops[ops.length - 1]; if (s instanceof Uint8Array) show(s); }
    else if (op === "TJ") {
      const arr = ops[ops.length - 1];
      if (Array.isArray(arr)) for (const v of arr) {
        if (v instanceof Uint8Array) show(v);
        else if (typeof v === "number") x -= (v / 1000) * size;
      }
    } else if (op === "ET") lastY = y;
    else if (op === "Do" && depth < 3) {
      const x = resolve(xobjects[String(ops[ops.length - 1]).slice(1)]);
      if (x && x.dict && x.dict.Subtype === "/Form") {
        const inner = await ctx.bytesOf(x);
        if (inner) { breakLine(); lines.push(...(await textOfContent(inner, resolve(x.dict.Resources) || resources, ctx, depth + 1))); }
      }
    }
    ops.length = 0;
  }
  breakLine();
  return lines;
}

/** Lines into paragraphs: a new one where the gap down is wider than the page's usual gap. */
function paragraphsOf(lines) {
  const gaps = [];
  for (let i = 1; i < lines.length; i++) { const g = lines[i - 1].y - lines[i].y; if (g > 0) gaps.push(g); }
  gaps.sort((a, b) => a - b);
  /* the usual gap: the lower quartile, so a page of few lines is not misled by its paragraph gaps */
  const usual = gaps.length ? gaps[Math.floor(gaps.length / 4)] : 0;
  const out = [];
  let cur = "";
  lines.forEach((l, i) => {
    const gap = i ? lines[i - 1].y - l.y : 0;
    if (cur && (gap <= 0 || gap > usual * 1.5 || !usual)) { out.push(cur); cur = ""; }
    cur = cur ? (cur.endsWith("-") ? cur.slice(0, -1) + l.text : cur + " " + l.text) : l.text;
  });
  if (cur) out.push(cur);
  return out;
}

/**
 * Reads a PDF's text: one section a page, its paragraphs; the info as meta; problems for pages without text.
 * @param {Uint8Array} b
 */
export async function readPdf(b) {
  if (!isPdf(b)) throw new ReadRefusal(Unreadable.DAMAGED, "not a PDF");
  const { trailers, resolve } = await objectsOf(b);
  const trailer = [...trailers].reverse().find((t) => t.Root) || {};
  if (trailer.Encrypt || trailers.some((t) => t.Encrypt)) throw new ReadRefusal(Unreadable.PROTECTED, "an encrypted PDF");
  const root = resolve(trailer.Root);
  if (!root) throw new ReadRefusal(Unreadable.DAMAGED, "no catalog");
  const info = resolve(trailer.Info) || {};
  const meta = { title: textString(resolve(info.Title)), creator: textString(resolve(info.Author)), subject: textString(resolve(info.Subject)), created: pdfDate(resolve(info.CreationDate)), modified: pdfDate(resolve(info.ModDate)) };
  const decoders = new Map(), problems = [];
  let unreadableFonts = 0;
  const bytesOf = async (s) => (s && s.data ? decodeStream(s, resolve) : null);
  const ctx = {
    resolve, bytesOf,
    decoderOf: async (font) => {
      if (!font) return null;
      if (!decoders.has(font)) {
        const d = await fontDecoder(font, resolve, bytesOf);
        if (!d.readable) unreadableFonts++;
        decoders.set(font, d);
      }
      return decoders.get(font);
    },
  };
  const blocks = [];
  let empty = 0;
  const pages = pagesOf(root, resolve);
  for (const [k, { page, resources }] of pages.entries()) {
    const c = resolve(page.Contents), streams = Array.isArray(c) ? c.map(resolve) : [c];
    const parts = [];
    for (const s of streams) { const d = await bytesOf(s); if (d) parts.push(d); }
    const all = new Uint8Array(parts.reduce((n, p) => n + p.length + 1, 0));
    let at = 0;
    for (const p of parts) { all.set(p, at); at += p.length; all[at++] = 10; }
    const lines = await textOfContent(all, resources, ctx);
    const paras = paragraphsOf(lines);
    if (!paras.length) empty++;
    blocks.push({ type: "section", role: "page", title: "", index: k + 1, blocks: paras.map((p) => ({ type: "paragraph", text: p })) });
  }
  if (unreadableFonts) problems.push({ why: Unreadable.UNSUPPORTED, detail: "pdf fonts without ToUnicode" });
  if (pages.length && empty === pages.length) problems.push({ why: Unreadable.SCANNED, detail: String(empty) });
  return { blocks, meta, problems, pages: pages.length };
}
