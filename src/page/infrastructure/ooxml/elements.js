// SPDX-License-Identifier: Apache-2.0
// Every element of every XML part of an Office file, a row each, for the xml_elements table: its part, its place in
// document order, its depth and its parent's place, its qualified name, its attributes (as JSON), and the text directly
// inside it. A file gives at most ELEMENTS_MAX rows; a worksheet of a million cells would give millions.

import { saxParse } from "../xml/index.js";
import { zipOpen, zipText } from "../zip/index.js";

/** The most elements read from one file. */
export const ELEMENTS_MAX = 300000;

/**
 * @param {Uint8Array} bytes the file
 * @param {number} docId
 * @returns {Promise<unknown[][]>} [doc_id, part, seq, depth, parent_seq, element, attributes, text]
 */
export async function xmlElementRows(bytes, docId) {
  const zip = zipOpen(bytes);
  const rows = [];
  for (const e of zip.entries) {
    if (!/\.(xml|rels)$/i.test(e.name) || rows.length >= ELEMENTS_MAX) continue;
    const stack = [];
    let seq = 0;
    saxParse(await zipText(zip, e), {
      open(_local, attrs, qname) {
        if (rows.length >= ELEMENTS_MAX) return false;
        seq++;
        const parent = stack.length ? rows[stack[stack.length - 1]][2] : null;
        rows.push([docId, e.name, seq, stack.length, parent, qname, Object.keys(attrs).length ? JSON.stringify(attrs) : null, null]);
        stack.push(rows.length - 1);
      },
      close() { stack.pop(); },
      text(s) {
        const t = s.trim();
        if (!t || !stack.length) return;
        const row = rows[stack[stack.length - 1]];
        row[7] = row[7] === null ? t : row[7] + t;
      },
    });
  }
  return rows;
}
