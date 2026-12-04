// SPDX-License-Identifier: Apache-2.0
// The one shape every file becomes, whatever its format: a list of blocks (headings, paragraphs, lists, tables, and
// sections for a slide or a sheet), the document's properties, and its plain text for the index. The reader draws
// the blocks; the index reads the text.

import { Block } from "../vocabulary/index.js";

/**
 * @typedef {{ type: "heading", level: number, text: string }
 *   | { type: "paragraph", text: string }
 *   | { type: "list", items: string[] }
 *   | { type: "code", text: string }
 *   | { type: "table", rows: string[][], header?: boolean, table?: number, title?: string, range?: string, total?: boolean, notes?: string[] }
 *   | { type: "section", role: string, title: string, index?: number, hidden?: boolean, blocks: DocBlock[], notes?: string }} DocBlock
 */

/**
 * @typedef {{ path: string, name: string, ext: string, family: string, size: number, modified: number,
 *   meta: Record<string, string>, blocks: DocBlock[], text: string, parts: { name: string, size: number }[],
 *   links: { target: string, text: string }[], problems: { why: string, detail: string }[],
 *   unreadable: { why: string, detail: string } | null, encoding?: string, tables: object[],
 *   sheets?: { name: string, index: number, hidden: boolean, cells: object, merges: object[] }[], styles?: object }} Doc
 */

/** A sheet cell's kind, by the number the compact cell lists store for it. */
export const CELL_KIND_NAMES = Object.freeze(["text", "number", "date", "bool", "error"]);

/** A cell holds a number when it reads as one: digits with separators, a sign, a decimal point or a percent. */
export function isNumeric(s) {
  return /^[-+(]?[\d.,\s]*\d[\d.,\s]*%?\)?$/.test(String(s).trim());
}

/**
 * A document's plain text, for the index: its properties' title, subject and keywords, then every block's words in
 * order. Number-only table cells are left out; a number is not a word anyone searches a document by.
 * @param {DocBlock[]} blocks
 * @param {Record<string, string>} [meta]
 */
export function textOf(blocks, meta = {}) {
  const out = [];
  for (const k of ["title", "subject", "keywords", "description"]) if (meta[k]) out.push(meta[k]);
  const walk = (list) => {
    for (const b of list) {
      if (b.type === Block.HEADING || b.type === Block.PARAGRAPH || b.type === Block.CODE) out.push(b.text);
      else if (b.type === Block.LIST) out.push(...b.items);
      else if (b.type === Block.TABLE) {
        if (b.title) out.push(b.title);
        for (const row of b.rows) out.push(row.filter((c) => c && !isNumeric(c)).join(" "));
        for (const n of b.notes || []) out.push(n);
      }
      else if (b.type === Block.SECTION) {
        if (b.title) out.push(b.title);
        walk(b.blocks);
        if (b.notes) out.push(b.notes);
      }
    }
  };
  walk(blocks);
  return out.filter(Boolean).join("\n");
}

/**
 * A document, empty, for a file: what every reader fills in.
 * @param {{ path: string, name: string, size: number, modified: number }} file
 * @param {{ family: string, ext: string }} kind
 * @returns {Doc}
 */
export function emptyDoc(file, kind) {
  return { path: file.path, name: file.name, ext: kind.ext, family: kind.family, size: file.size, modified: file.modified, meta: {}, blocks: [], text: "", parts: [], links: [], problems: [], unreadable: null, tables: [] };
}
