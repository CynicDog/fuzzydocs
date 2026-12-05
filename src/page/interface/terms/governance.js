// SPDX-License-Identifier: Apache-2.0
// 거버넌스: the business dictionary, the IT meta, the schema and personal data on one page, joined by the semantic
// bridge (application/semantic). Four tabs, chosen by toggle buttons:
// - 다리 (the bridge): each term of the dictionary in use with its standard column. A sure link applies by itself; an
//   uncertain one asks for a choice among its candidates (or none), kept with the dictionary. Where a linked term and
//   its standard disagree (personal data on one side, types), it says so, with the fix at hand.
// - 데이터셋: every table of the schema, by server, with its columns: the standard each is or strays from, its term
//   through the bridge, whether and how it is masked, and the folder's sheets and queries that use the table.
// - 개인정보: the folder's sensitive columns and how each was matched, the near names, the suspects (marked as
//   personal data here), and what the folder's queries expose.
// - 파일: the registry files (IT meta, standard words, schema, sensitive, permission), opened or replaced here.

import { queryExposures, staleEntries, suspectEntries } from "../../application/glossary/index.js";
import { bridgeIssues, conformance, proposeBridge } from "../../application/semantic/index.js";
import { typeKind } from "../../domain/glossary/index.js";
import { keyOfName, maskByRule } from "../../domain/privacy/index.js";
import { tableName } from "../../domain/schema/index.js";
import { esc, familyClass } from "../app/index.js";

const GOV_TABS = ["bridge", "datasets", "privacy", "files"];

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {{ glossary: () => { terms: any[] } | null, dictionary: () => any }} o the dictionary in use, and its record
 */
