// SPDX-License-Identifier: Apache-2.0
// Relationships on the Ossie page, by the term that joins them (application/glossary/relationships.js). A card a term:
// the key tables on the left, the tables pointing to them on the right, each table drawn once, a line for each
// candidate labelled with the share of its values found in the key. One switch writes the term's relationships (or
// none); a line clicked is left out or put back. Copies of one table are drawn dimmed and never proposed.

import { relationGroups, relationState } from "../../application/glossary/index.js";
import { esc } from "../app/index.js";

const REL_ROW = 30, REL_BOX = 270, REL_W = 780;

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {any[]} list the candidates
 * @param {Record<string, string>} decisions
 */
export function relationsCards(app, list, decisions) {
  const docs = app.corpus.docs;
  const idOf = (s) => s.doc + "#" + s.table;
  const fileOf = (s) => { const d = docs[s.doc]; return d.name + (d.tables.length > 1 ? " #" + (s.table + 1) : ""); };
  const label = (s) => s.header + " · " + fileOf(s);
  const widthOf = (t) => [...t].reduce((w, ch) => w + (/[\u1100-\u11ff\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(ch) ? 12.5 : 6.6), 0);
  /* a label cut to the box: a wide letter (Hangul, CJK) about twice a narrow one at 12px */
  const clip = (t, room) => {
    if (widthOf(t) <= room) return t;
    let out = "";
    for (const ch of t) { if (widthOf(out + ch) > room - 8) break; out += ch; }
    return out + "…";
  };
  const groups = relationGroups(list);
  if (!groups.length) return `<p class="tnone">${esc(app.t("ossie.rel.none"))}</p>`;
  return groups.map((g) => {
    const all = [...g.live, ...g.copies];
    /* the keys on the left: the tables many rows point to (or, where every pair is 1:1, the one most joined); the rest on
       the right, each drawn once */
    const degree = new Map();
    for (const c of all) for (const s of [c.from, c.to]) degree.set(idOf(s), (degree.get(idOf(s)) || 0) + 1);
    const sideOf = new Map(all.flatMap((c) => [[idOf(c.from), c.from], [idOf(c.to), c.to]]));
    const keys = new Set(g.keys.length ? g.keys : [[...degree.keys()].sort((a, b) => degree.get(b) - degree.get(a) || (a < b ? -1 : 1))[0]]);
    const byDegree = (a, b) => degree.get(b) - degree.get(a) || (a < b ? -1 : 1);
    const left = [...keys].sort(byDegree), right = [...degree.keys()].filter((x) => !keys.has(x)).sort(byDegree);
    const h = Math.max(left.length, right.length) * REL_ROW + 10;
    const yOf = (id) => { const ids = keys.has(id) ? left : right; return 5 + (ids.indexOf(id) + 0.5) * ((h - 10) / ids.length); };
    const xL = 4 + REL_BOX, xR = REL_W - REL_BOX - 4, mid = (xL + xR) / 2;
    const box = (id) => { const s = sideOf.get(id), y = yOf(id), x = keys.has(id) ? 4 : xR; return `<g class="${keys.has(id) ? "relkey" : "relfrom"}"><title>${esc(s.path)}</title><rect x="${x}" y="${y - 12}" width="${REL_BOX}" height="24" rx="6"/><text x="${x + 10}" y="${y + 4}"><tspan class="relcol">${esc(clip(s.header, 110))}</tspan> · ${esc(clip(fileOf(s), REL_BOX - 30 - Math.min(widthOf(s.header) * 1.1, 110)))}</text></g>`; };
    const states = new Map(all.map((c) => [c.key, relationState(c, decisions)]));
    /* a point of a cubic curve, for a label: each line's label at its own place along it */
    const at = (p, t) => { const u = 1 - t; return [0, 1].map((k) => u * u * u * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t * t * t * p[3][k]); };
    const seen = new Map();
    const line = (c) => {
      const st = states.get(c.key), copy = st === "copy", tip = esc(app.t("ossie.rel.evidence", { shared: c.shared, of: c.from.distinct, p: Math.round(c.coverage * 100) }));
      const a = idOf(c.from), b = idOf(c.to), ya = yOf(a), yb = yOf(b);
      let pts;
      if (keys.has(a) !== keys.has(b)) { const [r, l] = keys.has(a) ? [b, a] : [a, b]; pts = [[xR, yOf(r)], [mid, yOf(r)], [mid, yOf(l)], [xL, yOf(l)]]; }
      else if (keys.has(a)) pts = [[xL, ya], [xL + 120, ya], [xL + 120, yb], [xL, yb]];
      else pts = [[xR, ya], [xR - 120, ya], [xR - 120, yb], [xR, yb]];
      const end = keys.has(a) && !keys.has(b) ? b : a, k = seen.get(end) || 0;
      seen.set(end, k + 1);
      const [lx, ly] = at(pts, keys.has(a) === keys.has(b) ? 0.5 : Math.min(0.12 + 0.16 * k, 0.8));
      const d = `M${pts[0][0]} ${pts[0][1]} C ${pts[1][0]} ${pts[1][1]}, ${pts[2][0]} ${pts[2][1]}, ${pts[3][0]} ${pts[3][1]}`;
      const pct = copy ? app.t("ossie.rel.copy") : Math.round(c.coverage * 100) + "%";
      return `<g class="relline rel-${st}" data-rel="${esc(c.key)}" data-state="${st}"${copy ? "" : ` tabindex="0" role="button" aria-pressed="${st === "accepted"}" aria-label="${esc(label(c.from) + " → " + label(c.to) + ", " + pct)}"`}><title>${tip}</title><path class="relhit" d="${d}"/><path class="relpath" d="${d}"/><rect class="relpill" x="${lx - 17}" y="${ly - 8}" width="34" height="15" rx="7"/><text class="relpct" x="${lx}" y="${ly + 3}" text-anchor="middle">${esc(pct)}</text></g>`;
    };
    const on = g.live.filter((c) => states.get(c.key) === "accepted").length, decided = g.live.filter((c) => states.get(c.key) !== "open").length;
    const svg = `<svg class="relsvg" viewBox="0 0 ${REL_W} ${h}" width="100%" style="max-width:${REL_W}px" role="group" aria-label="${esc(app.t("ossie.rel.diagram", { term: g.term }))}">${all.map(line).join("")}${[...left, ...right].map(box).join("")}</svg>`;
    const head = `<div class="relhead"><b>${esc(g.term)}</b><span class="tsub">${esc(app.t("ossie.rel.group", { n: left.length + right.length, on, of: g.live.length }))}${g.copies.length ? " · " + esc(app.t("ossie.rel.copies", { n: g.copies.length })) : ""}${g.implied.length ? " · " + esc(app.t("ossie.rel.implied", { n: g.implied.length })) : ""}</span><span class="grow"></span>` +
      (g.live.length ? `<span class="tseg" role="group" aria-label="${esc(app.t("ossie.rel.decide"))}"><button type="button" data-relgroup="${esc(g.term)}" data-to="accepted" aria-pressed="${decided === g.live.length && on === g.live.length}">${esc(app.t("ossie.rel.use"))}</button><button type="button" data-relgroup="${esc(g.term)}" data-to="rejected" aria-pressed="${decided === g.live.length && on === 0}">${esc(app.t("ossie.rel.dont"))}</button></span>` : "") + "</div>";
    return `<div class="relcard" data-term="${esc(g.term)}">${head}${svg}</div>`;
  }).join("");
}
