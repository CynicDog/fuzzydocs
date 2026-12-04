// SPDX-License-Identifier: Apache-2.0
// The reader: the document picked, whatever its format, in one reading layout. Its head gives the name, the folder,
// who wrote it and when; four tabs follow.
// - Content: the blocks in order: headings, paragraphs, lists, tables (the first row as the header, numbers to the
//   right), a slide or a sheet as a framed section with its title, a slide's notes under it. The words the search
//   matched are marked.
// - Keywords: the document's heaviest words, each with a bar of its weight.
// - Related: the documents joined to it, most alike first, each with why (the words they share, nearly the same, or a
//   link from one to the other); a click opens that one.
// - XML: the parts of an Office file, each laid out on demand one element a line.
// A file that could not be read says why and what the person can do instead.

import { tableNumbers, tableRelation } from "../../application/tables/index.js";
import { Block } from "../../domain/vocabulary/index.js";
import { dateText, esc, familyClass, folderOf, marked, sizeText } from "../app/index.js";

const ROWS_SHOWN = 200;
const BLOCKS_SHOWN = 600;
const ROLE_TITLE = { headers: "reader.headers", footnotes: "reader.footnotes", endnotes: "reader.endnotes", comments: "reader.comments" };

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 */
export function mountReader(app) {
  const empty = document.getElementById("rempty"), box = document.getElementById("rdoc");
  const head = document.getElementById("rhead"), tabs = document.getElementById("rtabs"), body = document.getElementById("rbody");
  let tab = "content", blocksShown = BLOCKS_SHOWN;

  /** The terms the current search matched in document d, to mark. */
  const termsFor = (d) => {
    if (!app.state.query || !app.state.matches || !app.state.matches.has(d)) return [];
    const r = app.corpus.search(app.state.query, 500).find((x) => x.doc === d);
    return r ? r.terms : [];
  };
  /** Text with every occurrence of the terms marked, matched without regard to case. */
  const mark = (text, terms) => {
    if (!terms.length) return esc(text).replace(/\n/g, "<br>");
    const lc = String(text).toLowerCase(), ranges = [];
    for (const t of terms) for (let at = lc.indexOf(t); at >= 0; at = lc.indexOf(t, at + t.length)) ranges.push([at, at + t.length]);
    return marked(text, { ranges, tag: "mark" }).replace(/\n/g, "<br>");
  };

  const table = (b, terms) => {
    const rows = b.rows.slice(0, ROWS_SHOWN + (b.header ? 1 : 0));
    /* a table found in a sheet says where it is, what it is called, and whether it ends in a total */
    const facts = [b.range, b.source === "excel" ? app.t("reader.excelTable") : "", b.total ? app.t("reader.totalRow") : ""].filter(Boolean);
    const rel = b.table !== undefined ? tableRelation(tableNumbers(app.corpus.docs).base[app.state.selected] + b.table + 1) : "";
    const query = rel ? `<button type="button" class="tq" data-query="${rel}" title="${esc(rel)}">${esc(app.t("tables.query"))} ${esc(rel)}</button>` : "";
    const caption = `<div class="tcap">${b.title ? `<b>${mark(b.title, terms)}</b>` : ""}${facts.length ? `<span>${esc(facts.join(" · "))}</span>` : ""}${query}</div>`;
    const numeric = (s) => /^[-+(]?[\d.,\s]*\d[\d.,\s]*%?\)?$/.test(String(s).trim());
    let html = caption + '<div class="tblwrap"><table>';
    rows.forEach((row, r) => {
      const th = b.header && r === 0;
      const totalRow = b.total && r === rows.length - 1 && rows.length === b.rows.length;
      html += `<tr${totalRow ? ' class="total"' : ""}>` + row.map((c) => (th ? `<th>${mark(c, terms)}</th>` : `<td${numeric(c) ? ' class="num"' : ""}>${mark(c, terms)}</td>`)).join("") + "</tr>";
    });
    html += "</table></div>";
    const more = b.rows.length - rows.length;
    if (more > 0) html += `<div class="cut">${esc(app.t("reader.rowsMore", { n: more.toLocaleString(app.lang) }))}</div>`;
    for (const n of b.notes || []) html += `<div class="tnote">${mark(n, terms)}</div>`;
    return html;
  };
  const blocksHtml = (blocks, terms, depth) => {
    let html = "";
    for (const b of blocks) {
      if (b.type === Block.HEADING) {
        const h = Math.min(4, b.level + depth);
        html += `<h${h}>${mark(b.text, terms)}</h${h}>`;
      } else if (b.type === Block.PARAGRAPH) html += `<p>${mark(b.text, terms)}</p>`;
      else if (b.type === Block.LIST) html += "<ul>" + b.items.map((i) => `<li>${mark(i, terms)}</li>`).join("") + "</ul>";
      else if (b.type === Block.CODE) html += `<pre>${mark(b.text, terms)}</pre>`;
      else if (b.type === Block.TABLE) html += table(b, terms);
      else if (b.type === Block.SECTION) {
        const label = b.role === "slide" ? app.t("reader.slide", { n: b.index }) : b.role === "sheet" ? app.t("reader.sheet", { n: b.index }) + (b.hidden ? " · " + app.t("reader.hidden") : "") : app.t(ROLE_TITLE[b.role] || "reader.content");
        html += `<section class="sect"><div class="secttitle">${esc(label)}${b.title ? `<b>${mark(b.title, terms)}</b>` : ""}</div>${blocksHtml(b.blocks, terms, depth + 1)}` +
          (b.notes ? `<div class="notes"><div class="secttitle">${esc(app.t("reader.notes"))}</div>${mark(b.notes, terms)}</div>` : "") + "</section>";
      }
    }
    return html;
  };

  const problemHtml = (doc) => {
    const list = doc.unreadable ? [doc.unreadable] : doc.problems;
    return list.map((p) => {
      const n = (p.detail || "").startsWith("cells:") ? p.detail.slice(6) : "";
      const key = p.why === "too-large" && n ? "why.too-large.cells" : p.why === "too-large" && p.detail === "text" ? "why.too-large.text" : "why." + p.why;
      return `<div class="problem">${esc(app.t(key, { ext: doc.ext, modern: doc.ext + "x", n: Number(n || 0).toLocaleString(app.lang) }))}</div>`;
    }).join("");
  };

  const renderHead = (d) => {
    const doc = app.corpus.docs[d], m = doc.meta || {};
    const facts = [app.t("family." + doc.family) + " " + doc.ext, sizeText(doc.size)];
    if (m.creator) facts.push(app.t("reader.by", { who: m.creator }));
    const when = Date.parse(m.modified || "") || doc.modified;
    if (when) facts.push(app.t("reader.modified", { date: dateText(when, app.lang) }));
    if (doc.encoding) facts.push(app.t("reader.encoding", { enc: doc.encoding }));
    head.innerHTML = `<div class="rtitle"><span class="dot ${familyClass(doc.family)}${doc.unreadable ? " hollow" : ""}"></span><h2>${esc(doc.name)}</h2>` +
      `<button type="button" class="dismiss" id="rclose" aria-label="${esc(app.t("reader.close"))}" title="${esc(app.t("reader.close"))}">×</button></div>` +
      `<div class="rpath">${esc([app.state.folderName, folderOf(doc.path)].filter(Boolean).join("/"))}</div>` +
      (m.title && m.title !== doc.name ? `<div class="rmeta"><span>${esc(m.title)}</span></div>` : "") +
      `<div class="rmeta">${facts.map((f) => `<span>${esc(f)}</span>`).join("")}</div>`;
    head.querySelector("#rclose").addEventListener("click", () => app.select(-1));
  };

  const renderBody = (d) => {
    const doc = app.corpus.docs[d];
    for (const b of tabs.querySelectorAll("button")) {
      b.setAttribute("aria-selected", String(b.dataset.tab === tab));
      b.tabIndex = b.dataset.tab === tab ? 0 : -1;
    }
    body.setAttribute("aria-label", app.t("reader." + tab));
    if (tab === "content") {
      const terms = termsFor(d);
      const blocks = doc.blocks.slice(0, blocksShown);
      body.innerHTML = problemHtml(doc) + (doc.unreadable ? "" : `<div class="doc">${blocks.length ? blocksHtml(blocks, terms, 1) : `<p class="rempty">${esc(app.t("reader.empty.doc"))}</p>`}</div>`) +
        (doc.blocks.length > blocksShown ? `<button type="button" class="pgmore" data-more="1">+${(doc.blocks.length - blocksShown).toLocaleString(app.lang)}</button>` : "");
      const first = body.querySelector("mark");
      if (first) first.scrollIntoView({ block: "center" });
    } else if (tab === "keywords") {
      const kw = app.corpus.keywords(d, 20);
      const max = kw.length ? kw[0][1] : 1;
      body.innerHTML = kw.length ? kw.map(([t, w]) => `<div class="kwrow"><span>${esc(t)}</span><span class="bar" style="width:${Math.max(4, Math.round((w / max) * 100))}%"></span><span class="w">${w.toFixed(2)}</span></div>`).join("")
        : `<p class="rempty">${esc(app.t("reader.noKeywords"))}</p>`;
    } else if (tab === "related") {
      const near = app.corpus.neighbours(d);
      body.innerHTML = near.length ? near.map(({ doc: j, edge }) => {
        const o = app.corpus.docs[j], p = Math.round(edge.weight * 100);
        const why = edge.kind === "same" ? app.t("graph.same", { p }) : edge.kind === "link" ? app.t("graph.link") : app.t("graph.alike", { p });
        const shares = edge.why.length ? app.t("graph.shares", { terms: edge.why.join(", ") }) : "";
        return `<div class="relrow" role="button" tabindex="0" data-doc="${j}"><span class="dot ${familyClass(o.family)}"></span><span class="rc"><span class="rn">${esc(o.name)}</span>` +
          `<div class="rw">${esc(why)}${shares ? " · " + esc(shares) : ""}</div><div class="rw">${esc(folderOf(o.path))}</div></span></div>`;
      }).join("") : `<p class="rempty">${esc(app.t("reader.noRelated"))}</p>`;
    } else {
      const xml = doc.parts.filter((p) => /\.(xml|rels)$/i.test(p.name));
      if (!doc.parts.length) {
        body.innerHTML = `<p class="rempty">${esc(app.t("reader.noParts", { encoding: doc.encoding || "UTF-8" }))}</p>`;
        return;
      }
      body.innerHTML = `<div class="parts"><p class="lcount">${esc(app.t("reader.parts", { n: doc.parts.length }))}</p>` +
        doc.parts.map((p) => (xml.includes(p) ? `<details data-part="${esc(p.name)}"><summary><span>${esc(p.name)}</span><span class="sz">${esc(sizeText(p.size))}</span></summary><pre></pre></details>`
          : `<div class="partrow"><span>${esc(p.name)}</span><span class="sz">${esc(sizeText(p.size))}</span></div>`)).join("") + "</div>";
    }
  };

  /* an XML part, laid out when its details open: tags, attributes and values in their colours */
  body.addEventListener("toggle", async (e) => {
    const det = e.target;
    if (!(det instanceof HTMLDetailsElement) || !det.open || det.dataset.loaded) return;
    det.dataset.loaded = "1";
    const pre = det.querySelector("pre"), d = app.state.selected;
    try {
      const { lines, more } = await app.actions.readPart(app.corpus.docs[d].path, det.dataset.part);
      pre.innerHTML = lines.map((l) => {
        const pad = "  ".repeat(l.depth);
        if (l.kind === "text") return pad + esc(l.text);
        if (l.kind === "close") return pad + `<span class="xt">&lt;/${esc(l.name)}&gt;</span>`;
        const attrsOf = (a) => Object.entries(a || {}).map(([k, v]) => ` <span class="xa">${esc(k)}</span>=<span class="xv">"${esc(v)}"</span>`).join("");
        if (l.kind === "inline") return pad + `<span class="xt">&lt;${esc(l.name)}</span>${attrsOf(l.attrs)}<span class="xt">&gt;</span>${esc(l.text)}<span class="xt">&lt;/${esc(l.name)}&gt;</span>`;
        const attrs = Object.entries(l.attrs || {}).map(([k, v]) => ` <span class="xa">${esc(k)}</span>=<span class="xv">"${esc(v)}"</span>`).join("");
        return pad + `<span class="xt">&lt;${esc(l.name)}</span>${attrs}<span class="xt">${l.kind === "empty" ? "/&gt;" : "&gt;"}</span>`;
      }).join("\n") + (more ? `\n<span class="cut">${esc(app.t("reader.partCut", { n: lines.length, more }))}</span>` : "");
    } catch (err) {
      pre.textContent = String((err && err.message) || err);
    }
  }, true);
  body.addEventListener("click", (e) => {
    if (e.target.closest("[data-more]")) { blocksShown += BLOCKS_SHOWN; renderBody(app.state.selected); return; }
    const q = e.target.closest("button[data-query]");
    if (q && app.actions.queryTable) { app.actions.queryTable(q.dataset.query); return; }
    const rel = e.target.closest(".relrow");
    if (rel) app.select(Number(rel.dataset.doc));
  });
  body.addEventListener("keydown", (e) => {
    const rel = e.target.closest(".relrow");
    if (rel && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); app.select(Number(rel.dataset.doc)); }
  });
  tabs.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-tab]");
    if (!b) return;
    tab = b.dataset.tab;
    renderBody(app.state.selected);
  });
  tabs.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const all = [...tabs.querySelectorAll("button")];
    const at = all.findIndex((b) => b.dataset.tab === tab);
    const next = all[(at + (e.key === "ArrowRight" ? 1 : all.length - 1)) % all.length];
    tab = next.dataset.tab;
    renderBody(app.state.selected);
    next.focus();
  });

  const show = () => {
    const d = app.state.selected;
    const on = d >= 0 && app.corpus && app.corpus.docs[d];
    empty.hidden = !!on;
    box.hidden = !on;
    if (!on) return;
    blocksShown = BLOCKS_SHOWN;
    renderHead(d);
    renderBody(d);
    body.scrollTop = 0;
  };
  app.on("select", show);
  app.on("lang", show);
  app.on("edges", () => { if (tab === "related" || tab === "keywords") show(); });
  app.on("query", () => { if (tab === "content" && app.state.selected >= 0) renderBody(app.state.selected); });
  app.on("corpus", () => { tab = "content"; show(); });
}
