// SPDX-License-Identifier: Apache-2.0
// 스키마: the company's data as its business terms define it. A business term defines a standard column of the IT
// meta (its physical name, type, and whether it is personal data under which masking rule); the standard is used in
// the tables of every server (the schema, from SYSCAT); the masking follows the standard wherever it is found. Four tabs,
// chosen by toggle buttons:
// - IT 메타: every standard column with the business term it is, whether it is personal data and how it is masked, and
//   the servers and tables that use it (as named, deviating, or under a near, non-standard name);
// - 카탈로그: every table of every server, its columns each with its standard, its term and its masking, and the folder's
//   sheets and queries that use the table;
// - 개인정보: the folder's sensitive columns and how each was matched, the near names, the suspects, what queries expose;
// - 파일: the registry files (IT meta, standard words, schema, sensitive), opened or replaced here.
// A term and its standard are joined by ./semantic.js; the joining is chosen or confirmed on the term's own page.

import { queryExposures, staleEntries, suspectEntries, toYaml } from "../../application/glossary/index.js";
import { semanticModel } from "../../application/semantic/index.js";
import { keyOfName, maskByRule } from "../../domain/privacy/index.js";
import { tableName } from "../../domain/schema/index.js";
import { esc, familyClass } from "../app/index.js";
import { moreHtml, tableHtml } from "../table/index.js";
import { codeBlock } from "./code.js";
import { mountPivot } from "./pivot.js";
import { registryEditor } from "./registryedit.js";
import { termPicker } from "./standard.js";

/* the sections under 스키마 in the side panel; the semantic model (Ossie) read from the rest */
const GOV_TABS = ["meta", "catalog", "privacy", "model", "files"];
const GOV_VIEWS = GOV_TABS;
const META_FILTERS = ["all", "ask", "sensitive", "noTerm", "unused", "off"];

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {{ glossary: () => { terms: any[] } | null, semantic: ReturnType<import("./semantic.js").createSemantic> }} o
 */
