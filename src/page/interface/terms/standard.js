// SPDX-License-Identifier: Apache-2.0
// A business term with what it is in the company's data (./semantic.js), the IT meta being the source of truth: on the
// term's page, the standard columns it is (its key, its label, its values), each with what made the match and the
// choice of its term inside its card; the standards it may be that have no term yet; whether it is personal data, as
// the IT meta says; and the tables of every server that have its standards. The choice of a standard's term is the
// same control here and in 스키마 › IT 메타.

import { esc } from "../app/index.js";

const stdType = (c) => (c.type ? c.type + (c.length !== null && c.length !== undefined ? `(${c.length}${c.scale !== null && c.scale !== undefined ? "," + c.scale : ""})` : "") : "—");
const stdRule = (app, encType, rule) => esc([encType, rule].filter(Boolean).join(" · ") || app.t("gov.dictionary"));

/**
 * The choice of a standard's business term: its candidates as toggle buttons, best first, and none.
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {ReturnType<import("./semantic.js").createSemantic>} sem
 * @param {any} row a standard's row (semantic.standards())
 */
export function termChoices(app, sem, row) {
  const p = row.column.physical, on = row.term ? sem.keyOfTerm(row.term) : row.declined ? "" : null;
  return `<span class="tseg gchoose" role="group" aria-label="${esc(app.t("std.choose", { col: p }))}">${row.candidates.map((c) => `<button type="button" data-assign="${esc(p)}" data-assign-term="${esc(sem.keyOfTerm(c.term))}" aria-pressed="${on === sem.keyOfTerm(c.term)}" title="${esc(c.signals.map((s) => app.t("gov.sig." + s.name) + ": " + s.why).join("\n"))}"><b>${esc(c.term.name)}</b> <small>${Math.round(c.score * 100)}</small></button>`).join("")}<button type="button" data-assign="${esc(p)}" data-assign-term="" aria-pressed="${on === ""}">${esc(app.t("std.none"))}</button></span>`;
}

/** What made a standard's term: chosen, or matched by its signals. */
function basisHtml(app, row) {
  const signals = row.link ? row.link.signals : [];
  return `<span class="gauto">${esc(app.t(row.how === "sure" ? "std.sure" : "std.chosen"))}</span>${signals.length ? `<span class="tsub">${esc(app.t("std.basis"))}</span>${signals.map((s) => `<span class="gsig" title="${esc(s.why)}">${esc(app.t("gov.sig." + s.name))} ${Math.round(s.score * 100)}</span>`).join("")}` : ""}`;
}

/**
 * The term's page: the standards it is, those it may be, and the servers' tables that have them.
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {ReturnType<import("./semantic.js").createSemantic>} sem
 * @param {any} t
 */
