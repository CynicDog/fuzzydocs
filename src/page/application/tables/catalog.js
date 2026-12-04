// SPDX-License-Identifier: Apache-2.0
// Everything the page read, as tables to query with SQL: the documents and folders, each document's parts and blocks,
// the cells of its sheets, every table found in it (also each as a table of its own, `t_1`, `t_2`...), its styles,
// keywords, links, the related pairs, and every element of every XML part. A table is a list of typed columns and its
// rows; the engine (infrastructure/sql) holds them.
//
// The large ones (cells, table_cells, keywords, xml_elements) are made only when a statement names them: most queries
// never need them, and a folder of workbooks can hold millions of cells.

import { CELL_KIND_NAMES, linesOf } from "../../domain/document/index.js";

/**
 * @typedef {{ name: string, type: "int" | "double" | "text" | "bool" | "date" | "timestamp" }} Column
 * @typedef {{ name: string, columns: Column[], rows: unknown[][] }} TableData
 * @typedef {{ name: string, columns: Column[], count: number | null, lazy: boolean, about: string, build?: () => TableData | Promise<TableData> }} TableEntry
 */

const col = (name, type) => ({ name, type });
const timeOf = (s) => {
  const ms = Date.parse(s || "");
  return Number.isFinite(ms) ? ms : null;
};
const SQL_TYPE_OF = { number: "double", date: "date", bool: "bool", text: "text" };

/** The tables the catalog names, with their columns, in the order the Tables view lists them. */
export const CATALOG_COLUMNS = Object.freeze({
  documents: [col("doc_id", "int"), col("path", "text"), col("folder", "text"), col("name", "text"), col("ext", "text"), col("family", "text"), col("size", "double"), col("modified", "timestamp"), col("title", "text"), col("subject", "text"), col("creator", "text"), col("last_modified_by", "text"), col("created", "timestamp"), col("saved", "timestamp"), col("unreadable", "bool"), col("unreadable_why", "text"), col("encoding", "text"), col("chars", "int"), col("terms", "int"), col("tables", "int")],
  folders: [col("path", "text"), col("parent", "text"), col("name", "text"), col("depth", "int"), col("documents", "int")],
  parts: [col("doc_id", "int"), col("part", "text"), col("size", "double"), col("ext", "text")],
  lines: [col("doc_id", "int"), col("line_no", "int"), col("block", "int"), col("text", "text")],
  blocks: [col("doc_id", "int"), col("seq", "int"), col("section", "int"), col("section_role", "text"), col("section_title", "text"), col("type", "text"), col("level", "int"), col("text", "text")],
  cells: [col("doc_id", "int"), col("sheet", "text"), col("sheet_no", "int"), col("row", "int"), col("col", "int"), col("ref", "text"), col("value", "text"), col("kind", "text"), col("num", "double"), col("bold", "bool"), col("style_id", "int")],
  found_tables: [col("table_id", "int"), col("relation", "text"), col("doc_id", "int"), col("source", "text"), col("sheet", "text"), col("slide", "int"), col("range", "text"), col("title", "text"), col("columns", "int"), col("rows", "int"), col("header", "bool"), col("total", "bool"), col("notes", "text"), col("confidence", "double")],
  table_columns: [col("table_id", "int"), col("col_no", "int"), col("name", "text"), col("type", "text"), col("non_empty", "int"), col("distinct_values", "int")],
  table_cells: [col("table_id", "int"), col("row_no", "int"), col("col_no", "int"), col("column_name", "text"), col("value", "text"), col("num", "double")],
  styles: [col("doc_id", "int"), col("kind", "text"), col("style_id", "text"), col("name", "text"), col("based_on", "text"), col("heading", "int"), col("font", "text"), col("size", "double"), col("bold", "bool"), col("italic", "bool"), col("number_format", "text")],
  keywords: [col("doc_id", "int"), col("term", "text"), col("tf", "int"), col("weight", "double")],
  edges: [col("a", "int"), col("b", "int"), col("kind", "text"), col("weight", "double"), col("why", "text")],
  links: [col("doc_id", "int"), col("target", "text"), col("text", "text"), col("to_doc_id", "int")],
  xml_elements: [col("doc_id", "int"), col("part", "text"), col("seq", "int"), col("depth", "int"), col("parent_seq", "int"), col("element", "text"), col("attributes", "text"), col("text", "text")],
});

/** Each document's first table's number: tables are numbered 1, 2, 3... across the folder, in document order. */
export function tableNumbers(docs) {
  const base = new Int32Array(docs.length);
  let n = 0;
  for (let i = 0; i < docs.length; i++) {
    base[i] = n;
    n += (docs[i].tables || []).length;
  }
  return { base, count: n };
}
/** The relation a found table is queried by: t_1, t_2... */
export const tableRelation = (id) => "t_" + id;

