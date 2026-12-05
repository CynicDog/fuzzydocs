// SPDX-License-Identifier: Apache-2.0
// A term in the folder's space of meaning (LSA), shown with its numbers: the words nearest it on a plane (the best flat
// view of their vectors, domain/relevance's project2d), each with its cosine; for the word picked, the two vectors and
// the cosine worked out (the products, their sum, the lengths); and, folded, how the space is made, with this
// folder's numbers in the formulas.

import { project2d } from "../../domain/relevance/index.js";
import { esc } from "../app/index.js";

const SP_W = 460, SP_H = 300, SP_SHOWN = 8;
const f3 = (x) => (Math.abs(x) < 0.0005 ? "0.000" : x.toFixed(3));

/* MathML, written small: an identifier, a number, an operator, a row, a fraction, a sub- or superscript */
const mi = (x) => `<mi>${esc(x)}</mi>`, mn = (x) => `<mn>${esc(String(x))}</mn>`, mo = (x) => `<mo>${esc(x)}</mo>`;
const mrow = (...xs) => `<mrow>${xs.join("")}</mrow>`, frac = (a, b) => `<mfrac>${a}${b}</mfrac>`;
const sub = (a, b) => `<msub>${a}${b}</msub>`, sup = (a, b) => `<msup>${a}${b}</msup>`;
const math = (...xs) => `<math display="block">${mrow(...xs)}</math>`;

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {any} ex the corpus's explainNear(…)
 * @param {string} picked the word whose cosine is worked out (the nearest, by default)
 */
export function spaceHtml(app, ex, picked) {
  if (!ex || !ex.near.length) return "";
  const pick = ex.near.find((x) => x.name === picked) || ex.near[0];
  /* the plane: the term and its nearest words, the best flat view of their vectors */
  const pts = project2d([ex.base.vec, ...ex.near.map((x) => x.vec)]);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const at = ([x, y]) => [40 + ((x - x0) / (x1 - x0 || 1)) * (SP_W - 140), 24 + ((y - y0) / (y1 - y0 || 1)) * (SP_H - 48)];
  const [bx, by] = at(pts[0]);
  let svg = `<svg class="spmap" viewBox="0 0 ${SP_W} ${SP_H}" width="100%" role="img" aria-label="${esc(app.t("space.map", { term: ex.base.name }))}">`;
  ex.near.forEach((x, i) => { const [px, py] = at(pts[i + 1]); svg += `<line x1="${bx}" y1="${by}" x2="${px}" y2="${py}" class="spline${x === pick ? " on" : ""}" style="opacity:${Math.max(0.15, x.cos).toFixed(2)}"/>`; });
  ex.near.forEach((x, i) => {
    const [px, py] = at(pts[i + 1]);
    svg += `<g class="sppt${x === pick ? " on" : ""}" data-space-pick="${esc(x.name)}" tabindex="0" role="button"><title>${esc(x.name)}: cos ${f3(x.cos)}</title><circle cx="${px}" cy="${py}" r="5"/><text x="${px + 8}" y="${py + 4}">${esc(x.name)} <tspan class="spcos">${x.cos.toFixed(2)}</tspan></text></g>`;
  });
  svg += `<g class="spbase"><circle cx="${bx}" cy="${by}" r="8"/><text x="${bx}" y="${by - 13}" text-anchor="middle">${esc(ex.base.name)}</text></g></svg>`;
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
  /* how the space is made, this folder's numbers in */
  const how = `<details class="sphow"><summary>${esc(app.t("space.how"))}</summary>` +
    `<p>${esc(app.t("space.how.weight"))}</p>` + math(sub(mi("w"), mrow(mi("t"), mo(","), mi("p"))), mo("="), mrow(mo("("), mn(1), mo("+"), mi("ln"), mo("⁡"), sub(mi("tf"), mrow(mi("t"), mo(","), mi("p"))), mo(")")), mo("·"), mrow(mo("("), mi("ln"), mo("⁡"), frac(mrow(mi("N"), mo("+"), mn(1)), mrow(sub(mi("df"), mi("t")), mo("+"), mn(1))), mo("+"), mn(1), mo(")")), mo(","), mi("N"), mo("="), mn(ex.rows)) +
    `<p>${esc(app.t("space.how.svd", { k: ex.k, words: ex.terms, rows: ex.rows }))}</p>` + math(mi("X"), mo("≈"), sub(mi("U"), mi("k")), sub(mi("Σ"), mi("k")), sup(sub(mi("V"), mi("k")), mi("⊤")), mo(","), mi("k"), mo("="), mn(ex.k), mo(","), sub(mi("σ"), mn(1)), mo("="), mn(ex.sigma[0].toFixed(2)), mo(","), sub(mi("σ"), mn(2)), mo("="), mn((ex.sigma[1] || 0).toFixed(2)), mo(","), mo("…")) +
    `<p>${esc(app.t("space.how.vector"))}</p>` + math(sub(mi("v"), mi("t")), mo("="), mrow(mo("("), sub(sub(mi("V"), mi("k")), mi("t")), mo(")")), sub(mi("Σ"), mi("k"))) +
    `<p>${esc(app.t("space.how.cos"))}</p>` + math(mi("cos"), mo("θ"), mo("="), frac(mrow(mi("a"), mo("·"), mi("b")), mrow(mo("‖"), mi("a"), mo("‖"), mo("‖"), mi("b"), mo("‖")))) +
    `<p class="tsub">${esc(app.t("space.how.map"))}</p></details>`;
  return `<div class="spgrid">${svg}${list}</div>${calc}${how}`;
}