export function termStandardHtml(app, sem, t) {
  if (!app.meta) return `<section class="tstdsec"><h3>${esc(app.t("std.title"))}</h3><p class="thint">${esc(app.t("std.noMeta"))}</p></section>`;
  const rows = sem.standardsOf(t), maybe = sem.suggestionsFor(t);
  let html = `<section class="tstdsec"><h3>${esc(app.t("std.title"))}</h3>`;
  for (const r of rows) {
    const c = r.column;
    html += `<div class="tstd"><div class="tstd-main"><span class="mphys">${esc(c.physical)}</span><span>${esc(c.logical)}</span><code>${esc(stdType(c))}</code><span class="tchip">${esc(app.t("std.role." + r.role))}</span>${c.sensitive ? `<span class="tkind bad">${esc(app.t("ossie.sensitive"))} · ${stdRule(app, c.encType, c.rule)}</span>` : ""}</div>` +
      `<div class="tstd-why">${basisHtml(app, r)}<span class="grow"></span><button type="button" class="asklink" data-assign="${esc(c.physical)}" data-assign-term="?">${esc(app.t("std.change"))}</button></div>` +
      (c.about ? `<p class="tsub">${esc(c.about)}</p>` : "") +
      (sem.asking === c.physical ? `<div class="tstd-choose"><span class="tsub">${esc(app.t("std.ask", { col: c.physical }))}</span>${termChoices(app, sem, r)}</div>` : "") + "</div>";
  }
  for (const x of sem.issues(t)) html += `<p class="gissue">${esc(app.t("std.issue.type", { term: x.term, col: x.column }))}</p>`;
  if (maybe.length) html += `<div class="tstd maybe"><span class="tsub">${esc(app.t(rows.length ? "std.maybeMore" : "std.maybe"))}</span>${maybe.map((r) => `<div class="tstd-main"><span class="mphys">${esc(r.column.physical)}</span><span>${esc(r.column.logical)}</span><code>${esc(stdType(r.column))}</code><span class="grow"></span><button type="button" data-assign="${esc(r.column.physical)}" data-assign-term="${esc(sem.keyOfTerm(t))}">${esc(app.t("std.assign", { term: t.name }))}</button></div>`).join("")}</div>`;
  if (!rows.length && !maybe.length) html += `<p class="tsub">${esc(app.t(t.formula ? "std.metric" : "std.noneFound"))}</p>`;
  html += "</section>";
  /* the servers' tables that have its standards */
  if (app.schema && app.schema.size && rows.length) {
    const uses = rows.flatMap((r) => sem.usesOf(r.column.physical).map((u) => ({ u, std: r.column })));
    html += `<section><h3>${esc(app.t("std.inDb", { col: rows.map((r) => r.column.physical).join(", ") }))}</h3>` + (uses.length ? `<div class="ttable"><table><thead><tr><th>${esc(app.t("gov.meta.server"))}</th><th>${esc(app.t("schema.table"))}</th><th>${esc(app.t("schema.column"))}</th><th>${esc(app.t("schema.type"))}</th><th>${esc(app.t("gov.standard"))}</th><th>${esc(app.t("schema.masked"))}</th></tr></thead><tbody>` +
      uses.map(({ u, std }) => {
        const r = app.cellRule(u.column, { tables: [u.table], schema: u.schema }, true);
        const status = u.status === "standard" ? `<span class="gok">${esc(app.t("gov.std.standard"))}</span>` : u.status === "deviates" ? `<span class="tkind bad">${esc(u.diffs.map((d) => app.t("gov.diff." + d.what, { standard: d.standard, actual: d.actual })).join(", "))}</span>` : `<span class="tkind bad">${esc(app.t("gov.std.near", { std: std.physical }))}</span>`;
        return `<tr><td>${esc(u.server || "—")}</td><td>${esc([u.schema, u.table].filter(Boolean).join("."))}</td><td><b>${esc(u.column)}</b></td><td><code>${esc(stdType(u))}</code></td><td>${status}</td><td>${r ? `<span class="tkind bad">${stdRule(app, r.encType, r.rule)}</span>` : "—"}</td></tr>`;
      }).join("") + "</tbody></table></div>" : `<p class="tnone">${esc(app.t("std.unused"))}</p>`) + "</section>";
  }
  return html;
}

/** The term's 개인정보, as the IT meta says: personal data where one of its standards is. */
export function termSensitiveRow(app, sem, t) {
  const head = `<dt>${esc(app.t("std.sensitive"))}</dt>`;
  if (!app.meta) return head + `<dd><span class="tsub">${esc(app.t("std.sensitiveNoMeta"))}</span></dd>`;
  const rows = sem.standardsOf(t), s = rows.find((r) => r.column.sensitive);
  if (s) return head + `<dd><span class="tkind bad">${esc(app.t("std.yes"))} · ${stdRule(app, s.column.encType, s.column.rule)}</span> <span class="tsub">${esc(app.t("std.byStandard", { col: s.column.physical }))}</span></dd>`;
  return head + `<dd>${rows.length ? `${esc(app.t("std.no"))} <span class="tsub">${esc(app.t("std.byStandardNo", { col: rows.map((r) => r.column.physical).join(", ") }))}</span>` : `<span class="tsub">${esc(app.t("std.sensitiveNone"))}</span>`}</dd>`;
}
