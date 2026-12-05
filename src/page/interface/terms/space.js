// SPDX-License-Identifier: Apache-2.0
// A term in the folder's space of meaning (LSA), shown with its numbers: the words nearest it, in 2D round it as the
// graph draws (each in its direction along the vectors' two main directions, domain/relevance's projectAxes; nearer the
// more alike), or in 3D along three, turned by a drag; one more direction as each word's colour (blue −, red +); each
// with its cosine; for the word picked, the two vectors and the cosine worked out (the products, their sum, the
// lengths).

import { projectAxes } from "../../domain/relevance/index.js";
import { esc } from "../app/index.js";

const SP_W = 620, SP_H = 400, SP_SHOWN = 8;
const f3 = (x) => (Math.abs(x) < 0.0005 ? "0.000" : x.toFixed(3));
/* one more direction as a colour: blue for its negative side, red for its positive, grey near nothing */
const spColour = (t) => (t < 0 ? `hsl(214 ${Math.round(-t * 72)}% ${Math.round(58 - -t * 8)}%)` : `hsl(4 ${Math.round(t * 72)}% ${Math.round(58 - t * 8)}%)`);
const textW = (t) => [...t].reduce((w, ch) => w + (/[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/.test(ch) ? 12 : 6.6), 0);

/**
 * The words' places round the term: four main directions of their differences from it; the colour direction scaled
 * to −1…1.
 */
export function spaceLayout(ex) {
  /* the words seen from the term: each one's difference from the term's vector, along the main directions of those
     differences (centred, so that they spread all round the term, not off to one side of it) */
  const rel = projectAxes(ex.near.map((x) => Array.from(x.vec, (v, i) => v - ex.base.vec[i])), 4);
  const scale = (i) => Math.max(1e-9, ...rel.map((p) => Math.abs(p[i])));
  /* the 3D directions spread over the sphere as the 2D angles are round the circle: any two closer than a share of it
     pushed apart along it, a few passes */
  const dirs = rel.map((p) => { const l = Math.hypot(p[0], p[1], p[2]) || 1; return [p[0] / l, p[1] / l, p[2] / l]; });
  const minDot = Math.cos(Math.min(1.1, Math.sqrt((4 * Math.PI) / Math.max(1, dirs.length)) * 0.75));
  for (let pass = 0; pass < 60; pass++) {
    for (let i = 0; i < dirs.length; i++) for (let j = i + 1; j < dirs.length; j++) {
      const a = dirs[i], b = dirs[j], d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      if (d <= minDot) continue;
      const push = (d - minDot) * 0.5;
      for (let c = 0; c < 3; c++) { const diff = a[c] - b[c]; a[c] += diff * push; b[c] -= diff * push; }
      for (const v of [a, b]) { const l = Math.hypot(v[0], v[1], v[2]) || 1; v[0] /= l; v[1] /= l; v[2] /= l; }
    }
  }
  return { rel, dirs, colour2: rel.map((p) => p[2] / scale(2)), colour3: rel.map((p) => p[3] / scale(3)) };
}

/* labels on each side (left, right) stacked top to bottom 23px apart at least, kept inside the view */
function stackLabels(items) {
  for (const side of [true, false]) {
    const list = items.filter((n) => n.right === side).sort((p, q) => p.ly - q.ly);
    for (let i = 1; i < list.length; i++) if (list[i].ly < list[i - 1].ly + 23) list[i].ly = list[i - 1].ly + 23;
    const over = list.length ? list[list.length - 1].ly + 20 - (SP_H - 6) : 0;
    if (over > 0) for (const n of list) n.ly -= over;
    for (let i = list.length - 2; i >= 0; i--) if (list[i].ly > list[i + 1].ly - 23) list[i].ly = list[i + 1].ly - 23;
  }
}

/**
 * The 3D view's inside, turned by `rot` (yaw and pitch): the term at the middle, the words at their places along the
 * three main directions, nearer ones in front (larger, darker), each in the colour of the fourth.
 * @param {any} ex
 * @param {any} pick
 * @param {{ yaw: number, pitch: number }} rot
 */
export function space3dInner(ex, pick, rot, layout = spaceLayout(ex)) {
  /* each word in its direction along the three, at a distance by its cosine (nearer the more alike), as in 2D: one
     far word does not crowd the rest into the middle */
  const lo = Math.min(...ex.near.map((x) => x.cos)), hi = Math.max(...ex.near.map((x) => x.cos));
  const placed = layout.dirs.map((u, i) => { const r = 0.38 + ((hi - ex.near[i].cos) / (hi - lo || 1)) * 0.62; return [u[0] * r, u[1] * r, u[2] * r]; });
  const cx = SP_W / 2, cy = SP_H / 2, R = 1, S = Math.min(SP_W, SP_H) / 2 - 30;
  const turn = ([x, y, z]) => {
    const x1 = x * Math.cos(rot.yaw) + z * Math.sin(rot.yaw), z1 = -x * Math.sin(rot.yaw) + z * Math.cos(rot.yaw);
    const y1 = y * Math.cos(rot.pitch) - z1 * Math.sin(rot.pitch), z2 = y * Math.sin(rot.pitch) + z1 * Math.cos(rot.pitch);
    const f = 3 / (3 + z2);
    return { sx: cx + x1 * S * f, sy: cy + y1 * S * f, z: z2, f };
  };
  /* the three directions, faint, through the middle */
  let out = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((d, i) => { const a = turn(d.map((v) => v * R * 1.05)), b = turn(d.map((v) => -v * R * 1.05)); return `<line class="spaxis" x1="${b.sx.toFixed(1)}" y1="${b.sy.toFixed(1)}" x2="${a.sx.toFixed(1)}" y2="${a.sy.toFixed(1)}"/><text class="spaxlab" x="${a.sx.toFixed(1)}" y="${a.sy.toFixed(1)}">${i + 1}</text>`; }).join("");
  const pts = ex.near.map((x, i) => ({ x, ...turn(placed[i]), c: layout.colour3[i] })).sort((p, q) => q.z - p.z);
  const depth = (p) => Math.max(0.35, Math.min(1, 0.65 + (p.f - 1) * 3));
  for (const p of pts) out += `<line class="spline3" x1="${cx}" y1="${cy}" x2="${p.sx.toFixed(1)}" y2="${p.sy.toFixed(1)}" style="opacity:${(depth(p) * 0.7).toFixed(2)};stroke-width:${((0.6 + 1.2 * p.x.cos) * 1.15 * (p.x === pick ? 1.5 : 1)).toFixed(2)}"/>`;
  out += `<circle cx="${cx}" cy="${cy}" r="9" class="spbase3"/><text class="spbaselab" x="${cx}" y="${cy + 24}" text-anchor="middle">${esc(ex.base.name)}</text>`;
  /* every word named on a pill beside its point, outward; on each side stacked so no two meet, a leader where one
     moved; those behind fainter */
  const items = pts.map((p) => ({ p, px: p.sx, py: p.sy, right: p.sx >= cx, w: textW(p.x.name) + 6.6 * 4 + 22, ly: p.sy - 10 }));
  stackLabels(items);
  for (const it of items) {
    const p = it.p, lx = it.right ? it.px + 12 : it.px - 12 - it.w, mid = it.ly + 10;
    const lead = Math.abs(mid - it.py) > 4 ? `<line class="splead" x1="${it.px.toFixed(1)}" y1="${it.py.toFixed(1)}" x2="${(it.right ? lx : lx + it.w).toFixed(1)}" y2="${mid.toFixed(1)}"/>` : "";
    out += `<g class="sppt${p.x === pick ? " on" : ""}" data-space-pick="${esc(p.x.name)}" tabindex="0" role="button" style="opacity:${depth(p).toFixed(2)}"><title>${esc(p.x.name)}: cos ${f3(p.x.cos)}</title>${lead}` +
      `<circle cx="${p.sx.toFixed(1)}" cy="${p.sy.toFixed(1)}" r="${((4 + p.x.cos * 3) * p.f).toFixed(1)}" style="fill:${spColour(p.c)}"/>` +
      `<rect class="sppill" x="${lx.toFixed(1)}" y="${it.ly.toFixed(1)}" width="${it.w.toFixed(1)}" height="20" rx="10"/>` +
      `<text x="${(lx + 9).toFixed(1)}" y="${(it.ly + 14).toFixed(1)}">${esc(p.x.name)} <tspan class="spcos">${p.x.cos.toFixed(2)}</tspan></text></g>`;
  }
  return out;
}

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
export function spaceHtml(app, ex, picked, o = {}) {
  if (!ex || !ex.near.length) return "";
  const pick = ex.near.find((x) => x.name === picked) || ex.near[0], dims = o.dims === 3 ? 3 : 2, layout = spaceLayout(ex);
  const toggle = `<div class="spbar1"><span class="tseg" role="group" aria-label="${esc(app.t("space.dims"))}">${[2, 3].map((d) => `<button type="button" data-space-dims="${d}" aria-pressed="${dims === d}">${d}D</button>`).join("")}</span><span class="tsub">${esc(app.t(dims === 3 ? "space.colour3" : "space.colour2"))}</span><span class="spscale" aria-hidden="true"></span></div>`;
  const list = `<div class="splist">${ex.near.map((x) => `<button type="button" class="spword${x === pick ? " on" : ""}" data-space-pick="${esc(x.name)}"><span class="spname">${esc(x.name)}</span><span class="spbar"><i style="width:${Math.max(2, Math.round(x.cos * 100))}%"></i></span><span class="spcos">${x.cos.toFixed(2)}</span></button>`).join("")}</div>`;
  if (dims === 3) {
    const svg3 = `<svg class="spmap spmap3d" data-space-3d viewBox="0 0 ${SP_W} ${SP_H}" width="${SP_W}" height="${SP_H}" role="img" aria-label="${esc(app.t("space.map3", { term: ex.base.name }))}">${space3dInner(ex, pick, o.rot || { yaw: 0.6, pitch: -0.35 }, layout)}</svg>`;
    return toggle + `<div class="spgrid">${svg3}${list}</div>${calcHtml(app, ex, pick)}`;
  }
  /* the map, drawn as the graph draws: the term in the middle, each word in its direction on the plane (the best flat
     view of their vectors), nearer the more alike; the directions spread so no two labels meet; curved links as wide
     as they are alike; labels on pills */
  const cx = SP_W / 2, cy = SP_H / 2, rIn = 70, rOut = Math.min(SP_W, SP_H) / 2 - 36;
  const lo = Math.min(...ex.near.map((x) => x.cos)), hi = Math.max(...ex.near.map((x) => x.cos));
  const nodes = ex.near.map((x, i) => ({ x, a: Math.atan2(layout.rel[i][1], layout.rel[i][0]), r: rIn + ((hi - x.cos) / (hi - lo || 1)) * (rOut - rIn), c: layout.colour2[i] }));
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
  let svg = `<svg class="spmap" viewBox="0 0 ${SP_W} ${SP_H}" width="${SP_W}" height="${SP_H}" role="img" aria-label="${esc(app.t("space.map", { term: ex.base.name }))}"><defs><radialGradient id="sphalo"><stop offset="0" stop-color="var(--accent)" stop-opacity=".28"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></radialGradient></defs>`;
  const at = (n) => [cx + Math.cos(n.a) * n.r, cy + Math.sin(n.a) * n.r];
  /* the links straight, 0.6 + 1.2 × the cosine wide (as the network weighs its links), at 0.8 */
  for (const n of nodes) {
    const [px, py] = at(n);
    svg += `<line x1="${cx}" y1="${cy}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}" class="spline${n.x === pick ? " on" : ""}" style="stroke-width:${((0.6 + 1.2 * n.x.cos) * 1.15 * (n.x === pick ? 1.5 : 1)).toFixed(2)}"/>`;
  }

  svg += `<circle cx="${cx}" cy="${cy}" r="34" fill="url(#sphalo)"/>`;
  /* the labels: beside their points, outward; on each side stacked so no two pills meet, a leader where one moved */
  for (const n of nodes) {
    const [px, py] = at(n), cos = n.x.cos.toFixed(2);
    Object.assign(n, { px, py, right: Math.cos(n.a) >= 0, w: textW(n.x.name) + 6.6 * cos.length + 22, ly: py - 10, cosText: cos });
  }
  stackLabels(nodes);
  for (const n of nodes) {
    const lx = n.right ? n.px + 12 : n.px - 12 - n.w, mid = n.ly + 10;
    const lead = Math.abs(mid - n.py) > 4 ? `<line class="splead" x1="${n.px.toFixed(1)}" y1="${n.py.toFixed(1)}" x2="${(n.right ? lx : lx + n.w).toFixed(1)}" y2="${mid.toFixed(1)}"/>` : "";
    svg += `<g class="sppt${n.x === pick ? " on" : ""}" data-space-pick="${esc(n.x.name)}" tabindex="0" role="button"><title>${esc(n.x.name)}: cos ${f3(n.x.cos)}</title>${lead}` +
      `<circle cx="${n.px.toFixed(1)}" cy="${n.py.toFixed(1)}" r="${(4 + n.x.cos * 3).toFixed(1)}" style="fill:${spColour(n.c)}"/>` +
      `<rect class="sppill" x="${lx.toFixed(1)}" y="${n.ly.toFixed(1)}" width="${n.w.toFixed(1)}" height="20" rx="10"/>` +
      `<text x="${(lx + 9).toFixed(1)}" y="${(n.ly + 14).toFixed(1)}">${esc(n.x.name)} <tspan class="spcos">${n.cosText}</tspan></text></g>`;
  }
  const bw = textW(ex.base.name) + 22;
  svg += `<g class="spbase"><circle cx="${cx}" cy="${cy}" r="9"/><rect class="sppill" x="${(cx - bw / 2).toFixed(1)}" y="${cy + 14}" width="${bw.toFixed(1)}" height="22" rx="11"/><text x="${cx}" y="${cy + 29}" text-anchor="middle">${esc(ex.base.name)}</text></g></svg>`;
  return toggle + `<div class="spgrid">${svg}${list}</div>${calcHtml(app, ex, pick)}`;
}

/** The cosine worked out for the word picked: the two vectors' first numbers, their products, the sum over all k. */
function calcHtml(app, ex, pick) {
  const a = ex.base.vec, b = pick.vec, n = Math.min(SP_SHOWN, ex.k);
  const cells = (v) => Array.from({ length: n }, (_x, i) => `<td>${f3(v[i])}</td>`).join("") + (ex.k > n ? "<td>…</td>" : "");
  return `<div class="spcalc"><p class="tsub">${esc(app.t("space.calc", { a: ex.base.name, b: pick.name, k: ex.k, n }))}</p>` +
    `<div class="ttable"><table class="spvec"><thead><tr><th></th>${Array.from({ length: n }, (_x, i) => `<th>${i + 1}</th>`).join("")}${ex.k > n ? `<th>…${ex.k}</th>` : ""}</tr></thead><tbody>` +
    `<tr><th>a · ${esc(ex.base.name)}</th>${cells(a)}</tr><tr><th>b · ${esc(pick.name)}</th>${cells(b)}</tr>` +
    `<tr class="spprod"><th>aᵢ × bᵢ</th>${cells(Array.from(a, (x, i) => x * b[i]))}</tr></tbody></table></div>` +
    math(mi("cos"), mo("("), mi("a"), mo(","), mi("b"), mo(")"), mo("="), frac(mrow(mo("∑"), sub(mi("a"), mi("i")), sub(mi("b"), mi("i"))), mrow(mo("‖"), mi("a"), mo("‖"), mo("‖"), mi("b"), mo("‖"))), mo("="), frac(mn(f3(pick.dot)), mrow(mn(f3(ex.base.norm)), mo("×"), mn(f3(pick.norm)))), mo("="), `<mn class="spres">${f3(pick.cos)}</mn>`) + "</div>";

}
