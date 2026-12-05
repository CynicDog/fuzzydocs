// SPDX-License-Identifier: Apache-2.0
// A business term with what it defines in the company's data (./semantic.js): on the term's page, the IT meta's standard
// column it is (or a choice among candidates, where that is not sure), whether it is personal data and what marking it
// so masks, and the tables of every server that have its column; on the dictionary's front page, how many terms have
// their standard and the ones to choose.

import { esc } from "../app/index.js";

const stdType = (c) => (c.type ? c.type + (c.length !== null && c.length !== undefined ? `(${c.length}${c.scale !== null && c.scale !== undefined ? "," + c.scale : ""})` : "") : "—");
const stdRule = (app, encType, rule) => esc([encType, rule].filter(Boolean).join(" · ") || app.t("gov.dictionary"));

/** The candidates of a term as toggle buttons, and none. */
function stdChoices(app, t, candidates, picked = "") {
  return `<span class="tseg gchoose" role="group" aria-label="${esc(app.t("std.choose", { term: t.name }))}">${candidates.map((x) => `<button type="button" data-std="${esc(x.column.physical)}" data-std-term="${t.id}" aria-pressed="${picked === x.column.physical}" title="${esc(x.signals.map((s) => app.t("gov.sig." + s.name) + ": " + s.why).join("\n"))}"><b>${esc(x.column.physical)}</b> ${esc(x.column.logical)} <small>${Math.round(x.score * 100)}</small></button>`).join("")}<button type="button" data-std="" data-std-term="${t.id}" aria-pressed="false">${esc(app.t("std.none"))}</button></span>`;
}

/**
 * The term's page: its standard column, and through it the servers' tables.
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {ReturnType<import("./semantic.js").createSemantic>} sem
 * @param {any} t
 */
export function termStandardHtml(app, sem, t) {
  if (!app.meta) return `<section class="tstdsec"><h3>${esc(app.t("std.title"))}</h3><p class="thint">${esc(app.t("std.noMeta"))}</p></section>`;
  const l = sem.linkOf(t);
  let html = `<section class="tstdsec"><h3>${esc(app.t("std.title"))}</h3>`;
  if (l.column) {
    const c = l.column, signals = l.link ? l.link.signals : [];
    html += `<div class="tstd"><div class="tstd-main"><span class="mphys">${esc(c.physical)}</span><span>${esc(c.logical)}</span><code>${esc(stdType(c))}</code>${c.sensitive ? `<span class="tkind bad">${esc(app.t("ossie.sensitive"))} · ${stdRule(app, c.encType, c.rule)}</span>` : ""}</div>` +
      `<div class="tstd-why"><span class="gauto">${esc(app.t(l.how === "sure" ? "std.sure" : "std.chosen"))}</span>${signals.length ? `<span class="tsub">${esc(app.t("std.basis"))}</span>${signals.map((s) => `<span class="gsig" title="${esc(s.why)}">${esc(app.t("gov.sig." + s.name))} ${Math.round(s.score * 100)}</span>`).join("")}` : ""}<span class="grow"></span><button type="button" class="asklink" data-std="?" data-std-term="${t.id}">${esc(app.t("std.change"))}</button></div>` +
      (c.about ? `<p class="tsub">${esc(c.about)}</p>` : "") + "</div>";
    for (const x of sem.issues(t)) {
      if (x.what === "sensitive-term") continue;
      if (x.what === "sensitive-meta") html += `<p class="gnote">${esc(app.t("std.issue.sensitiveMeta", { col: x.column }))}</p>`;
      else html += `<p class="gissue">${esc(app.t("std.issue.type", { term: x.term, col: x.column }))}</p>`;
    }
    if (sem.asking === t.id) html += `<p class="thint">${esc(app.t("std.ask"))}</p>${stdChoices(app, t, l.candidates, l.column.physical)}`;
  } else if (l.how === "ask" || sem.asking === t.id) {
    html += `<p class="thint">${esc(app.t("std.ask"))}</p>${stdChoices(app, t, l.candidates)}`;
  } else if (l.declined) {
    html += `<p class="tsub">${esc(app.t("std.declined"))} <button type="button" class="asklink" data-std="?" data-std-term="${t.id}">${esc(app.t("std.change"))}</button></p>`;
  } else html += `<p class="tsub">${esc(app.t(t.formula ? "std.metric" : "std.noneFound"))}</p>`;
  html += "</section>";
  /* the servers' tables that have the column: through the standard, or by the term's names without one */
  if (app.schema && app.schema.size && l.column) {
    const uses = sem.usesOf(l.column.physical);
    html += `<section><h3>${esc(app.t("std.inDb", { col: l.column.physical }))}</h3>` + (uses.length ? `<div class="ttable"><table><thead><tr><th>${esc(app.t("gov.meta.server"))}</th><th>${esc(app.t("schema.table"))}</th><th>${esc(app.t("schema.column"))}</th><th>${esc(app.t("schema.type"))}</th><th>${esc(app.t("gov.standard"))}</th><th>${esc(app.t("schema.masked"))}</th></tr></thead><tbody>` +
      uses.map((u) => {
        const r = app.cellRule(u.column, { tables: [u.table], schema: u.schema }, true);
        const status = u.status === "standard" ? `<span class="gok">${esc(app.t("gov.std.standard"))}</span>` : u.status === "deviates" ? `<span class="tkind bad">${esc(u.diffs.map((d) => app.t("gov.diff." + d.what, { standard: d.standard, actual: d.actual })).join(", "))}</span>` : `<span class="tkind bad">${esc(app.t("gov.std.near", { std: l.column.physical }))}</span>`;
        return `<tr><td>${esc(u.server || "—")}</td><td>${esc([u.schema, u.table].filter(Boolean).join("."))}</td><td><b>${esc(u.column)}</b></td><td><code>${esc(stdType(u))}</code></td><td>${status}</td><td>${r ? `<span class="tkind bad">${stdRule(app, r.encType, r.rule)}</span>` : "—"}</td></tr>`;
      }).join("") + "</tbody></table></div>" : `<p class="tnone">${esc(app.t("std.unused"))}</p>`) + "</section>";
  }
  return html;
}

