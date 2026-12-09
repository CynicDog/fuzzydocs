// SPDX-License-Identifier: Apache-2.0
// Under the dictionary's map of meaning (./meaningmap.js), the word at its focal point: what can be told of it from the
// folder, the dictionary and the IT meta, in three cards:
// - the word: a term's path and definition, and a way to its page; then the dictionary's terms nearest it in the space
//   of meaning, with their cosines, each turning the map to it;
// - where it is used: the documents that name it (a term's from the folder's term index, app/termdocs; a word's by the
//   corpus's exact match) and the columns it heads (the folder's column index);
// - the IT meta: the standard columns of the term (of the nearest term, for a word that is none) and the servers'
//   tables that have them, each opening in 스키마.
// A word's documents and columns are found once a folder and a dictionary, kept by the word.

import { columnsOf } from "../../application/glossary/index.js";
import { normalName } from "../../domain/glossary/index.js";
import { docsOfTerm, esc } from "../app/index.js";
import { moreHtml, tableHtml } from "../table/index.js";
import { besideOf } from "./fields.js";
import { stdType } from "./standard.js";

/* a word's uses, by the corpus and the dictionary they were found for */
const mapUses = new WeakMap();

/** A word's documents (named in their text) and columns (headed by it): a term by all its names. */
function mapUsesOf(app, ix, key, word, term) {
  const c = app.corpus, g = app.state.glossary;
  let kept = mapUses.get(c);
  if (!kept || kept.g !== g || kept.ix !== ix) { kept = { g, ix, by: new Map() }; mapUses.set(c, kept); }
  if (kept.by.has(key)) return kept.by.get(key);
  let docs;
  if (term) docs = [...docsOfTerm(app, term)].map(([doc, forms]) => ({ doc, forms: forms.size }));
  else docs = (c.exactMatches(word) || []).map((r) => ({ doc: r.doc, forms: 1 }));
  docs.sort((a, b) => b.forms - a.forms || (c.docs[a.doc].path < c.docs[b.doc].path ? -1 : 1));
  const columns = !ix ? [] : term ? columnsOf(term, ix) : (ix.get(normalName(word)) || []).map((u) => ({ ...u, by: word }));
  const got = { docs, columns };
  kept.by.set(key, got);
  return got;
}


/**
 * The cards under the map, for its focal word.
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {ReturnType<import("./semantic.js").createSemantic>} sem
 * @param {{ key: string, name: string, term: any, placed?: boolean, near: { term: any, cos: number }[] }} w the focal word
 *   (`placed`: a term the folder's text does not name, placed by its names and definitions), its nearest terms
 * @param {{ docLink: (d: number) => string, ix: Map<string, any[]> | null, kindName: (k: string) => string }} h
 */
