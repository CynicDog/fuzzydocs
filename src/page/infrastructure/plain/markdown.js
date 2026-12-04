// SPDX-License-Identifier: Apache-2.0
// Markdown read into blocks: ATX headings (`#` to `######`), paragraphs, bullet and numbered lists, fenced code and
// pipe tables. Inline marks are dropped from the text (`**bold**` reads "bold", `[text](url)` reads "text", the link
// kept); what is not one of these blocks is kept as paragraph text, so nothing written is lost.

import { Block } from "../../domain/vocabulary/index.js";

/** A line's inline marks taken out, links collected. */
function inline(s, links) {
  return s
    .replace(/!\[([^\]]*)\]\(([^)]*)\)/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)\s]*)[^)]*\)/g, (_m, text, url) => { links.push({ target: url, text }); return text; })
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(^|[^*\w])[*_]([^*_\n]+)[*_](?=[^*\w]|$)/g, "$1$2")
    .replace(/`([^`]+)`/g, "$1")
    .trim();
}

const cellsOf = (line) => line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

/**
 * @param {string} text
 * @returns {{ blocks: import("../../domain/document/model.js").DocBlock[], links: { target: string, text: string }[] }}
 */
export function markdownBlocks(text) {
  const lines = text.replace(/\r\n?/g, "\n").split("\n"), blocks = [], links = [];
  let para = [];
  const endPara = () => { if (para.length) blocks.push({ type: Block.PARAGRAPH, text: para.map((l) => inline(l, links)).join("\n") }); para = []; };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fence = line.match(/^\s*(```|~~~)/);
    if (fence) {
      endPara();
      const code = [];
      for (i++; i < lines.length && !lines[i].trim().startsWith(fence[1]); i++) code.push(lines[i]);
      blocks.push({ type: Block.CODE, text: code.join("\n") });
      continue;
    }
    const h = line.match(/^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (h) { endPara(); blocks.push({ type: Block.HEADING, level: h[1].length, text: inline(h[2], links) }); continue; }
    if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[i + 1])) {
      endPara();
      const rows = [cellsOf(line).map((c) => inline(c, links))];
      for (i += 2; i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i]); i++) rows.push(cellsOf(lines[i]).map((c) => inline(c, links)));
      i--;
      blocks.push({ type: Block.TABLE, rows, header: true });
      continue;
    }
    const li = line.match(/^\s*(?:[-*+]|\d+[.)])\s+(.*)$/);
    if (li) {
      endPara();
      const last = blocks[blocks.length - 1];
      const item = inline(li[1], links);
      if (last && last.type === Block.LIST && last.open) last.items.push(item);
      else blocks.push({ type: Block.LIST, items: [item], open: true });
      continue;
    }
    if (!line.trim()) { endPara(); const last = blocks[blocks.length - 1]; if (last && last.open) delete last.open; continue; }
    para.push(line);
  }
  endPara();
  for (const b of blocks) delete b.open;
  return { blocks, links };
}

/**
 * Plain text read into paragraphs, one a run of lines between blank lines.
 * @param {string} text
 */
export function textBlocks(text) {
  return text.replace(/\r\n?/g, "\n").split(/\n\s*\n/).map((p) => p.replace(/\s+$/g, "")).filter((p) => p.trim()).map((p) => ({ type: Block.PARAGRAPH, text: p }));
}
