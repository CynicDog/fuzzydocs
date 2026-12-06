// SPDX-License-Identifier: Apache-2.0
// A dictionary's README, Markdown drawn as HTML: ATX headings, paragraphs, bullet and numbered lists (a line indented
// under an item goes on with it), pipe tables, fenced code, quotes and rules; inline, `code`, **bold**, *italic* and
// [links](https://...), which open in a new tab. Everything is escaped first, so a README writes no markup of its own,
// and a link goes only to http, https or mailto.

import { esc } from "../app/index.js";

/** A line's inline marks, drawn: code first, so what is inside it is kept as written. */
function mdInline(s) {
  return String(s).split(/(`[^`]+`)/).map((part) => {
    if (/^`[^`]+`$/.test(part)) return `<code>${esc(part.slice(1, -1))}</code>`;
    return esc(part)
      .replace(/\[([^\]]+)\]\(((?:https?:|mailto:)[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*\w])\*([^*\n]+)\*(?=[^*\w]|$)/g, "$1<em>$2</em>");
  }).join("");
}

const mdCells = (line) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
const MD_BULLET = /^\s*[-*]\s+/, MD_NUMBERED = /^\s*\d+[.)]\s+/;

/**
 * @param {string} text Markdown
 * @returns {string} HTML
 */
export function markdownHtml(text) {
  const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    const h = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (h) { out.push(`<h${h[1].length}>${mdInline(h[2])}</h${h[1].length}>`); i++; continue; }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { out.push("<hr>"); i++; continue; }
    if (/^\s*```/.test(line)) {
      const body = [];
      for (i++; i < lines.length && !/^\s*```/.test(lines[i]); i++) body.push(lines[i]);
      i++;
      out.push(`<pre><code>${esc(body.join("\n"))}</code></pre>`);
      continue;
    }
    if (/^\s*\|/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
      const head = mdCells(line), rows = [];
      for (i += 2; i < lines.length && /^\s*\|/.test(lines[i]); i++) rows.push(mdCells(lines[i]));
      out.push(`<div class="mdtable"><table><thead><tr>${head.map((c) => `<th>${mdInline(c)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${head.map((_c, k) => `<td>${mdInline(r[k] || "")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
      continue;
    }
    if (/^\s*>/.test(line)) {
      const body = [];
      for (; i < lines.length && /^\s*>/.test(lines[i]); i++) body.push(lines[i].replace(/^\s*>\s?/, ""));
      out.push(`<blockquote>${markdownHtml(body.join("\n"))}</blockquote>`);
      continue;
    }
    if (MD_BULLET.test(line) || MD_NUMBERED.test(line)) {
      const ordered = MD_NUMBERED.test(line), marker = ordered ? MD_NUMBERED : MD_BULLET, items = [];
      while (i < lines.length && marker.test(lines[i])) {
        let item = lines[i].replace(marker, "");
        for (i++; i < lines.length && lines[i].trim() && /^\s{2,}/.test(lines[i]) && !marker.test(lines[i]); i++) item += " " + lines[i].trim();
        items.push(`<li>${mdInline(item)}</li>`);
        while (i < lines.length && !lines[i].trim() && i + 1 < lines.length && marker.test(lines[i + 1])) i++;
      }
      out.push(ordered ? `<ol>${items.join("")}</ol>` : `<ul>${items.join("")}</ul>`);
      continue;
    }
    /* a paragraph: this line whatever it is (a | line with no table under it reads as text), then the lines after it */
    const para = [line.trim()];
    for (i++; i < lines.length && lines[i].trim() && !/^(#{1,6}\s|\s*```|\s*>|\s*\|)/.test(lines[i]) && !MD_BULLET.test(lines[i]) && !MD_NUMBERED.test(lines[i]); i++) para.push(lines[i].trim());
    out.push(`<p>${mdInline(para.join(" "))}</p>`);
  }
  return out.join("");
}
