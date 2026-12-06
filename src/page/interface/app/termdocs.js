// SPDX-License-Identifier: Apache-2.0
// The documents each business term of the dictionary in use is found in: a document holding every word of one of its
// names (its name, its Korean name, its synonyms) exactly, not a near spelling, with the names found in each document: made once for a folder
// and a dictionary, and shared by the side panel's terms and the reader's 용어 tab, so that the two always agree.

import { termNames } from "../../domain/glossary/index.js";
import { phraseCount, phrasePattern } from "../../domain/text/index.js";

let made = null;

/**
 * @param {{ state: { glossary: { terms: any[] } | null }, corpus: any }} app
 * @returns {Map<number, Map<number, Set<string>>> | null} term id → document → the forms matched there
 */
export function termDocs(app) {
  const g = app.state.glossary, c = app.corpus;
  if (!g || !c) return null;
  if (made && made.g === g && made.c === c) return made.by;
  const by = new Map();
  for (const t of g.terms) {
    const docs = new Map();
    for (const n of termNames(t)) for (const r of c.exactMatches(n)) { if (!docs.has(r.doc)) docs.set(r.doc, new Set()); for (const w of r.terms) docs.get(r.doc).add(w); }
    by.set(t.id, docs);
  }
  made = { g, c, by };
  return by;
}

/** How often a term's names (the forms found) are written in a document's text, as phrases: "order" is not counted
    in "border" or in ORDER BY. */
export function termCount(text, forms) {
  let n = 0;
  for (const w of forms) n += phraseCount(String(text || ""), phrasePattern(w));
  return n;
}
