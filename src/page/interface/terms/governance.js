// SPDX-License-Identifier: Apache-2.0
// 거버넌스: the company's data as its business terms define it. A business term defines a standard column of the IT
// meta (its physical name, type, and whether it is personal data under which masking rule); the standard is used in
// the tables of every server (the schema, from SYSCAT); the masking follows the standard wherever it is found. Four tabs,
// chosen by toggle buttons:
// - IT 메타: every standard column with the business term it is, whether it is personal data and how it is masked, and
//   the servers and tables that use it (as named, deviating, or under a near, non-standard name);
// - 스키마: every table of every server, its columns each with its standard, its term and its masking, and the folder's
//   sheets and queries that use the table;
// - 개인정보: the folder's sensitive columns and how each was matched, the near names, the suspects, what queries expose;
// - 파일: the registry files (IT meta, standard words, schema, sensitive, permission), opened or replaced here.
// A term and its standard are joined by ./semantic.js; the joining is chosen or confirmed on the term's own page.

import { queryExposures, staleEntries, suspectEntries } from "../../application/glossary/index.js";
import { keyOfName, maskByRule } from "../../domain/privacy/index.js";
import { tableName } from "../../domain/schema/index.js";
import { esc, familyClass } from "../app/index.js";

const GOV_TABS = ["meta", "schema", "privacy", "files"];
const META_FILTERS = ["all", "sensitive", "noTerm", "unused", "off"];

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {{ glossary: () => { terms: any[] } | null, semantic: ReturnType<import("./semantic.js").createSemantic> }} o
 */