/** A number read from a table's cell text: 1,200 and (3.5%) read as numbers; null when it is not one. */
export function cellNumber(s) {
  const t = String(s ?? "").trim().replace(/,/g, "");
  if (!t) return null;
  const neg = /^\(.*\)$/.test(t);
  const m = t.replace(/^\(|\)$/g, "").match(/^([-+]?\d*\.?\d+(?:e[-+]?\d+)?)(%)?$/i);
  if (!m) return null;
  const v = Number(m[1]) / (m[2] ? 100 : 1);
  return neg ? -v : v;
}

/**
 * The catalog of an opened folder.
 * @param {import("../indexing/corpus.js").Corpus} corpus
 * @param {{ xmlElements?: (doc: object, docId: number) => Promise<unknown[][]> }} [hooks] what reads a file again
 * @returns {TableEntry[]}
 */
export function catalogOf(corpus, hooks = {}) {
  const docs = corpus.docs;
  const { base } = tableNumbers(docs);
  const entries = [];
  const eager = (name, rows, about) => entries.push({ name, columns: CATALOG_COLUMNS[name], count: rows.length, lazy: false, about, rows });
  const lazy = (name, count, about, build) => entries.push({ name, columns: CATALOG_COLUMNS[name], count, lazy: true, about, build });
  const folderOf = (p) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");

  eager("documents", docs.map((d, i) => [
    i + 1, d.path, folderOf(d.path), d.name, d.ext, d.family, d.size, d.modified || null,
    d.meta.title || null, d.meta.subject || null, d.meta.creator || null, d.meta.lastModifiedBy || null, timeOf(d.meta.created), timeOf(d.meta.modified),
    !!d.unreadable, d.unreadable ? d.unreadable.why : null, d.encoding || null, d.text.length, (corpus.terms[i] || []).length, (d.tables || []).length,
  ]), "documents");

  const folders = new Map([["", { parent: null, depth: 0, n: 0 }]]);
  for (const d of docs) {
    const parts = d.path.split("/").slice(0, -1);
    folders.get("").n++;
    for (let k = 0; k < parts.length; k++) {
      const path = parts.slice(0, k + 1).join("/");
      if (!folders.has(path)) folders.set(path, { parent: parts.slice(0, k).join("/"), depth: k + 1, n: 0 });
      folders.get(path).n++;
    }
  }
  eager("folders", [...folders].map(([path, f]) => [path, f.parent, path ? path.split("/").pop() : "", f.depth, f.n]), "folders");

  eager("parts", docs.flatMap((d, i) => d.parts.map((p) => [i + 1, p.name, p.size, p.name.includes(".") ? p.name.slice(p.name.lastIndexOf(".") + 1).toLowerCase() : ""])), "parts");

  const blocks = [];
  docs.forEach((d, i) => {
    let seq = 0;
    const walk = (list, section) => {
      for (const b of list) {
        if (b.type === "section") { walk(b.blocks, { no: b.index ?? null, role: b.role, title: b.title || null }); continue; }
        const text = b.type === "list" ? b.items.join("\n") : b.type === "table" ? b.rows.map((r) => r.join("\t")).join("\n") : b.text;
        blocks.push([i + 1, ++seq, section.no, section.role, section.title, b.type, b.level ?? null, text]);
      }
      if (section.notes) blocks.push([i + 1, ++seq, section.no, section.role, section.title, "notes", null, section.notes]);
    };
    for (const b of d.blocks) {
      if (b.type === "section") walk(b.blocks, { no: b.index ?? null, role: b.role, title: b.title || null, notes: b.notes || "" });
      else walk([b], { no: null, role: null, title: null });
    }
  });
  eager("blocks", blocks, "blocks");

  lazy("lines", null, "lines", () => {
    const rows = [];
    docs.forEach((d, i) => { for (const l of linesOf(d.blocks)) rows.push([i + 1, l.line, l.block, l.text]); });
    return rows;
  });

  const cellCount = docs.reduce((n, d) => n + (d.sheets || []).reduce((m, s) => m + s.cells.r.length, 0), 0);
  lazy("cells", cellCount, "cells", () => {
    const rows = [];
    docs.forEach((d, i) => {
      for (const s of d.sheets || []) {
        const c = s.cells;
        for (let k = 0; k < c.r.length; k++) {
          const ref = columnLetters(c.c[k]) + (c.r[k] + 1);
          rows.push([i + 1, s.name, s.index, c.r[k] + 1, c.c[k] + 1, ref, c.v[k], CELL_KIND_NAMES[c.kind[k]] || "text", Number.isNaN(c.num[k]) ? null : c.num[k], !!c.bold[k], c.style[k]]);
        }
      }
    });
    return rows;
  });

  const found = [], columns = [];
  for (const [i, d] of docs.entries()) for (const [k, t] of (d.tables || []).entries()) {
    const id = base[i] + k + 1;
    found.push([id, tableRelation(id), i + 1, t.source, t.sheet ?? null, t.slide ?? null, t.range || null, t.title || null, t.columns.length, t.rows.length, !!t.header, !!t.total, (t.notes || []).join("\n") || null, t.confidence ?? null]);
    for (const [j, c] of t.columns.entries()) {
      const values = t.rows.map((r) => r[j]).filter((v) => v !== "" && v !== null && v !== undefined);
      columns.push([id, j + 1, c.name, c.type, values.length, new Set(values).size]);
    }
  }
  eager("found_tables", found, "found_tables");
  eager("table_columns", columns, "table_columns");
  lazy("table_cells", docs.reduce((n, d) => n + (d.tables || []).reduce((m, t) => m + t.rows.length * t.columns.length, 0), 0), "table_cells", () => {
    const rows = [];
    for (const [i, d] of docs.entries()) for (const [k, t] of (d.tables || []).entries()) {
      const id = base[i] + k + 1;
      for (const [ri, r] of t.rows.entries()) for (const [j, c] of t.columns.entries()) {
        const v = r[j];
        if (v === "" || v === undefined || v === null) continue;
        rows.push([id, ri + 1, j + 1, c.name, v, cellNumber(v)]);
      }
    }
    return rows;
  });

  const styles = [];
  docs.forEach((d, i) => {
    const s = d.styles || {};
    for (const w of s.word || []) styles.push([i + 1, "word-" + (w.type || "style"), w.id, w.name, w.basedOn || null, w.heading || null, w.font || null, w.size ?? null, !!w.bold, !!w.italic, null]);
    (s.formats || []).forEach((f, k) => {
      const font = (s.fonts || [])[f.fontId] || {};
      styles.push([i + 1, "excel-format", String(k), null, null, null, font.name || null, font.size || null, !!font.bold, !!font.italic, f.numFmt || null]);
    });
    for (const [k, f] of (s.fonts || []).entries()) styles.push([i + 1, "excel-font", String(k), f.name || null, null, null, f.name || null, f.size || null, !!f.bold, !!f.italic, null]);
  });
  eager("styles", styles, "styles");

  lazy("keywords", corpus.index ? corpus.index.vectors.reduce((n, v) => n + v.size, 0) : 0, "keywords", () => {
    const rows = [];
    if (!corpus.index) return rows;
    const tf = corpus.terms.map((list) => { const m = new Map(); for (const t of list) m.set(t, (m.get(t) || 0) + 1); return m; });
    for (const [i, v] of corpus.index.vectors.entries()) for (const [t, w] of v) rows.push([i + 1, t, tf[i].get(t) || 0, w]);
    return rows;
  });

  eager("edges", corpus.edges.map((e) => [e.a + 1, e.b + 1, e.kind, e.weight, e.why.join(", ") || null]), "edges");

  const byName = new Map(docs.map((d, i) => [d.name.normalize("NFC").toLowerCase(), i + 1]));
  eager("links", docs.flatMap((d, i) => (d.links || []).map((l) => {
    let name = String(l.target).split(/[?#]/)[0];
    try { name = decodeURIComponent(name); } catch (_e) { /* kept as written */ }
    return [i + 1, l.target, l.text || null, byName.get(name.split(/[\\/]/).pop().normalize("NFC").toLowerCase()) ?? null];
  })), "links");

  lazy("xml_elements", null, "xml_elements", async () => {
    const rows = [];
    if (!hooks.xmlElements) return rows;
    for (let i = 0; i < docs.length; i++) {
      if (docs[i].unreadable || !docs[i].parts.length) continue;
      for (const r of await hooks.xmlElements(docs[i], i + 1)) rows.push(r);
    }
    return rows;
  });

  /* each found table as a table of its own, its columns typed as found */
  for (const [i, d] of docs.entries()) for (const [k, t] of (d.tables || []).entries()) {
    const id = base[i] + k + 1;
    const cols = t.columns.map((c) => col(c.name, SQL_TYPE_OF[c.type] || "text"));
    const rows = t.rows.map((r) => cols.map((c, j) => {
      const v = r[j];
      if (v === "" || v === undefined) return null;
      return c.type === "double" ? cellNumber(v) : c.type === "bool" ? /^(true|1)$/i.test(String(v)) : v;
    }));
    entries.push({ name: tableRelation(id), columns: cols, count: rows.length, lazy: false, about: "found", doc: i, table: k, rows });
  }
  return entries;
}

/** A column's letters: 0 is A. */
function columnLetters(c) {
  let s = "";
  for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/**
 * The names of the lazy tables a statement mentions, so they are made before it runs.
 * @param {string} sql
 * @param {TableEntry[]} entries
 */
export function lazyNamed(sql, entries) {
  const words = new Set(String(sql).toLowerCase().match(/[a-z_][a-z0-9_]*/g) || []);
  return entries.filter((e) => e.lazy && words.has(e.name)).map((e) => e.name);
}
