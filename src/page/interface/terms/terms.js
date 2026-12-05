// SPDX-License-Identifier: Apache-2.0
// 용어 (Terms): the dictionaries, and how their terms are used in the folder read. The dictionary is the page's lead:
// the one picked here is the one search, Ask, the space of meaning and the pivot go by.
// - Left: the list of dictionaries:
//   - **Ossie**, first and always there: the folder's own semantic model (datasets and fields from its tables, named
//     by the dictionary in use), exported as YAML;
//   - the person's dictionaries, each kept in this browser;
//   - **+ 사전 추가**: a new dictionary, from a shape drawn by drag and drop (interface/terms/shape.js), the usual
//     shape, a JSON file, or the example.
//   Under the list, the picked dictionary's tree (its levels as folding rows, its terms under them), found by a box.
// - Right, a dictionary picked, on toggles:
//   - **Overview:** how many terms; how many name a column; columns holding another kind than declared; the terms
//     used most; the use of each first-level group; column names no term names. A term picked shows its definition
//     and its use.
//   - **Shape:** its levels and fields, redrawn; the records keep their places.
//   Its actions: export as JSON, export as Ossie, rename, delete (asked twice).
// A file opens in the graph's reader.

import { columnIndex, formulaRuns, isCopy, ossieModel, placeOfTable, proposeRelationships, relationGroups, relationState, termUses, toYaml, unknownColumns, usageOf } from "../../application/glossary/index.js";
import { defaultShape, dictionaryFromJson, dictionaryFromTerms, dictionaryJson, dictionaryTerms, newDictionary, normalName, parseGlossary, reshape, termLevels, typeKind, upgrade } from "../../domain/glossary/index.js";
import { keyOfName } from "../../domain/privacy/index.js";
import { tableName } from "../../domain/schema/index.js";
import { esc, familyClass, folderOf, sourceText } from "../app/index.js";
import { codeBlock } from "./code.js";
import { governanceView } from "./governance.js";
import { mountPivot } from "./pivot.js";
import { mountRecords } from "./records.js";
import { relationsCards } from "./relations.js";
import { SAMPLE_GLOSSARY } from "./sample.js";
import { createSemantic } from "./semantic.js";
import { mountShapeEditor } from "./shape.js";
import { termSensitiveRow, termStandardHtml } from "./standard.js";

const OLD_KEY = "glossary", ACTIVE_KEY = "dictionary-active";

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {{ remembered: (k: string, f: string) => string, remember: (k: string, v: string) => void }} store
 * @param {{ list: () => Promise<any[]>, put: (d: any) => Promise<void>, remove: (id: string) => Promise<void>, where: () => string }} dicts
 */
