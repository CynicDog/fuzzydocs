// SPDX-License-Identifier: Apache-2.0
// How the dictionary's terms are used in the folder read:
// - as column names: every column of every table found (sheets, CSV and TSV, tables in documents), indexed once by its
//   name as data writes it; a term's columns are those named by any of its names, each with the kind of values it
//   holds, how many, how many distinct, a few of them, and whether that kind is the one the term declares;
// - in text: the documents whose text holds any of its names, and how often;
// - spread: across the top folders and the kinds of file, and across its names (which name is used where).
// - near names: columns whose name is a few edits from one of the term's (Levenshtein, a swap of two letters one edit,
//   Hangul counted by its letters), as a misspelling or a variant would be; apart from the columns named exactly.
// The overview needs only the column index; a term's mentions are counted when it is opened.

import { editDistance, editsAllowed, normalName, spelled, termNames, typeKind } from "../../domain/glossary/index.js";

/**
 * @typedef {{ doc: number, table: number, col: number, header: string, kind: string, filled: number, distinct: number,
 *   rows: number, samples: string[], where: string }} ColumnUse
 */

/** Every column of every table found in the documents, by its name as data writes it. */
export function columnIndex(docs) {
  /** @type {Map<string, ColumnUse[]>} */
  const index = new Map();
  docs.forEach((d, i) => {
    (d.tables || []).forEach((t, k) => {
      t.columns.forEach((c, j) => {
        const key = normalName(c.name);
        if (!key) return;
        const values = t.rows.map((r) => r[j]).filter((v) => v !== "" && v !== null && v !== undefined).map(String);
        const where = [t.sheet, t.range].filter(Boolean).join(" ") || (t.slide ? "#" + t.slide : "");
        const use = { doc: i, table: k, col: j, header: c.name, kind: c.type, filled: values.length, distinct: new Set(values).size, rows: t.rows.length, samples: [...new Set(values)].slice(0, 5), where };
        if (!index.has(key)) index.set(key, []);
        index.get(key).push(use);
      });
    });
  });
  return index;
}

/** The columns named by any of a term's names, each with the name it was found by. */
export function columnsOf(term, index) {
  const out = [];
  for (const name of termNames(term)) for (const c of index.get(normalName(name)) || []) out.push({ ...c, by: name });
  return out;
}

/** The columns whose name is near one of a term's names but not it: each with the name it is near and how many edits. */
export function nearColumnsOf(term, index) {
  const names = termNames(term).map((n) => ({ n, s: spelled(n), k: normalName(n) }));
  const exact = new Set(names.map((x) => x.k));
  const out = [];
  for (const [key, uses] of index) {
    if (exact.has(key)) continue;
    const s = key.normalize("NFD");
    let best = null;
    for (const x of names) {
      const allowed = editsAllowed(Math.min(x.s.length, s.length));
      if (!allowed) continue;
      const d = editDistance(s, x.s, allowed);
      if (d <= allowed && (!best || d < best.d)) best = { d, by: x.n };
    }
    if (best) for (const u of uses) out.push({ ...u, by: best.by, distance: best.d });
  }
  return out.sort((a, b) => a.distance - b.distance || (a.header < b.header ? -1 : 1));
}

/** The term a column name is nearest, by edits, if any is near enough: { term, name, distance } or null. */
export function nearestTerm(header, terms) {
  const s = spelled(header);
  let best = null;
  for (const t of terms) {
    for (const n of termNames(t)) {
      const ns = spelled(n), allowed = editsAllowed(Math.min(ns.length, s.length));
      if (!allowed) continue;
      const d = editDistance(s, ns, best ? Math.min(allowed, best.distance) : allowed);
      if (d <= allowed && (!best || d < best.distance)) best = { term: t, name: n, distance: d };
    }
  }
  return best;
}

/** How often each of `needles` (lower case) occurs in `hay` (lower case), at most `cap` each. */
function count(hay, needle, cap = 500) {
  let n = 0;
  for (let at = hay.indexOf(needle); at >= 0 && n < cap; at = hay.indexOf(needle, at + needle.length)) n++;
  return n;
}

