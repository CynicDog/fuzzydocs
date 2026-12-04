// SPDX-License-Identifier: Apache-2.0
// The Radial shape of the graph (after D3's hierarchical edge bundling, Holten 2006): the files on a circle, grouped
// with a gap between groups, the groups inside at a radius by their depth, each at the middle of its files' angles. A
// file's groups are a path: its folders by default, or its topic, or its topic and then its folders. A relation is drawn
// as a curve through the groups between its two files (up to their deepest common group and down again), straightened
// by β, so relations between the same groups run together as bundles.

/** The bundling strength: 1 follows the folders, 0 is a straight line. */
export const BUNDLE_BETA = 0.85;

/**
 * @param {{ path: string, name: string }[]} docs
 * @param {(d: number) => boolean} [shown]
 * @param {(d: number) => string[]} [keyOf] a file's groups, outermost first; its folders by default
 * @returns {{ x: Float64Array, y: Float64Array, angle: Float64Array, radius: number, hidden: Uint8Array,
 *   groups: { path: string, name: string, depth: number, a0: number, a1: number, x: number, y: number }[],
 *   chain: (d: number) => [number, number][] }}
 */
export function radialLayout(docs, shown = () => true, keyOf = (i) => docs[i].path.split("/").slice(0, -1)) {
  const keys = docs.map((_d, i) => (shown(i) ? keyOf(i) : []));
  const folderOf = (i) => keys[i].join("\u0000");
  const order = docs.map((_d, i) => i).filter((i) => shown(i)).sort((a, b) => {
    const fa = folderOf(a), fb = folderOf(b);
    return fa < fb ? -1 : fa > fb ? 1 : docs[a].name < docs[b].name ? -1 : docs[a].name > docs[b].name ? 1 : a - b;
  });
  const n = order.length;
  const groups = new Set(order.map(folderOf)).size;
  const radius = Math.max(160, (n * 22 + groups * 30) / (2 * Math.PI));
  const gap = n > 1 ? Math.min(0.35, (2 * Math.PI * 0.18) / Math.max(1, groups)) : 0;
  const step = n ? (2 * Math.PI - gap * groups) / n : 0;
  const angle = new Float64Array(docs.length), x = new Float64Array(docs.length), y = new Float64Array(docs.length), hidden = new Uint8Array(docs.length).fill(1);
  let a = -Math.PI / 2, last = null;
  for (const i of order) {
    const f = folderOf(i);
    if (last !== null && f !== last) a += gap;
    last = f;
    angle[i] = a + step / 2;
    x[i] = radius * Math.cos(angle[i]);
    y[i] = radius * Math.sin(angle[i]);
    hidden[i] = 0;
    a += step;
  }
  /* the folders: each at its depth's radius, at the middle of its files' angles */
  const maxDepth = order.reduce((m, i) => Math.max(m, keys[i].length), 0);
  const ring = (depth) => (radius * depth) / (maxDepth + 1);
  const span = new Map();
  for (const i of order) {
    const parts = keys[i];
    for (let k = 0; k <= parts.length; k++) {
      const p = parts.slice(0, k).join("\u0000");
      const s = span.get(p) || { a0: Infinity, a1: -Infinity, sum: 0, n: 0, depth: k };
      s.a0 = Math.min(s.a0, angle[i]);
      s.a1 = Math.max(s.a1, angle[i]);
      s.sum += angle[i];
      s.n++;
      span.set(p, s);
    }
  }
  const at = new Map();
  const folders = [];
  for (const [p, s] of span) {
    const mid = s.sum / s.n, r = ring(s.depth);
    at.set(p, [r * Math.cos(mid), r * Math.sin(mid)]);
    folders.push({ path: p, name: p.split("\u0000").pop() || "", depth: s.depth, a0: s.a0 - step / 2, a1: s.a1 + step / 2, x: r * Math.cos(mid), y: r * Math.sin(mid) });
  }
  /** The points from a file up to the root through its folders. */
  const chain = (d) => {
    const parts = keys[d];
    const out = [[x[d], y[d]]];
    for (let k = parts.length; k >= 0; k--) out.push(at.get(parts.slice(0, k).join("\u0000")) || [0, 0]);
    return out;
  };
  return { x, y, angle, radius, hidden, groups: folders.filter((f) => f.depth > 0), chain };
}

/**
 * The bundled path of a relation: from one file up to the deepest folder the two share and down to the other,
 * straightened by β (Holten's bundling strength).
 * @param {[number, number][]} up a file's chain to the root
 * @param {[number, number][]} upOther the other file's chain
 * @param {number} [beta]
 * @returns {[number, number][]}
 */
export function bundlePoints(up, upOther, beta = BUNDLE_BETA) {
  /* the chains end at the same root; drop their shared tail but its first point (the common folder) */
  let i = up.length - 1, j = upOther.length - 1;
  while (i > 0 && j > 0 && up[i - 1][0] === upOther[j - 1][0] && up[i - 1][1] === upOther[j - 1][1]) { i--; j--; }
  const pts = [...up.slice(0, i + 1), ...upOther.slice(0, j).reverse()];
  const n = pts.length - 1;
  if (n < 1) return pts;
  const [x0, y0] = pts[0], [xn, yn] = pts[n];
  return pts.map(([px, py], k) => [beta * px + (1 - beta) * (x0 + ((xn - x0) * k) / n), beta * py + (1 - beta) * (y0 + ((yn - y0) * k) / n)]);
}

/**
 * Points as a uniform cubic B-spline through its first and last points (D3's curveBasis), in the drawing commands a
 * canvas path takes: ["M", x, y], ["L", x, y] and ["C", c1x, c1y, c2x, c2y, x, y].
 * @param {[number, number][]} p
 * @returns {(string | number)[][]}
 */
export function basisPath(p) {
  const out = [];
  if (!p.length) return out;
  let x0 = Number.NaN, y0 = Number.NaN, x1 = Number.NaN, y1 = Number.NaN, k = 0;
  const bezier = (x, y) => out.push(["C", (2 * x0 + x1) / 3, (2 * y0 + y1) / 3, (x0 + 2 * x1) / 3, (y0 + 2 * y1) / 3, (x0 + 4 * x1 + x) / 6, (y0 + 4 * y1 + y) / 6]);
  for (const [x, y] of p) {
    if (k === 0) { out.push(["M", x, y]); k = 1; }
    else if (k === 1) k = 2;
    else if (k === 2) { k = 3; out.push(["L", (5 * x0 + x1) / 6, (5 * y0 + y1) / 6]); bezier(x, y); }
    else bezier(x, y);
    x0 = x1; x1 = x; y0 = y1; y1 = y;
  }
  if (k === 3) bezier(x1, y1);
  if (k >= 2) out.push(["L", x1, y1]);
  return out;
}
