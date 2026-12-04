// SPDX-License-Identifier: Apache-2.0
// Every table of a document in one list, whatever its format. A sheet's tables come found (./detect.js); a Word,
// PowerPoint or Markdown table, and a CSV or TSV file, is a table as written, its first row its header, its columns'
// types read from its text. Each table block names its table by its place in the list (`block.table`).

import { Block } from "../vocabulary/index.js";
import { typesOfRows } from "./detect.js";

/** The names of a header row: unique, none empty. */
function headerNames(row, width) {
  const used = new Map();
  return Array.from({ length: width }, (_v, c) => {
    let name = String((row && row[c]) || "").replace(/\s+/g, " ").trim() || "column_" + (c + 1);
    const n = used.get(name) || 0;
    used.set(name, n + 1);
    if (n) name += "_" + (n + 1);
    return name;
  });
}

/**
 * The document's tables, `sheetTables` (found by the Excel reader) first in their places, the rest made from the
 * blocks. Sets `block.table` on each table block.
 * @param {import("../document/model.js").DocBlock[]} blocks
 * @param {string} source "word", "powerpoint", "markdown", "csv", "tsv" or "excel"
 * @param {import("./detect.js").FoundTable[]} [sheetTables]
 * @returns {import("./detect.js").FoundTable[]}
 */
export function collectTables(blocks, source, sheetTables = []) {
  const out = [];
  const walk = (list, place) => {
    for (const b of list) {
      if (b.type === Block.SECTION) walk(b.blocks, b.role === "slide" ? { slide: b.index } : b.role === "sheet" ? { sheet: b.title } : place);
      else if (b.type === Block.TABLE) {
        if (b.table !== undefined && sheetTables[b.table]) {
          const found = sheetTables[b.table];
          b.table = out.length;
          out.push(found);
          continue;
        }
        const width = b.rows.reduce((w, r) => Math.max(w, r.length), 0);
        if (!width || !b.rows.length) continue;
        const header = b.header !== false && b.rows.length > 1;
        const data = header ? b.rows.slice(1) : b.rows;
        const types = typesOfRows(data);
        b.table = out.length;
        out.push({
          source, ...place, title: "", range: "", header,
          columns: headerNames(header ? b.rows[0] : null, width).map((name, i) => ({ name, type: types[i] || "text" })),
          rows: data.map((r) => Array.from({ length: width }, (_v, i) => r[i] ?? "")),
          total: false, notes: [], confidence: header ? 0.9 : 0.6,
        });
      }
    }
  };
  walk(blocks, {});
  return out;
}
