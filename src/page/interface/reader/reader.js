// SPDX-License-Identifier: Apache-2.0
// The reader: the document picked, whatever its format, in one reading layout. Its head gives the name, the folder,
// who wrote it and when; four tabs follow.
// - Content: the blocks in order: headings, paragraphs, lists, tables (the first row as the header, numbers to the
//   right), a slide or a sheet as a framed section with its title, a slide's notes under it. The words the search
//   matched are marked; or, a business term followed here (its page's 언급한 문서, the 단어 / 용어 tab), its names, the
//   content opened at its first mention, a bar on top stepping to the others.
// - Keywords: the document's heaviest words, each with a bar of its weight.
// - Related: the documents joined to it, most alike first, each with why (the words they share, nearly the same, or a
//   link from one to the other); a click opens that one.
// - XML: the parts of an Office file, each laid out on demand one element a line.
// A file that could not be read says why and what the person can do instead.
//
// Above it, a switch between the document and the keywords of the whole folder: each a button with how many documents
// hold it, found by a box; a click lights every document holding it.
//
// A group clicked in the graph shows what it is: how many documents, of which kinds, how they link within it and out
// of it, their size and dates, its heaviest words (each lighting its documents), the folders (or topics) it spans,
// and its documents, each opening on a click.
//
// A link picked in the graph shows its two documents instead, as cards, with how alike they are and the words they
// share: a card opens its document, a word lights every document that holds it.

import { termNames } from "../../domain/glossary/index.js";
import { phrasePattern } from "../../domain/text/index.js";
import { dateText, docCardHtml, docsOfTerm, esc, familyClass, folderOf, sizeText, termCount, termsInDoc } from "../app/index.js";
import { tableHtml } from "../table/index.js";
import { blockRenderer } from "./render.js";