export function governanceView(app, o) {
  let tab = "bridge", cache = null;
  const docLink = (i) => { const d = app.corpus.docs[i]; return `<button type="button" class="tdoc" data-doc="${i}" title="${esc(d.path)}"><span class="dot ${familyClass(d.family)}"></span>${esc(d.name)}</button>`; };
  const typeText = (c) => (c.type ? c.type + (c.length !== null && c.length !== undefined ? `(${c.length}${c.scale !== null && c.scale !== undefined ? "," + c.scale : ""})` : "") : "—");
  const rule = (encType, r) => esc([encType, r].filter(Boolean).join(" · ") || app.t("gov.dictionary"));
  const termKey = (t) => String(t.record ?? t.name);

  /* the bridge, made again when the dictionary, the meta or the folder changes */
  const bridge = () => {
    const g = o.glossary(), meta = app.meta;
    if (!g || !meta) return null;
    if (cache && cache.g === g && cache.meta === meta && cache.corpus === app.corpus) return cache.list;
    const meaning = app.corpus && app.corpus.closeness ? (names, logical) => app.corpus.closeness(logical, names) : null;
    const list = proposeBridge(g.terms, { columns: meta.columns, words: meta.words }, { docs: app.corpus ? app.corpus.docs : [], meaning });
    cache = { g, meta, corpus: app.corpus, list };
    return list;
  };
  /* a term's standard column: the person's choice, else a sure link */
  const linkOf = (b) => {
    /* (as application/semantic's bridgeLink, with how the link came to be) */
    const d = o.dictionary(), chosen = d && d.bridge ? d.bridge[termKey(b.term)] : undefined;
    if (chosen === "") return { column: null, how: "none" };
    if (chosen) { const l = b.links.find((x) => x.column.physical === chosen); const c = l ? l.column : app.meta.physical(chosen); return c ? { column: c, how: "chosen", link: l } : { column: null, how: "none" }; }
    return b.sure ? { column: b.links[0].column, how: "sure", link: b.links[0] } : { column: null, how: b.links.length ? "ask" : "none" };
  };
  /* the term each standard column is, through the bridge */
  const termByPhysical = () => {
    const out = new Map(), list = bridge() || [];
    for (const b of list) { const l = linkOf(b); if (l.column) out.set(l.column.physical.toUpperCase(), b.term); }
    return out;
  };

  const tabsHtml = () => `<div class="tseg govtabs" role="group" aria-label="${esc(app.t("gov.title"))}">${GOV_TABS.map((k) => `<button type="button" data-govtab="${k}" aria-pressed="${tab === k}">${esc(app.t("gov.tab." + k))}</button>`).join("")}</div>`;

  const bridgeHtml = () => {
    const g = o.glossary();
    if (!g) return `<p class="tnone">${esc(app.t("gov.needDict"))}</p>`;
    if (!app.meta) return `<p class="tnone">${esc(app.t("gov.needMeta"))}</p>`;
    const list = bridge(), byGroup = new Map();
    let linked = 0, ask = 0;
    for (const b of list) { const l = linkOf(b); if (l.column) linked++; if (l.how === "ask") ask++; const k = b.term.path[0] || "—"; if (!byGroup.has(k)) byGroup.set(k, []); byGroup.get(k).push([b, l]); }
    const signal = (s) => `<span class="gsig" title="${esc(s.why)}">${esc(app.t("gov.sig." + s.name))} ${Math.round(s.score * 100)}</span>`;
    const row = ([b, l]) => {
      const t = b.term, issues = l.column ? bridgeIssues(t, l.column, typeKind) : [];
      const right = l.column
        ? `<span class="gstd"><b>${esc(l.column.physical)}</b> <span class="tsub">${esc(l.column.logical)} · ${esc(typeText(l.column))}</span>${l.column.sensitive ? ` <span class="tkind bad">${esc(rule(l.column.encType, l.column.rule))}</span>` : ""}</span>` +
          `<span class="gsigs">${l.how === "sure" ? `<span class="gauto">${esc(app.t("gov.auto"))}</span>` : `<span class="gauto">${esc(app.t("gov.chosen"))}</span>`}${(l.link ? l.link.signals : []).map(signal).join("")}</span>`
        : l.how === "ask"
          ? `<span class="tseg gchoose" role="group" aria-label="${esc(app.t("gov.choose", { term: t.name }))}">${b.links.map((x) => `<button type="button" data-bridge="${esc(termKey(t))}" data-col="${esc(x.column.physical)}" aria-pressed="false" title="${esc(x.signals.map((s) => app.t("gov.sig." + s.name) + ": " + s.why).join("\n"))}">${esc(x.column.physical)} <small>${Math.round(x.score * 100)}</small></button>`).join("")}<button type="button" data-bridge="${esc(termKey(t))}" data-col="" aria-pressed="false">${esc(app.t("gov.noneOf"))}</button></span>`
          : `<span class="tsub">${esc(app.t(b.term.formula ? "gov.metric" : "gov.noStandard"))}</span>`;
      const fixes = issues.map((x) => x.what === "sensitive-term" ? `<span class="gissue">${esc(app.t("gov.issue.sensitiveTerm", { col: x.column }))} <button type="button" data-term-sensitive="${esc(String(t.record))}">${esc(app.t("gov.fix.markTerm"))}</button></span>`
        : x.what === "sensitive-meta" ? `<span class="gissue">${esc(app.t("gov.issue.sensitiveMeta", { col: x.column }))} <button type="button" data-col-sensitive="${esc(x.column)}">${esc(app.t("gov.fix.markColumn", { col: x.column }))}</button></span>`
        : `<span class="gissue">${esc(app.t("gov.issue.type", { term: x.term, col: x.column }))}</span>`).join("");
      const undo = l.how === "chosen" || l.how === "none" && b.links.length ? `<button type="button" class="asklink" data-bridge="${esc(termKey(t))}" data-col="?">${esc(app.t("gov.reconsider"))}</button>` : "";
      return `<div class="grow2"><span class="gterm"><button type="button" class="asklink" data-term="${t.id}"><b>${esc(t.name)}</b></button>${t.sensitive ? ` <span class="tkind bad">${esc(app.t("ossie.sensitive"))}</span>` : ""}</span><span class="garrow" aria-hidden="true">→</span>${right}${undo}${fixes ? `<div class="gfixes">${fixes}</div>` : ""}</div>`;
    };
    /* the terms whose standard column is personal data but are not marked so: one button for them all */
    const unmarked = list.map((b) => [b, linkOf(b)]).filter(([b, l]) => l.column && l.column.sensitive && !b.term.sensitive).map(([b]) => b.term.record);
    const bulk = unmarked.length > 1 ? `<div class="gbulk"><span>${esc(app.t("gov.bulk.sensitive", { n: unmarked.length }))}</span><button type="button" class="primary" data-terms-sensitive="${esc(unmarked.join(","))}">${esc(app.t("gov.bulk.apply"))}</button></div>` : "";
    return bulk + `<div class="tcards"><div class="tcard"><b>${linked}/${list.length}</b><span>${esc(app.t("gov.linked"))}</span></div><div class="tcard${ask ? " warn" : ""}"><b>${ask}</b><span>${esc(app.t("gov.toChoose"))}</span></div><div class="tcard"><b>${app.meta.size}</b><span>${esc(app.t("gov.standards"))}</span></div></div>` +
      `<p class="thint">${esc(app.t("gov.bridge.why"))}</p>` +
      (ask ? `<section><h3>${esc(app.t("gov.askTitle"))}</h3>${list.map((b) => [b, linkOf(b)]).filter(([, l]) => l.how === "ask").map(row).join("")}</section>` : "") +
      [...byGroup].map(([k, rows]) => `<section><h3>${esc(k)}</h3>${rows.filter(([, l]) => l.how !== "ask").map(row).join("")}</section>`).join("");
  };

  const datasetsHtml = () => {
    const s = app.schema;
    if (!s || !s.size) return `<p class="tnone">${esc(app.t("schema.none"))}</p>`;
    const conf = app.meta ? conformance(s, app.meta) : null, terms = termByPhysical();
    /* without a bridge, a column is named by the dictionary's names alone */
    const byName = new Map();
    for (const t of (o.glossary() || { terms: [] }).terms) for (const n of [t.name, t.korean, ...t.synonyms].filter(Boolean)) if (!byName.has(keyOfName(n))) byName.set(keyOfName(n), t);
    const byCol = new Map(conf ? conf.columns.map((c) => [[c.server, c.schema, c.table, c.column].join("|"), c]) : []);
    const docs = app.corpus ? app.corpus.docs : [];
    const usesOf = (t) => {
      const name = keyOfName(t.table), out = { extracts: [], queries: [] };
      docs.forEach((d, i) => {
        if ((d.tables || []).some((x) => x.db && keyOfName(x.db.table) === name && (!x.db.schema || keyOfName(x.db.schema) === keyOfName(t.schema)))) out.extracts.push(i);
        if (d.sql && [...d.sql.reads.map((r) => r.full), ...d.sql.writes].some((n) => { const k = keyOfName(n); return k === keyOfName(t.schema + "." + t.table) || k === name; })) out.queries.push(i);
      });
      return out;
    };
    const servers = new Map();
    for (const t of s.tables) { const k = t.server || t.catalog || "—"; if (!servers.has(k)) servers.set(k, []); servers.get(k).push(t); }
    const cards = conf ? `<div class="tcards"><div class="tcard"><b>${s.size}</b><span>${esc(app.t("schema.tables"))}</span></div><div class="tcard"><b>${conf.standard}</b><span>${esc(app.t("gov.std.standard"))}</span></div><div class="tcard${conf.deviates ? " warn" : ""}"><b>${conf.deviates}</b><span>${esc(app.t("gov.std.deviates"))}</span></div><div class="tcard${conf.nonstandard ? " warn" : ""}"><b>${conf.nonstandard}</b><span>${esc(app.t("gov.std.nonstandard"))}</span></div><div class="tcard"><b>${terms.size}</b><span>${esc(app.t("gov.std.named"))}</span></div></div>` : `<p class="thint">${esc(app.t("gov.needMeta"))}</p>`;
    return cards + [...servers].map(([server, tables]) => `<section><h3>${esc(server)}</h3>` + tables.map((t) => {
      const u = usesOf(t);
      const rows = t.columns.map((c) => {
        const k = byCol.get([t.server, t.schema, t.table, c.name].join("|")), std = k && k.standard, term = terms.get(c.name.toUpperCase()) || (k && k.near ? terms.get(k.near.physical.toUpperCase()) : null) || byName.get(keyOfName(c.name));
        const r = app.cellRule(c.name, { tables: [t.table], schema: t.schema }, true);
        const status = !k ? "" : k.status === "standard" ? `<span class="gok">${esc(app.t("gov.std.standard"))}</span>` : k.status === "deviates" ? `<span class="tkind bad">${esc(k.diffs.map((d) => app.t("gov.diff." + d.what, { standard: d.standard, actual: d.actual })).join(", "))}</span>` : `<span class="tkind bad">${esc(k.near ? app.t("gov.std.near", { std: k.near.physical }) : app.t("gov.std.nonstandard"))}</span>`;
        return `<tr><td><b>${esc(c.name)}</b></td><td><code>${esc(typeText(c))}</code></td><td>${status}</td><td>${std ? esc(std.logical) : "—"}</td><td>${term ? `<button type="button" class="tchip" data-term="${term.id}">${esc(term.name)}</button>` : "—"}</td><td>${r ? `<span class="tkind bad">${rule(r.encType, r.rule)}</span>` : "—"}</td></tr>`;
      }).join("");
      return `<details class="gtable"><summary><b>${esc(tableName(t))}</b> <span class="tsub">${esc(app.t("gov.tableSum", { n: t.columns.length, e: u.extracts.length, q: u.queries.length }))}</span></summary>` +
        `<div class="ttable"><table><thead><tr><th>${esc(app.t("schema.column"))}</th><th>${esc(app.t("schema.type"))}</th><th>${esc(app.t("gov.standard"))}</th><th>${esc(app.t("gov.logical"))}</th><th>${esc(app.t("schema.term"))}</th><th>${esc(app.t("schema.masked"))}</th></tr></thead><tbody>${rows}</tbody></table></div>` +
        (u.extracts.length || u.queries.length ? `<div class="tmentions">${[...u.extracts, ...u.queries].map(docLink).join("")}</div>` : "") + "</details>";
    }).join("") + "</section>").join("");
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
      const body = tab === "bridge" ? bridgeHtml() : tab === "datasets" ? datasetsHtml() : tab === "privacy" ? privacyHtml() : filesHtml();
      return `<div class="tbar1"><h2>${esc(app.t("gov.title"))}</h2><span class="grow"></span>${tabsHtml()}</div><p class="thint">${esc(app.t("gov.why"))}</p>${body}` + (tab !== "files" ? `<input type="file" data-gov-file accept=".json,.csv,.tsv,.txt" hidden>` : "");
    },
    setTab(t) { if (GOV_TABS.includes(t)) tab = t; },
    tab: () => tab,
    markSuspect(i) { const s = app.privacy.suspects[i]; if (!s) return; const [e] = suspectEntries([s]); app.actions.markSensitive({ ...e, encType: e.enc_type }); },
    /** A standard column marked as personal data in the page, by its physical and logical names, with the type its term says. */
    markColumn(physical) { const c = app.meta && app.meta.physical(physical); if (!c) return; for (const column of [c.physical, c.logical].filter(Boolean)) app.actions.markSensitive({ column, encType: c.encType }); },
    forget() { cache = null; },
  };
}
