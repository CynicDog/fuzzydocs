// SPDX-License-Identifier: Apache-2.0
// The corpus counted by the dictionary, as a pivot table in the manner of Power BI's matrix:
// - **Rows** are the dictionary's own layers, outermost first, down to its terms: 대분류 › 중분류 › … › 용어. A row opens
//   to the layer under it and folds back (drill down and up).
// - **Columns** are a dimension of the corpus: the folders (a folder opens to its subfolders), the kinds of file, or the
//   year a file was changed (a year opens to its months).
// - **Cells** count, for the terms under the row and the files under the column: the documents that use them (as a
//   column's name or in their text), the columns they name, or the documents whose text mentions them.
// A row is a set of terms; its documents are the union of theirs, so a document using two terms of a 소분류 counts once
// for it. The columns are ranked by their totals, the first `maxCols` shown and the rest gathered in one.

import { normalName, termNames } from "../../domain/glossary/index.js";
import { termsOf } from "../../domain/text/index.js";

/**
 * How each term is used: the documents naming it as a column (and how many such columns each has), and those whose
 * text holds one of its names (each name's words all in the document, through the index's postings).
 * @param {import("../../domain/glossary/glossary.js").Term[]} terms
 * @param {{ docs: any[], index: { postings: Map<string, Int32Array> } }} corpus
 * @param {Map<string, { doc: number }[]>} colIndex application/glossary's columnIndex
 * @returns {Map<number, { columns: Map<number, number>, mentions: Set<number> }>}
 */
export function termUses(terms, corpus, colIndex) {
  const out = new Map();
  for (const t of terms) {
    const columns = new Map(), mentions = new Set();
    for (const name of termNames(t)) {
      for (const c of colIndex.get(normalName(name)) || []) columns.set(c.doc, (columns.get(c.doc) || 0) + 1);
      const words = [...new Set(termsOf(name))];
      if (!words.length || !corpus.index) continue;
      let docs = null;
      for (const w of words) {
        const p = corpus.index.postings.get(w);
        if (!p) { docs = new Set(); break; }
        docs = docs ? new Set([...p].filter((d) => docs.has(d))) : new Set(p);
      }
      /* the dictionary's own documents (read beside the folder) are not its use */
      for (const d of docs || []) if (!corpus.docs[d].dictionary) mentions.add(d);
    }
    out.set(t.id, { columns, mentions });
  }
  return out;
}

/**
 * A document's place along a column dimension, outermost first: its folders, its kind, or its year and month. With
 * `files`, the folders end in the file itself (a folder opens to its subfolders and its files).
 */
export function columnPath(doc, dim, files = false) {
  if (dim === "family") return [doc.family || "none"];
  if (dim === "year") {
    if (!doc.modified) return ["—"];
    const d = new Date(doc.modified);
    return [String(d.getFullYear()), `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`];
  }
  const parts = doc.path.split("/").slice(0, -1);
  const folders = parts.length ? parts.map((_p, i) => parts.slice(0, i + 1).join("/")) : ["."];
  return files ? [...folders, doc.path] : folders;
}

/**
 * The pivot table.
 * @param {{ levels: { name: string }[], terms: import("../../domain/glossary/glossary.js").Term[], uses: ReturnType<typeof termUses>, docs: any[],
 *   measure?: "docs" | "columns" | "mentions", dim?: "folder" | "family" | "year", rowsOpen?: Set<string>, colsOpen?: Set<string>, maxCols?: number, files?: boolean }} o
 */
