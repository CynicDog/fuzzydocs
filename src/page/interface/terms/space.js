// SPDX-License-Identifier: Apache-2.0
// A term in the folder's space of meaning (LSA), shown with its numbers: the words nearest it round it, as the graph
// draws (each in its direction on the best flat view of their vectors, domain/relevance's project2d; nearer the more
// alike), each with its cosine; for the word picked, the two vectors and
// the cosine worked out (the products, their sum, the lengths).

import { project2d } from "../../domain/relevance/index.js";
import { esc } from "../app/index.js";

const SP_W = 620, SP_H = 400, SP_SHOWN = 8;
const f3 = (x) => (Math.abs(x) < 0.0005 ? "0.000" : x.toFixed(3));

/* MathML, written small: an identifier, a number, an operator, a row, a fraction, a sub- or superscript */
const mi = (x) => `<mi>${esc(x)}</mi>`, mn = (x) => `<mn>${esc(String(x))}</mn>`, mo = (x) => `<mo>${esc(x)}</mo>`;
const mrow = (...xs) => `<mrow>${xs.join("")}</mrow>`, frac = (a, b) => `<mfrac>${a}${b}</mfrac>`;
const sub = (a, b) => `<msub>${a}${b}</msub>`;
const math = (...xs) => `<math display="block">${mrow(...xs)}</math>`;

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {any} ex the corpus's explainNear(…)
 * @param {string} picked the word whose cosine is worked out (the nearest, by default)
 */
