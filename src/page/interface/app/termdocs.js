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
  /* kept while the names are the same: a dictionary given its standards again is a new object with the same names */
  const key = namesKey(g);
  if (made && made.c === c && (made.g === g || made.key === key)) { made.g = g; return made.by; }
  const by = new Map();
  for (const t of g.terms) {
    const docs = new Map();
    /* the dictionary's own documents (read beside the folder) left out: they name every term */
    for (const n of termNames(t)) for (const r of c.exactMatches(n)) { if (c.docs[r.doc].dictionary) continue; if (!docs.has(r.doc)) docs.set(r.doc, new Set()); for (const w of r.terms) docs.get(r.doc).add(w); }
    by.set(t.id, docs);
  }
  made = { g, c, key, by };
  return by;
}

const namesKey = (g) => g.terms.map((t) => `${t.id}\u0001${termNames(t).join("\u0002")}`).join("\u0003");

/**
 * The terms of one document, with the names found in it: what the reader's 용어 tab shows. From the folder's term
 * index when it is made; otherwise from this document alone, so that opening the tab never waits for every term to be
 * found across the folder.
 * @param {{ state: { glossary: { terms: any[] } | null }, corpus: any }} app
 * @param {number} d
 * @returns {Map<number, Set<string>> | null} term id → the names found
 */
export function termsInDoc(app, d) {
  const g = app.state.glossary, c = app.corpus;
  if (!g || !c) return null;
  const out = new Map();
  if (made && made.c === c && (made.g === g || made.key === namesKey(g))) {
    for (const t of g.terms) { const m = made.by.get(t.id); if (m && m.has(d)) out.set(t.id, m.get(d)); }
    return out;
  }
  for (const t of g.terms) {
    const forms = new Set();
    for (const n of termNames(t)) if (c.exactIn(n, d)) forms.add(String(n).toLowerCase());
    if (forms.size) out.set(t.id, forms);
  }
  return out;
}

/** One term's documents, with the names found in each: from the folder's term index when made, else found now. */
export function docsOfTerm(app, t) {
  const c = app.corpus, g = app.state.glossary;
  if (!c) return new Map();
  if (made && made.c === c && g && (made.g === g || made.key === namesKey(g)) && made.by.has(t.id)) return made.by.get(t.id);
  const docs = new Map();
  for (const n of termNames(t)) for (const r of c.exactMatches(n)) { if (!docs.has(r.doc)) docs.set(r.doc, new Set()); for (const w of r.terms) docs.get(r.doc).add(w); }
  return docs;
}

/** How often a term's names (the forms found) are written in a document's text, as phrases: "order" is not counted
    in "border" or in ORDER BY. */
export function termCount(text, forms) {
  let n = 0;
  for (const w of forms) n += phraseCount(String(text || ""), phrasePattern(w));
  return n;
}