export function pivotTable(o) {
  const measure = o.measure || "docs", dim = o.dim || "folder", rowsOpen = o.rowsOpen || new Set(), colsOpen = o.colsOpen || new Set(), maxCols = o.maxCols ?? 12;
  const depthOf = o.levels.length;
  /* a document's weight for one term: 1 when it uses the term (docs), its columns naming it (columns), 1 when it mentions it */
  const weightOf = (u) => {
    const w = new Map();
    if (measure === "columns") for (const [d, n] of u.columns) w.set(d, n);
    else if (measure === "mentions") for (const d of u.mentions) w.set(d, 1);
    else { for (const d of u.columns.keys()) w.set(d, 1); for (const d of u.mentions) w.set(d, 1); }
    return w;
  };
  const termWeights = new Map(o.terms.map((t) => [t.id, weightOf(o.uses.get(t.id) || { columns: new Map(), mentions: new Set() })]));
  /* a row's documents: the union of its terms' (a document once, at its largest weight; columns add up) */
  const rowWeights = (terms) => {
    const w = new Map();
    for (const t of terms) for (const [d, n] of termWeights.get(t.id)) w.set(d, measure === "columns" ? (w.get(d) || 0) + n : Math.max(w.get(d) || 0, n));
    return w;
  };

  /* the rows: the layers' groups in the dictionary's order (as first met), then the terms, as far as they are open */
  const rows = [];
  const walk = (prefix, terms, depth) => {
    if (depth >= depthOf || terms.every((t) => (t.path[depth] || "") === "")) {
      for (const t of terms.filter((x) => (x.path[depth] || "") === "" || depth >= depthOf)) rows.push({ key: "t:" + t.id, depth, label: t.name, term: t.id, terms: [t], kids: false, open: false });
      if (depth >= depthOf) return;
    }
    const groups = new Map();
    for (const t of terms) { const g = t.path[depth] || ""; if (!g) continue; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(t); }
    for (const [g, ts] of groups) {
      const key = [...prefix, g].join("\u0000"), open = rowsOpen.has(key);
      rows.push({ key, depth, label: g, level: o.levels[depth] ? o.levels[depth].name : "", terms: ts, kids: true, open });
      if (open) walk([...prefix, g], ts, depth + 1);
    }
  };
  walk([], o.terms, 0);

  /* the columns: the dimension's top values by their totals over every term, the open ones with their children */
  const all = rowWeights(o.terms);
  const paths = new Map();
  for (const d of all.keys()) paths.set(d, columnPath(o.docs[d], dim, o.files));
  const totals = new Map();
  for (const [d, w] of all) for (const k of paths.get(d)) totals.set(k, (totals.get(k) || 0) + w);
  /* each column's children, from the documents' paths once (a path's steps are keys of their own: folder/sub) */
  const children = new Map();
  for (const p of paths.values()) for (let i = 0; i < p.length; i++) { const parent = i ? p[i - 1] : ""; if (!children.has(parent)) children.set(parent, new Set()); children.get(parent).add(p[i]); }
  const kidsOf = (parent) => [...(children.get(parent) || [])];
  const label = (k) => (dim === "folder" ? k.split("/").pop() : k);
  const cols = [];
  const top = kidsOf("").sort((a, b) => totals.get(b) - totals.get(a) || (a < b ? -1 : 1));
  const shown = top.slice(0, maxCols), rest = top.slice(maxCols);
  const addCol = (k, depth) => {
    const open = colsOpen.has(k), kids = children.has(k);
    cols.push({ key: k, depth, label: label(k), kids, open });
    if (open && kids) for (const c of kidsOf(k).sort((a, b) => totals.get(b) - totals.get(a) || (a < b ? -1 : 1)).slice(0, maxCols)) addCol(c, depth + 1);
  };
  for (const k of shown) addCol(k, 0);
  if (rest.length) cols.push({ key: "\u0001rest", depth: 0, label: "", rest: rest.length, keys: rest, kids: false, open: false });
  const restSet = new Set(rest);

  /* the cells: a row's documents counted under each column (a column is its documents whose path passes through it) */
  const fill = (w) => {
    const values = new Map();
    let total = 0;
    for (const [d, n] of w) {
      total += n;
      const p = paths.get(d) || columnPath(o.docs[d], dim, o.files);
      for (const k of p) values.set(k, (values.get(k) || 0) + n);
      if (restSet.has(p[0])) values.set("\u0001rest", (values.get("\u0001rest") || 0) + n);
    }
    return { values, total };
  };
  for (const r of rows) Object.assign(r, fill(rowWeights(r.terms)));
  const grand = fill(all);
  let max = 0;
  for (const r of rows) for (const c of cols) max = Math.max(max, r.values.get(c.key) || 0);
  return { rows, cols, total: grand, max, measure, dim };
}

/**
 * The documents of one cell: the row's terms' documents under the column (null for every column), most used first.
 * @param {{ uses: ReturnType<typeof termUses>, docs: any[], measure?: string, dim?: string, files?: boolean }} o
 * @param {{ terms: { id: number }[] }} row
 * @param {{ key: string, keys?: string[] } | null} col
 */
export function pivotCell(o, row, col) {
  const docs = new Map(), add = (d, n) => docs.set(d, (docs.get(d) || 0) + n);
  for (const term of row.terms) {
    const u = o.uses.get(term.id);
    if (!u) continue;
    if (o.measure !== "mentions") for (const [d, n] of u.columns) add(d, n);
    if (o.measure !== "columns") for (const d of u.mentions) add(d, 0.5);
  }
  const under = (d) => { if (!col) return true; const p = columnPath(o.docs[d], o.dim || "folder", o.files); return col.keys ? col.keys.includes(p[0]) : p.includes(col.key); };
  return [...docs].filter(([d]) => under(d)).sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([d]) => d);
}