export function governanceView(app, o) {
  let tab = "meta", filter = "all", pickedStd = "", pickedTable = "", colFilter = "all";
  const sem = o.semantic, reg = registryEditor(app);
  /* the semantic model (Ossie), made again when the schema, the meta, the terms' choices or the folder change */
  let modelMade = null;
  const model = () => {
    if (!app.schema || !app.schema.size) return null;
    const rows = sem.standards(), g = o.glossary();
    if (modelMade && modelMade.schema === app.schema && modelMade.rows === rows && modelMade.corpus === app.corpus) return modelMade.value;
    const value = semanticModel({ name: app.state.folderName || "company", schema: app.schema, standards: rows, conformance: sem.conformance(), terms: g ? g.terms : [], docs: app.corpus ? app.corpus.docs : [] });
    modelMade = { schema: app.schema, rows, corpus: app.corpus, value };
    return value;
  };
  /* a dataset of the model, by its name: the catalog's key of its table, so its name opens it there */
  const tableKeyOf = (m, name) => {
    const ds = m.semantic_model[0].datasets.find((d) => d.name === name), s = app.schema;
    const t = ds && s && s.tables.find((x) => [x.server, x.schema, x.table].filter(Boolean).join(".") === ds.source);
    return t ? [t.server, t.schema, t.table].join("|") : "";
  };
  const tableGo = (m, name) => { const k = tableKeyOf(m, name); return k ? `<button type="button" class="gname gtablego" data-gtable-go="${esc(k)}" title="${esc(app.t("gov.toCatalog"))}">${esc(name)}</button>` : `<b>${esc(name)}</b>`; };
  /* a relationship's own facts (how it was found, the queries that confirm it), read once */
  const relFacts = new WeakMap();
  const ext = (x) => { if (!relFacts.has(x)) relFacts.set(x, JSON.parse(x.custom_extensions[0].data)); return relFacts.get(x); };
  const howText = (r) => app.t(ext(r).how === "key" ? "gov.model.byKey" : "gov.model.byQuery");
  const yamlOf = (m) => "# Apache Ossie (Open Semantic Interchange) semantic model, core-spec 0.1.1\n" + toYaml({ semantic_model: m.semantic_model }) + "\n";
  /* the semantic model: what it holds in one sentence, its relationships, and the YAML */
  const modelHtml = () => {
    const m = model();
    if (!m) return `<div class="govempty"><p>${esc(app.t("gov.model.none"))}</p>${openFile("schema")}</div>`;
    const s = m.stats, rels = m.semantic_model[0].relationships || [];
    const cols = [
      { key: "from", label: app.t("gov.rel.from"), text: (r) => r.from, html: (r) => tableGo(m, r.from) },
      { key: "fromCols", label: app.t("schema.column"), text: (r) => r.from_columns.join(", "), html: (r) => `<code>${esc(r.from_columns.join(", "))}</code>` },
      { key: "arrow", label: "", sort: false, filter: false, html: () => '<span class="garrow" aria-hidden="true">→</span>' },
      { key: "to", label: app.t("gov.rel.to"), text: (r) => r.to, html: (r) => tableGo(m, r.to) },
      { key: "toCols", label: app.t("gov.rel.toCols"), text: (r) => r.to_columns.join(", "), html: (r) => `<code>${esc(r.to_columns.join(", "))}</code>` },
      { key: "how", label: app.t("gov.rel.how"), text: howText, html: (r) => `<span class="tsub">${esc(howText(r))}</span>` },
      { key: "confirmed", label: app.t("gov.rel.confirmed"), text: (r) => String(ext(r).confirmed_by.length), num: (r) => ext(r).confirmed_by.length, filter: false, html: (r) => (ext(r).confirmed_by.length ? esc(app.t("gov.model.confirmed", { n: ext(r).confirmed_by.length })) : "—") },
    ];
    return `<p>${esc(app.t("gov.model.sum", s))}</p>` +
      (rels.length ? `<section><h3>${esc(app.t("gov.model.rels"))} <small class="tsub">${rels.length.toLocaleString(app.lang)}</small></h3>${tableHtml(app, { id: "gov.rels", cols, rows: rels, cls: "grels" })}</section>` : "") +
      codeBlock(app, { text: yamlOf(m), lang: "yaml", file: (app.state.folderName || "company") + ".ossie.yaml" });
  };
  const docLink = (i) => { const d = app.corpus.docs[i]; return `<button type="button" class="tdoc" data-doc="${i}" title="${esc(d.path)}"><span class="dot ${familyClass(d.family)}"></span>${esc(d.name)}</button>`; };
  const typeText = (c) => (c.type ? c.type + (c.length !== null && c.length !== undefined ? `(${c.length}${c.scale !== null && c.scale !== undefined ? "," + c.scale : ""})` : "") : "—");
  const rule = (encType, r) => esc([encType, r].filter(Boolean).join(" · ") || app.t("gov.dictionary"));
  const termChip = (t) => `<button type="button" class="tchip" data-term="${t.id}">${esc(t.name)}</button>`;
  const statusText = (k) => k.status === "standard" ? app.t("gov.std.standard")
    : k.status === "deviates" ? k.diffs.map((d) => app.t("gov.diff." + d.what, { standard: d.standard, actual: d.actual })).join(", ")
    : k.near ? app.t(k.nearBy === "remarks" ? "gov.std.nearRemarks" : "gov.std.near", { std: k.near.physical }) : app.t("gov.std.nonstandard");
  const statusOf = (k) => (k.status === "standard" ? `<span class="gok">${esc(statusText(k))}</span>` : `<span class="tkind bad">${esc(statusText(k))}</span>`);
  /* a registry file to open, or the example company's (Kestrelmoor's) to start from */
  const example = (kind) => `<button type="button" data-gov-builtin="${kind}" title="${esc(app.t("registry.builtin.why"))}">${esc(app.t("registry.builtin"))}</button>`;
  const openFile = (kind) => `<span class="govacts"><button type="button" data-gov-open="${kind}">${esc(app.t("registry.open"))} ${esc(app.t("registry." + kind))}</button>${example(kind)}</span>`;


  /* a standard's business words: its term (its role, all its names, its definition), or the way to give it one: its
     candidates, any term of the dictionary found by name, or a new term registered by the standard's logical name */
  const termRow = (c, row, term, g) => {
    if (!g) return `<span class="tsub">${esc(app.t("gov.meta.needDict"))}</span>`;
    const p = c.physical, picking = sem.asking === p;
    /* the term mapped, as text: its name (to open it), its role and how it came; 바꾸기 and 해제 as quiet text buttons */
    const change = `<button type="button" class="gtext" data-assign="${esc(p)}" data-assign-term="?" aria-expanded="${picking}">${esc(app.t(term ? "gov.meta.change" : "gov.meta.addTerm"))}</button>`;
    let html = term
      ? `<div class="gterm1"><button type="button" class="gname" data-term="${term.id}">${esc(term.name)}</button><span class="tsub">${esc(app.t("std.role." + row.role))}</span><span class="grow"></span>${change}<button type="button" class="gtext" data-assign="${esc(p)}" data-assign-term="">${esc(app.t("gov.meta.unmapShort"))}</button></div>`
      : `<div class="gterm1"><span class="tsub">${esc(app.t(row && row.how === "ask" ? "gov.meta.toChoose" : "gov.meta.noTerm"))}</span>${change}</div>`;
    if (term) {
      const words = [term.korean, ...(term.synonyms || [])].filter((w, i, a) => w && w !== term.name && a.indexOf(w) === i);
      if (words.length) html += `<p class="tsub">${esc(app.t("gov.meta.alsoCalled", { words: words.join(", ") }))}</p>`;
      if (term.about) html += `<p class="tsub">${esc(term.about)}</p>`;
    }
    if (picking) html += termPicker(app, sem, row, term, g, c);
    return html;
  };

  /* IT 메타: the standards on the left, each with its term and how it is used; the one picked on the right in full */
  const metaHtml = () => {
    const meta = app.meta;
    if (!meta) return `<div class="govempty"><p>${esc(app.t("gov.meta.none"))}</p>${openFile("schema")}</div>`;
    const conf = sem.conformance(), g = o.glossary();
    /* every standard, the business term left-joined to it */
    const joined = new Map(sem.standards().map((r) => [r.column.physical, r]));
    const rows = meta.columns.map((c) => {
      const uses = sem.usesOf(c.physical), row = joined.get(c.physical) || null;
      return { c, row, term: row ? row.term : null, uses, off: uses.filter((u) => u.status !== "standard").length };
    });
    const pass = { all: () => true, ask: (r) => r.row && r.row.how === "ask", sensitive: (r) => r.c.sensitive, noTerm: (r) => !r.term, unused: (r) => conf && !r.uses.length, off: (r) => r.off > 0 };
    const n = Object.fromEntries(META_FILTERS.map((k) => [k, rows.filter(pass[k]).length]));
    const shown = rows.filter(pass[filter]);
    const sel = shown.find((r) => r.c.physical === pickedStd) || shown[0];
    let html = "";
    if (!g) html += `<p class="thint">${esc(app.t("gov.meta.needDict"))}</p>`;
    html += `<div class="tseg gfilter" role="group" aria-label="${esc(app.t("gov.meta.filter"))}">${META_FILTERS.filter((k) => k === "all" || k === filter || n[k]).filter((k) => (k !== "unused" && k !== "off") || conf).filter((k) => (k !== "noTerm" && k !== "ask") || g).map((k) => `<button type="button" data-metafilter="${k}" aria-pressed="${filter === k}">${esc(app.t("gov.meta.f." + k))} <small>${n[k]}</small></button>`).join("")}</div>`;
    const item = ({ c, row, term, uses, off }) => `<button type="button" class="gitem${sel && sel.c === c ? " on" : ""}" data-gstd="${esc(c.physical)}" data-find="${esc([c.physical, c.logical, term ? term.name : ""].join(" ").toLowerCase())}" aria-pressed="${!!(sel && sel.c === c)}"><span class="gitem-top"><span class="mphys">${esc(c.physical)}</span>${row && row.how === "ask" ? `<span class="tstdtag ask" title="${esc(app.t("gov.meta.f.ask"))}">?</span>` : ""}${c.sensitive ? `<span class="gdot bad" title="${esc(app.t("ossie.sensitive"))}"></span>` : ""}<span class="grow"></span>${conf ? `<span class="tsub">${uses.length ? esc(app.t("gov.meta.inTables", { n: uses.length })) : esc(app.t("gov.meta.unusedOne"))}</span>${off ? `<span class="gdot warn" title="${esc(app.t("gov.meta.offN", { n: off }))}"></span>` : ""}` : ""}</span><span class="gitem-sub">${esc(c.logical)}${term ? ` · <b>${esc(term.name)}</b>` : ""}</span></button>`;
    const pane = (r) => {
      if (!r) return `<p class="tnone">${esc(app.t("terms.none"))}</p>`;
      const { c, row, term, uses } = r;
      const ucols = [
        { key: "server", label: app.t("gov.server"), text: (u) => u.server || "—" },
        { key: "table", label: app.t("schema.table"), text: (u) => [u.schema, u.table].filter(Boolean).join("."), html: (u) => `<button type="button" class="gname gtablego" data-gtable-go="${esc([u.server, u.schema, u.table].join("|"))}" title="${esc(app.t("gov.toCatalog"))}">${esc([u.schema, u.table].filter(Boolean).join("."))}</button>` },
        { key: "column", label: app.t("schema.column"), text: (u) => u.column, html: (u) => `<b>${esc(u.column)}</b>` },
        { key: "type", label: app.t("schema.type"), text: typeText, html: (u) => `<code>${esc(typeText(u))}</code>` },
        { key: "status", label: app.t("gov.standard"), text: statusText, html: statusOf },
      ];
      const seen = c.seen && c.seen.types.length > 1 ? `<p class="tsub">${esc(app.t("gov.meta.seen", { types: c.seen.types.map((x) => typeText(x) + " " + app.t("gov.meta.inTables", { n: x.n })).join(" · ") }))}</p>` : "";
      return `<div class="gpane-top"><div class="gpane-head"><span class="mphys big">${esc(c.physical)}</span><span class="gpane-name">${esc(c.logical)}</span><code>${esc(typeText(c))}</code>${c.domain ? `<span class="tchip">${esc(c.domain)}</span>` : ""}</div></div><div class="gpane-body" data-gpane-of="${esc(c.physical)}">` + seen +
        (c.about ? `<p>${esc(c.about)}</p>` : "") +
        `<dl class="tdef"><dt>${esc(app.t("gov.meta.term"))}</dt><dd>${termRow(c, row, term, g)}</dd>` +
        `<dt>${esc(app.t("gov.meta.masking"))}</dt><dd>${c.sensitive ? `<span class="tkind bad">${rule(c.encType, c.rule)}</span> <span class="tsub">${esc(app.t("gov.meta.maskedWhere", { n: uses.length }))}</span>` : "—"}</dd></dl>` +
        (conf ? (uses.length ? `<h4 class="gsrvh">${esc(app.t("gov.meta.usedIn"))} <span class="tsub">${esc(app.t("gov.meta.inTables", { n: uses.length }))}</span></h4>${tableHtml(app, { id: "gov.uses", key: c.physical, cols: ucols, rows: uses, tableCls: "guses" })}` : `<p class="tnone">${esc(app.t("gov.meta.unusedLong"))}</p>`) : "") + "</div>";
    };
    /* master and detail, as the catalog is: the standards, found by a box, and the IT meta's standard words folded
       under them; the one picked, its name at the top */
    const words = meta.words && meta.words.length ? `<details class="gmd-words"><summary>${esc(app.t("gov.meta.words", { n: meta.words.length }))}</summary>${moreHtml(app, { id: "gov.words", items: meta.words.map((w) => `<span class="tchip">${esc(w.word)} <code>${esc(w.abbr)}</code></span>`), first: 20, step: 40, chips: true, cls: "tchips" })}</details>` : "";
    const list = `<div class="glist" role="list" aria-label="${esc(app.t("gov.tab.meta"))}">${shown.slice(0, 800).map(item).join("")}${shown.length > 800 ? `<p class="tsub">${esc(app.t("gov.more", { n: shown.length - 800 }))}</p>` : ""}<p class="tnone gmd-none" hidden>${esc(app.t("gov.stdNone"))}</p></div>`;
    html += `<div class="gsplit gmd"><div class="gmd-side">${masterFind(app.t("gov.stdFind", { n: shown.length }))}${list}${words}</div><div class="gpane gmd-pane">${pane(sel)}</div></div>`;
    return html;
  };

  /* 스키마: the servers' tables on the left, each with a square a column coloured by its standing; the one picked on
     the right, its columns with their standard, term and masking, and the folder's files that use it */
  /* the catalog's legend, on its title's line (main), so the list and the table below get the height */
  const catLegend = () => `<div class="glegend"><span><i class="ok"></i>${esc(app.t("gov.std.standard"))}</span><span><i class="warn"></i>${esc(app.t("gov.legend.off"))}</span><span><i class="bad"></i>${esc(app.t("gov.legend.masked"))}</span><span><i class="none"></i>${esc(app.t("gov.legend.unknown"))}</span></div>`;
  const schemaHtml = () => {
    const s = app.schema;
    if (!s || !s.size) return `<div class="govempty"><p>${esc(app.t("schema.none"))}</p>${openFile("schema")}</div>`;
    const conf = sem.conformance(), terms = sem.termByPhysical();
    const byCol = new Map(conf ? conf.columns.map((c) => [[c.server, c.schema, c.table, c.column].join("|"), c]) : []);
    /* without the meta, a column is named by the dictionary's names alone */
    const byName = new Map();
    for (const t of (o.glossary() || { terms: [] }).terms) for (const n of [t.name, t.korean, ...t.synonyms].filter(Boolean)) if (!byName.has(keyOfName(n))) byName.set(keyOfName(n), t);
    const docs = app.corpus ? app.corpus.docs : [];
    const usesOf = (t) => {
      const name = keyOfName(t.table), out = { extracts: [], queries: [] };
      docs.forEach((d, i) => {
        if ((d.tables || []).some((x) => x.db && keyOfName(x.db.table) === name && (!x.db.schema || keyOfName(x.db.schema) === keyOfName(t.schema)))) out.extracts.push(i);
        if (d.sql && [...d.sql.reads.map((r) => r.full), ...d.sql.writes].some((n) => { const k = keyOfName(n); return k === keyOfName(t.schema + "." + t.table) || k === name; })) out.queries.push(i);
      });
      return out;
    };
    const keyOfTable = (t) => [t.server, t.schema, t.table].join("|");
    const colInfo = (t, c) => {
      const k = byCol.get([t.server, t.schema, t.table, c.name].join("|"));
      /* the term: the standard's, the near standard's, else one the column's name or its description (REMARKS) names */
      const term = terms.get(c.name.toUpperCase()) || (k && k.near ? terms.get(k.near.physical.toUpperCase()) : null) || byName.get(keyOfName(c.name)) || (c.remarks ? byName.get(keyOfName(c.remarks)) : null) || null;
      const r = app.cellRule(c.name, { tables: [t.table], schema: t.schema }, true);
      return { k, term, r };
    };
    const sel = s.tables.find((t) => keyOfTable(t) === pickedTable) || s.tables[0];
    const servers = new Map();
    for (const t of s.tables) { const k = t.server || t.catalog || "—"; if (!servers.has(k)) servers.set(k, []); servers.get(k).push(t); }
    const cards = "";
    /* a column's standing: masked, off-standard, standard, or no standard known */
    const standing = (t, c) => { const { k, r } = colInfo(t, c); return r ? "bad" : !k ? "none" : k.status === "standard" ? "ok" : "warn"; };
    /* a table's columns as one bar across its row, a segment for each standing: 8 columns or 200 alike */
    const strip = (t) => {
      const n = { ok: 0, warn: 0, bad: 0, none: 0 };
      for (const c of t.columns) n[standing(t, c)]++;
      return `<span class="cbar" title="${esc(app.t("gov.barTitle", { n: t.columns.length, ok: n.ok, warn: n.warn, bad: n.bad, none: n.none }))}">${["ok", "warn", "bad", "none"].filter((k) => n[k]).map((k) => `<i class="${k}" style="flex:${n[k]}"></i>`).join("")}</span><span class="cbar-n">${t.columns.length}</span>`;
    };
    const item = (t) => { const u = usesOf(t), on = sel === t; return `<button type="button" class="gitem${on ? " on" : ""}" data-gtable="${esc(keyOfTable(t))}" data-find="${esc(keyOfTable(t).toLowerCase())}" aria-pressed="${on}"><span class="gitem-top"><span class="mphys">${esc([t.schema, t.table].filter(Boolean).join("."))}</span><span class="grow"></span>${u.extracts.length ? `<span class="gcount" title="${esc(app.t("gov.extracts", { n: u.extracts.length }))}">▦ ${u.extracts.length}</span>` : ""}${u.queries.length ? `<span class="gcount" title="${esc(app.t("gov.queries", { n: u.queries.length }))}">⌘ ${u.queries.length}</span>` : ""}</span><span class="gitem-bar">${strip(t)}</span></button>`; };
    /* the table's joins, from the semantic model: to the home of a key it holds, from the tables that hold its key */
    const joinsHtml = (t) => {
      const m = model();
      if (!m) return "";
      const ds = m.semantic_model[0].datasets.find((d) => d.source === [t.server, t.schema, t.table].filter(Boolean).join("."));
      const rels = (m.semantic_model[0].relationships || []).filter((r) => ds && (r.from === ds.name || r.to === ds.name));
      if (!rels.length) return "";
      /* the table at the other end of each join opens in the catalog */
      const items = rels.map((r) => { const e = ext(r), out = r.from === ds.name; return `<div class="gjoin"><code>${esc(out ? r.from_columns.join(", ") : r.to_columns.join(", "))}</code><span aria-hidden="true">${out ? "→" : "←"}</span>${tableGo(m, out ? r.to : r.from)}<span class="tsub">${esc(howText(r))}${e.confirmed_by.length ? " · " + esc(app.t("gov.model.confirmed", { n: e.confirmed_by.length })) : ""}</span></div>`; });
      return `<h4 class="gsrvh">${esc(app.t("gov.joins"))} <span class="tsub">${rels.length}</span></h4>${moreHtml(app, { id: "gov.joins", key: ds.name, items, cls: "gjoins" })}`;
    };
    const pane = (t) => {
      const u = usesOf(t);
      /* a wide table's columns, filtered by standing; found, sorted and paged by the table itself */
      const all = t.columns.map((c) => ({ c, st: standing(t, c), ...colInfo(t, c) }));
      const counts = { all: all.length, warn: 0, bad: 0, none: 0 };
      for (const x of all) if (x.st in counts) counts[x.st]++;
      const tools = `<div class="gcoltools"><span class="tseg" role="group" aria-label="${esc(app.t("gov.meta.filter"))}">${["all", "warn", "bad", "none"].filter((k) => k === "all" || counts[k] || colFilter === k).map((k) => `<button type="button" data-colfilter="${k}" aria-pressed="${colFilter === k}">${esc(app.t("gov.col.f." + k))} <small>${counts[k]}</small></button>`).join("")}</span></div>`;
      const sub = (x) => x.c.remarks || (x.k && x.k.standard ? x.k.standard.logical : "");
      const ruleText = (x) => (x.r ? [x.r.encType, x.r.rule].filter(Boolean).join(" · ") || app.t("gov.dictionary") : "—");
      const cols = [
        { key: "column", label: app.t("schema.column"), text: (x) => x.c.name + (sub(x) ? " " + sub(x) : ""), html: (x) => `<b>${esc(x.c.name)}</b>${sub(x) ? `<div class="tsub">${esc(sub(x))}</div>` : ""}` },
        { key: "type", label: app.t("schema.type"), text: (x) => typeText(x.c), html: (x) => `<code>${esc(typeText(x.c))}</code>` },
        { key: "standard", label: app.t("gov.standard"), text: (x) => (x.k ? statusText(x.k) : "—"), html: (x) => (x.k ? statusOf(x.k) : "—") },
        { key: "term", label: app.t("gov.meta.term"), text: (x) => (x.term ? x.term.name : "—"), html: (x) => (x.term ? termChip(x.term) : "—") },
        { key: "masked", label: app.t("schema.masked"), text: ruleText, html: (x) => (x.r ? `<span class="tkind bad">${rule(x.r.encType, x.r.rule)}</span>` : "—") },
      ];
      const docs = [...u.extracts, ...u.queries];
      /* its name and the standing chips stay at the pane's top; the rest scrolls under them */
      return `<div class="gpane-top"><div class="gpane-head"><span class="tsub">${esc(t.server || t.catalog || "")}</span><span class="mphys big">${esc(tableName(t))}</span></div>${tools}</div>` +
        `<div class="gpane-body" data-gpane-of="${esc(keyOfTable(t))}">${tableHtml(app, { id: "gov.cols", key: keyOfTable(t), cols, rows: all.filter((x) => colFilter === "all" || x.st === colFilter), cls: "gcols" })}` +
        joinsHtml(t) + (docs.length ? `<h4 class="gsrvh">${esc(app.t("gov.usedBy"))} <span class="tsub">${docs.length}</span></h4>${moreHtml(app, { id: "gov.usedBy", key: keyOfTable(t), items: docs.map(docLink), first: 20, step: 40, chips: true, cls: "tmentions" })}` : `<p class="tsub">${esc(app.t("gov.notUsed"))}</p>`) + "</div>";
    };
    /* master and detail, each scrolling on its own in a workspace as tall as the window: the tables by server (its
       heading kept at the list's top while its tables pass), found by a box; the picked one's columns, joins and files */
    const groups = [...servers].map(([server, tables]) => `<div class="gmd-group"><div class="glist-h">${esc(server)} <span class="tsub">${tables.length}</span></div>${tables.map(item).join("")}</div>`).join("");
    return cards + `<div class="gsplit gmd"><div class="gmd-side">${masterFind(app.t("gov.catFind", { n: s.tables.length }))}<div class="glist" role="list" aria-label="${esc(app.t("gov.tab.catalog"))}">${groups}<p class="tnone gmd-none" hidden>${esc(app.t("gov.catNone"))}</p></div></div><div class="gpane gmd-pane">${pane(sel)}</div></div>`;
  };

  /* 개인정보 현황: the rows its table was last drawn with, and its pivot's state */
  let privRows = [];
  /* 표준 컬럼 and 카탈로그 are one layout, master and detail (.gmd): where the list and the pane were scrolled to before
     the page was drawn again, whether the list had the focus; and what each tab's list is found by */
  let listKept = null;
  const listFinds = { meta: "", catalog: "" };
  const masterFind = (label) => `<input type="search" class="gcolfind gmd-find" data-gmd-find value="${esc(listFinds[tab] || "")}" placeholder="${esc(label)}" aria-label="${esc(label)}" autocomplete="off" spellcheck="false">`;
  /* the list kept by the box: each item whose words hold what is typed, each group (a server) with any of them */
  const findItems = (host) => {
    const q = (listFinds[tab] || "").trim().toLowerCase();
    let any = false;
    for (const b of host.querySelectorAll(".gmd .gitem")) { const on = !q || (b.dataset.find || "").includes(q); b.hidden = !on; any = any || on; }
    for (const g of host.querySelectorAll(".gmd-group")) g.hidden = !g.querySelector(".gitem:not([hidden])");
    const none = host.querySelector(".gmd-none");
    if (none) none.hidden = any;
  };
  const privPivot = { measure: "columns", dim: "folder", rowsOpen: new Set(), colsOpen: new Set(), cell: null };
  const privacyHtml = () => {
    const p = app.privacy, r = p.registry, c = app.corpus;
    /* no folder yet: the sensitive file can be opened (or the example's) all the same */
    if (!c) return `<p class="thint">${esc(app.t("terms.openFolder"))}</p>` + (r.index && r.index.size ? "" : `<div class="govempty"><p>${esc(app.t("gov.noFile"))}</p>${openFile("sensitive")}</div>`);
    const tableOf = (m) => { const t = c.docs[m.doc].tables[m.table]; return t.db ? t.db.name : [t.sheet, t.title || t.range].filter(Boolean).join(" · ") || "—"; };
    const sampleOf = (m) => { const t = c.docs[m.doc].tables[m.table], v = (t.rows || []).map((x) => x[m.col]).find((x) => String(x ?? "").trim()); return v === undefined ? "" : maskByRule(String(v), m.encType, m.rule); };
    const matches = p.matches || [], near = matches.filter((m) => m.how === "near");
    const howOf = (m) => app.t("gov.how." + (m.from === "dictionary" ? "dictionary" : m.how)) + (m.entry && m.entry.from ? " · " + app.t("gov.from." + m.entry.from) : "");
    const exposures = queryExposures(c.docs, (col, at) => app.cellRule(col, at, true));
    const stale = r.index ? staleEntries([...r.index.byName.values()].flat(), app.schema, keyOfName) : [];
    let html = "";
    /* the columns found: their pivot (유형 › 컬럼 by 폴더 › 파일), drawn into its host once the page is, then the table */
    privRows = matches;
    const pcols = [
      { key: "file", label: app.t("terms.c.file"), text: (m) => c.docs[m.doc].path, html: (m) => docLink(m.doc) },
      { key: "table", label: app.t("schema.table"), text: tableOf, html: (m) => esc(tableOf(m)) },
      { key: "column", label: app.t("schema.column"), text: (m) => m.header, html: (m) => `<b>${esc(m.header)}</b>` },
      { key: "type", label: app.t("gov.type"), text: (m) => [m.encType, m.rule].filter(Boolean).join(" · "), html: (m) => rule(m.encType, m.rule) },
      { key: "how", label: app.t("gov.how"), text: howOf, html: (m) => esc(howOf(m)) },
      { key: "sample", label: app.t("gov.sample"), text: sampleOf, html: (m) => `<code>${esc(sampleOf(m))}</code>` },
    ];
    /* the columns found, a row each, then their pivot under them; the sensitive file edited in 관리, a click away */
    const editFile = r.files.sensitive ? `<div class="trel"><span class="trel-ev">${esc(r.files.sensitive.name)} · ${esc(app.t("registry.entries", { n: r.files.sensitive.entries.toLocaleString(app.lang) }))}</span><span class="grow"></span><button type="button" data-govsub="files">${esc(app.t("gov.editSensitive"))}</button></div>` : "";
    html += `<section><h3>${esc(app.t("gov.columns"))}</h3>${editFile}` + (matches.length ? `${tableHtml(app, { id: "gov.priv", cols: pcols, rows: matches, tableCls: "gprivt" })}<div class="gpriv-pivot"></div>` : r.index && r.index.size ? `<p class="tnone">${esc(app.t("gov.noColumns"))}</p>` : `<div class="govempty"><p>${esc(app.t("gov.noFile"))}</p>${openFile("sensitive")}</div>`) + "</section>";
    /* the lists under it: their first rows, then more of them on asking */
    const count = (n) => ` <small class="tsub">${n.toLocaleString(app.lang)}</small>`;
    if (near.length) html += `<section><h3>${esc(app.t("gov.nearTitle"))}${count(near.length)}</h3><p class="thint">${esc(app.t("gov.nearWhy"))}</p>${moreHtml(app, { id: "gov.near", items: near.map((m) => `<div class="trel">${docLink(m.doc)}<b>${esc(m.header)}</b><span class="trel-arrow">≈</span><b>${esc(m.entry ? m.entry.column : "")}</b><span class="trel-ev">${rule(m.encType, m.rule)}</span></div>`) })}</section>`;
    html += `<section><h3>${esc(app.t("gov.suspectsTitle"))}${p.suspects.length ? count(p.suspects.length) : ""}</h3><p class="thint">${esc(app.t("gov.suspectsWhy"))}</p>` + (p.suspects.length ? moreHtml(app, { id: "gov.suspects", items: p.suspects.map((s, i) => `<div class="trel">${docLink(s.doc)}<b>${esc(s.header)}</b><span class="tchip">${esc(s.kind)}</span><span class="trel-ev">${esc(app.t("gov.share", { p: Math.round(s.share * 100) }))} · <code>${esc(maskByRule(s.sample, s.kind, ""))}</code></span><span class="grow"></span><button type="button" data-gov-mark="${i}">${esc(app.t("gov.mark"))}</button></div>`) }) : `<p class="tnone">${esc(app.t("terms.none"))}</p>`) + "</section>";
    /* what the queries expose is a table: the file, the column it puts out, the column it is read from, the rule */
    const outOf = (x) => `${x.target || app.t("reader.sql.result", { n: x.statement + 1 })}.${x.output}`;
    const xcols = [
      { key: "file", label: app.t("terms.c.file"), text: (x) => c.docs[x.doc].path, html: (x) => docLink(x.doc) },
      { key: "out", label: app.t("gov.exposed.out"), text: outOf, html: (x) => `<b>${esc(outOf(x))}</b>` },
      { key: "arrow", label: "", sort: false, filter: false, html: () => '<span class="trel-arrow" aria-hidden="true">←</span>' },
      { key: "from", label: app.t("gov.exposed.from"), text: (x) => x.from, html: (x) => `<code>${esc(x.from)}</code>` },
      { key: "rule", label: app.t("gov.type"), text: (x) => [x.encType, x.rule].filter(Boolean).join(" · "), html: (x) => rule(x.encType, x.rule) },
    ];
    html += `<section><h3>${esc(app.t("gov.exposedTitle"))}${exposures.length ? count(exposures.length) : ""}</h3><p class="thint">${esc(app.t("gov.exposedWhy"))}</p>` + (exposures.length ? tableHtml(app, { id: "gov.exposed", cols: xcols, rows: exposures }) : `<p class="tnone">${esc(app.t("terms.none"))}</p>`) + "</section>";
    if (stale.length) html += `<section><h3>${esc(app.t("gov.staleTitle"))}${count(stale.length)}</h3><p class="thint">${esc(app.t("gov.staleWhy"))}</p>${moreHtml(app, { id: "gov.stale", items: stale.map((e) => `<div class="trel"><code>${esc([e.schema, e.table, e.column].filter(Boolean).join("."))}</code><span class="trel-ev">${rule(e.encType, e.rule)}</span></div>`) })}</section>`;
    return html;
  };

  /* master and detail drawn: its box finding items as typed (the page not drawn again, the box keeping its focus), and
     ↑ and ↓ in the list picking the item above or below */
  const masterAfter = (host, list) => {
    findItems(host);
    const box = host.querySelector("input[data-gmd-find]");
    if (box) box.addEventListener("input", (e) => { e.stopPropagation(); listFinds[tab] = box.value; findItems(host); });
    list.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const items = [...list.querySelectorAll(".gitem")].filter((b) => !b.hidden && !b.closest(".gmd-group[hidden]"));
      const at = items.indexOf(e.target.closest(".gitem") || list.querySelector(".gitem.on"));
      const next = items[Math.max(0, Math.min(items.length - 1, at + (e.key === "ArrowDown" ? 1 : -1)))];
      e.preventDefault();
      if (next && next !== items[at]) next.click();
    });
  };

  /* 관리: the schema and the sensitive file, each opened or replaced as a file, and edited here as rows */
  const filesHtml = () => {
    const r = app.privacy.registry;
    const head = (kind) => { const f = r.files[kind]; return `<div class="trel"><b>${esc(app.t("registry." + kind))}</b><span class="trel-ev">${f ? esc(f.name) + " · " + esc(app.t("registry.entries", { n: f.entries.toLocaleString(app.lang) })) : "—"}</span><span class="grow"></span><button type="button" data-gov-open="${kind}">${esc(app.t(f ? "registry.replace" : "registry.open"))}</button>${f ? "" : example(kind)}</div><p class="thint">${esc(app.t("registry." + kind + ".why"))}</p>`; };
    return `<p class="thint">${esc(app.t("gov.files.why"))}</p>` + ["schema", "sensitive"].map((kind) => `<section class="rsec" data-kind="${kind}">${head(kind)}${reg.html(kind)}</section>`).join("") +
      `<p class="thint">${esc(app.t("gov.matching", { how: app.t(r.strict ? "registry.strict" : "registry.loose") }))}</p><input type="file" data-gov-file accept=".json,.csv,.tsv,.txt" hidden>`;
  };


  return {
    main() {
      const body = tab === "meta" ? metaHtml() : tab === "catalog" ? schemaHtml() : tab === "privacy" ? privacyHtml() : tab === "model" ? modelHtml() : filesHtml();
      return `<div class="tbar1"><h2>${esc(app.t("gov.tab." + tab))}</h2>${tab === "catalog" && app.schema && app.schema.size ? catLegend() : ""}</div>${body}` + (tab !== "files" ? `<input type="file" data-gov-file accept=".json,.csv,.tsv,.txt" hidden>` : "");
    },
    setTab(t) { if (GOV_VIEWS.includes(t)) tab = t; },
    /** The code shown (the model's YAML), for Copy and Save. */
    code() { const m = tab === "model" ? model() : null; return m ? { text: yamlOf(m), lang: "yaml", file: (app.state.folderName || "company") + ".ossie.yaml", type: "application/yaml" } : null; },
    forgetModel() { modelMade = null; },
    sections: GOV_TABS,
    setFilter(f) { if (META_FILTERS.includes(f)) filter = f; },
    pickStandard(p) { if (p !== pickedStd) { sem.find = ""; sem.asking = null; } pickedStd = p; },
    pickTable(k) { if (k !== pickedTable) colFilter = "all"; pickedTable = k; },
    setColumns(o) { if (o.filter) colFilter = o.filter; },
    tab: () => tab,
    /** Before the page is drawn again: where the list of standards or tables was scrolled to. */
    before(host) {
      const l = host.querySelector(".gsplit .glist"), body = host.querySelector(".gpane-body");
      listKept = l ? { tab, top: l.scrollTop, focused: l.contains(document.activeElement), pane: body ? body.dataset.gpaneOf : "", paneTop: body ? body.scrollTop : 0 } : null;
    },
    /** After the page is drawn: the list scrolled back to where it was (the one picked in view), and 개인정보 현황's
        pivot, the columns found by their kind and name, by folder and file. */
    after(host) {
      const list = host.querySelector(".gsplit .glist");
      if (list) {
        const same = listKept && listKept.tab === tab;
        if (list.closest(".gmd")) masterAfter(host, list);
        if (same) list.scrollTop = listKept.top;
        const on = list.querySelector(".gitem.on");
        if (on) {
          const lb = list.getBoundingClientRect(), ob = on.getBoundingClientRect(), head = list.querySelector(".glist-h"), over = head && list.closest(".gmd") ? head.offsetHeight : 0;
          if (ob.top < lb.top + over || ob.bottom > lb.bottom) list.scrollTop += ob.top - lb.top - Math.max(over, (lb.height - ob.height) / 2);
          if (same && listKept.focused) on.focus({ preventScroll: true });
        }
        /* the pane kept where it was for the same item, at its top for another */
        const body = host.querySelector(".gpane-body");
        if (body) body.scrollTop = same && body.dataset.gpaneOf === listKept.pane ? listKept.paneTop : 0;
      }
      const el = tab === "privacy" && host.querySelector(".gpriv-pivot");
      if (!el || !privRows.length) return;
      const groups = new Map();
      for (const m of privRows) {
        const enc = m.encType || "—", k = enc + "\u001f" + keyOfName(m.header);
        if (!groups.has(k)) groups.set(k, { id: groups.size, name: m.header, path: [enc], columns: new Map(), mentions: new Set() });
        const g = groups.get(k);
        g.columns.set(m.doc, (g.columns.get(m.doc) || 0) + 1);
      }
      const terms = [...groups.values()], uses = new Map(terms.map((t) => [t.id, { columns: t.columns, mentions: t.mentions }]));
      mountPivot(el, app, { levels: [{ name: "" }], terms, uses, state: privPivot, files: true, title: "", why: app.t("gov.p.pivotWhy"), corner: app.t("gov.p.corner") });
    },
    reg,
    markSuspect(i) { const s = app.privacy.suspects[i]; if (!s) return; const [e] = suspectEntries([s]); app.actions.markSensitive({ ...e, encType: e.enc_type }); },
  };
}
