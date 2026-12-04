// SPDX-License-Identifier: Apache-2.0
// Comma- and tab-separated values (RFC 4180): a field in double quotes may hold the separator, a line break, and a
// doubled quote for a quote. A file is one table, its first row the header; reading stops at CELL_MAX cells, as a
// workbook's does.

import { Block } from "../../domain/vocabulary/index.js";

/** The most cells read from one file. */
export const DELIMITED_CELL_MAX = 200000;

/**
 * @param {string} text
 * @param {string} sep "," or "\t"
 * @returns {{ rows: string[][], cut: boolean }}
 */
export function parseDelimited(text, sep) {
  const rows = [];
  let row = [], field = "", quoted = false, cells = 0, cut = false;
  const s = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const endField = () => { row.push(field); field = ""; cells++; };
  const endRow = () => { endField(); if (!(row.length === 1 && row[0] === "")) rows.push(row); row = []; };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += c;
    } else if (c === '"' && field === "") quoted = true;
    else if (c === sep) endField();
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      endRow();
      if (cells >= DELIMITED_CELL_MAX) { cut = true; break; }
    } else field += c;
  }
  if (!cut && (field !== "" || row.length)) endRow();
  return { rows, cut };
}

/**
 * The blocks of a CSV or TSV file: one table.
 * @param {string} text
 * @param {string} sep
 */
export function delimitedBlocks(text, sep) {
  const { rows, cut } = parseDelimited(text, sep);
  const width = rows.reduce((w, r) => Math.max(w, r.length), 0);
  for (const r of rows) while (r.length < width) r.push("");
  return { blocks: rows.length ? [{ type: Block.TABLE, rows, header: true }] : [], cut };
}