export function governanceView(app, o) {
  let tab = "meta", filter = "all", pickedStd = "", pickedTable = "";
  const sem = o.semantic;
  const docLink = (i) => { const d = app.corpus.docs[i]; return `<button type="button" class="tdoc" data-doc="${i}" title="${esc(d.path)}"><span class="dot ${familyClass(d.family)}"></span>${esc(d.name)}</button>`; };
  const typeText = (c) => (c.type ? c.type + (c.length !== null && c.length !== undefined ? `(${c.length}${c.scale !== null && c.scale !== undefined ? "," + c.scale : ""})` : "") : "—");
  const rule = (encType, r) => esc([encType, r].filter(Boolean).join(" · ") || app.t("gov.dictionary"));
  const termChip = (t) => `<button type="button" class="tchip" data-term="${t.id}">${esc(t.name)}</button>`;
  const statusOf = (k) => k.status === "standard" ? `<span class="gok">${esc(app.t("gov.std.standard"))}</span>`
    : k.status === "deviates" ? `<span class="tkind bad">${esc(k.diffs.map((d) => app.t("gov.diff." + d.what, { standard: d.standard, actual: d.actual })).join(", "))}</span>`
    : `<span class="tkind bad">${esc(k.near ? app.t("gov.std.near", { std: k.near.physical }) : app.t("gov.std.nonstandard"))}</span>`;
  const openFile = (kind) => `<button type="button" data-gov-open="${kind}">${esc(app.t("registry.open"))} ${esc(app.t("registry." + kind))}</button>`;

  const tabsHtml = () => `<div class="tseg govtabs" role="group" aria-label="${esc(app.t("gov.title"))}">${GOV_TABS.map((k) => `<button type="button" data-govtab="${k}" aria-pressed="${tab === k}">${esc(app.t("gov.tab." + k))}</button>`).join("")}</div>`;

  /* IT 메타: the standards on the left, each with its term and how it is used; the one picked on the right in full */
  const metaHtml = () => {
    const meta = app.meta;
    if (!meta) return `<div class="govempty"><p>${esc(app.t("gov.meta.none"))}</p>${openFile("meta")}</div>`;
    const terms = sem.termByPhysical(), conf = sem.conformance(), g = o.glossary();
    const rows = meta.columns.map((c) => {
      const uses = sem.usesOf(c.physical);
      return { c, term: terms.get(c.physical.toUpperCase()) || null, uses, off: uses.filter((u) => u.status !== "standard").length };
    });
    const pass = { all: () => true, sensitive: (r) => r.c.sensitive, noTerm: (r) => !r.term, unused: (r) => conf && !r.uses.length, off: (r) => r.off > 0 };
    const n = Object.fromEntries(META_FILTERS.map((k) => [k, rows.filter(pass[k]).length]));
    const shown = rows.filter(pass[filter]);
    const sel = shown.find((r) => r.c.physical === pickedStd) || shown[0];
    let html = `<div class="tcards"><div class="tcard"><b>${meta.size}</b><span>${esc(app.t("gov.meta.standards"))}</span></div>` +
      `<div class="tcard${g && n.noTerm ? " warn" : ""}"><b>${g ? meta.size - n.noTerm : "—"}</b><span>${esc(app.t("gov.meta.named"))}</span></div>` +
      `<div class="tcard"><b>${n.sensitive}</b><span>${esc(app.t("gov.meta.sensitive"))}</span></div>` +
      (conf ? `<div class="tcard"><b>${meta.size - n.unused}</b><span>${esc(app.t("gov.meta.used", { s: new Set(app.schema.tables.map((t) => t.server)).size }))}</span></div><div class="tcard${n.off ? " warn" : ""}"><b>${n.off}</b><span>${esc(app.t("gov.meta.off"))}</span></div>` : "") + "</div>";
    if (!g) html += `<p class="thint">${esc(app.t("gov.meta.needDict"))}</p>`;
    if (!conf) html += `<p class="thint">${esc(app.t("gov.meta.needSchema"))} ${openFile("schema")}</p>`;
    html += `<div class="tseg gfilter" role="group" aria-label="${esc(app.t("gov.meta.filter"))}">${META_FILTERS.filter((k) => k === "all" || k === filter || n[k]).filter((k) => (k !== "unused" && k !== "off") || conf).filter((k) => k !== "noTerm" || g).map((k) => `<button type="button" data-metafilter="${k}" aria-pressed="${filter === k}">${esc(app.t("gov.meta.f." + k))} <small>${n[k]}</small></button>`).join("")}</div>`;
    const item = ({ c, term, uses, off }) => `<button type="button" class="gitem${sel && sel.c === c ? " on" : ""}" data-gstd="${esc(c.physical)}" aria-pressed="${!!(sel && sel.c === c)}"><span class="gitem-top"><span class="mphys">${esc(c.physical)}</span>${c.sensitive ? `<span class="gdot bad" title="${esc(app.t("ossie.sensitive"))}"></span>` : ""}<span class="grow"></span>${conf ? `<span class="tsub">${uses.length ? esc(app.t("gov.meta.inTables", { n: uses.length })) : esc(app.t("gov.meta.unusedOne"))}</span>${off ? `<span class="gdot warn" title="${esc(app.t("gov.meta.offN", { n: off }))}"></span>` : ""}` : ""}</span><span class="gitem-sub">${esc(c.logical)}${term ? ` · <b>${esc(term.name)}</b>` : ""}</span></button>`;
    const pane = (r) => {
      if (!r) return `<p class="tnone">${esc(app.t("terms.none"))}</p>`;
      const { c, term, uses } = r;
      const by = new Map();
      for (const u of uses) { const k = u.server || "—"; if (!by.has(k)) by.set(k, []); by.get(k).push(u); }
      return `<div class="gpane-head"><span class="mphys big">${esc(c.physical)}</span><span class="gpane-name">${esc(c.logical)}</span><code>${esc(typeText(c))}</code>${c.domain ? `<span class="tchip">${esc(c.domain)}</span>` : ""}</div>` +
        (c.about ? `<p>${esc(c.about)}</p>` : "") +
        `<dl class="tdef"><dt>${esc(app.t("gov.meta.term"))}</dt><dd>${term ? `${termChip(term)}${term.about ? ` <span class="tsub">${esc(term.about)}</span>` : ""}` : `<span class="tsub">${esc(app.t(g ? "gov.meta.noTerm" : "gov.meta.needDict"))}</span>`}</dd>` +
        `<dt>${esc(app.t("gov.meta.masking"))}</dt><dd>${c.sensitive ? `<span class="tkind bad">${rule(c.encType, c.rule)}</span> <span class="tsub">${esc(app.t("gov.meta.maskedWhere", { n: uses.length }))}</span>` : term && term.sensitive ? `<span class="tkind bad">${esc(app.t("gov.meta.byTerm", { term: term.name }))}</span>` : "—"}</dd></dl>` +
        (conf ? (uses.length ? [...by].map(([server, us]) => `<h4 class="gsrvh">${esc(server)} <span class="tsub">${esc(app.t("gov.meta.inTables", { n: us.length }))}</span></h4><div class="ttable"><table><tbody>${us.map((u) => `<tr><td>${esc([u.schema, u.table].filter(Boolean).join("."))}</td><td><b>${esc(u.column)}</b></td><td><code>${esc(typeText(u))}</code></td><td>${statusOf(u)}</td></tr>`).join("")}</tbody></table></div>`).join("") : `<p class="tnone">${esc(app.t("gov.meta.unusedLong"))}</p>`) : "");
    };
    html += `<div class="gsplit"><div class="glist" role="list">${shown.slice(0, 800).map(item).join("")}${shown.length > 800 ? `<p class="tsub">${esc(app.t("gov.more", { n: shown.length - 800 }))}</p>` : ""}</div><div class="gpane">${pane(sel)}</div></div>`;
    if (meta.words && meta.words.length) html += `<section><h3>${esc(app.t("gov.meta.words", { n: meta.words.length }))}</h3><div class="tchips">${meta.words.map((w) => `<span class="tchip">${esc(w.word)} <code>${esc(w.abbr)}</code></span>`).join("")}</div></section>`;
    return html;
  };

  /* 스키마: the servers' tables on the left, each with a square a column coloured by its standing; the one picked on
     the right, its columns with their standard, term and masking, and the folder's files that use it */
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
      const term = terms.get(c.name.toUpperCase()) || (k && k.near ? terms.get(k.near.physical.toUpperCase()) : null) || byName.get(keyOfName(c.name)) || null;
      const r = app.cellRule(c.name, { tables: [t.table], schema: t.schema }, true);
      return { k, term, r };
    };
    const sel = s.tables.find((t) => keyOfTable(t) === pickedTable) || s.tables[0];
    const servers = new Map();
    for (const t of s.tables) { const k = t.server || t.catalog || "—"; if (!servers.has(k)) servers.set(k, []); servers.get(k).push(t); }
    const cards = conf ? `<div class="tcards"><div class="tcard"><b>${s.size}</b><span>${esc(app.t("schema.tables"))}</span></div><div class="tcard"><b>${conf.standard}</b><span>${esc(app.t("gov.std.standard"))}</span></div><div class="tcard${conf.deviates ? " warn" : ""}"><b>${conf.deviates}</b><span>${esc(app.t("gov.std.deviates"))}</span></div><div class="tcard${conf.nonstandard ? " warn" : ""}"><b>${conf.nonstandard}</b><span>${esc(app.t("gov.std.nonstandard"))}</span></div></div>` : `<p class="thint">${esc(app.t("gov.meta.forSchema"))} ${openFile("meta")}</p>`;
    const strip = (t) => `<span class="gstrip" aria-hidden="true">${t.columns.map((c) => { const { k, r } = colInfo(t, c); const cls = r ? "bad" : !k ? "" : k.status === "standard" ? "ok" : "warn"; return `<i class="${cls}"></i>`; }).join("")}</span>`;
    const item = (t) => { const u = usesOf(t), on = sel === t; return `<button type="button" class="gitem${on ? " on" : ""}" data-gtable="${esc(keyOfTable(t))}" aria-pressed="${on}"><span class="gitem-top"><span class="mphys">${esc([t.schema, t.table].filter(Boolean).join("."))}</span><span class="grow"></span>${u.extracts.length ? `<span class="gcount" title="${esc(app.t("gov.extracts", { n: u.extracts.length }))}">▦ ${u.extracts.length}</span>` : ""}${u.queries.length ? `<span class="gcount" title="${esc(app.t("gov.queries", { n: u.queries.length }))}">⌘ ${u.queries.length}</span>` : ""}</span>${strip(t)}</button>`; };
    const legend = `<div class="glegend"><span><i class="ok"></i>${esc(app.t("gov.std.standard"))}</span><span><i class="warn"></i>${esc(app.t("gov.legend.off"))}</span><span><i class="bad"></i>${esc(app.t("gov.legend.masked"))}</span><span><i></i>${esc(app.t("gov.legend.unknown"))}</span></div>`;
    const pane = (t) => {
      const u = usesOf(t);
      const rows = t.columns.map((c) => {
        const { k, term, r } = colInfo(t, c), std = k && k.standard;
        return `<tr><td><b>${esc(c.name)}</b>${std ? `<div class="tsub">${esc(std.logical)}</div>` : ""}</td><td><code>${esc(typeText(c))}</code></td><td>${k ? statusOf(k) : "—"}</td><td>${term ? termChip(term) : "—"}</td><td>${r ? `<span class="tkind bad">${rule(r.encType, r.rule)}</span>` : "—"}</td></tr>`;
      }).join("");
      return `<div class="gpane-head"><span class="tsub">${esc(t.server || t.catalog || "")}</span><span class="mphys big">${esc(tableName(t))}</span></div>` +
        `<div class="ttable"><table><thead><tr><th>${esc(app.t("schema.column"))}</th><th>${esc(app.t("schema.type"))}</th><th>${esc(app.t("gov.standard"))}</th><th>${esc(app.t("gov.meta.term"))}</th><th>${esc(app.t("schema.masked"))}</th></tr></thead><tbody>${rows}</tbody></table></div>` +
        (u.extracts.length || u.queries.length ? `<h4 class="gsrvh">${esc(app.t("gov.usedBy"))}</h4><div class="tmentions">${[...u.extracts, ...u.queries].map(docLink).join("")}</div>` : `<p class="tsub">${esc(app.t("gov.notUsed"))}</p>`);
    };
    return cards + legend + `<div class="gsplit"><div class="glist" role="list">${[...servers].map(([server, tables]) => `<div class="glist-h">${esc(server)} <span class="tsub">${tables.length}</span></div>` + tables.map(item).join("")).join("")}</div><div class="gpane">${pane(sel)}</div></div>`;
  };

  const privacyHtml = () => {
    const p = app.privacy, r = p.registry, c = app.corpus;
    if (!c) return `<p class="thint">${esc(app.t("terms.openFolder"))}</p>`;
    const tableOf = (m) => { const t = c.docs[m.doc].tables[m.table]; return t.db ? t.db.name : [t.sheet, t.title || t.range].filter(Boolean).join(" · ") || "—"; };
    const sampleOf = (m) => { const t = c.docs[m.doc].tables[m.table], v = (t.rows || []).map((x) => x[m.col]).find((x) => String(x ?? "").trim()); return v === undefined ? "" : maskByRule(String(v), m.encType, m.rule); };
    const matches = p.matches || [], near = matches.filter((m) => m.how === "near"), granted = matches.filter((m) => m.granted);
    const exposures = queryExposures(c.docs, (col, at) => app.cellRule(col, at));
    const stale = r.index ? staleEntries([...r.index.byName.values()].flat(), app.schema, keyOfName) : [];
    let html = `<div class="tcards"><div class="tcard${matches.length ? " warn" : ""}"><b>${matches.length - granted.length}</b><span>${esc(app.t("gov.masked"))}</span></div><div class="tcard"><b>${near.length}</b><span>${esc(app.t("gov.near"))}</span></div><div class="tcard${p.suspects.length ? " warn" : ""}"><b>${p.suspects.length}</b><span>${esc(app.t("gov.suspects"))}</span></div><div class="tcard"><b>${exposures.length}</b><span>${esc(app.t("gov.exposed"))}</span></div><div class="tcard"><b>${granted.length}</b><span>${esc(app.t("gov.granted"))}</span></div></div>`;
    html += `<section><h3>${esc(app.t("gov.columns"))}</h3>` + (matches.length ? `<div class="ttable"><table><thead><tr><th>${esc(app.t("terms.c.file"))}</th><th>${esc(app.t("schema.table"))}</th><th>${esc(app.t("schema.column"))}</th><th>${esc(app.t("gov.type"))}</th><th>${esc(app.t("gov.how"))}</th><th>${esc(app.t("gov.sample"))}</th></tr></thead><tbody>` +
      matches.slice(0, 300).map((m) => `<tr class="${m.granted ? "off" : ""}"><td>${docLink(m.doc)}</td><td>${esc(tableOf(m))}</td><td><b>${esc(m.header)}</b></td><td>${rule(m.encType, m.rule)}</td><td>${esc(app.t("gov.how." + (m.from === "dictionary" ? "dictionary" : m.how)))}${m.entry && m.entry.from ? " · " + esc(app.t("gov.from." + m.entry.from)) : ""}${m.granted ? " · " + esc(app.t("gov.grantedTo", { id: r.employeeId })) : ""}</td><td><code>${esc(m.granted ? "" : sampleOf(m))}</code></td></tr>`).join("") + "</tbody></table></div>" : `<p class="tnone">${esc(app.t(r.index || p.names.size ? "gov.noColumns" : "gov.noFile"))}</p>`) + "</section>";
    if (near.length) html += `<section><h3>${esc(app.t("gov.nearTitle"))}</h3><p class="thint">${esc(app.t("gov.nearWhy"))}</p>${near.map((m) => `<div class="trel">${docLink(m.doc)}<b>${esc(m.header)}</b><span class="trel-arrow">≈</span><b>${esc(m.entry ? m.entry.column : "")}</b><span class="trel-ev">${rule(m.encType, m.rule)}</span></div>`).join("")}</section>`;
    html += `<section><h3>${esc(app.t("gov.suspectsTitle"))}</h3><p class="thint">${esc(app.t("gov.suspectsWhy"))}</p>` + (p.suspects.length ? p.suspects.map((s, i) => `<div class="trel">${docLink(s.doc)}<b>${esc(s.header)}</b><span class="tchip">${esc(s.kind)}</span><span class="trel-ev">${esc(app.t("gov.share", { p: Math.round(s.share * 100) }))} · <code>${esc(maskByRule(s.sample, s.kind, ""))}</code></span><span class="grow"></span><button type="button" data-gov-mark="${i}">${esc(app.t("gov.mark"))}</button></div>`).join("") : `<p class="tnone">${esc(app.t("terms.none"))}</p>`) + "</section>";
    html += `<section><h3>${esc(app.t("gov.exposedTitle"))}</h3><p class="thint">${esc(app.t("gov.exposedWhy"))}</p>` + (exposures.length ? exposures.slice(0, 200).map((x) => `<div class="trel">${docLink(x.doc)}<b>${esc(x.target || app.t("reader.sql.result", { n: x.statement + 1 }))}.${esc(x.output)}</b><span class="trel-arrow">←</span><code>${esc(x.from)}</code><span class="trel-ev">${rule(x.encType, x.rule)}</span></div>`).join("") : `<p class="tnone">${esc(app.t("terms.none"))}</p>`) + "</section>";
    if (stale.length) html += `<section><h3>${esc(app.t("gov.staleTitle"))}</h3><p class="thint">${esc(app.t("gov.staleWhy"))}</p>${stale.slice(0, 100).map((e) => `<div class="trel"><code>${esc([e.schema, e.table, e.column].filter(Boolean).join("."))}</code><span class="trel-ev">${rule(e.encType, e.rule)}</span></div>`).join("")}</section>`;
    return html;
  };

  const filesHtml = () => {
    const r = app.privacy.registry;
    const file = (kind) => { const f = r.files[kind]; return `<div class="trel"><b>${esc(app.t("registry." + kind))}</b><span class="trel-ev">${f ? esc(f.name) + " · " + esc(app.t("registry.entries", { n: f.entries.toLocaleString(app.lang) })) : "—"}</span><span class="grow"></span><button type="button" data-gov-open="${kind}">${esc(app.t(f ? "registry.replace" : "registry.open"))}</button></div><p class="thint">${esc(app.t("registry." + kind + ".why"))}</p>`; };
    const g = o.glossary();
    return `<section><div class="trel"><b>${esc(app.t("gov.dictInUse"))}</b><span class="trel-ev">${g ? esc(app.t("terms.count", { n: g.terms.length })) : "—"}</span></div>${["meta", "words", "schema", "sensitive", "permission"].map(file).join("")}<p class="thint">${esc(app.t("gov.employee", { id: r.employeeId || "—", how: app.t(r.strict ? "registry.strict" : "registry.loose") }))}</p></section>` +
      `<input type="file" data-gov-file accept=".json,.csv,.tsv,.txt" hidden>`;
  };

  return {
    main() {
      const body = tab === "meta" ? metaHtml() : tab === "schema" ? schemaHtml() : tab === "privacy" ? privacyHtml() : filesHtml();
      return `<div class="tbar1"><h2>${esc(app.t("gov.title"))}</h2><span class="grow"></span>${tabsHtml()}</div><p class="thint">${esc(app.t("gov.why"))}</p>${body}` + (tab !== "files" ? `<input type="file" data-gov-file accept=".json,.csv,.tsv,.txt" hidden>` : "");
    },
    setTab(t) { if (GOV_TABS.includes(t)) tab = t; },
    setFilter(f) { if (META_FILTERS.includes(f)) filter = f; },
    pickStandard(p) { pickedStd = p; },
    pickTable(k) { pickedTable = k; },
    tab: () => tab,
    markSuspect(i) { const s = app.privacy.suspects[i]; if (!s) return; const [e] = suspectEntries([s]); app.actions.markSensitive({ ...e, encType: e.enc_type }); },
  };
}