export function spaceHtml(app, ex, picked) {
  if (!ex || !ex.near.length) return "";
  const pick = ex.near.find((x) => x.name === picked) || ex.near[0];
  /* the map, drawn as the graph draws: the term in the middle, each word in its direction on the plane (the best flat
     view of their vectors), nearer the more alike; the directions spread so no two labels meet; curved links as wide
     as they are alike; labels on pills */
  const pts = project2d([ex.base.vec, ...ex.near.map((x) => x.vec)]);
  const cx = SP_W / 2, cy = SP_H / 2, rIn = 70, rOut = Math.min(SP_W, SP_H) / 2 - 36;
  const lo = Math.min(...ex.near.map((x) => x.cos)), hi = Math.max(...ex.near.map((x) => x.cos));
  const nodes = ex.near.map((x, i) => ({ x, a: Math.atan2(pts[i + 1][1] - pts[0][1], pts[i + 1][0] - pts[0][0]), r: rIn + ((hi - x.cos) / (hi - lo || 1)) * (rOut - rIn) }));
  /* the directions spread: sorted round the circle, each at least a share apart, a few passes */
  nodes.sort((p, q) => p.a - q.a);
  const gap = (Math.PI * 2) / (nodes.length * 1.15);
  for (let pass = 0; pass < 40; pass++) {
    for (let i = 0; i < nodes.length; i++) {
      const p = nodes[i], q = nodes[(i + 1) % nodes.length];
      let d = q.a - p.a;
      if (i === nodes.length - 1) d += Math.PI * 2;
      if (d < gap) { const push = (gap - d) / 2; p.a -= push; q.a += push; }
    }
  }
  const textW = (t) => [...t].reduce((w, ch) => w + (/[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/.test(ch) ? 12 : 6.6), 0);
  let svg = `<svg class="spmap" viewBox="0 0 ${SP_W} ${SP_H}" width="${SP_W}" height="${SP_H}" role="img" aria-label="${esc(app.t("space.map", { term: ex.base.name }))}"><defs><radialGradient id="sphalo"><stop offset="0" stop-color="var(--accent)" stop-opacity=".28"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></radialGradient></defs>`;
  const at = (n) => [cx + Math.cos(n.a) * n.r, cy + Math.sin(n.a) * n.r];
  /* the links as the network draws them (interface/graph): a quadratic curve bent by 0.12 of its length, one way or
     the other by turns, 0.6 + 1.2 × its weight wide (the cosine here), at 0.8 */
  nodes.forEach((n, i) => {
    const [px, py] = at(n), mx = (cx + px) / 2, my = (cy + py) / 2, dx = px - cx, dy = py - cy, bend = (i % 2 ? 1 : -1) * 0.12;
    svg += `<path d="M${cx} ${cy} Q${(mx - dy * bend).toFixed(1)} ${(my + dx * bend).toFixed(1)} ${px.toFixed(1)} ${py.toFixed(1)}" class="spline${n.x === pick ? " on" : ""}" style="stroke-width:${((0.6 + 1.2 * n.x.cos) * 1.15 * (n.x === pick ? 1.5 : 1)).toFixed(2)}"/>`;
  });

  svg += `<circle cx="${cx}" cy="${cy}" r="34" fill="url(#sphalo)"/>`;
  /* the labels: beside their points, outward; on each side stacked so no two pills meet, a leader where one moved */
  for (const n of nodes) {
    const [px, py] = at(n), cos = n.x.cos.toFixed(2);
    Object.assign(n, { px, py, right: Math.cos(n.a) >= 0, w: textW(n.x.name) + 6.6 * cos.length + 22, ly: py - 10, cosText: cos });
  }
  for (const side of [true, false]) {
    const list = nodes.filter((n) => n.right === side).sort((p, q) => p.ly - q.ly);
    for (let i = 1; i < list.length; i++) if (list[i].ly < list[i - 1].ly + 23) list[i].ly = list[i - 1].ly + 23;
    const over = list.length ? list[list.length - 1].ly + 20 - (SP_H - 6) : 0;
    if (over > 0) for (const n of list) n.ly -= over;
    for (let i = list.length - 2; i >= 0; i--) if (list[i].ly > list[i + 1].ly - 23) list[i].ly = list[i + 1].ly - 23;
  }
  for (const n of nodes) {
    const lx = n.right ? n.px + 12 : n.px - 12 - n.w, mid = n.ly + 10;
    const lead = Math.abs(mid - n.py) > 4 ? `<line class="splead" x1="${n.px.toFixed(1)}" y1="${n.py.toFixed(1)}" x2="${(n.right ? lx : lx + n.w).toFixed(1)}" y2="${mid.toFixed(1)}"/>` : "";
    svg += `<g class="sppt${n.x === pick ? " on" : ""}" data-space-pick="${esc(n.x.name)}" tabindex="0" role="button"><title>${esc(n.x.name)}: cos ${f3(n.x.cos)}</title>${lead}` +
      `<circle cx="${n.px.toFixed(1)}" cy="${n.py.toFixed(1)}" r="${(4 + n.x.cos * 3).toFixed(1)}"/>` +
      `<rect class="sppill" x="${lx.toFixed(1)}" y="${n.ly.toFixed(1)}" width="${n.w.toFixed(1)}" height="20" rx="10"/>` +
      `<text x="${(lx + 9).toFixed(1)}" y="${(n.ly + 14).toFixed(1)}">${esc(n.x.name)} <tspan class="spcos">${n.cosText}</tspan></text></g>`;
  }
  const bw = textW(ex.base.name) + 22;
  svg += `<g class="spbase"><circle cx="${cx}" cy="${cy}" r="9"/><rect class="sppill" x="${(cx - bw / 2).toFixed(1)}" y="${cy + 14}" width="${bw.toFixed(1)}" height="22" rx="11"/><text x="${cx}" y="${cy + 29}" text-anchor="middle">${esc(ex.base.name)}</text></g></svg>`;
  /* the words, best first, each with its cosine as a bar */
  const list = `<div class="splist">${ex.near.map((x) => `<button type="button" class="spword${x === pick ? " on" : ""}" data-space-pick="${esc(x.name)}"><span class="spname">${esc(x.name)}</span><span class="spbar"><i style="width:${Math.max(2, Math.round(x.cos * 100))}%"></i></span><span class="spcos">${x.cos.toFixed(2)}</span></button>`).join("")}</div>`;
  /* the cosine worked out for the word picked: the two vectors' first numbers, their products, the sum over all k */
  const a = ex.base.vec, b = pick.vec, n = Math.min(SP_SHOWN, ex.k);
  const cells = (v) => Array.from({ length: n }, (_x, i) => `<td>${f3(v[i])}</td>`).join("") + (ex.k > n ? "<td>…</td>" : "");
  const calc = `<div class="spcalc"><p class="tsub">${esc(app.t("space.calc", { a: ex.base.name, b: pick.name, k: ex.k, n }))}</p>` +
    `<div class="ttable"><table class="spvec"><thead><tr><th></th>${Array.from({ length: n }, (_x, i) => `<th>${i + 1}</th>`).join("")}${ex.k > n ? `<th>…${ex.k}</th>` : ""}</tr></thead><tbody>` +
    `<tr><th>a · ${esc(ex.base.name)}</th>${cells(a)}</tr><tr><th>b · ${esc(pick.name)}</th>${cells(b)}</tr>` +
    `<tr class="spprod"><th>aᵢ × bᵢ</th>${cells(Array.from(a, (x, i) => x * b[i]))}</tr></tbody></table></div>` +
    math(mi("cos"), mo("("), mi("a"), mo(","), mi("b"), mo(")"), mo("="), frac(mrow(mo("∑"), sub(mi("a"), mi("i")), sub(mi("b"), mi("i"))), mrow(mo("‖"), mi("a"), mo("‖"), mo("‖"), mi("b"), mo("‖"))), mo("="), frac(mn(f3(pick.dot)), mrow(mn(f3(ex.base.norm)), mo("×"), mn(f3(pick.norm)))), mo("="), `<mn class="spres">${f3(pick.cos)}</mn>`) + "</div>";
  return `<div class="spgrid">${svg}${list}</div>${calc}`;
}
