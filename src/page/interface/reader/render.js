// SPDX-License-Identifier: Apache-2.0
// A document's blocks as the reader shows them, the Write view's preview too: headings, paragraphs, lists, code,
// tables (the first row the header, numbers to the right, a found table's title, range, total row and notes), and a
// slide or sheet as a framed section with its notes. Words given are marked wherever they occur.

import { maskByRule } from "../../domain/privacy/index.js";
import { sqlTokens } from "../../domain/sql/index.js";
import { Block } from "../../domain/vocabulary/index.js";
import { esc, marked } from "../app/index.js";

const ROWS_SHOWN = 200;
const ROLE_TITLE = { headers: "reader.headers", footnotes: "reader.footnotes", endnotes: "reader.endnotes", comments: "reader.comments" };

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 */
export function blockRenderer(app) {
  /** Text with every occurrence of the terms marked, matched without regard to case; a term may be a pattern (a
      business term's names as phrases, domain/text's phrasePattern). */
  const mark = (raw, terms) => {
    /* the sensitive values in it masked first (their length kept, so what is marked stays in place) */
    const text = app.mask(raw);
    if (!terms.length) return esc(text).replace(/\n/g, "<br>");
    const lc = String(text).toLowerCase(), ranges = [];
    for (const t of terms) {
      if (t instanceof RegExp) {
        t.lastIndex = 0;
        for (let m = t.exec(text); m; m = t.exec(text)) { if (!m[0]) { t.lastIndex++; continue; } ranges.push([m.index, m.index + m[0].length]); }
        continue;
      }
      for (let at = lc.indexOf(t); at >= 0; at = lc.indexOf(t, at + t.length)) ranges.push([at, at + t.length]);
    }
    return marked(text, { ranges, tag: "mark" }).replace(/\n/g, "<br>");
  };

  const table = (b, terms, ctx = {}) => {
    const rows = b.rows.slice(0, ROWS_SHOWN + (b.header ? 1 : 0));
    /* a table found in a sheet says where it is, what it is called, and whether it ends in a total */
    const facts = [b.range, b.source === "excel" ? app.t("reader.excelTable") : "", b.total ? app.t("reader.totalRow") : ""].filter(Boolean);
    const caption = b.title || facts.length ? `<div class="tcap">${b.title ? `<b>${mark(b.title, terms)}</b>` : ""}${facts.length ? `<span>${esc(facts.join(" · "))}</span>` : ""}</div>` : "";
    const numeric = (s) => /^[-+(]?[\d.,\s]*\d[\d.,\s]*%?\)?$/.test(String(s).trim());
    let html = caption + '<div class="tblwrap"><table>';
    /* a sensitive column (the dictionary's 개인정보, the company's sensitive file): each of its cells masked whole, by
       its rule; where the table is decides which entry, and strictly whether at all */
    const at = { tables: [...(ctx.tables || []), b.title].filter(Boolean) };
    const rules = b.header && rows.length ? rows[0].map((h) => app.cellRule(h, at)) : [];
    const masked = rules.map((x) => !!x);
    rows.forEach((row, r) => {
      const th = b.header && r === 0;
      const totalRow = b.total && r === rows.length - 1 && rows.length === b.rows.length;
      html += `<tr${totalRow ? ' class="total"' : ""}>` + row.map((c, j) => (th ? `<th>${mark(c, terms)}</th>` : (masked[j] ? `<td class="masked">${esc(maskByRule(c, rules[j].encType, rules[j].rule))}</td>` : rules[j] ? `<td class="granted">${esc(c)}</td>` : `<td${numeric(c) ? ' class="num"' : ""}>${mark(c, terms)}</td>`))).join("") + "</tr>";
    });
    html += "</table></div>";
    const more = b.rows.length - rows.length;
    if (more > 0) html += `<div class="cut">${esc(app.t("reader.rowsMore", { n: more.toLocaleString(app.lang) }))}</div>`;
    for (const n of b.notes || []) html += `<div class="tnote">${mark(n, terms)}</div>`;
    return html;
  };
  /* each block carries its path (`data-at`: "3", or "3.1" inside a section), which a passage's place points to */
  const blocksHtml = (blocks, terms, depth, prefix = "", ctx = {}) => {
    let html = "";
    blocks.forEach((b, i) => {
      const at = ` data-at="${prefix}${i}"`;
      if (b.type === Block.HEADING) {
        const h = Math.min(4, b.level + depth);
        html += `<h${h}${at}>${mark(b.text, terms)}</h${h}>`;
      } else if (b.type === Block.PARAGRAPH && b.fixes) {
        /* OCR text corrected: each correction underlined, what was read in its title */
        let inner = "", from = 0;
        for (const f of b.fixes) {
          inner += mark(b.text.slice(from, f.start), terms) + `<span class="ocrfix" title="${esc(app.t("reader.ocrfix", { to: f.to, from: f.from }))}">${mark(b.text.slice(f.start, f.end), terms)}</span>`;
          from = f.end;
        }
        html += `<p${at}>${inner}${mark(b.text.slice(from), terms)}</p>`;
      } else if (b.type === Block.PARAGRAPH) html += `<p${at}>${mark(b.text, terms)}</p>`;
      else if (b.type === Block.LIST) html += `<ul${at}>` + b.items.map((x) => `<li>${mark(x, terms)}</li>`).join("") + "</ul>";
      else if (b.type === Block.CODE && b.lang === "sql") {
        /* a statement in GitHub's colours: keywords, strings, names, numbers, functions, comments; the terms still marked */
        html += `<pre class="sqlhl"${at}>${sqlTokens(b.text).map((t) => (t.kind === "text" ? mark(t.text, terms) : `<span class="sq-${t.kind}">${mark(t.text, terms)}</span>`)).join("")}</pre>`;
      } else if (b.type === Block.CODE) html += `<pre${at}>${mark(b.text, terms)}</pre>`;
      else if (b.type === Block.TABLE) html += `<div class="tblock"${at}>${table(b, terms, ctx)}</div>`;
      else if (b.type === Block.SECTION) {
        const label = b.role === "chat" ? b.title || app.t("reader.chat") : b.role === "page" ? app.t("reader.page", { n: b.index }) : b.role === "slide" ? app.t("reader.slide", { n: b.index }) : b.role === "sheet" ? app.t("reader.sheet", { n: b.index }) + (b.hidden ? " · " + app.t("reader.hidden") : "") : app.t(ROLE_TITLE[b.role] || "reader.content");
        html += `<section class="sect"${at}><div class="secttitle">${esc(label)}${b.title ? `<b>${mark(b.title, terms)}</b>` : ""}</div>${blocksHtml(b.blocks, terms, depth + 1, prefix + i + ".", b.role === "sheet" && b.title ? { tables: [...(ctx.tables || []), b.title] } : ctx)}` +
          (b.notes ? `<div class="notes"><div class="secttitle">${esc(app.t("reader.notes"))}</div>${mark(b.notes, terms)}</div>` : "") + "</section>";
      }
    });
    return html;
  };

  return { mark, blocksHtml };
}
