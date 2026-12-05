// SPDX-License-Identifier: Apache-2.0
// A business term with what it is in the company's data (./semantic.js), the IT meta being the source of truth: on the
// term's page, the standard columns it is (its key, its label, its values), each with what made the match: read only,
// the IT meta's standards taking the business terms, not the other way (a standard's term is set in 스키마 › 단어,
// where a standard's name leads, with the servers' tables that have it); the standards it may be that have no term yet; whether it is personal data, as
// the IT meta says; and the tables of every server that have its standards. The choice of a standard's term is the
// same control here and in 스키마 › IT 메타.

import { esc } from "../app/index.js";

const stdType = (c) => (c.type ? c.type + (c.length !== null && c.length !== undefined ? `(${c.length}${c.scale !== null && c.scale !== undefined ? "," + c.scale : ""})` : "") : "—");
const stdRule = (app, encType, rule) => esc([encType, rule].filter(Boolean).join(" · ") || app.t("gov.dictionary"));

/**
 * The picker of a standard's business term, opened by its +: the suggested terms first (best first, with their
 * scores), any term of the dictionary found by name, and a new term registered by the standard's logical name. The same
 * here and in 스키마 › IT 메타.
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {ReturnType<import("./semantic.js").createSemantic>} sem
 * @param {any} row the standard's row (semantic.standards())
 * @param {any} term its term, if any
 * @param {{ terms: any[] }} g the dictionary in use
 * @param {any} c the standard column
 */
export function termPicker(app, sem, row, term, g, c) {
  const q = (sem.find || "").trim();
  /* the box is never drawn again while typing (Hangul is composed in it): only the results under it are */
  return `<div class="gpicker" data-picker="${esc(c.physical)}"><input type="search" class="gcolfind" data-termfind value="${esc(q)}" placeholder="${esc(app.t("gov.meta.findTerm"))}" aria-label="${esc(app.t("gov.meta.findTerm"))}">` +
    `<div class="gpick-results">${termPickerResults(app, sem, row, term, g, c)}</div>` +
    `<button type="button" class="asklink" data-register-std="${esc(c.logical || c.physical)}">+ ${esc(app.t("gov.meta.register", { name: c.logical || c.physical }))}</button></div>`;
}

/** The picker's results for what is typed: the suggested terms when nothing is, else the terms found by name. */
export function termPickerResults(app, sem, row, term, g, c) {
  const p = c.physical, q = (sem.find || "").trim(), nq = q.toLowerCase().replace(/\s+/g, "");
  const suggested = (row ? row.candidates : []).filter((x) => !term || x.term.id !== term.id).slice(0, 5);
  const found = nq ? g.terms.filter((t) => (!term || t.id !== term.id) && [t.name, t.korean, ...(t.synonyms || [])].some((w) => w && w.toLowerCase().replace(/\s+/g, "").includes(nq))).slice(0, 8) : [];
  const opt = (t, score) => `<button type="button" class="gopt" data-assign="${esc(p)}" data-assign-term="${esc(sem.keyOfTerm(t))}"><b>${esc(t.name)}</b>${t.path && t.path.length ? `<small>${esc(t.path.join(" › "))}</small>` : ""}${score !== undefined ? `<span class="gopt-s">${Math.round(score * 100)}</span>` : ""}</button>`;
  if (!q) return suggested.length ? `<div class="gopts"><span class="tsub">${esc(app.t("gov.meta.suggested"))}</span>${suggested.map((x) => opt(x.term, x.score)).join("")}</div>` : "";
  return found.length ? `<div class="gopts">${found.map((t) => opt(t)).join("")}</div>` : `<p class="tsub">${esc(app.t("terms.noneFound"))}</p>`;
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
  const rows = sem.standardsOf(t);
  let html = `<section class="tstdsec"><h3>${esc(app.t("std.title"))}</h3>`;
  for (const r of rows) {
    const c = r.column;
    html += `<div class="tstd"><div class="tstd-main"><button type="button" class="mphys gname" data-goto-std="${esc(c.physical)}" title="${esc(app.t("std.goto"))}">${esc(c.physical)}</button><span>${esc(c.logical)}</span><code>${esc(stdType(c))}</code><span class="tchip">${esc(app.t("std.role." + r.role))}</span>${c.sensitive ? `<span class="tkind bad">${esc(app.t("ossie.sensitive"))} · ${stdRule(app, c.encType, c.rule)}</span>` : ""}</div>` +
      `<div class="tstd-why">${basisHtml(app, r)}<span class="grow"></span></div>` +
      (c.about ? `<p class="tsub">${esc(c.about)}</p>` : "") +
      "</div>";
  }
  if (!rows.length) html += `<p class="tsub">${esc(app.t(t.formula ? "std.metric" : "std.noneFound"))}</p>`;
  html += "</section>";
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