const BLOCKS_SHOWN = 600;

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 */
export function mountReader(app) {
  const empty = document.getElementById("rempty"), box = document.getElementById("rdoc");
  const head = document.getElementById("rhead"), tabs = document.getElementById("rtabs"), body = document.getElementById("rbody");
  let tab = "related", blocksShown = BLOCKS_SHOWN;

  /** The terms the current search matched in document d, to mark; or the search it was picked from. */
  const termsFor = (d) => {
    const lit = app.state.query && app.state.matches && app.state.matches.has(d);
    const from = app.state.pickedFrom && app.state.pickedFrom.doc === d ? app.state.pickedFrom.query : "";
    if (!lit && !from) return [];
    const r = app.corpus.matches(lit ? app.state.query : from, 500).find((x) => x.doc === d);
    return r ? r.terms : [];
  };
  const { blocksHtml } = blockRenderer(app);
  /* a business term followed into the document (from its page's 언급한 문서, or this reader's 용어 tab): its names marked
     as phrases, the content opened at its first mention, the others a step away */
  let focus = null;
  const focusOn = (d, t) => {
    const patterns = [...new Set(termNames(t))].map(phrasePattern).filter(Boolean);
    focus = patterns.length ? { doc: d, term: t, patterns, at: 0, n: 0 } : null;
  };
  const mentions = () => [...body.querySelectorAll(".doc mark")];
  const goMention = (i, smooth) => {
    const ms = mentions(), bar = body.querySelector(".rmention");
    if (!focus || !bar) return;
    focus.n = ms.length;
    focus.at = ms.length ? (i + ms.length) % ms.length : 0;
    for (const m of body.querySelectorAll(".doc mark.cur")) m.classList.remove("cur");
    const cur = ms[focus.at];
    bar.querySelector(".rmtext").textContent = ms.length ? app.t("reader.mention.of", { name: focus.term.name, i: focus.at + 1, n: ms.length }) : app.t("reader.mention.none", { name: focus.term.name });
    for (const b of bar.querySelectorAll("button[data-mention]")) if (b.dataset.mention !== "0") b.disabled = ms.length < 2;
    if (!cur) return;
    cur.classList.add("cur");
    cur.scrollIntoView({ block: "center", behavior: smooth && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "auto" });
  };
  const mentionBar = () => `<div class="rmention" role="group" aria-label="${esc(focus.term.name)}"><span class="rmtext" aria-live="polite"></span>` +
    `<button type="button" data-mention="-1" title="${esc(app.t("reader.mention.prev"))}" aria-label="${esc(app.t("reader.mention.prev"))}">‹</button>` +
    `<button type="button" data-mention="1" title="${esc(app.t("reader.mention.next"))}" aria-label="${esc(app.t("reader.mention.next"))}">›</button>` +
    `<button type="button" data-mention="0" title="${esc(app.t("reader.mention.close"))}" aria-label="${esc(app.t("reader.mention.close"))}">×</button></div>`;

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
    /* a conversation: its tool, its numbers, its tokens */
    const ch = doc.chat;
    if (ch) {
      const n = (v) => (v >= 1e6 ? (v / 1e6).toFixed(1) + "M" : v >= 1e3 ? Math.round(v / 1e3) + "k" : String(v));
      facts.push(ch.tool, app.t("reader.chat.numbers", { c: ch.conversations, m: ch.messages, t: ch.tools }));
      if (ch.tokens) facts.push(app.t("reader.chat.tokens", { i: n(ch.tokens.input), o: n(ch.tokens.output), r: n(ch.tokens.cacheRead), w: n(ch.tokens.cacheWrite) }));
      if (ch.branch) facts.push(ch.branch);
    }
    head.innerHTML = `<div class="rtitle"><span class="dot ${familyClass(doc.family)}${doc.unreadable ? " hollow" : ""}"></span><h2>${esc(doc.name)}</h2>` +
      "</div>" +
      `<div class="rpath">${esc([app.state.folderName, folderOf(doc.path)].filter(Boolean).join("/"))}</div>` +
      (m.title && m.title !== doc.name ? `<div class="rmeta"><span>${esc(m.title)}</span></div>` : "") +
      `<div class="rmeta">${facts.map((f) => `<span>${esc(f)}</span>`).join("")}</div>` +
      `<div class="racts"><button type="button" data-file="open">${esc(app.t("reader.openFile"))}</button><button type="button" data-file="copy">${esc(app.t("reader.copyPath"))}</button><span class="racted" aria-live="polite"></span></div>`;
  };
  /* the file itself: opened from the folder read (a browser cannot show it in Explorer or Finder), or its path copied
     to paste there */
  head.addEventListener("click", async (e) => {
    const b = e.target.closest("button[data-file]");
    const d = app.state.selected;
    if (!b || d < 0) return;
    const doc = app.corpus.docs[d], said = head.querySelector(".racted");
    if (b.dataset.file === "copy") {
      /* on Windows, as Explorer writes a path; from the folder opened, as a browser never says where it is on disk */
      const full = app.actions.diskPath ? app.actions.diskPath(doc.path) : doc.path;
      try { await navigator.clipboard.writeText(full); said.textContent = app.t("reader.copied"); } catch (_e) { said.textContent = full; }
      return;
    }
    const file = app.actions.fileOf && app.actions.fileOf(doc.path);
    if (!file) { said.textContent = app.t("reader.noFile"); return; }
    const url = URL.createObjectURL(file);
    /* what the browser shows opens in a tab; the rest (Office files) is handed to the computer to open */
    const shows = /^(text\/|image\/|application\/pdf)/.test(file.type) || /\.(txt|md|csv|tsv|png|jpe?g|gif|pdf)$/i.test(doc.name);
    const a = document.createElement("a");
    a.href = url;
    if (shows) { a.target = "_blank"; a.rel = "noopener"; } else a.download = doc.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  });

  /* a SQL file's reading by metchurial-js: its dialect, what it reads and writes, its joins, aggregates and lineage */
  const sqlHtml = (doc) => {
    const s = doc.sql;
    if (!s) return `<p class="rempty">${esc(app.t("reader.sql.none"))}</p>`;
    const list = (xs) => (xs.length ? xs.map((x) => `<code>${esc(x)}</code>`).join(" ") : "—");
    /* the lineage as the page's table: a row a column put out, with where it comes from */
    const lin = s.lineage.flatMap((l) => l.columns.map((c) => ({ target: l.target || app.t("reader.sql.result", { n: l.statement + 1 }), name: c.name, from: c.from })));
    const lineage = lin.length ? tableHtml(app, { id: "reader.lineage", key: doc.path, rows: lin, tableCls: "sqllin", cols: [
      { key: "target", label: app.t("reader.sql.target"), text: (x) => x.target },
      { key: "name", label: app.t("schema.column"), text: (x) => x.name, html: (x) => `<b>${esc(x.name)}</b>` },
      { key: "from", label: app.t("reader.sql.from"), text: (x) => x.from.join(", "), html: (x) => (x.from.length ? x.from.map((f) => `<code>${esc(f)}</code>`).join(", ") : "—") },
    ] }) : "";
    return `<div class="sqlsum"><dl class="sqldl"><dt>${esc(app.t("reader.sql.dialect"))}</dt><dd><b>${esc(s.dialect || "?")}</b>${doc.sqlScript && doc.sqlScript.marks.length ? ` <small>${esc(app.t("reader.sql.marks", { marks: doc.sqlScript.marks.join(", ") }))}</small>` : ""} · ${esc(app.t("reader.sql.statements", { n: s.statements }))}${s.errors ? ` · <span class="bad">${esc(app.t("reader.sql.errors", { n: s.errors }))}</span>` : ""}</dd>` +
      `<dt>${esc(app.t("reader.sql.reads"))}</dt><dd>${list(s.reads.map((r) => r.full))}</dd><dt>${esc(app.t("reader.sql.writes"))}</dt><dd>${list(s.writes)}</dd>` +
      (s.ctes.length ? `<dt>CTE</dt><dd>${list(s.ctes)}</dd>` : "") +
      `<dt>${esc(app.t("reader.sql.joins"))}</dt><dd>${s.joins.length ? s.joins.map((j) => `<div><code>${esc(j.left)}</code> ⋈ <code>${esc(j.right)}</code>${j.on.length ? ` <small>${esc(j.on.map(([a, b]) => a.split(".").pop() + " = " + b.split(".").pop()).join(", "))}</small>` : ""}</div>`).join("") : "—"}</dd>` +
      `<dt>${esc(app.t("reader.sql.aggregates"))}</dt><dd>${s.aggregates.length ? s.aggregates.map((a) => `<div><code>${esc(a.fn)}(${esc(a.over || "*")})</code>${a.as ? ` → <b>${esc(a.as)}</b>` : ""}</div>`).join("") : "—"}</dd></dl>` +
      (lineage ? `<h4>${esc(app.t("reader.sql.lineage"))}</h4>${lineage}` : "") + "</div>";
  };
  const renderBody = (d) => {
    const doc = app.corpus.docs[d];
    /* the fourth tab is a file's parts, or a SQL file's reading */
    const fourth = tabs.querySelector('[data-tab="xml"]');
    if (fourth) fourth.textContent = doc.family === "sql" ? "SQL" : app.t("reader.xml");
    for (const b of tabs.querySelectorAll("button")) {
      b.setAttribute("aria-selected", String(b.dataset.tab === tab));
      b.tabIndex = b.dataset.tab === tab ? 0 : -1;
    }
    body.setAttribute("aria-label", app.t("reader." + tab));
    if (tab === "content") {
      const fx = focus && focus.doc === d ? focus : null;
      const terms = fx ? fx.patterns : termsFor(d);
      /* a passage further down than the blocks shown: show down to it */
      if (app.state.at && app.state.at.doc === d) blocksShown = Math.max(blocksShown, Number(app.state.at.at.split(".")[0]) + 1);
      const blocks = doc.blocks.slice(0, blocksShown);
      body.innerHTML = problemHtml(doc) + (doc.unreadable ? "" : `<div class="doc">${blocks.length ? blocksHtml(blocks, terms, 1, "", { tables: [doc.name.replace(/\.[^.]+$/, "")] }) : `<p class="rempty">${esc(app.t("reader.empty.doc"))}</p>`}</div>`) +
        (doc.blocks.length > blocksShown ? `<button type="button" class="pgmore" data-more="1">+${(doc.blocks.length - blocksShown).toLocaleString(app.lang)}</button>` : "");
      /* a term followed: at its mention (its first, at first); the blocks not shown yet shown when none is among them */
      if (fx) {
        if (!body.querySelector(".doc mark") && doc.blocks.length > blocksShown) { blocksShown = doc.blocks.length; renderBody(d); return; }
        body.insertAdjacentHTML("afterbegin", mentionBar());
        goMention(fx.at, false);
        return;
      }
      /* opened at a passage (from search or Ask): that block, lit for a moment; else the first word marked */
      const at = app.state.at && app.state.at.doc === d ? body.querySelector(`[data-at="${CSS.escape(app.state.at.at)}"]`) : null;
      if (at) {
        at.scrollIntoView({ block: "start" });
        at.classList.add("atpassage");
        setTimeout(() => at.classList.remove("atpassage"), 1600);
        app.state.at = null;
      } else {
        const first = body.querySelector("mark");
        if (first) first.scrollIntoView({ block: "center" });
      }
    } else if (tab === "keywords") {
      const kw = app.keywords(d, 20);
      const max = kw.length ? kw[0][1] : 1;
      body.innerHTML = kw.length ? `<p class="kwhint">${esc(app.t("reader.keywordHint"))}</p>` + kw.map(([t, w]) => `<button type="button" class="kwrow" data-term="${esc(t)}" aria-pressed="${app.state.query === t}"><span>${esc(t)}</span><span class="bar" style="width:${Math.max(4, Math.round((w / max) * 100))}%"></span><span class="w">${w.toFixed(2)}</span></button>`).join("")
        : `<p class="rempty">${esc(app.t("reader.noKeywords"))}</p>`;
    } else if (tab === "terms") {
      /* the dictionary's terms in this document, most often first: picked, a term lights every document that has it;
         its ↗ opens its page in Voca */
      const g = app.state.glossary, here = termsInDoc(app, d);
      const found = !g || !here ? [] : g.terms.filter((t) => here.has(t.id)).map((t) => ({ t, n: Math.max(1, termCount(doc.text, here.get(t.id))) })).sort((a, b) => b.n - a.n || a.t.name.localeCompare(b.t.name));
      const max = found.length ? found[0].n : 1;
      body.innerHTML = !g ? `<p class="rempty">${esc(app.t("side.noDict"))}</p>` : found.length ? `<p class="kwhint">${esc(app.t("reader.termsHint"))}</p>` +
        found.map(({ t, n }) => `<div class="trmrow"><button type="button" class="kwrow" data-rterm="${t.id}" aria-pressed="${app.state.query === t.name}" title="${esc(t.path.concat(t.name).join(" › "))}"><span class="trmname">${esc(t.name)}</span><span class="bar" style="width:${Math.max(4, Math.round((n / max) * 100))}%"></span><span class="w">${n.toLocaleString(app.lang)}</span></button><button type="button" class="trmgo" data-rtermpage="${t.id}" data-tip="${esc(app.t("term.menu.page"))}" aria-label="${esc(app.t("term.menu.page") + ": " + t.name)}"><span aria-hidden="true">↗</span></button></div>`).join("")
        : `<p class="rempty">${esc(app.t("reader.noTerms"))}</p>`;
    } else if (tab === "related") {
      const near = app.corpus.neighbours(d);
      body.innerHTML = near.length ? near.map(({ doc: j, edge }) => {
        const o = app.corpus.docs[j], p = Math.round(edge.weight * 100);
        const why = edge.kind === "same" ? app.t("graph.same", { p }) : edge.kind === "link" ? app.t("graph.link") : app.t("graph.alike", { p });
        const shares = edge.why.length ? app.t("graph.shares", { terms: edge.why.filter((t) => !app.hides(t)).join(", ") }) : "";
        return `<div class="relrow" role="button" tabindex="0" data-doc="${j}"><span class="dot ${familyClass(o.family)}"></span><span class="rc"><span class="rn">${esc(o.name)}</span>` +
          `<div class="rw">${esc(why)}${shares ? " · " + esc(shares) : ""}</div><div class="rw">${esc(folderOf(o.path))}</div></span></div>`;
      }).join("") : `<p class="rempty">${esc(app.t("reader.noRelated"))}</p>`;
    } else if (doc.family === "sql") {
      body.innerHTML = sqlHtml(doc);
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
      /* a folder kept from an earlier visit has no files to open: said, with the way to read it again */
      if (err && err.gone) { pre.outerHTML = `<p class="rempty">${esc(err.message)} <button type="button" data-read-again>${esc(app.t("reader.readAgain"))}</button></p>`; det.dataset.loaded = ""; return; }
      pre.textContent = String((err && err.message) || err);
    }
  }, true);
  /* the reader's width and height, dragged by its left and bottom borders, for as long as it is open */
  const panel = document.getElementById("reader");
  if (panel) {
    for (const grip of panel.querySelectorAll(".rgrip")) {
      grip.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        grip.setPointerCapture(e.pointerId);
        grip.classList.add("on");
        const r = panel.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY, how = grip.dataset.grip;
        const move = (m) => {
          /* the left border follows the mouse, the right one stays where it is: the panel grows to the left */
          if (how.includes("w")) {
            const w = Math.round(Math.max(360, Math.min(r.right - 16, r.width + (x0 - m.clientX))));
            panel.style.setProperty("--rw", w + "px");
            panel.style.left = r.right - w + "px";
            panel.style.right = "auto";
          }
          if (how.includes("s")) panel.style.setProperty("--rh", Math.round(Math.max(260, Math.min(window.innerHeight - 96, r.height + (m.clientY - y0)))) + "px");
        };
        const up = () => {
          grip.classList.remove("on");
          grip.removeEventListener("pointermove", move);
          grip.removeEventListener("pointerup", up);
        };
        grip.addEventListener("pointermove", move);
        grip.addEventListener("pointerup", up);
      });
    }
  }
  body.addEventListener("click", (e) => {
    if (e.target.closest("[data-read-again]")) { app.actions.readAgain(); return; }
    if (e.target.closest("[data-more]")) { blocksShown += BLOCKS_SHOWN; renderBody(app.state.selected); return; }
    /* a term of the 단어 / 용어 tab: its page in Voca, or its documents lit on the canvas (again, let go) */
    const tp = e.target.closest("button[data-rtermpage]");
    if (tp) { app.setView("terms"); app.actions.openTerm(Number(tp.dataset.rtermpage)); return; }
    /* a term of the 단어 / 용어 tab: its documents lit on the canvas, and this one read at its first mention */
    const rt = e.target.closest("button[data-rterm]");
    if (rt) {
      const t = app.state.glossary && app.state.glossary.terms.find((x) => x.id === Number(rt.dataset.rterm)), d = app.state.selected;
      if (!t) return;
      if (app.state.query !== t.name) app.setQuery(t.name, new Set(docsOfTerm(app, t).keys()), { reveal: true });
      focusOn(d, t);
      tab = "content";
      renderBody(d);
      return;
    }
    const mb = e.target.closest("button[data-mention]");
    if (mb && focus) {
      const step = Number(mb.dataset.mention);
      if (!step) { focus = null; renderBody(app.state.selected); return; }
      goMention(focus.at + step, true);
      return;
    }
    /* a keyword searches the canvas: the documents holding it lit, the edges among them; again, the search ends */
    const kw = e.target.closest("button[data-term]");
    if (kw) {
      const term = kw.dataset.term;
      /* in the folder's keywords, a keyword is the one thing lit: a document selected before is let go */
      if (app.state.pane === "keywords" && app.state.selected >= 0) app.select(-1);
      if (app.state.query === term) app.setQuery("", null);
      else app.setQuery(term, new Set(app.corpus.matches(term, 1000).map((r) => r.doc)), { reveal: true });
      for (const b of body.querySelectorAll("button[data-term]")) b.setAttribute("aria-pressed", String(app.state.query === b.dataset.term));
      return;
    }
    /* a word of a group: only its links lit; again, the whole group */
    const lw = e.target.closest("button[data-linkword]");
    if (lw) {
      const w = lw.dataset.linkword;
      app.setLinkWord(app.state.linkWord === w ? "" : w);
      for (const x of body.querySelectorAll("button[data-linkword]")) x.setAttribute("aria-pressed", String(x.dataset.linkword === app.state.linkWord));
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
    const words = e.why.filter((t) => !app.hides(t)).map((t) => `<button type="button" class="kwchip" data-term="${esc(t)}" aria-pressed="${app.state.query === t}">${esc(t)}</button>`).join("");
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
      for (const [t, w] of app.keywords(i, 8)) { sum.set(t, (sum.get(t) || 0) + w); docs.set(t, (docs.get(t) || 0) + 1); }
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
  /* a group: its numbers, its kinds, its words, where it lives, its documents */
  const showGroup = (g) => {
    const c = app.corpus, docs = c.docs, set = new Set(g.members);
    head.innerHTML = `<div class="rtitle"><span class="gkind">${esc(app.t("reader.group." + g.kind))}</span><h2>${esc(g.name || app.t("reader.group.unnamed"))}</h2></div>`;
    body.setAttribute("aria-label", g.name);
    let inside = 0, out = 0, size = 0, t0 = Infinity, t1 = -Infinity;
    for (const e of c.edges) { const a = set.has(e.a), b = set.has(e.b); if (a && b) inside++; else if (a || b) out++; }
    const fams = new Map(), folders = new Map(), words = new Map();
    for (const i of g.members) {
      const d = docs[i];
      size += d.size || 0;
      const t = Date.parse((d.meta && d.meta.modified) || "") || d.modified;
      if (t) { t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
      const fam = d.unreadable ? "none" : d.family;
      fams.set(fam, (fams.get(fam) || 0) + 1);
      const f = folderOf(d.path) || app.state.folderName;
      folders.set(f, (folders.get(f) || 0) + 1);
      for (const [w, v] of app.keywords(i, 8)) words.set(w, (words.get(w) || 0) + v);
    }
    const bar = (rows, total, label) => rows.map(([k, n]) => `<div class="grbar"><span class="k">${label(k)}</span><span class="b"><i style="width:${Math.max(4, Math.round((n / Math.max(1, total)) * 100))}%"></i></span><span class="v">${n}</span></div>`).join("");
    const when = Number.isFinite(t0) ? dateText(t0, app.lang) + (t1 > t0 ? " – " + dateText(t1, app.lang) : "") : "—";
    const top = [...words].sort((a, b) => b[1] - a[1]).slice(0, 12);
    /* how many of the group's links share a word */
    const linksWith = (w) => { let n = 0; for (const e of c.edges) if (set.has(e.a) && set.has(e.b) && e.why.includes(w)) n++; return n; };
    body.innerHTML = `<div class="gstats"><div><b>${g.members.length}</b><span>${esc(app.t("reader.group.docsLabel"))}</span></div><div><b>${inside}</b><span>${esc(app.t("reader.group.inside"))}</span></div><div><b>${out}</b><span>${esc(app.t("reader.group.out"))}</span></div><div><b>${esc(sizeText(size))}</b><span>${esc(app.t("reader.group.size"))}</span></div></div>` +
      `<p class="kwhint">${esc(app.t("reader.group.when", { when }))}</p>` +
      `<h3 class="gh">${esc(app.t("reader.group.kinds"))}</h3><div class="grbars">${bar([...fams].sort((a, b) => b[1] - a[1]), g.members.length, (f) => `<span class="dot ${familyClass(f)}${f === "none" ? " hollow" : ""}"></span>${esc(app.t("family." + f))}`)}</div>` +
      `<h3 class="gh">${esc(app.t("reader.group.words"))}</h3><p class="kwhint">${esc(app.t("reader.group.wordsHint"))}</p><div class="grbars">${top.map(([w, v]) => { const n = linksWith(w); return `<button type="button" class="grbar gword" data-linkword="${esc(w)}" aria-pressed="${app.state.linkWord === w}"><span class="k">${esc(w)}</span><span class="b"><i style="width:${Math.max(4, Math.round((v / top[0][1]) * 100))}%"></i></span><span class="v">${esc(app.t("reader.group.links", { n }))}</span></button>`; }).join("")}</div>` +
      `<h3 class="gh">${esc(app.t("reader.group.where"))}</h3><div class="grbars">${bar([...folders].sort((a, b) => b[1] - a[1]).slice(0, 8), g.members.length, (f) => esc(f))}</div>` +
      `<h3 class="gh">${esc(app.t("reader.group.members"))}</h3><div class="gmembers">${[...g.members].sort((a, b) => c.neighbours(b).length - c.neighbours(a).length).map((i) => `<div class="relrow" role="button" tabindex="0" data-doc="${i}"><span class="dot ${familyClass(docs[i].family)}${docs[i].unreadable ? " hollow" : ""}"></span><span class="rn">${esc(docs[i].name)}</span><span class="rp">${esc(folderOf(docs[i].path) || app.state.folderName)}</span></div>`).join("")}</div>`;
  };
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
    const grp = app.state.group;
    if (grp && app.corpus && pane !== "keywords") {
      empty.hidden = true;
      box.hidden = false;
      tabs.hidden = true;
      showGroup(grp);
      body.scrollTop = 0;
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
    /* opened at a passage: its content, scrolled there; opened from a term: its content, at the term's first mention */
    if (app.state.at && app.state.at.doc === d) tab = "content";
    else if (app.state.at) app.state.at = null;
    const ta = app.state.termAt, tt = ta && ta.doc === d && app.state.glossary ? app.state.glossary.terms.find((x) => x.id === ta.term) : null;
    app.state.termAt = null;
    if (tt) { focusOn(d, tt); tab = "content"; } else if (focus && focus.doc !== d) focus = null;
    renderHead(d);
    body.scrollTop = 0;
    renderBody(d);
  };
  app.on("select", show);
  app.on("lang", show);
  app.on("privacy", () => { global = null; show(); });
  app.on("edges", () => { if (tab === "related" || tab === "keywords") show(); });
  app.on("query", () => { if (tab === "content" && app.state.selected >= 0) renderBody(app.state.selected); });
  app.on("corpus", () => { tab = "related"; global = null; show(); });
  app.on("query", () => { if (app.state.pane === "keywords") for (const b of body.querySelectorAll("button[data-term]")) b.setAttribute("aria-pressed", String(app.state.query === b.dataset.term)); });
}
