// SPDX-License-Identifier: Apache-2.0
// The documents each business term of the dictionary in use is found in, by the folder's search over its names (its
// name, its Korean name and its synonyms), with the forms the search matched in each document: made once for a folder
// and a dictionary, and shared by the side panel's terms and the reader's 용어 tab, so that the two always agree.

import { termNames } from "../../domain/glossary/index.js";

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
    for (const n of termNames(t)) for (const r of c.search(n, 1000)) { if (!docs.has(r.doc)) docs.set(r.doc, new Set()); for (const w of r.terms) docs.get(r.doc).add(w); }
    by.set(t.id, docs);
  }
  made = { g, c, by };
  return by;
}

/** How often a term's matched forms occur in a document's text. */
export function termCount(text, forms) {
  const lc = String(text || "").toLowerCase();
  let n = 0;
  for (const w of forms) if (w) for (let at = lc.indexOf(w); at >= 0 && n < 100000; at = lc.indexOf(w, at + w.length)) n++;
  return n;
}