const lowered = new WeakMap();
const lowerOf = (doc) => {
  if (!lowered.has(doc)) lowered.set(doc, String(doc.text || "").toLowerCase());
  return lowered.get(doc);
};
const topFolder = (path) => (path.includes("/") ? path.slice(0, path.indexOf("/")) : "");

/**
 * A term's use in full: its columns and how their kinds agree with its type, the documents mentioning it, and the spread
 * of both across folders, kinds of file and its names.
 * @param {import("../../domain/glossary/glossary.js").Term} term
 * @param {{ docs: { path: string, family: string, text: string, unreadable?: object }[] }} corpus
 * @param {Map<string, ColumnUse[]>} index
 */
export function usageOf(term, corpus, index) {
  const docs = corpus.docs, names = termNames(term), declared = typeKind(term.type);
  const columns = columnsOf(term, index);
  for (const c of columns) c.agrees = !declared || c.kind === declared;
  /* mentions: a name of two characters or more, in the text */
  const mentions = [];
  const needles = names.map((n) => n.toLowerCase()).filter((n) => n.length >= 2);
  docs.forEach((d, i) => {
    if (d.unreadable) return;
    const hay = lowerOf(d), by = {};
    let total = 0;
    for (const n of needles) { const k = count(hay, n); if (k) { by[n] = k; total += k; } }
    /* named only once OCR's misreads were corrected: said so */
    const ocr = !!(total && d.ocr && d.ocr.fixes && d.ocr.fixes.some((f) => needles.some((n) => f.to.toLowerCase().includes(n))));
    if (total) mentions.push({ doc: i, count: total, by, ...(ocr ? { ocr: true } : {}) });
  });
  mentions.sort((a, b) => b.count - a.count || a.doc - b.doc);
  /* the spread: each document once, whether it names the term in a column, in text, or both */
  const used = new Map();
  for (const c of columns) used.set(c.doc, (used.get(c.doc) || 0) | 1);
  for (const m of mentions) used.set(m.doc, (used.get(m.doc) || 0) | 2);
  const byFolder = new Map(), byFamily = new Map();
  for (const [d] of used) {
    const f = topFolder(docs[d].path), fam = docs[d].family;
    byFolder.set(f, (byFolder.get(f) || 0) + 1);
    byFamily.set(fam, (byFamily.get(fam) || 0) + 1);
  }
  const byName = names.map((n) => ({ name: n, columns: columns.filter((c) => normalName(c.by) === normalName(n)).length, docs: mentions.filter((m) => m.by[n.toLowerCase()]).length }));
  const kinds = new Map();
  for (const c of columns) kinds.set(c.kind, (kinds.get(c.kind) || 0) + 1);
  return {
    names, declared, columns, mentions, byName, near: nearColumnsOf(term, index),
    byFolder: [...byFolder].sort((a, b) => b[1] - a[1]), byFamily: [...byFamily].sort((a, b) => b[1] - a[1]), kinds: [...kinds].sort((a, b) => b[1] - a[1]),
    documents: used.size, agree: columns.filter((c) => c.agrees).length,
  };
}

/** The column names used in the data that no term names: the most used first, with how many columns and documents. */
export function unknownColumns(terms, index, limit = 30) {
  const known = new Set();
  for (const t of terms) for (const n of termNames(t)) known.add(normalName(n));
  const out = [];
  for (const [key, uses] of index) {
    if (known.has(key)) continue;
    out.push({ header: uses[0].header, columns: uses.length, docs: new Set(uses.map((u) => u.doc)).size });
  }
  const top = out.sort((a, b) => b.columns - a.columns || (a.header < b.header ? -1 : 1)).slice(0, limit);
  /* each with the term it is nearest, if one is near: perhaps a synonym the dictionary lacks, or a misspelling */
  for (const u of top) u.nearest = nearestTerm(u.header, terms);
  return top;
}