export function mapDetailHtml(app, sem, w, h) {
  const t = w.term, ko = app.lang === "ko";
  /* the word */
  const about = t ? (ko ? t.aboutKo || t.about : t.about || t.aboutKo) : "";
  let html = `<section class="mmd-card mmd-word">` +
    (t && t.path.length ? `<div class="tpath">${t.path.map(esc).join(' <span aria-hidden="true">›</span> ')}</div>` : "") +
    `<div class="mmd-head"><h3 class="mmd-name">${esc(w.name)}${t && besideOf(t) && besideOf(t) !== t.name ? ` <span class="tko">${esc(besideOf(t))}</span>` : ""}</h3><span class="grow"></span>` +
    (t ? `<button type="button" class="asklink" data-mm-open="${t.id}">${esc(app.t("map.d.open"))} ↗</button>` : `<span class="tsub">${esc(app.t("map.d.word"))}</span>`) + "</div>" +
    (about ? `<p class="mmd-about">${esc(about)}</p>` : "") +
    (w.placed ? `<p class="thint mmd-placed">${esc(app.t("map.d.placed"))}</p>` : "") +
    `<h4>${esc(app.t("map.d.near"))}</h4>` +
    (w.near.length ? `<div class="tchips mmd-near">${w.near.map((x) => `<button type="button" class="tchip" data-mm-focus="${x.term.id}" title="${esc(x.term.path.join(" › "))}">${esc(x.term.name)}<span class="n">${x.cos.toFixed(2)}</span></button>`).join("")}</div>` : `<p class="tnone">${esc(app.t("terms.none"))}</p>`) +
    "</section>";

  /* where it is used */
  if (!app.corpus) return html;
  const u = mapUsesOf(app, h.ix, w.key, w.name, t);
  html += `<section class="mmd-card mmd-used"><h3>${esc(app.t("map.d.used"))}</h3>` +
    `<h4>${esc(app.t("terms.mentions"))} <small class="tsub">${u.docs.length.toLocaleString(app.lang)}</small></h4>` +
    (u.docs.length ? moreHtml(app, { id: "map.docs", key: w.key, first: 16, step: 40, chips: true, cls: "mmd-docs dt-card", items: u.docs.map((x) => h.docLink(x.doc)) }) : `<p class="tnone">${esc(app.t("terms.none"))}</p>`) +
    `<h4>${esc(app.t("terms.columns"))} <small class="tsub">${u.columns.length.toLocaleString(app.lang)}</small></h4>` +
    (u.columns.length ? tableHtml(app, { id: "map.cols", key: w.key, rows: u.columns, cols: [
      { key: "file", label: app.t("terms.c.file"), text: (c) => app.corpus.docs[c.doc].name, html: (c) => h.docLink(c.doc) },
      { key: "where", label: app.t("terms.c.where"), text: (c) => c.where || "—" },
      { key: "header", label: app.t("terms.c.header"), text: (c) => c.header, html: (c) => `<b>${esc(c.header)}</b>` },
      { key: "kind", label: app.t("terms.c.kind"), text: (c) => h.kindName(c.kind), html: (c) => `<span class="tkind">${esc(h.kindName(c.kind))}</span>` },
    ] }) : `<p class="tnone">${esc(app.t("terms.none"))}</p>`) + "</section>";

  /* the IT meta: the term's standards (the nearest term's, for a word), and the tables that have them */
  html += `<section class="mmd-card mmd-meta"><h3>${esc(app.t("std.title"))}</h3>`;
  if (!app.meta || !sem.ready()) return html + `<p class="thint">${esc(app.t("std.noMeta"))}</p></section>`;
  const of = t || (w.near[0] && w.near[0].term);
  if (!t && of) html += `<p class="thint">${esc(app.t("map.d.metaOf", { name: of.name }))}</p>`;
  const rows = of ? sem.standardsOf(of) : [];
  if (!rows.length) return html + `<p class="tnone">${esc(app.t("std.noneFound"))}</p></section>`;
  html += `<div class="mmd-stds">${rows.map((r) => `<div class="tstd-main"><button type="button" class="mphys gname" data-goto-std="${esc(r.column.physical)}" title="${esc(app.t("std.goto"))}">${esc(r.column.physical)}</button><span>${esc(r.column.logical)}</span><code>${esc(stdType(r.column))}</code><span class="tchip">${esc(app.t("std.role." + r.role))}</span></div>`).join("")}</div>`;
  const uses = rows.flatMap((r) => sem.usesOf(r.column.physical).map((x) => ({ ...x, std: r.column.physical })));
  html += `<h4>${esc(app.t("map.d.tables"))} <small class="tsub">${uses.length.toLocaleString(app.lang)}</small></h4>` +
    (uses.length ? tableHtml(app, { id: "map.tables", key: w.key, rows: uses, cols: [
      { key: "server", label: app.t("gov.server"), text: (x) => x.server || "—" },
      { key: "table", label: app.t("schema.table"), text: (x) => [x.schema, x.table].filter(Boolean).join("."), html: (x) => `<button type="button" class="gname gtablego" data-mm-table="${esc([x.server, x.schema, x.table].join("|"))}" title="${esc(app.t("gov.toCatalog"))}">${esc([x.schema, x.table].filter(Boolean).join("."))}</button>` },
      { key: "column", label: app.t("schema.column"), text: (x) => x.column, html: (x) => `<b>${esc(x.column)}</b>` },
      { key: "std", label: app.t("gov.standard"), text: (x) => x.std, html: (x) => `<code>${esc(x.std)}</code>` },
    ] }) : `<p class="tnone">${esc(app.t("terms.none"))}</p>`);
  return html + "</section>";
}
