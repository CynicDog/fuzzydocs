// SPDX-License-Identifier: Apache-2.0
// The folder's OCR text corrected before it is indexed (domain/ocr's correctText): toward the dictionary's terms and
// synonyms, then toward the words of the folder's documents not read by OCR. It is done on the page, once every file is
// read, since a correction needs the whole folder's words; the worker's reading is kept as it was.
// - Each image's paragraphs are corrected; each paragraph keeps its corrections (`fixes`: where, what was read, what it
//   was put as) for the reader to mark, and the document keeps its text as read (`doc.ocr.original`).
// - The document's terms are the corrected text's, and the misread words' too, so a search finds either.
// - Done again from the text as read when the dictionary or the setting changes: by the dictionary's own names, not
//   the standard columns its terms are given after (those come from the space this text is in).

import { textOf } from "../../domain/document/index.js";
import { ownNames } from "../../domain/glossary/index.js";
import { correctText } from "../../domain/ocr/index.js";
import { termsOf } from "../../domain/text/index.js";

/* the two-letter pieces a word is found by: a misread word keeps some of its word's */
const piecesOf = (w) => { const s = new Set(), cs = [...w]; for (let i = 0; i + 1 < cs.length; i++) s.add(cs[i] + cs[i + 1]); return s; };

/**
 * @param {import("./corpus.js").Corpus} corpus before its build: `docs` and `terms` side by side
 * @param {{ name: string, korean?: string, synonyms: string[] }[]} dictionary
 * @param {number} reach 0 off; 1 as usual
 * @returns {{ docs: number, fixes: number }}
 */
export function correctOcr(corpus, dictionary, reach = 1) {
  const images = corpus.docs.map((d, i) => (d.family === "image" && !d.unreadable ? i : -1)).filter((i) => i >= 0);
  if (!images.length) return { docs: 0, fixes: 0 };
  /* the known words: the dictionary's, and those of the documents not read by OCR, with how often */
  const dictionaryWords = new Set();
  for (const t of dictionary || []) for (const n of ownNames(t)) for (const w of termsOf(n)) dictionaryWords.add(w);
  const folder = new Map();
  corpus.docs.forEach((d, i) => { if (d.family !== "image") for (const t of corpus.terms[i]) folder.set(t, (folder.get(t) || 0) + 1); });
  const byPiece = new Map();
  for (const w of new Set([...dictionaryWords, ...folder.keys()])) for (const p of piecesOf(w)) { if (!byPiece.has(p)) byPiece.set(p, []); byPiece.get(p).push(w); }
  const candidates = (w) => { const out = new Set(); for (const p of piecesOf(w)) for (const x of byPiece.get(p) || []) out.add(x); return out; };
  const known = { dictionary: dictionaryWords, folder, candidates };
  let fixes = 0;
  for (const i of images) {
    const d = corpus.docs[i];
    if (!d.ocr) d.ocr = { original: d.blocks.map((b) => b.text) };
    const original = d.ocr.original;
    const misread = [];
    d.blocks = original.map((text) => {
      if (!reach) return { type: "paragraph", text };
      const r = correctText(text, known, reach);
      for (const f of r.fixes) misread.push(f.from);
      fixes += r.fixes.length;
      return r.fixes.length ? { type: "paragraph", text: r.text, fixes: r.fixes } : { type: "paragraph", text };
    });
    d.ocr.fixes = d.blocks.flatMap((b, line) => (b.fixes || []).map((f) => ({ line, from: f.from, to: f.to, by: f.by })));
    d.text = textOf(d.blocks, d.meta);
    corpus.terms[i] = [...termsOf(d.text), ...termsOf(misread.join(" "))];
  }
  return { docs: images.length, fixes };
}
