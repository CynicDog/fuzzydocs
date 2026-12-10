// SPDX-License-Identifier: Apache-2.0
// A dictionary's own face, shown while no folder is open: a term of the day to learn, its fields as the shape shows
// them (fields.js); how its terms fall by each of its levels and by its own fields of a few values (a noun's gender);
// and the terms still without a definition or a Korean name, to fill in. With a folder open, the folder's use of the
// terms is shown instead.

import { comparePaths } from "../../domain/glossary/index.js";
import { esc } from "../app/index.js";
import { moreHtml } from "../table/index.js";
import { besideOf, cardFieldsHtml, roleHidden } from "./fields.js";

/* a field of the dictionary's own shown by its values when it has a few of them, each short, on enough of its terms */
const FEW_VALUES = 8, SHORT_VALUE = 30, ON_SHARE = 0.2;

/**
 * What a dictionary's terms come to.
 * @param {any[]} terms its terms (dictionaryTerms)
 */
export function dictionaryFacts(terms) {
  const n = terms.length;
  const count = (f) => terms.reduce((k, t) => k + (f(t) ? 1 : 0), 0);
  const hasAbout = (t) => !!(t.about || t.aboutKo);
  const filled = { about: count(hasAbout), korean: count((t) => t.korean) };
  const groups = new Set(terms.map((t) => t.path.join("\u0000"))).size;
  const depth = terms.reduce((m, t) => Math.max(m, t.path.length), 0);
  /* each level: its values and how many terms each holds; the first in the dictionary's order, the others by size */
  const levels = Array.from({ length: depth }, (_x, i) => {
    const m = new Map();
    for (const t of terms) { const v = t.path[i] || ""; if (v) m.set(v, (m.get(v) || 0) + 1); }
    const rows = [...m];
    rows.sort(i === 0 ? (a, b) => comparePaths([a[0]], [b[0]]) : (a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    return rows;
  });
  /* the dictionary's own fields of a few short values */
  const byField = new Map();
  for (const t of terms) for (const [k, v] of Object.entries(t.extra || {})) {
    if (typeof v !== "string" || !v || v.length > SHORT_VALUE) continue;
    const m = byField.get(k) || new Map();
    m.set(v, (m.get(v) || 0) + 1);
    byField.set(k, m);
  }
  const fields = [...byField].filter(([, m]) => m.size >= 2 && m.size <= FEW_VALUES && [...m.values()].reduce((a, b) => a + b, 0) >= n * ON_SHARE)
    .map(([name, m]) => [name, [...m].sort((a, b) => b[1] - a[1])]);
  /* what is still to fill: only where the dictionary has the field on some of its terms */
  const missing = {
    about: filled.about ? terms.filter((t) => !hasAbout(t)) : [],
    korean: filled.korean ? terms.filter((t) => !t.korean) : [],
  };
  return { n, groups, filled, levels, fields, missing };
}

/**
 * How terms fall, worked out from the dictionary's shape alone: by each of its levels from `from` down (the first in
 * the dictionary's order, the rest by size), by each of its own fields of a few values, and how many of them have each
 * of the term's fields filled. For the dictionary's face (every term) and a group's page (the terms under it).
 * @param {any} app
 * @param {any} d
 * @param {any[]} terms
 * @param {{ bars: (rows: [string, number][], total: number, label?: any, ids?: any, more?: any) => string, levels: { name: string }[], from: number, key: string }} o
 */
export function makeUpHtml(app, d, terms, o) {
  const f = dictionaryFacts(terms);
  if (!f.n) return "";
  const levelName = (i) => (o.levels[i] && o.levels[i].name) || String(i + 1);
  const more = (id, rows) => (rows.length > 12 ? { id, key: o.key, first: 12, step: 24 } : null);
  const sections = f.levels.map((rows, i) => (i >= o.from && (rows.length > 1 || i === o.from)
    ? `<section><h3>${esc(app.t("face.by", { level: levelName(i) }))}</h3>${o.bars(rows, Math.max(...rows.map((r) => r[1])), (k) => k, null, more(`mk.level${i}`, rows))}</section>` : ""))
    .concat(f.fields.map(([name, rows]) => `<section><h3>${esc(app.t("face.by", { level: name }))}</h3>${o.bars(rows, Math.max(...rows.map((r) => r[1])))}</section>`));
  /* each of the term's fields: how many of these terms have it */
  const filled = filledRows(d, terms);
  if (filled.length) sections.push(`<section><h3>${esc(app.t("face.filled"))}</h3>${o.bars(filled, f.n, (k) => k, null, more("mk.filled", filled))}</section>`);
  const html = sections.join("");
  return html ? `<div class="tuse">${html}</div>` : "";
}

/** Each kind's fields (the IT meta's left out), each with how many of `terms` of the kind have a value in it, in the
    shape's order; with more than one kind, a field named with its kind's name. */
function filledRows(d, terms) {
  const records = new Map(d.records.map((r) => [r.id, r]));
  const has = (v) => !(v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length));
  const kinds = d.kinds || [];
  return kinds.flatMap((kind) => kind.fields.filter((x) => x.role !== "type" && x.role !== "sensitive").map((x) => [kinds.length > 1 ? `${kind.name} · ${x.name}` : x.name, terms.reduce((k, t) => {
    const r = records.get(t.record);
    return k + (r && r.kind === kind.key && has(r.values[x.key]) ? 1 : 0);
  }, 0)])).filter(([, k]) => k > 0);
}

/**
 * The term of the day: the same all day, another the next, each dictionary its own.
 * @param {number} n how many terms
 * @param {string} key the dictionary's id
 * @param {Date} [day]
 */
export function dayPick(n, key, day = new Date()) {
  if (!n) return -1;
  const s = `${key}|${day.getFullYear()}-${day.getMonth() + 1}-${day.getDate()}`;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) % n;
}