/**
 * The term's 개인정보 on its page. Where its standard column is personal data in the IT meta, it is so: said, with the
 * rule. Otherwise the term decides, by a toggle, and marking it masks its standard on every server.
 */
export function termSensitiveRow(app, sem, t) {
  const l = app.meta ? sem.linkOf(t) : { column: null };
  const head = `<dt>${esc(app.t("std.sensitive"))}</dt>`;
  if (l.column && l.column.sensitive) return head + `<dd><span class="tkind bad">${esc(app.t("std.yes"))} · ${stdRule(app, l.column.encType, l.column.rule)}</span> <span class="tsub">${esc(app.t("std.byStandard", { col: l.column.physical }))}</span></dd>`;
  const uses = l.column ? sem.usesOf(l.column.physical) : [];
  const effect = !t.sensitive ? "" : l.column ? app.t("std.masks", { col: l.column.physical, n: uses.length, s: new Set(uses.map((u) => u.server)).size }) : app.t("std.masksNames");
  return head + `<dd><span class="tseg" role="group" aria-label="${esc(app.t("std.sensitive"))}"><button type="button" data-term-sens="1" data-std-term="${t.id}" aria-pressed="${!!t.sensitive}">${esc(app.t("std.yes"))}</button><button type="button" data-term-sens="0" data-std-term="${t.id}" aria-pressed="${!t.sensitive}">${esc(app.t("std.no"))}</button></span>${effect ? `<div class="tsub">${esc(effect)}</div>` : ""}</dd>`;
}

/** The dictionary's front page: its terms against the IT meta, and the ones to choose. */
export function standardsOverviewHtml(app, sem) {
  if (!app.meta || !sem.ready()) return "";
  const all = sem.all(), linked = all.filter((x) => x.column), ask = all.filter((x) => x.how === "ask");
  let html = `<section class="tstdsec"><h3>${esc(app.t("std.overview"))}</h3><div class="tcards"><div class="tcard"><b>${linked.length} / ${all.length}</b><span>${esc(app.t("std.linked"))}</span></div><div class="tcard${ask.length ? " warn" : ""}"><b>${ask.length}</b><span>${esc(app.t("std.toChoose"))}</span></div><div class="tcard"><b>${all.filter((x) => x.term.sensitive || (x.column && x.column.sensitive)).length}</b><span>${esc(app.t("std.personal"))}</span></div></div>`;
  if (ask.length) html += `<p class="thint">${esc(app.t("std.askMany"))}</p>` + ask.map((x) => `<div class="tstdask"><button type="button" class="asklink" data-term="${x.term.id}"><b>${esc(x.term.name)}</b></button>${stdChoices(app, x.term, x.candidates)}</div>`).join("");
  return html + "</section>";
}
