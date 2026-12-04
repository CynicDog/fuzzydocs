// SPDX-License-Identifier: Apache-2.0
// A document's lines, in reading order, numbered from 1: what "mentioned at name:line" points to. A heading is a
// line; a paragraph a line per line break; a list item a line; a code block a line per line; a table its title, a line
// per row ("a | b | c") and its notes; a slide or a sheet its title, then its blocks, then its notes.

import { Block } from "../vocabulary/index.js";

/**
 * @param {import("./model.js").DocBlock[]} blocks
 * @returns {{ line: number, block: number, text: string }[]} `block` the block's number in reading order
 */
export function linesOf(blocks) {
  const out = [];
  let block = 0;
  const push = (text) => {
    const t = String(text ?? "").replace(/\s+$/g, "");
    if (t.trim()) out.push({ line: out.length + 1, block, text: t });
  };
  const walk = (list) => {
    for (const b of list) {
      block++;
      if (b.type === Block.HEADING) push(b.text);
      else if (b.type === Block.PARAGRAPH || b.type === Block.CODE) for (const l of String(b.text).split("\n")) push(l);
      else if (b.type === Block.LIST) for (const i of b.items) push(i);
      else if (b.type === Block.TABLE) {
        if (b.title) push(b.title);
        for (const row of b.rows) push(row.join(" | "));
        for (const n of b.notes || []) push(n);
      } else if (b.type === Block.SECTION) {
        if (b.title) push(b.title);
        walk(b.blocks);
        if (b.notes) for (const l of String(b.notes).split("\n")) push(l);
      }
    }
  };
  walk(blocks);
  return out;
}