/**
 * The face of a dictionary with no folder open (`full`): its term of the day, its make-up and what is still to fill;
 * nothing with a folder open.
 * @param {any} app
 * @param {any} d the dictionary
 * @param {any[]} terms
 * @param {{ full: boolean, bars: (rows: [string, number][], total: number, label?: any, ids?: any, more?: any) => string, levels: { name: string }[] }} o
 */
export function faceHtml(app, d, terms, o) {
  const f = dictionaryFacts(terms), fmt = (v) => Number(v).toLocaleString(app.lang);
  if (!o.full || !f.n) return "";
  /* the term of the day */
  const t = terms[dayPick(f.n, d.id)];
  const lang = d.language ? ` lang="${esc(d.language)}"` : "";
  /* its definition, the Korean one in Korean, as its fields not hidden give it */
  const about = (app.lang === "ko" ? ["aboutKo", "about"] : ["about", "aboutKo"]).map((r) => (roleHidden(d, t, r) ? "" : t[r])).find(Boolean) || "";
  const today = `<section class="tftoday"><h3>${esc(app.t("face.today"))}</h3><small class="tfpath">${esc(t.path.join(" · "))}</small>` +
    `<p class="tfword"${lang}>${esc(t.name)}</p>` +
    (besideOf(t) && besideOf(t) !== t.name ? `<p class="tfko">${esc(besideOf(t))}</p>` : "") + (about ? `<p class="tfabout">${esc(about)}</p>` : "") +
    /* its other fields as the dictionary's shape shows them */
    cardFieldsHtml(d, t, { skip: ["about", "korean", "aboutKo"] }) +
    `<div class="tfacts"><button type="button" data-term="${t.id}">${esc(app.t("rand.open"))}</button></div></section>`;
  const makeUp = makeUpHtml(app, d, terms, { bars: o.bars, levels: o.levels, from: 0, key: d.id });
  /* what is still to fill */
  const todo = ["about", "korean"].filter((k) => f.missing[k].length).map((k) => `<section class="tbox"><h3>${esc(app.t("face.missing." + k))} <small class="tsub">${fmt(f.missing[k].length)}</small></h3>` +
    moreHtml(app, { id: "face.missing." + k, key: d.id, first: 30, step: 60, chips: true, cls: "tchips", items: f.missing[k].map((x) => `<button type="button" class="tchip" data-term="${x.id}">${esc(x.name)}</button>`) }) + "</section>").join("");
  return `<div class="tface">${today}${makeUp}${todo}</div>`;
}
