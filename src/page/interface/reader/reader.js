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
//
// Above it, a switch between the document and the keywords of the whole folder: each a button with how many documents
// hold it, found by a box; a click lights every document holding it.
//
// A link picked in the graph shows its two documents instead, as cards, with how alike they are and the words they
// share: a card opens its document, a word lights every document that holds it.

import { dateText, docCardHtml, esc, familyClass, folderOf, sizeText } from "../app/index.js";
import { blockRenderer } from "./render.js";

const BLOCKS_SHOWN = 600;

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 */
export function mountReader(app) {
  const empty = document.getElementById("rempty"), box = document.getElementById("rdoc");
  const head = document.getElementById("rhead"), tabs = document.getElementById("rtabs"), body = document.getElementById("rbody");
  let tab = "keywords", blocksShown = BLOCKS_SHOWN;

  /** The terms the current search matched in document d, to mark. */
  const termsFor = (d) => {
    if (!app.state.query || !app.state.matches || !app.state.matches.has(d)) return [];
    const r = app.corpus.search(app.state.query, 500).find((x) => x.doc === d);
    return r ? r.terms : [];
  };
  const { blocksHtml } = blockRenderer(app);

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
      "</div>" +
      `<div class="rpath">${esc([app.state.folderName, folderOf(doc.path)].filter(Boolean).join("/"))}</div>` +
      (m.title && m.title !== doc.name ? `<div class="rmeta"><span>${esc(m.title)}</span></div>` : "") +
      `<div class="rmeta">${facts.map((f) => `<span>${esc(f)}</span>`).join("")}</div>`;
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
      body.innerHTML = kw.length ? `<p class="kwhint">${esc(app.t("reader.keywordHint"))}</p>` + kw.map(([t, w]) => `<button type="button" class="kwrow" data-term="${esc(t)}" aria-pressed="${app.state.query === t}"><span>${esc(t)}</span><span class="bar" style="width:${Math.max(4, Math.round((w / max) * 100))}%"></span><span class="w">${w.toFixed(2)}</span></button>`).join("")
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
    /* a keyword searches the canvas: the documents holding it lit, the edges among them; again, the search ends */
    const kw = e.target.closest("button[data-term]");
    if (kw) {
      const term = kw.dataset.term;
      if (app.state.query === term) app.setQuery("", null);
      else app.setQuery(term, new Set(app.corpus.search(term, 1000).map((r) => r.doc)));
      for (const b of body.querySelectorAll("button[data-term]")) b.setAttribute("aria-pressed", String(app.state.query === b.dataset.term));
      return;
    }
    const card = e.target.closest(".doccard");
    if (card) { app.select(Number(card.dataset.doc)); return; }
    const rel = e.target.closest(".relrow");
    if (rel) app.select(Number(rel.dataset.doc));
  });
  /* a keyword is a button: Enter and Space click it */
  body.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const el = e.target.closest(".relrow, .doccard");
    if (el) { e.preventDefault(); app.select(Number(el.dataset.doc)); }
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

  /* a link: its two documents as cards, why they are related, the words they share */
  const showLink = (e) => {
    const docs = app.corpus.docs, p = Math.round(e.weight * 100);
    const why = e.kind === "same" ? app.t("graph.same", { p }) : e.kind === "link" ? app.t("graph.link") : app.t("graph.alike", { p });
    head.innerHTML = `<div class="rtitle"><span class="linkglyph" aria-hidden="true">↔</span><h2>${esc(app.t("reader.link.title"))}</h2>` +
      "</div>" +
      `<div class="rmeta"><span>${esc(docs[e.a].name)} ↔ ${esc(docs[e.b].name)}</span></div>`;
    body.setAttribute("aria-label", app.t("reader.link.title"));
    const words = e.why.map((t) => `<button type="button" class="kwchip" data-term="${esc(t)}" aria-pressed="${app.state.query === t}">${esc(t)}</button>`).join("");
    body.innerHTML = `<div class="linkwhy"><div class="linkhow"><span class="linkbar"><i style="width:${Math.max(4, p)}%"></i></span><span>${esc(why)}</span></div>` +
      (words ? `<div class="kwhint">${esc(app.t("reader.link.shares"))}</div><div class="kwchips">${words}</div>` : "") +
      `</div><p class="kwhint">${esc(app.t("reader.link.hint"))}</p><ul class="dcards linkcards">${docCardHtml(app, e.a)}${docCardHtml(app, e.b)}</ul>`;
  };
  /* the folder's keywords: each document's heaviest, summed over the folder; with how many documents have it among
     theirs */
  let global = null, find = "";
  const globalKeywords = () => {
    if (global) return global;
    const c = app.corpus, sum = new Map(), docs = new Map();
    for (let i = 0; i < c.docs.length; i++) {
      for (const [t, w] of c.keywords(i, 8)) { sum.set(t, (sum.get(t) || 0) + w); docs.set(t, (docs.get(t) || 0) + 1); }
    }
    global = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 300).map(([t, w]) => [t, w, docs.get(t)]);
    return global;
  };
  const showKeywords = () => {
    head.innerHTML = `<div class="rtitle"><h2>${esc(app.t("reader.kw.title"))}</h2></div>`;
    body.setAttribute("aria-label", app.t("reader.kw.title"));
    const all = globalKeywords(), f = find.toLowerCase(), list = f ? all.filter(([t]) => t.toLowerCase().includes(f)) : all, max = all.length ? all[0][1] : 1;
    const rows = list.slice(0, 200).map(([t, w, n]) => `<button type="button" class="kwrow" data-term="${esc(t)}" aria-pressed="${app.state.query === t}"><span>${esc(t)}</span><span class="bar" style="width:${Math.max(4, Math.round((w / max) * 100))}%"></span><span class="c">${esc(app.t("reader.kw.count", { n: n.toLocaleString(app.lang) }))}</span></button>`).join("");
    const box = body.querySelector(".kwfind");
    if (box) { body.querySelector(".kwlist").innerHTML = rows; return; }
    body.innerHTML = `<input class="kwfind" type="search" placeholder="${esc(app.t("reader.kw.find"))}" aria-label="${esc(app.t("reader.kw.find"))}" value="${esc(find)}"><p class="kwhint">${esc(app.t("reader.kw.hint"))}</p><div class="kwlist">${rows}</div>`;
  };
  body.addEventListener("input", (e) => {
    if (!e.target.classList.contains("kwfind")) return;
    find = e.target.value.trim();
    showKeywords();
  });
  const sw = document.getElementById("rswitch");
  sw.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-pane]");
    if (b) { app.setPane(b.dataset.pane); return; }
    if (e.target.closest("#rswitchclose")) app.setPane("close");
  });
  const show = () => {
    const pane = app.state.pane;
    for (const b of sw.querySelectorAll("button[data-pane]")) b.setAttribute("aria-pressed", String(b.dataset.pane === pane));
    if (pane === "keywords" && app.corpus) {
      empty.hidden = true;
      box.hidden = false;
      tabs.hidden = true;
      const was = body.querySelector(".kwfind");
      if (!was) body.innerHTML = "";
      showKeywords();
      return;
    }
    const link = app.state.link;
    if (link && app.corpus) {
      empty.hidden = true;
      box.hidden = false;
      tabs.hidden = true;
      showLink(link);
      body.scrollTop = 0;
      return;
    }
    tabs.hidden = false;
    const d = app.state.selected;
    const on = d >= 0 && app.corpus && app.corpus.docs[d];
    empty.hidden = !!on;
    empty.textContent = app.t("reader.pickDoc");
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
  app.on("corpus", () => { tab = "keywords"; global = null; show(); });
  app.on("query", () => { if (app.state.pane === "keywords") for (const b of body.querySelectorAll("button[data-term]")) b.setAttribute("aria-pressed", String(app.state.query === b.dataset.term)); });
}