export function mountTerms(app, store, dicts) {
  const host = document.getElementById("termsview");
  host.innerHTML = '<aside class="tside"><div class="thead"><h2></h2><span class="tcount"></span></div><div class="tdicts" role="list"></div><input class="tfind" type="search"><div class="ttree" role="tree"></div><input type="file" accept=".json,application/json" hidden></aside><section class="tmain" tabindex="-1"></section>';
  const side = host.querySelector(".tside"), main = host.querySelector(".tmain"), tree = host.querySelector(".ttree"), find = host.querySelector(".tfind"), file = host.querySelector("input[type=file]"), listEl = host.querySelector(".tdicts");
  /** @type {any[]} */
  let list = [];
  /* what is shown: "ossie", "new", or a dictionary's id; the dictionary in use is the last one picked */
  let current = "ossie", tab = "overview", glossary = null, picked = -1, filter = "", index = null, problem = "", confirmDelete = false, ossiePicked = null;
  const sem = createSemantic(app, { glossary: () => glossary, dictionary: () => inUse() });
  const governancePage = governanceView(app, { glossary: () => glossary, semantic: sem });
  const open = new Set();
  /* the pivot's state, by dictionary, and the terms' uses, made again when the folder or the dictionary changes */
  const pivotStates = new Map(), entryStates = new Map();
  /* the code shown (JSON or Ossie's YAML), for Copy and Save */
  let codeNow = null;
  let usesCache = null;
  const dictOf = (id) => list.find((d) => d.id === id) || null;

  /** Makes a dictionary the one in use: its terms are the page's terms. */
  /* each term given the names of the standard columns it is (IT meta): a column headed CUST_NO, in a sheet, a query
     or a server's table, is then the term 고객번호 everywhere the page names columns by terms */
  const giveStandards = () => {
    if (!glossary) return;
    sem.forget();
    for (const t of glossary.terms) delete t.standard;
    for (const t of glossary.terms) { delete t.standardMask; delete t.standardType; }
    /* the IT meta is the source of truth: each standard's term answers to the standard's names, and is personal data
       as the standard is (the masking of its names follows it) */
    if (app.meta) for (const r of sem.standards()) {
      if (!r.term) continue;
      r.term.standard = [...(r.term.standard || []), r.column.physical, r.column.logical].filter(Boolean);
      if (r.column.sensitive && !r.term.standardMask) r.term.standardMask = { physical: r.column.physical, encType: r.column.encType, rule: r.column.rule };
    }
    /* the data type is the IT meta's too: a term's is its key standard's (else a value's, else its label's); the
       dictionary's own is not used */
    const ROLE_RANK = { key: 0, value: 1, label: 2 };
    for (const t of glossary.terms) {
      const rs = app.meta ? sem.standards().filter((r) => r.term === t).sort((a, b) => ROLE_RANK[a.role] - ROLE_RANK[b.role]) : [];
      const c = rs[0] && rs[0].column;
      t.type = c && c.type ? c.type + (c.length !== null && c.length !== undefined ? `(${c.length}${c.scale !== null && c.scale !== undefined ? "," + c.scale : ""})` : "") : "";
      if (c) t.standardType = c.physical;
    }
    sem.forget();
  };
  const use = (d) => {
    glossary = d ? { terms: dictionaryTerms(d), categories: new Set(d.records.map((r) => r.path.filter(Boolean).join("\u0000")).filter(Boolean)).size } : null;
    giveStandards();
    app.state.glossary = glossary;
    app.emit("glossary", glossary);
    store.remember(ACTIVE_KEY, d ? d.id : "");
    open.clear();
    if (glossary) {
      /* a dictionary of a few hundred terms opens whole; a larger one, at its first level */
      const whole = glossary.terms.length <= 300;
      for (const t of glossary.terms) for (let k = 1; k <= (whole ? t.path.length : 1); k++) open.add(t.path.slice(0, k).join("\u0000"));
    }
  };
  /* the list changes at once; the browser's storage is written after, so the page never waits on it */
  let writing = Promise.resolve();
  const write = (job) => { writing = writing.then(job).catch((e) => app.actions.error && app.actions.error(String(e && e.message ? e.message : e))); return writing; };
  const save = (d) => {
    const at = list.findIndex((x) => x.id === d.id);
    if (at >= 0) list[at] = d;
    else list.push(d);
    return write(() => dicts.put(d));
  };
  /** Adds a dictionary, shows it and puts it in use. */
  const add = (d) => {
    const kept = save(d);
    current = d.id;
    tab = "overview";
    picked = -1;
    problem = "";
    use(d);
    render();
    return kept;
  };
  /** A dictionary from a file's text: one written by this page, or any shape parseGlossary reads. */
  const fromText = (text, name) => {
    const json = JSON.parse(text);
    return dictionaryFromJson(json) || dictionaryFromTerms(name, parseGlossary(json).terms);
  };
  const importText = async (text, name) => {
    try {
      await add(fromText(text, name));
    } catch (e) {
      problem = app.t(String(e.message) === "no-terms" ? "terms.err.empty" : "terms.err.json");
      current = "new";
      render();
    }
  };

  const cols = () => {
    if (!app.corpus) return null;
    if (!index) index = columnIndex(app.corpus.docs);
    return index;
  };
  const colCount = (t) => { const ix = cols(); if (!ix) return 0; let n = 0; for (const name of [t.name, t.korean, ...t.synonyms]) if (name) n += (ix.get(normalName(name)) || []).length; return n; };
  const matches = (t) => !filter || [t.name, t.korean, ...t.synonyms, ...t.path].some((s) => s && normalName(s).includes(normalName(filter)));

  /* the tree: 대분류 › 중분류 › 소분류 as folding rows, the terms under them */
  const renderTree = () => {
    if (!glossary) { tree.innerHTML = ""; return; }
    const groups = new Map();
    for (const t of glossary.terms) {
      if (!matches(t)) continue;
      const key = t.path.join("\u0000");
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(t);
    }
    const html = [];
    /* each term's standard column, where the IT meta is open: its physical name beside it, ? where one is to be chosen */
    const stdOf = new Map();
    if (app.meta && sem.ready()) for (const r of sem.standards()) if (r.term) { if (!stdOf.has(r.term.id)) stdOf.set(r.term.id, []); stdOf.get(r.term.id).push(r); }
    const tag = (t) => { const rs = (stdOf.get(t.id) || []).sort((a, b) => (a.role === "key" ? 0 : a.role === "label" ? 1 : 2) - (b.role === "key" ? 0 : b.role === "label" ? 1 : 2)); return rs.length ? `<span class="tstdtag" title="${esc(rs.map((r) => r.column.physical).join(", "))}">${esc(rs[0].column.physical)}${rs.length > 1 ? " +" + (rs.length - 1) : ""}</span>` : ""; };
    let last = [];
    for (const [key, terms] of [...groups].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
      const path = key ? key.split("\u0000") : [];
      for (let d = 0; d < path.length; d++) {
        if (last[d] === path[d] && last.slice(0, d).join() === path.slice(0, d).join()) continue;
        const p = path.slice(0, d + 1).join("\u0000"), shown = filter || d === 0 || path.slice(0, d).every((_x, k) => open.has(path.slice(0, k + 1).join("\u0000")));
        if (shown) html.push(`<div class="tcat" role="treeitem" tabindex="0" aria-level="${d + 1}" aria-expanded="${filter || open.has(p)}" data-cat="${esc(p)}" style="padding-left:${10 + d * 14}px"><span class="tchev">${filter || open.has(p) ? "▾" : "▸"}</span>${esc(path[d])}</div>`);
      }
      last = path;
      if (!filter && !path.every((_x, k) => open.has(path.slice(0, k + 1).join("\u0000")))) continue;
      for (const t of terms) {
        const n = colCount(t);
        html.push(`<div class="tterm${n || !app.corpus ? "" : " unused"}" role="treeitem" tabindex="0" aria-level="${path.length + 1}" aria-selected="${t.id === picked}" data-term="${t.id}" style="padding-left:${24 + path.length * 14}px"><span class="tname">${esc(t.name)}</span>${t.korean && t.korean !== t.name ? `<span class="tko">${esc(t.korean)}</span>` : ""}${tag(t)}${app.corpus ? `<span class="n">${n}</span>` : ""}</div>`);
      }
    }
    tree.innerHTML = html.join("") || `<p class="tnone">${esc(app.t("terms.noneFound"))}</p>`;
  };

  const bars = (rows, total, label = (k) => k, ids = null) => rows.length ? `<div class="tbars">${rows.map(([k, n], r) => `<div class="tbar"${ids ? ` data-term="${ids[r]}" role="button" tabindex="0"` : ""}><span class="k">${esc(label(k))}</span><span class="b"><i style="width:${Math.max(3, Math.round((n / Math.max(1, total)) * 100))}%"></i></span><span class="v">${n.toLocaleString(app.lang)}</span></div>`).join("")}</div>` : `<p class="tnone">${esc(app.t("terms.none"))}</p>`;
  const docLink = (d, extra = "") => { const doc = app.corpus.docs[d]; return `<button type="button" class="tdoc" data-doc="${d}" title="${esc(doc.path)}"><span class="dot ${familyClass(doc.family)}"></span>${esc(doc.name)}${extra}</button>`; };
  const kindName = (k) => (k ? app.t("terms.kind." + k) : app.t("terms.kind.unknown"));

  const renderOverview = () => {
    const terms = glossary.terms, ix = cols();
    let html = `<div class="tcards"><div class="tcard"><b>${terms.length.toLocaleString(app.lang)}</b><span>${esc(app.t("terms.stat.terms"))}</span></div><div class="tcard"><b>${glossary.categories.toLocaleString(app.lang)}</b><span>${esc(app.t("terms.stat.categories"))}</span></div>`;
    if (!ix) {
      main.innerHTML = html + `</div><p class="thint">${esc(app.t("terms.openFolder"))}</p>`;
      return;
    }
    const counts = terms.map((t) => [t, colCount(t)]);
    const used = counts.filter(([, n]) => n > 0);
    let off = 0, all = 0;
    for (const t of terms) {
      const kind = typeKind(t.type);
      for (const name of new Set([t.name, t.korean, ...t.synonyms].filter(Boolean).map(normalName))) for (const c of ix.get(name) || []) { all++; if (kind && c.kind !== kind) off++; }
    }
    html += `<div class="tcard"><b>${used.length.toLocaleString(app.lang)}</b><span>${esc(app.t("terms.stat.used"))}</span></div><div class="tcard${off ? " warn" : ""}"><b>${off.toLocaleString(app.lang)} / ${all.toLocaleString(app.lang)}</b><span>${esc(app.t("terms.stat.off"))}</span></div></div>`;
    const top = used.sort((a, b) => b[1] - a[1]).slice(0, 12);
    html += `<div class="tgrid"><section><h3>${esc(app.t("terms.most"))}</h3>${bars(top.map(([t, n]) => [t.name, n]), top.length ? top[0][1] : 1, (k) => k, top.map(([t]) => t.id))}</section>`;
    const byMajor = new Map();
    for (const [t, n] of counts) { const m = t.path[0] || "—", v = byMajor.get(m) || [0, 0]; v[0]++; if (n) v[1]++; byMajor.set(m, v); }
    html += `<section><h3>${esc(app.t("terms.coverage"))}</h3><div class="tbars">${[...byMajor].map(([m, [total, u]]) => `<div class="tbar"><span class="k">${esc(m)}</span><span class="b"><i style="width:${Math.max(3, Math.round((u / total) * 100))}%"></i></span><span class="v">${u}/${total}</span></div>`).join("")}</div></section></div>`;
    const unknown = unknownColumns(terms, ix, 25);
    html += `<section><h3>${esc(app.t("terms.unknown"))}</h3><p class="thint">${esc(app.t("terms.unknown.why"))}</p>${unknown.length ? `<div class="tchips">${unknown.map((u) => (u.nearest ? `<button type="button" class="tchip near" data-term="${u.nearest.term.id}" title="${esc(app.t("terms.nearTip", { name: u.nearest.name, d: u.nearest.distance }))}">${esc(u.header)}<span class="n">${u.columns}</span><span class="tto">→ ${esc(u.nearest.term.name)}</span></button>` : `<span class="tchip">${esc(u.header)}<span class="n">${u.columns}</span></span>`)).join("")}</div>` : `<p class="tnone">${esc(app.t("terms.none"))}</p>`}</section>`;
    const unusedList = counts.filter(([, n]) => !n).slice(0, 40);
    if (unusedList.length) html += `<section><h3>${esc(app.t("terms.unused"))}</h3><div class="tchips">${unusedList.map(([t]) => `<button type="button" class="tchip" data-term="${t.id}">${esc(t.name)}</button>`).join("")}</div></section>`;
    main.innerHTML = html;
    /* the pivot: the corpus counted by the dictionary's layers and terms, opened and folded on both axes */
    const d = dictOf(current);
    if (d) {
      if (!pivotStates.has(d.id)) pivotStates.set(d.id, { measure: "mentions", dim: "folder", rowsOpen: new Set(), colsOpen: new Set(), cell: null });
      main.insertAdjacentHTML("beforeend", '<div class="tpivot-host"></div>');
      const host = main.querySelector(".tpivot-host");
      const mount = () => mountPivot(host, app, { levels: termLevels(d), terms, uses: usesCache.uses, state: pivotStates.get(d.id) });
      if (usesCache && usesCache.corpus === app.corpus && usesCache.glossary === glossary) mount();
      else {
        /* the folder counted by every term takes a moment: a spinner while it is, the page drawn first */
        host.innerHTML = `<section class="tpivot"><h3>${esc(app.t("pivot.title"))}</h3><div class="tspin" role="status"><span class="spinner" aria-hidden="true"></span>${esc(app.t("pivot.counting", { n: terms.length.toLocaleString(app.lang), docs: app.corpus.docs.length.toLocaleString(app.lang) }))}</div></section>`;
        const corpus = app.corpus, g = glossary;
        requestAnimationFrame(() => setTimeout(() => {
          if (app.corpus !== corpus || glossary !== g) return;
          usesCache = { corpus, glossary: g, uses: termUses(terms, corpus, ix) };
          if (host.isConnected) mount();
        }, 0));
      }
    }
  };

  /* the term's 계산식 run on the folder's tables: each table's result, or why it could not run */
  const problemText = (p) => app.t(p.code, p.params);
  const markAt = (text, at) => (at >= 0 && at < text.length ? `${esc(text.slice(0, at))}<mark>${esc(text[at])}</mark>${esc(text.slice(at + 1))}` : esc(text) + (at >= text.length ? "<mark> </mark>" : ""));
  const shown = (v) => (v === null ? "—" : typeof v === "number" ? (Number.isInteger(v) ? v : Math.round(v * 100) / 100).toLocaleString(app.lang) : String(v));
  const formulaHtml = (t) => {
    const r = formulaRuns(t, app.corpus.docs, glossary ? glossary.terms : []), docs = app.corpus.docs;
    let body;
    if (r.problem) body = `<p class="tfproblem"><code class="tformula">${markAt(t.formula, r.problem.at)}</code></p><p class="thint">${esc(app.t(r.problem.code === "formula.err.words" ? "formula.words" : "formula.cannot", { why: problemText(r.problem) }))}</p>`;
    else if (!r.runs.length) body = `<p class="tnone">${esc(r.nearest ? app.t("formula.nearest", { file: docs[r.nearest.doc].name, missing: r.nearest.missing.join(", ") }) : app.t("formula.noTable", { names: r.names.join(", ") }))}</p>`;
    else {
      body = `<div class="ttable"><table><thead><tr><th>${esc(app.t("terms.c.file"))}</th><th>${esc(app.t("formula.columns"))}</th><th>${esc(app.t("formula.result"))}</th></tr></thead><tbody>` +
        r.runs.map((x) => `<tr class="${x.problem ? "off" : ""}"><td>${docLink(x.doc)}${docs[x.doc].tables.length > 1 ? `<div class="tsub">#${x.table + 1}</div>` : ""}</td><td>${x.columns.map((c, i) => `<div><b>${esc(r.names[i])}</b>${normalName(c) !== normalName(r.names[i]) ? ` <span class="tsub">= ${esc(c)}</span>` : ""}</div>`).join("")}</td><td>` +
          (x.problem ? `<span class="tkind bad">⚠ ${esc(problemText(x.problem))}</span>`
            : x.result.kind === "value" ? `<b class="tfvalue">${esc(shown(x.result.value))}</b>`
            : `<div class="tsamples">${x.result.values.slice(0, 8).map((v) => `<span>${esc(shown(v))}</span>`).join("")}</div><div class="tsub">${esc(app.t("formula.rows", { n: x.result.values.length, blank: x.result.blank }))}</div>`) + "</td></tr>").join("") + "</tbody></table></div>";
    }
    return `<section class="tformulas"><h3>${esc(app.t("formula.title"))}</h3><p class="thint">${esc(app.t("formula.why"))}</p>${body}</section>`;
  };
  const renderTerm = (t) => {
    const kind = typeKind(t.type);
    let html = `<div class="tpath">${t.path.map(esc).join(' <span aria-hidden="true">›</span> ')}</div><h2 class="tname1">${esc(t.name)}${t.korean && t.korean !== t.name ? ` <span class="tko">${esc(t.korean)}</span>` : ""}</h2>` +
      `<dl class="tdef"><dt>${esc(app.t("terms.f.type"))}</dt><dd>${t.type ? `<code>${esc(t.type)}</code> <span class="tkind">${esc(kindName(kind))}</span> <span class="tsub">${esc(app.t("std.byStandardNo", { col: t.standardType }))}</span>` : `<span class="tsub">${esc(app.t(app.meta ? "std.typeNone" : "std.sensitiveNoMeta"))}</span>`}</dd>` +
      `<dt>${esc(app.t("terms.f.synonyms"))}</dt><dd>${t.synonyms.length ? `<span class="tchips">${t.synonyms.map((s) => `<span class="tchip">${esc(s)}</span>`).join("")}</span>` : "—"}</dd>` +
      `<dt>${esc(app.t("terms.f.formula"))}</dt><dd>${t.formula ? `<code class="tformula">${esc(t.formula)}</code>` : "—"}</dd>` +
      (t.about ? `<dt>${esc(app.t("terms.f.about"))}</dt><dd>${esc(t.about)}</dd>` : "") + termSensitiveRow(app, sem, t) + "</dl>";
    html += termStandardHtml(app, sem, t);
    const ix = cols();
    if (!ix) { main.innerHTML = html + `<p class="thint">${esc(app.t("terms.openFolder"))}</p>`; return; }
    if (t.formula) html += formulaHtml(t);
    /* the term in the company's database: the columns its names head, with their types, against the type declared */
    if (app.schema && app.schema.size && !(app.meta && sem.standardsOf(t).length)) {
      const names = new Set([t.name, t.korean, ...t.synonyms].filter(Boolean).map(keyOfName)), declared = typeKind(t.type);
      const inDb = app.schema.tables.flatMap((x) => x.columns.filter((c) => names.has(keyOfName(c.name))).map((c) => ({ x, c })));
      html += `<section><h3>${esc(app.t("schema.inDb"))}</h3>` + (inDb.length ? `<div class="ttable"><table><thead><tr><th>${esc(app.t("schema.table"))}</th><th>${esc(app.t("schema.column"))}</th><th>${esc(app.t("schema.type"))}</th></tr></thead><tbody>` +
        inDb.slice(0, 80).map(({ x, c }) => { const agrees = !declared || !c.type || typeKind(c.type) === declared; return `<tr class="${agrees ? "" : "off"}"><td>${esc(tableName(x))}</td><td><b>${esc(c.name)}</b></td><td><span class="tkind${agrees ? "" : " bad"}">${agrees ? "" : "⚠ "}${esc(c.type || "—")}</span></td></tr>`; }).join("") + "</tbody></table></div>" : `<p class="tnone">${esc(app.t("schema.notInDb"))}</p>`) + "</section>";
    }
    const u = usageOf(t, app.corpus, ix);
    html += `<div class="tgrid"><section><h3>${esc(app.t("terms.byName"))}</h3><div class="tbars">${u.byName.map((b) => `<div class="tbar"><span class="k">${esc(b.name)}</span><span class="b"><i style="width:${Math.max(3, Math.round(((b.columns + b.docs) / Math.max(1, ...u.byName.map((x) => x.columns + x.docs))) * 100))}%"></i></span><span class="v">${esc(app.t("terms.colsDocs", { c: b.columns, d: b.docs }))}</span></div>`).join("")}</div></section>` +
      `<section><h3>${esc(app.t("terms.byFolder"))}</h3>${bars(u.byFolder, u.documents, (k) => k || app.state.folderName)}</section>` +
      `<section><h3>${esc(app.t("terms.byFamily"))}</h3>${bars(u.byFamily, u.documents, (k) => app.t("family." + k))}</section>` +
      `<section><h3>${esc(app.t("terms.kinds"))}</h3>${bars(u.kinds, u.columns.length, kindName)}</section></div>`;
    if (u.near.length) {
      html += `<section><h3>${esc(app.t("terms.near"))}</h3><p class="thint">${esc(app.t("terms.near.why"))}</p><div class="ttable"><table><thead><tr><th>${esc(app.t("terms.c.file"))}</th><th>${esc(app.t("terms.c.header"))}</th><th>${esc(app.t("terms.c.nearTo"))}</th><th>${esc(app.t("terms.c.edits"))}</th><th>${esc(app.t("terms.c.kind"))}</th></tr></thead><tbody>` +
        u.near.slice(0, 60).map((c) => `<tr><td>${docLink(c.doc)}</td><td><b>${esc(c.header)}</b></td><td>${esc(c.by)}</td><td>${c.distance}</td><td><span class="tkind">${esc(kindName(c.kind))}</span></td></tr>`).join("") + "</tbody></table></div></section>";
    }
    /* the folder's own candidates for synonyms: words near the term in the space of meaning (LSA) */
    const names = new Set([t.name, t.korean, ...t.synonyms].filter(Boolean).map(normalName));
    const near = (app.corpus.nearWords ? app.corpus.nearWords(t.name, 24) : []).filter(([w, s]) => s > 0.3 && !names.has(normalName(w)) && w.length > 1).slice(0, 12);
    if (near.length) html += `<section><h3>${esc(app.t("terms.related"))}</h3><p class="thint">${esc(app.t("terms.related.why"))}</p><div class="tchips">${near.map(([w, s]) => `<span class="tchip" title="${s.toFixed(2)}">${esc(w)}</span>`).join("")}</div></section>`;
    html += `<section><h3>${esc(app.t("terms.mentions"))}</h3>` + (u.mentions.length ? `<div class="tmentions">${u.mentions.slice(0, 60).map((m) => docLink(m.doc, `<span class="n">${m.count}</span>${m.ocr ? `<span class="tocr" title="${esc(app.t("terms.viaOcr.why"))}">${esc(app.t("terms.viaOcr"))}</span>` : ""}`)).join("")}</div>` : `<p class="tnone">${esc(app.t("terms.none"))}</p>`) + "</section>";
    html += `<section><h3>${esc(app.t("terms.columns"))}</h3>` + (u.columns.length ? `<div class="ttable"><table><thead><tr><th>${esc(app.t("terms.c.file"))}</th><th>${esc(app.t("terms.c.where"))}</th><th>${esc(app.t("terms.c.header"))}</th><th>${esc(app.t("terms.c.kind"))}</th><th>${esc(app.t("terms.c.filled"))}</th><th>${esc(app.t("terms.c.samples"))}</th></tr></thead><tbody>` +
      u.columns.map((c) => `<tr class="${c.agrees ? "" : "off"}"><td>${docLink(c.doc)}<div class="tsub">${esc([folderOf(app.corpus.docs[c.doc].path) || app.state.folderName, sourceText(app, app.corpus.docs[c.doc])].filter(Boolean).join(" · "))}</div></td><td>${esc(c.where || "—")}</td><td><b>${esc(c.header)}</b>${normalName(c.by) !== normalName(t.name) ? `<div class="tsub">${esc(app.t("terms.as", { name: c.by }))}</div>` : ""}</td><td><span class="tkind${c.agrees ? "" : " bad"}">${c.agrees ? "✓" : "⚠"} ${esc(kindName(c.kind))}</span></td><td>${c.filled}/${c.rows} · ${esc(app.t("terms.distinct", { n: c.distinct }))}</td><td><div class="tsamples">${c.samples.map((raw) => { const v = app.maskCell(c.header, raw, placeOfTable(app.corpus.docs[c.doc], app.corpus.docs[c.doc].tables[c.table])); return `<span>${esc(v.length > 24 ? v.slice(0, 23) + "…" : v)}</span>`; }).join("")}</div></td></tr>`).join("") +
      "</tbody></table></div>" : `<p class="tnone">${esc(app.t("terms.noColumns"))}</p>`) + "</section>";
    main.innerHTML = html;
  };


  /* Ossie: the folder's semantic model, its datasets and fields, named by the dictionary in use */
  /* relationships proposed from the dictionary, made again when the folder or the dictionary changes; what a person
     decided of each is kept with the dictionary in use */
  let relCache = null;
  const candidates = () => {
    if (!app.corpus || !glossary) return [];
    if (!relCache || relCache.corpus !== app.corpus || relCache.glossary !== glossary) relCache = { corpus: app.corpus, glossary, list: proposeRelationships(app.corpus.docs, glossary.terms) };
    return relCache.list;
  };
  const inUse = () => dictOf(store.remembered(ACTIVE_KEY, ""));
  const decisions = () => (inUse() && inUse().relations) || {};
  const accepted = () => { const dec = decisions(); return candidates().filter((c) => relationState(c, dec) === "accepted"); };
  const model = () => ossieModel(app.corpus.docs, glossary ? glossary.terms : [], app.state.folderName, accepted(), { sensitive: (col, at) => app.cellRule(col, at, true) });
  const ossie = () => (app.corpus ? model().semantic_model[0] : null);
  const relationsHtml = () => {
    if (!glossary) return "";
    const list = candidates(), dec = decisions(), live = relationGroups(list).flatMap((g) => g.live), on = live.filter((c) => relationState(c, dec) === "accepted").length;
    return `<section class="trels"><h3>${esc(app.t("ossie.rel.title"))} <span class="tsub">${esc(app.t("ossie.rel.count", { n: live.length, a: on }))}</span></h3><p class="thint">${esc(app.t("ossie.rel.why"))}</p>${relationsCards(app, list, dec)}</section>`;
  };
  /* a whole group written or not, or one line of it left out or put back */
  const decideGroup = (term, to) => {
    const d = inUse();
    if (!d) return;
    const relations = { ...(d.relations || {}) };
    const g = relationGroups(candidates()).find((x) => x.term === term);
    for (const c of g ? g.live : []) relations[c.key] = to;
    save({ ...d, relations, changed: Date.now() });
  };
  const toggleOne = (key) => {
    const d = inUse(), c = candidates().find((x) => x.key === key);
    if (!d || !c || isCopy(c)) return;
    /* (a line left out of a written relationship, or put back) */
    const relations = { ...(d.relations || {}) };
    relations[key] = relationState(c, relations) === "accepted" ? "rejected" : "accepted";
    save({ ...d, relations, changed: Date.now() });
  };
  const exportOssie = () => {
    const yaml = "# Apache Ossie (Open Semantic Interchange) semantic model, core-spec 0.1.1\n" + toYaml(model()) + "\n";
    download(yaml, "application/yaml", (app.state.folderName || "folder") + ".ossie.yaml");
  };
  const download = (text, type, name) => {
    const url = URL.createObjectURL(new Blob([text], { type })), link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  const renderOssieTree = (m) => {
    tree.innerHTML = m ? m.datasets.filter((ds) => !filter || normalName(ds.name + ds.fields.map((f) => f.label).join(" ")).includes(normalName(filter))).map((ds, i) => `<div class="tcat" role="treeitem" aria-level="1" aria-expanded="true" style="padding-left:10px"><span class="tchev">▾</span>${esc(ds.name)}</div>` +
      ds.fields.map((f, j) => `<div class="tterm${f.description ? "" : " unused"}" role="treeitem" tabindex="0" aria-level="2" aria-selected="${ossiePicked === i + ":" + j}" data-field="${i}:${j}" style="padding-left:24px"><span class="tname">${esc(f.label)}</span>${f.description ? `<span class="tko">${esc(f.description || "")}</span>` : ""}</div>`).join("")).join("") : "";
  };
  const renderOssie = () => {
    const m = ossie();
    renderOssieTree(m);
    if (!m) { main.innerHTML = `<div class="tempty"><h2>Ossie</h2><p>${esc(app.t("ossie.why"))}</p><p class="thint">${esc(app.t("terms.openFolder"))}</p></div>`; return; }
    const fields = m.datasets.reduce((n, ds) => n + ds.fields.length, 0), named = m.datasets.reduce((n, ds) => n + ds.fields.filter((f) => f.description).length, 0);
    let html = `<div class="tbar1"><h2>Ossie <span class="tko">${esc(app.t("ossie.sub"))}</span></h2><span class="grow"></span><button type="button" class="primary" data-act="ossie">${esc(app.t("terms.ossie"))}</button></div><p class="thint">${esc(app.t("ossie.why"))}</p>` +
      `<div class="tcards"><div class="tcard"><b>${m.datasets.length}</b><span>${esc(app.t("ossie.datasets"))}</span></div><div class="tcard"><b>${fields}</b><span>${esc(app.t("ossie.fields"))}</span></div><div class="tcard"><b>${named}</b><span>${esc(app.t("ossie.named"))}</span></div><div class="tcard"><b>${(m.metrics || []).length}</b><span>${esc(app.t("ossie.metrics"))}</span></div><div class="tcard"><b>${(m.relationships || []).length}</b><span>${esc(app.t("ossie.relationships"))}</span></div></div>`;
    const [i, j] = (ossiePicked || "").split(":").map(Number), ds = m.datasets[i], f = ds && ds.fields[j];
    if (f) {
      const ext = f.custom_extensions ? JSON.parse(f.custom_extensions[0].data) : null;
      html += `<section><h3>${esc(f.label)}</h3><dl class="tdef"><dt>${esc(app.t("ossie.dataset"))}</dt><dd>${esc(ds.name)} <span class="tsub">${esc(ds.source)}</span></dd><dt>${esc(app.t("ossie.expression"))}</dt><dd><code>${esc(f.expression.dialects[0].expression)}</code></dd>` +
        (ext && ext.sensitive ? `<dt>${esc(app.t("ossie.sensitive"))}</dt><dd><span class="tkind bad">${esc([ext.sensitive.enc_type, ext.sensitive.rule].filter(Boolean).join(" · ") || app.t("gov.dictionary"))}</span> <span class="tsub">${esc(ext.sensitive.from)}</span></dd>` : "") +
        (ext && ext.database_type ? `<dt>${esc(app.t("schema.type"))}</dt><dd><code>${esc(ext.database_type)}</code></dd>` : "") +
        (ext && ext.term ? `<dt>${esc(app.t("ossie.term"))}</dt><dd><b>${esc(ext.term)}</b>${ext.declared_type ? ` · <code>${esc(ext.declared_type)}</code>` : ""} · ${esc(app.t(ext.agrees ? "ossie.agrees" : "ossie.disagrees", { kind: app.t("terms.kind." + (ext.values_seen || "unknown")) }))}</dd><dt>${esc(app.t("terms.f.synonyms"))}</dt><dd><span class="tchips">${f.ai_context.synonyms.map((s) => `<span class="tchip">${esc(s)}</span>`).join("")}</span></dd>` : `<dt>${esc(app.t("ossie.term"))}</dt><dd>${esc(app.t("ossie.noTerm"))}</dd>`) + "</dl></section>";
    } else {
      html += relationsHtml();
      html += `<section><h3>${esc(app.t("ossie.datasets"))}</h3><div class="tbars">${m.datasets.slice(0, 40).map((d) => `<div class="tbar"><span class="k">${esc(d.name)}</span><span class="b"><i style="width:${Math.max(3, Math.round((d.fields.filter((x) => x.description).length / Math.max(1, d.fields.length)) * 100))}%"></i></span><span class="v">${d.fields.filter((x) => x.description).length}/${d.fields.length}</span></div>`).join("")}</div></section>`;
    }
    main.innerHTML = html;
  };

  /* + 사전 추가: a name, then where to start; the usual or an empty shape opens the shape editor */
  let start = "default", draftName = "";
  /* the shape editor of a dictionary being made, whose definition shows its name as typed */
  let newShape = null;
  const renderNew = () => {
    tree.innerHTML = "";
    main.innerHTML = `<div class="tnew"><h2>${esc(app.t("dict.new"))}</h2><label class="tfield"><span>${esc(app.t("dict.name"))}</span><input type="text" class="tname-in" value="${esc(draftName)}" placeholder="${esc(app.t("dict.namePlaceholder"))}"></label>` +
      `<div class="tstarts" role="group" aria-label="${esc(app.t("dict.start"))}">${["default", "empty", "file", "sample"].map((k) => `<button type="button" data-start="${k}" aria-pressed="${start === k}">${esc(app.t("dict.start." + k))}</button>`).join("")}</div>` +
      `<p class="thint">${esc(app.t("dict.start." + start + ".why"))}</p>${problem ? `<p class="problem">${esc(problem)}</p>` : ""}<div class="tshape-host"></div></div>`;
    const shapeHost = main.querySelector(".tshape-host");
    if (start === "default" || start === "empty") {
      const shape = start === "default" ? defaultShape() : { levels: [], top: [], termAt: -2, termLabel: "용어", fields: [] };
      newShape = mountShapeEditor(shapeHost, app, shape, { name: () => main.querySelector(".tname-in")?.value || app.t("dict.untitled"), saveLabel: app.t("dict.create"), onSave: (s) => add(newDictionary(main.querySelector(".tname-in").value || app.t("dict.untitled"), s)), onCancel: list.length ? () => { current = list[list.length - 1].id; render(); } : undefined });
    } else if (start === "file") {
      shapeHost.innerHTML = `<button type="button" class="primary" data-act="open">${esc(app.t("terms.open"))}</button><p class="thint">${esc(app.t("terms.empty.shapes"))}</p>`;
    } else {
      shapeHost.innerHTML = `<button type="button" class="primary" data-act="sample">${esc(app.t("dict.start.sample"))}</button>`;
    }
  };

  /* a dictionary picked: its name, the toggles, its actions, then the overview or the shape */
  const renderDict = (d) => {
    renderTree();
    /* the views: the overview (with the pivot), putting terms in, and the dictionary as JSON or as Ossie's YAML; the
       shape is the dictionary's settings, beside renaming and deleting */
    /* the dictionary's name leads back to its front page from any of its terms or views */
    const bar = `<div class="tbar1"><h2><button type="button" class="tdhome" data-home title="${esc(app.t("dict.home"))}">${esc(d.name)}</button></h2><div class="tseg" role="group" aria-label="${esc(app.t("dict.view"))}">${["overview", "entry", "json", "ossie"].map((k) => `<button type="button" data-tab="${k}" aria-pressed="${tab === k}">${esc(app.t("dict.tab." + k))}</button>`).join("")}</div><span class="grow"></span>` +
      `<button type="button" data-tab="shape" aria-pressed="${tab === "shape"}">${esc(app.t("dict.settings"))}</button><button type="button" data-act="rename">${esc(app.t("dict.rename"))}</button><button type="button" data-act="delete" class="${confirmDelete ? "danger" : ""}">${esc(app.t(confirmDelete ? "dict.deleteSure" : "dict.delete"))}</button></div>`;
    if (tab === "entry") {
      main.innerHTML = bar + '<div class="tentry-host"></div>';
      if (!entryStates.has(d.id)) entryStates.set(d.id, { draft: null, editing: -1, pasted: "", said: "" });
      mountRecords(main.querySelector(".tentry-host"), app, { dict: d, terms: glossary ? glossary.terms : [], index: cols(), state: entryStates.get(d.id), onSave: (next) => { save(next); use(next); render(); } });
      return;
    }
    if (tab === "json" || tab === "ossie") {
      if (tab === "json") codeNow = { text: JSON.stringify(dictionaryJson(d), null, 2), lang: "json", file: d.name + ".dictionary.json", type: "application/json" };
      else codeNow = app.corpus ? { text: "# Apache Ossie (Open Semantic Interchange) semantic model, core-spec 0.1.1\n" + toYaml(model()) + "\n", lang: "yaml", file: (app.state.folderName || "folder") + ".ossie.yaml", type: "application/yaml" } : null;
      main.innerHTML = bar + `<p class="thint">${esc(app.t(tab === "json" ? "dict.json.why" : "dict.ossie.why"))}</p>` + (codeNow ? codeBlock(app, codeNow) : `<p class="thint">${esc(app.t("terms.openFolder"))}</p>`);
      return;
    }
    if (tab === "shape") {
      main.innerHTML = bar + `<p class="thint">${esc(app.t("dict.shape.why", { n: d.records.length }))}</p><div class="tshape-host"></div>`;
      mountShapeEditor(main.querySelector(".tshape-host"), app, d, { onSave: (s) => { const next = reshape(d, s); save(next); use(next); tab = "overview"; render(); } });
      return;
    }
    const t = glossary && glossary.terms[picked];
    if (t) renderTerm(t);
    else if (glossary && glossary.terms.length) renderOverview();
    else main.innerHTML = `<p class="thint">${esc(app.t("dict.noRecords"))}</p>`;
    main.insertAdjacentHTML("afterbegin", bar);
  };

  const renderList = () => {
    listEl.innerHTML = `<button type="button" class="tdict${current === "ossie" ? " on" : ""}" data-dict="ossie" role="listitem"><b>Ossie</b><small>${esc(app.t("ossie.sub"))}</small></button>` +
      `<button type="button" class="tdict${current === "governance" ? " on" : ""}" data-dict="governance" role="listitem"><b>${esc(app.t("gov.title"))}</b><small>${esc(app.t("gov.sub", { n: (app.privacy.matches || []).length }))}</small></button>` +
      /* its sections, indented under it */
      `<div class="tdsubs" role="group" aria-label="${esc(app.t("gov.title"))}">${governancePage.sections.map((k) => `<button type="button" class="tdsub${current === "governance" && governancePage.tab() === k ? " on" : ""}" data-govsub="${k}" aria-pressed="${current === "governance" && governancePage.tab() === k}">${esc(app.t("gov.tab." + k))}</button>`).join("")}</div>` +
      /* the business dictionaries, under 용어 사전 as 스키마's sections are under it */
      `<button type="button" class="tdict${dictOf(current) || current === "new" ? " on" : ""}" data-dictroot role="listitem"><b>${esc(app.t("dict.root"))}</b><small>${esc(app.t("dict.rootSub", { n: list.length }))}</small></button>` +
      `<div class="tdsubs" role="group" aria-label="${esc(app.t("dict.root"))}">${list.map((d) => `<button type="button" class="tdsub${current === d.id ? " on" : ""}" data-dict="${esc(d.id)}" aria-pressed="${current === d.id}">${esc(d.name)}<small>${esc(app.t("terms.count", { n: d.records.length.toLocaleString(app.lang) }))}${glossary && store.remembered(ACTIVE_KEY, "") === d.id ? " · " + esc(app.t("dict.inUse")) : ""}</small></button>`).join("")}` +
      `<button type="button" class="tdsub add${current === "new" ? " on" : ""}" data-act="new">+ ${esc(app.t("dict.add"))}</button></div>`;
  };

  const render = () => {
    side.querySelector("h2").textContent = app.t("dict.title");
    const d = dictOf(current);
    side.querySelector(".tcount").textContent = d ? app.t("terms.count", { n: d.records.length.toLocaleString(app.lang) }) : "";
    if (current === "schema") current = "governance";
    find.placeholder = app.t(current === "ossie" ? "ossie.find" : "terms.find");
    find.setAttribute("aria-label", find.placeholder);
    find.hidden = current === "new" || current === "governance" || (current !== "ossie" && !d);
    tree.setAttribute("aria-label", app.t("terms.title"));
    renderList();
    if (current === "ossie") renderOssie();
    else if (current === "governance") { tree.innerHTML = ""; main.innerHTML = governancePage.main(); }
    else if (current === "new" || !d) renderNew();
    else renderDict(d);
  };

  side.addEventListener("click", (e) => {
    const a = e.target.closest("button[data-act]");
    if (a && a.dataset.act === "new") { current = "new"; problem = ""; render(); return; }
    if (e.target.closest("button[data-dictroot]")) { const d = dictOf(store.remembered(ACTIVE_KEY, "")) || list[0]; current = d ? d.id : "new"; picked = -1; tab = "overview"; if (d) use(d); render(); return; }
    const sub = e.target.closest("button[data-govsub]");
    if (sub) { current = "governance"; governancePage.setTab(sub.dataset.govsub); render(); return; }
    const dd = e.target.closest("[data-dict]");
    if (dd) {
      current = dd.dataset.dict;
      picked = -1;
      ossiePicked = null;
      tab = "overview";
      confirmDelete = false;
      const d = dictOf(current);
      if (d) use(d);
      render();
      return;
    }
    /* a group folds and unfolds by its arrow only (and Enter or Space on it), not by its name */
    const cat = e.target.closest("[data-cat]");
    if (cat) { if (e.target.closest(".tchev") || e.detail === 0) { const p = cat.dataset.cat; if (open.has(p)) open.delete(p); else open.add(p); renderTree(); } return; }
    const fld = e.target.closest("[data-field]");
    if (fld) { ossiePicked = fld.dataset.field; render(); return; }
    const term = e.target.closest("[data-term]");
    if (!term) return;
    picked = Number(term.dataset.term);
    /* in 용어 입력, a term picked is the one being edited: put in the form, marked in the list */
    const d = dictOf(current), t = glossary && glossary.terms[picked], r = d && t ? d.records.find((x) => x.id === t.record) : null;
    if (tab === "entry" && r) {
      entryStates.set(d.id, { draft: { path: [...r.path], name: r.name, values: JSON.parse(JSON.stringify(r.values)), groups: {} }, editing: r.id, pasted: "", said: "" });
      render();
      main.querySelector(".enlist tr.on")?.scrollIntoView({ block: "nearest" });
      main.querySelector(".enform [data-name]")?.focus();
      return;
    }
    tab = "overview";
    render();
    main.scrollTop = 0;
  });
  side.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target.closest("[data-cat], [data-term], [data-field]")) { e.preventDefault(); e.target.click(); }
  });
  main.addEventListener("click", async (e) => {
    const code = e.target.closest("[data-code]");
    if (code && codeNow) {
      if (code.dataset.code === "save") download(codeNow.text, codeNow.type, codeNow.file);
      else { try { await navigator.clipboard.writeText(codeNow.text); code.textContent = app.t("code.copied"); } catch (_e) { code.textContent = app.t("code.copyFailed"); } }
      return;
    }
    const grp = e.target.closest("button[data-relgroup]");
    if (grp) { const y = main.scrollTop; decideGroup(grp.dataset.relgroup, grp.dataset.to); render(); main.scrollTop = y; return; }
    const spoke = e.target.closest("g[data-rel][role=button]");
    if (spoke) { const y = main.scrollTop; toggleOne(spoke.dataset.rel); render(); main.scrollTop = y; return; }
    const st = e.target.closest("[data-start]");
    if (st) { draftName = main.querySelector(".tname-in")?.value || draftName; start = st.dataset.start; problem = ""; render(); return; }
    if (e.target.closest("[data-home]")) { picked = -1; tab = "overview"; confirmDelete = false; render(); main.scrollTop = 0; return; }
    const tb = e.target.closest("[data-tab]");
    if (tb) { tab = tb.dataset.tab; confirmDelete = false; render(); return; }
    const a = e.target.closest("button[data-act]");
    if (a) {
      const d = dictOf(current);
      if (a.dataset.act === "open") file.click();
      else if (a.dataset.act === "sample") await add(dictionaryFromTerms(app.t("dict.sampleName"), parseGlossary(SAMPLE_GLOSSARY).terms));
      else if (a.dataset.act === "ossie") exportOssie();
      else if (a.dataset.act === "json" && d) download(JSON.stringify(dictionaryJson(d), null, 2), "application/json", d.name + ".dictionary.json");
      else if (a.dataset.act === "rename" && d) {
        const h = main.querySelector(".tbar1 h2");
        h.innerHTML = `<input type="text" class="tname-in" value="${esc(d.name)}" aria-label="${esc(app.t("dict.name"))}">`;
        const inp = h.querySelector("input");
        inp.select();
        const done = () => { const name = inp.value.trim(); if (name && name !== d.name) save({ ...d, name, changed: Date.now() }); render(); };
        inp.addEventListener("keydown", (ev) => { if (ev.key === "Enter") done(); if (ev.key === "Escape") render(); });
        inp.addEventListener("blur", done, { once: true });
      } else if (a.dataset.act === "delete" && d) {
        if (!confirmDelete) { confirmDelete = true; render(); return; }
        confirmDelete = false;
        list = list.filter((x) => x.id !== d.id);
        write(() => dicts.remove(d.id));
        const next = list[list.length - 1] || null;
        current = next ? next.id : "ossie";
        use(next);
        render();
      }
      return;
    }
    const doc = e.target.closest("[data-doc]");
    if (doc) { app.setView("graph"); app.select(Number(doc.dataset.doc)); return; }
    const term = e.target.closest("[data-term]");
    /* a term named from the schema view opens in the dictionary in use */
    if (term && current === "governance") { app.actions.openTerm(Number(term.dataset.term)); return; }
    if (term) { picked = Number(term.dataset.term); render(); }
  });
  /* a new dictionary's name, typed, is in its definition at once */
  main.addEventListener("input", (e) => { if (e.target.classList.contains("tname-in") && current === "new") { draftName = e.target.value; if (newShape) newShape.refresh(); } });
  file.addEventListener("change", async () => {
    const f = file.files && file.files[0];
    if (f) await importText(await f.text(), f.name.replace(/\.json$/i, "").replace(/\.dictionary$/i, ""));
    file.value = "";
  });
  /* a dictionary dropped on the view: a new one */
  host.addEventListener("dragover", (e) => { if ([...(e.dataTransfer?.items || [])].some((i) => i.kind === "file")) { e.preventDefault(); e.stopPropagation(); } });
  host.addEventListener("drop", async (e) => {
    const f = [...(e.dataTransfer?.files || [])].find((x) => /\.json$/i.test(x.name));
    if (!f) return;
    e.preventDefault();
    e.stopPropagation();
    await importText(await f.text(), f.name.replace(/\.json$/i, ""));
  });
  find.addEventListener("input", () => { filter = find.value.trim(); if (current === "ossie") renderOssieTree(ossie()); else renderTree(); });
  app.on("schema", () => render());
  app.on("meta", () => { if (glossary) { giveStandards(); app.emit("glossary", glossary); } else sem.forget(); render(); });
  /* the governance page's tabs and fixes: a term's standard column chosen, a term or a standard marked as personal data */
  main.addEventListener("keydown", (e) => {
    const g = e.key === "Enter" || e.key === " " ? e.target.closest && e.target.closest("g[data-rel][role=button]") : null;
    if (!g) return;
    e.preventDefault();
    const key = g.dataset.rel, y = main.scrollTop;
    toggleOne(key);
    render();
    main.scrollTop = y;
    main.querySelector(`g[data-rel="${CSS.escape(key)}"]`)?.focus();
  });
  main.addEventListener("click", (e) => {
    /* a term's standard column chosen (a physical name, "" for none, "?" to choose again), or its 개인정보 set */
    /* a standard's business term chosen (a term's key, "" for none, "?" to choose again), on a term's page or in 스키마 › IT 메타 */
    const as = e.target.closest("button[data-assign]");
    if (as) { e.stopPropagation(); app.actions.assignStandard(as.dataset.assign, as.dataset.assignTerm); return; }
    if (current !== "governance") return;
    const mf = e.target.closest("button[data-metafilter]");
    if (mf) { governancePage.setFilter(mf.dataset.metafilter); render(); return; }
    const gs = e.target.closest("button[data-gstd]");
    if (gs && !e.target.closest("[data-term]")) { e.stopPropagation(); const y = main.scrollTop; governancePage.pickStandard(gs.dataset.gstd); render(); main.scrollTop = y; return; }
    const cf = e.target.closest("button[data-colfilter]");
    if (cf) { e.stopPropagation(); const y = main.scrollTop; governancePage.setColumns({ filter: cf.dataset.colfilter }); render(); main.scrollTop = y; return; }
    const gtb = e.target.closest("button[data-gtable]");
    if (gtb) { e.stopPropagation(); const y = main.scrollTop; governancePage.pickTable(gtb.dataset.gtable); render(); main.scrollTop = y; }
  }, true);
  /* the governance view's files opened here, and its suspects saved as entries */
  let govKind = "";
  main.addEventListener("click", (e) => {
    const o = e.target.closest("button[data-gov-open]");
    if (o) { govKind = o.dataset.govOpen; main.querySelector("input[data-gov-file]").click(); return; }
    const mk = e.target.closest("button[data-gov-mark]");
    if (mk) governancePage.markSuspect(Number(mk.dataset.govMark));
  });
  /* a wide table's columns found as the name is typed; the box keeps its focus and caret */
  main.addEventListener("input", (e) => {
    if (!e.target.matches || !e.target.matches("input[data-colfind]")) return;
    const at = e.target.selectionStart, y = main.scrollTop;
    governancePage.setColumns({ find: e.target.value });
    render();
    main.scrollTop = y;
    const box = main.querySelector("input[data-colfind]");
    if (box) { box.focus(); box.setSelectionRange(at, at); }
  });
  main.addEventListener("change", async (e) => {
    if (!e.target.matches("input[data-gov-file]")) return;
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    const why = await app.actions.loadRegistry(govKind, f.name, await f.text());
    if (why) app.actions.error(why);
  });
  app.on("corpus", () => { index = null; render(); });
  app.on("lang", render);
  app.on("privacy", render);
  app.on("view", (v) => { if (v === "terms") render(); });

  /* the dictionaries kept: the one in use last time is put in use again; a dictionary kept by an older page (one JSON
     text) becomes a dictionary of the list */
  const ready = (async () => {
    list = (await dicts.list()).map(upgrade);
    const old = store.remembered(OLD_KEY, "");
    if (old) {
      try { list.push(fromText(old, app.t("dict.sampleName"))); await dicts.put(list[list.length - 1]); } catch (_e) { /* not a dictionary */ }
      store.remember(OLD_KEY, "");
    }
    const kept = dictOf(store.remembered(ACTIVE_KEY, "")) || list[list.length - 1] || null;
    if (kept) { current = kept.id; use(kept); }
    render();
  })();
  render();
  /** A standard column's business term chosen (a term's key, "" for none), kept with the dictionary in use by the
      standard's physical name; "?" shows the choice, inside the standard's card. */
  app.actions.assignStandard = (physical, key) => {
    const d = inUse();
    if (!d) return;
    const y = main.scrollTop;
    if (key === "?") { sem.asking = sem.asking === physical ? null : physical; render(); main.scrollTop = y; return; }
    sem.asking = null;
    const next = { ...d, standards: { ...sem.choices(), [physical]: key }, changed: Date.now() };
    delete next.bridge;
    save(next);
    use(next);
    sem.forget();
    render();
    main.scrollTop = y;
  };
  app.actions.openTerm = (id) => { const d = dictOf(store.remembered(ACTIVE_KEY, "")); if (d) current = d.id; tab = "overview"; picked = id; render(); };
  return { glossary: () => glossary, pick: (id) => { picked = id; render(); }, ready, list: () => list, saved: () => writing };
}
