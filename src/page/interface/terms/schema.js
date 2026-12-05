// SPDX-License-Identifier: Apache-2.0
// The company's schema on the Terms page, beside Ossie: its tables in the side tree; for the schema, how much of it the
// folder touches (tables a sheet is an extract of, tables a query reads or writes), how much the dictionary names,
// how much is sensitive; for a table, its columns with their types, the term each is, whether it is masked and how,
// and where the folder uses it.

import { keyOfName } from "../../domain/privacy/index.js";
import { tableName } from "../../domain/schema/index.js";
import { esc, familyClass } from "../app/index.js";

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {() => { terms: any[] } | null} glossaryOf the dictionary in use
 */
export function schemaView(app, glossaryOf) {
  /* the folder's uses of a table: the documents holding an extract of it, the queries reading or writing it */
  const usesOf = (t) => {
    const name = keyOfName(t.table), full = keyOfName(t.schema + "." + t.table), docs = app.corpus ? app.corpus.docs : [], out = { extracts: [], queries: [] };
    docs.forEach((d, i) => {
      if ((d.tables || []).some((x) => x.db && keyOfName(x.db.table) === name && (!x.db.schema || keyOfName(x.db.schema) === keyOfName(t.schema)))) out.extracts.push(i);
      if (d.sql && [...d.sql.reads.map((r) => r.full), ...d.sql.writes].some((n) => { const k = keyOfName(n); return k === full || k === name || k.endsWith("." + name); })) out.queries.push(i);
    });
    return out;
  };
  const termOf = () => {
    const g = glossaryOf(), by = new Map();
    for (const t of (g && g.terms) || []) for (const n of [t.name, t.korean, ...t.synonyms].filter(Boolean)) if (!by.has(keyOfName(n))) by.set(keyOfName(n), t);
    return by;
  };
  const typeText = (c) => (c.type ? c.type + (c.length !== null ? `(${c.length}${c.scale !== null ? "," + c.scale : ""})` : "") : "—");
  const docLink = (i) => { const d = app.corpus.docs[i]; return `<button type="button" class="tdoc" data-doc="${i}" title="${esc(d.path)}"><span class="dot ${familyClass(d.family)}"></span>${esc(d.name)}</button>`; };
  return {
    tree(filter, picked) {
      const s = app.schema;
      if (!s || !s.size) return "";
      const f = keyOfName(filter);
      return s.tables.map((t, i) => [t, i]).filter(([t]) => !f || keyOfName(tableName(t) + t.columns.map((c) => c.name).join(" ")).includes(f)).slice(0, 2000)
        .map(([t, i]) => `<div class="tterm" role="treeitem" tabindex="0" aria-level="1" aria-selected="${picked === i}" data-dbtable="${i}" style="padding-left:10px"><span class="tname">${esc(t.table)}</span><span class="tko">${esc([t.catalog || t.server, t.schema].filter(Boolean).join("."))}</span></div>`).join("");
    },
    main(picked) {
      const s = app.schema;
      if (!s || !s.size) return `<div class="tempty"><h2>${esc(app.t("schema.title"))}</h2><p>${esc(app.t("schema.none"))}</p></div>`;
      const terms = termOf();
      const head = `<div class="tbar1"><h2>${esc(app.t("schema.title"))} <span class="tko">${esc(app.privacy.registry.files.schema ? app.privacy.registry.files.schema.name : "")}</span></h2></div><p class="thint">${esc(app.t("schema.why"))}</p>`;
      const t = s.tables[picked];
      if (!t) {
        const cols = s.tables.reduce((n, x) => n + x.columns.length, 0);
        let named = 0, sensitive = 0, touched = 0;
        const rows = s.tables.map((x) => { const u = usesOf(x); if (u.extracts.length || u.queries.length) touched++; for (const c of x.columns) { if (terms.has(keyOfName(c.name))) named++; if (app.cellRule(c.name, { tables: [x.table], schema: x.schema })) sensitive++; } return [x, u]; });
        return head + `<div class="tcards"><div class="tcard"><b>${s.size.toLocaleString(app.lang)}</b><span>${esc(app.t("schema.tables"))}</span></div><div class="tcard"><b>${cols.toLocaleString(app.lang)}</b><span>${esc(app.t("schema.columns"))}</span></div><div class="tcard"><b>${touched}</b><span>${esc(app.t("schema.touched"))}</span></div><div class="tcard"><b>${named}</b><span>${esc(app.t("schema.named"))}</span></div><div class="tcard${sensitive ? " warn" : ""}"><b>${sensitive}</b><span>${esc(app.t("schema.sensitive"))}</span></div></div>` +
          `<section><h3>${esc(app.t("schema.used"))}</h3>${rows.filter(([, u]) => u.extracts.length || u.queries.length).slice(0, 60).map(([x, u]) => `<div class="trel"><button type="button" class="asklink" data-dbtable="${s.tables.indexOf(x)}"><b>${esc(tableName(x))}</b></button><span class="trel-ev">${esc(app.t("schema.usedBy", { e: u.extracts.length, q: u.queries.length }))}</span></div>`).join("") || `<p class="tnone">${esc(app.t("schema.unused"))}</p>`}</section>`;
      }
      const u = usesOf(t);
      return head + `<section><h3>${esc(tableName(t))}</h3><div class="ttable"><table><thead><tr><th>${esc(app.t("schema.column"))}</th><th>${esc(app.t("schema.type"))}</th><th>${esc(app.t("schema.term"))}</th><th>${esc(app.t("schema.masked"))}</th></tr></thead><tbody>` +
        t.columns.map((c) => { const term = terms.get(keyOfName(c.name)), rule = app.cellRule(c.name, { tables: [t.table], schema: t.schema }); return `<tr><td><b>${esc(c.name)}</b></td><td><code>${esc(typeText(c))}</code></td><td>${term ? `<button type="button" class="tchip" data-term="${term.id}">${esc(term.name)}</button>` : "—"}</td><td>${rule ? `<span class="tkind bad">${esc([rule.encType, rule.rule].filter(Boolean).join(" · ") || app.t("schema.maskedYes"))}</span>` : "—"}</td></tr>`; }).join("") + "</tbody></table></div></section>" +
        `<section><h3>${esc(app.t("schema.extracts"))}</h3>${u.extracts.length ? `<div class="tmentions">${u.extracts.map(docLink).join("")}</div>` : `<p class="tnone">${esc(app.t("terms.none"))}</p>`}</section>` +
        `<section><h3>${esc(app.t("schema.queries"))}</h3>${u.queries.length ? `<div class="tmentions">${u.queries.map(docLink).join("")}</div>` : `<p class="tnone">${esc(app.t("terms.none"))}</p>`}</section>`;
    },
  };
}
