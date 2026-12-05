// SPDX-License-Identifier: Apache-2.0
// Every passage of the folder as JSON Lines, for use elsewhere (a search index, an embedding job, an AI's context):
// one object a line, with the file, the passage's place and first line, the document's date and author, the text, and
// the dictionary's terms found in it.

import { normalName, termNames } from "../../domain/glossary/index.js";

/**
 * @param {import("./corpus.js").Corpus} corpus
 * @param {import("../../domain/glossary/glossary.js").Term[]} [terms] the dictionary in use
 * @param {(text: string) => string} [mask] the sensitive values masked (domain/privacy), unless masking is off
 * @returns {string}
 */
export function passagesJsonl(corpus, terms = [], mask = (s) => s) {
  /* each term by its names as matched: spaces and punctuation aside, two characters or more */
  const names = terms.map((t) => ({ t, keys: termNames(t).map(normalName).filter((k) => k.length >= 2) }));
  const lines = [];
  corpus.docs.forEach((d, i) => {
    if (d.unreadable) return;
    const m = d.meta || {}, date = m.modified || m.created || (d.modified ? new Date(d.modified).toISOString() : "");
    for (const p of corpus.passages(i)) {
      const key = normalName(p.text);
      const found = names.filter((x) => x.keys.some((k) => key.includes(k))).map((x) => x.t.name);
      /* an image's passage: the words OCR misread, and what they were corrected to */
      const ocr = d.ocr && d.ocr.fixes ? d.ocr.fixes.filter((f) => p.text.includes(f.to)).map((f) => ({ read: mask(f.from), as: mask(f.to) })) : [];
      lines.push(JSON.stringify({ file: d.path, place: p.place, line: p.place.line, date, author: m.lastModifiedBy || m.creator || "", text: mask(p.text), terms: found, ...(ocr.length ? { ocr } : {}) }));
    }
  });
  return lines.join("\n") + (lines.length ? "\n" : "");
}
