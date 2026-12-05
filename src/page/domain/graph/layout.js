// SPDX-License-Identifier: Apache-2.0
// Where each document sits in the graph: a force layout in the manner of d3-force. Every two nodes push apart (their
// charge, summed with the Barnes-Hut approximation, so a step costs n log n, not n²); an edge pulls its two ends
// toward a rest length, shorter and stronger the more alike they are; a gentle pull toward the centre keeps the parts
// that share no edge in view. Each step moves the nodes by their velocity, which decays, while a temperature (alpha)
// cools to zero; the layout is done when it has.
//
// The nodes start on a sunflower spiral in their given order (by path), so the same folder always lands the same way.
//
// Groups (topics or folders, `setGroups`) are kept together and apart: each node is pulled toward its group's centre,
// an edge between two groups pulls far less than one inside a group, and after each step any two groups whose circles
// (centre, farthest member, a margin) overlap are pushed apart whole, as is a node outside a group that sits inside its
// circle. A group can also be a part of a larger one (a folder in a topic), pulled together more gently.
//
// A layout can be made compact (`setCompact`): only the nodes given as active take part (the others stay where they are
// and push nothing), each is pulled harder toward the centre and pushed apart less, and links rest shorter, so a few
// documents shown out of many sit near each other instead of where they were among all of them.

const ALPHA_MIN = 0.001;
const ALPHA_DECAY = 1 - Math.pow(ALPHA_MIN, 1 / 300);
const VELOCITY_DECAY = 0.6;
const CHARGE = -60;
const THETA2 = 0.81;
const GRAVITY = 0.04;
const DISTANCE_MIN2 = 1;
/* the most links a node pulls on, its strongest: with thousands of documents and no cap on links, the rest add cost and
   little shape */
const LINKS_PER_NODE = 12;
const COHESION = 0.1, COHESION_SUB = 0.05, ACROSS = 0.08, GROUP_PAD = 34, GROUP_MIN = 3;
/* compact: gravity three times, charge a little over half, links three quarters as long */
const TIGHT_GRAVITY = 3, TIGHT_CHARGE = 0.55, TIGHT_REST = 0.75;

/**
 * @typedef {{ n: number, x: Float64Array, y: Float64Array, vx: Float64Array, vy: Float64Array, fixed: Uint8Array,
 *   links: { a: number, b: number, rest: number, strength: number, base: number, bias: number }[], alpha: number, alphaTarget: number,
 *   group: Int32Array | null, sub: Int32Array | null, active: Uint8Array | null, tight: boolean }} Layout
 */

/**
 * A layout of `n` nodes and the edges between them, each with a weight from 0 to 1; a node pulls on its `maxPer`
 * strongest edges only.
 * @param {number} n
 * @param {{ a: number, b: number, weight: number }[]} edges
 * @param {number} [maxPer]
 * @returns {Layout}
 */
export function createLayout(n, edges, maxPer = LINKS_PER_NODE) {
  const x = new Float64Array(n), y = new Float64Array(n);
  const angle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const r = 10 * Math.sqrt(0.5 + i), a = i * angle;
    x[i] = r * Math.cos(a);
    y[i] = r * Math.sin(a);
  }
  /* an edge pulls when it is among the strongest few of either of its ends */
  const per = Array.from({ length: n }, () => []);
  edges.forEach((e, k) => { per[e.a].push(k); per[e.b].push(k); });
  const keep = new Uint8Array(edges.length);
  for (const list of per) {
    if (list.length > maxPer) list.sort((x, y) => edges[y].weight - edges[x].weight);
    for (let k = 0; k < Math.min(maxPer, list.length); k++) keep[list[k]] = 1;
  }
  edges = edges.filter((_e, k) => keep[k]);
  const degree = new Int32Array(n);
  for (const e of edges) { degree[e.a]++; degree[e.b]++; }
  const links = edges.map((e) => ({
    a: e.a, b: e.b,
    rest: 30 + (1 - e.weight) * 90,
    strength: (0.3 + e.weight) / Math.min(degree[e.a], degree[e.b]),
    base: (0.3 + e.weight) / Math.min(degree[e.a], degree[e.b]),
    bias: degree[e.a] / (degree[e.a] + degree[e.b]),
  }));
  return { n, x, y, vx: new Float64Array(n), vy: new Float64Array(n), fixed: new Uint8Array(n), links, alpha: 1, alphaTarget: 0, group: null, sub: null, active: null, tight: false };
}

/**
 * Makes the layout compact over the `active` nodes, or not (null): see the head of this file. It is warmed up again.
 * @param {Layout} L
 * @param {Uint8Array | null} active
 */
export function setCompact(L, active) {
  L.active = active;
  L.tight = !!active;
  L.alpha = Math.max(L.alpha, 0.6);
}
const on = (L, i) => !L.active || L.active[i] === 1;

/**
 * Sets the groups the layout keeps together and apart: a group a node (-1 for none), and optionally a smaller group
 * within it; null for none. An edge between two groups then pulls far less.
 * @param {Layout} L
 * @param {Int32Array | null} group
 * @param {Int32Array | null} [sub]
 */
export function setGroups(L, group, sub = null) {
  L.group = group;
  L.sub = group ? sub : null;
  for (const k of L.links) k.strength = group && (group[k.a] < 0 || group[k.a] !== group[k.b]) ? k.base * ACROSS : k.base;
}

/**
 * The circles of the groups of at least GROUP_MIN members: each group's centre, the distance to its farthest member
 * plus a margin, and its members.
 * @param {Layout} L
 * @param {(i: number) => boolean} [shown]
 * @returns {Map<number, { x: number, y: number, r: number, ids: number[] }>}
 */
export function groupCircles(L, shown = () => true) {
  const out = new Map();
  if (!L.group) return out;
  for (let i = 0; i < L.n; i++) {
    const g = L.group[i];
    if (g < 0 || !shown(i)) continue;
    if (!out.has(g)) out.set(g, { x: 0, y: 0, r: 0, ids: [] });
    const c = out.get(g);
    c.ids.push(i);
    c.x += L.x[i];
    c.y += L.y[i];
  }
  for (const [g, c] of out) {
    if (c.ids.length < GROUP_MIN) { out.delete(g); continue; }
    c.x /= c.ids.length;
    c.y /= c.ids.length;
    for (const i of c.ids) c.r = Math.max(c.r, Math.hypot(L.x[i] - c.x, L.y[i] - c.y));
    c.r += GROUP_PAD;
  }
  return out;
}

/** Moves every member of a group by (dx, dy), unless one of them is held. */
function shift(L, c, dx, dy) {
  for (const i of c.ids) if (L.fixed[i]) return false;
  for (const i of c.ids) { L.x[i] += dx; L.y[i] += dy; }
  c.x += dx;
  c.y += dy;
  return true;
}

/** Pushes overlapping groups apart, and nodes out of groups they are not in. */
export function separateGroups(L, passes = 2) {
  if (!L.group) return;
  for (let pass = 0; pass < passes; pass++) {
    const circles = [...groupCircles(L, (i) => on(L, i)).values()];
    for (let a = 0; a < circles.length; a++) {
      for (let b = a + 1; b < circles.length; b++) {
        const A = circles[a], B = circles[b];
        let dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy);
        const over = A.r + B.r - d;
        if (over <= 0) continue;
        if (d < 1e-6) { dx = 1; dy = 0; d = 1; }
        const ux = dx / d, uy = dy / d, wa = B.ids.length / (A.ids.length + B.ids.length);
        /* the smaller group moves the more; a held group does not move, the other takes all of it */
        if (!shift(L, A, -ux * over * wa, -uy * over * wa)) shift(L, B, ux * over, uy * over);
        else if (!shift(L, B, ux * over * (1 - wa), uy * over * (1 - wa))) shift(L, A, -ux * over * (1 - wa), -uy * over * (1 - wa));
      }
    }
    for (const c of circles) {
      for (let i = 0; i < L.n; i++) {
        if (L.fixed[i] || !on(L, i) || (L.group[i] >= 0 && L.group[i] === L.group[c.ids[0]])) continue;
        let dx = L.x[i] - c.x, dy = L.y[i] - c.y, d = Math.hypot(dx, dy);
        if (d >= c.r) continue;
        if (d < 1e-6) { dx = 1; dy = 0; d = 1; }
        L.x[i] = c.x + (dx / d) * c.r;
        L.y[i] = c.y + (dy / d) * c.r;
      }
    }
  }
}

/** Pulls each node toward the centre of its group (and, more gently, of its smaller group). */
function cohere(L, of, strength, alpha) {
  const sx = new Map(), sy = new Map(), n = new Map();
  for (let i = 0; i < L.n; i++) {
    const g = of[i];
    if (g < 0 || !on(L, i)) continue;
    sx.set(g, (sx.get(g) || 0) + L.x[i]);
    sy.set(g, (sy.get(g) || 0) + L.y[i]);
    n.set(g, (n.get(g) || 0) + 1);
  }
  for (let i = 0; i < L.n; i++) {
    const g = of[i];
    if (g < 0 || !on(L, i) || n.get(g) < 2) continue;
    L.vx[i] += (sx.get(g) / n.get(g) - L.x[i]) * strength * alpha;
    L.vy[i] += (sy.get(g) / n.get(g) - L.y[i]) * strength * alpha;
  }
}

/** A quadtree cell: its bounds, its total charge and the charge's centre, and its four children or its one body. */
function quadOf(L) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < L.n; i++) {
    if (!on(L, i)) continue;
    if (L.x[i] < x0) x0 = L.x[i];
    if (L.x[i] > x1) x1 = L.x[i];
    if (L.y[i] < y0) y0 = L.y[i];
    if (L.y[i] > y1) y1 = L.y[i];
  }
  const size = Math.max(x1 - x0, y1 - y0, 1);
  const root = { x0, y0, size, kids: null, body: -1, mass: 0, cx: 0, cy: 0 };
  const insert = (cell, i, depth) => {
    for (;;) {
      if (!cell.kids && cell.body < 0 && cell.mass === 0) { cell.body = i; return; }
      if (!cell.kids) {
        /* two bodies at the same point, or too deep to split: they share the cell */
        if (depth > 40) { cell.extra = (cell.extra || []).concat(i); return; }
        const half = cell.size / 2;
        cell.kids = [0, 1, 2, 3].map((q) => ({ x0: cell.x0 + (q & 1) * half, y0: cell.y0 + (q >> 1) * half, size: half, kids: null, body: -1, mass: 0, cx: 0, cy: 0 }));
        const old = cell.body;
        cell.body = -1;
        if (old >= 0) insert(cell.kids[quadrant(cell, L.x[old], L.y[old])], old, depth + 1);
      }
      cell.mass = 1;
      cell = cell.kids[quadrant(cell, L.x[i], L.y[i])];
      depth++;
    }
  };
  for (let i = 0; i < L.n; i++) if (on(L, i)) insert(root, i, 0);
  const accumulate = (cell) => {
    if (cell.kids) {
      let m = 0, cx = 0, cy = 0;
      for (const k of cell.kids) {
        accumulate(k);
        m += k.mass;
        cx += k.cx * k.mass;
        cy += k.cy * k.mass;
      }
      cell.mass = m;
      cell.cx = m ? cx / m : 0;
      cell.cy = m ? cy / m : 0;
    } else if (cell.body >= 0) {
      const all = [cell.body, ...(cell.extra || [])];
      cell.mass = all.length;
      cell.cx = all.reduce((s, i) => s + L.x[i], 0) / all.length;
      cell.cy = all.reduce((s, i) => s + L.y[i], 0) / all.length;
    } else cell.mass = 0;
  };
  accumulate(root);
  return root;
}
function quadrant(cell, x, y) {
  const half = cell.size / 2;
  return (x >= cell.x0 + half ? 1 : 0) + (y >= cell.y0 + half ? 2 : 0);
}

/** Adds the charge every other node puts on node i: a far cell counts as one body at its centre (Barnes-Hut). */
function charge(L, root, i, alpha) {
  const xi = L.x[i], yi = L.y[i];
  const stack = [root];
  while (stack.length) {
    const cell = stack.pop();
    if (!cell.mass) continue;
    const dx = cell.cx - xi, dy = cell.cy - yi;
    let l2 = dx * dx + dy * dy;
    const far = cell.size * cell.size < THETA2 * l2;
    if (cell.kids && !far) { for (const k of cell.kids) stack.push(k); continue; }
    if (!cell.kids && (cell.body === i && !cell.extra)) continue;
    const mass = cell.kids ? cell.mass : cell.mass - (cell.body === i || (cell.extra && cell.extra.includes(i)) ? 1 : 0);
    if (!mass) continue;
    if (l2 < DISTANCE_MIN2) {
      /* two nodes on one point are nudged apart by their index, so the same input lays out the same way */
      const jx = ((i * 7919) % 13) / 13 - 0.5, jy = ((i * 104729) % 17) / 17 - 0.5;
      L.vx[i] -= jx * alpha;
      L.vy[i] -= jy * alpha;
      l2 = DISTANCE_MIN2;
    }
    const w = (CHARGE * (L.tight ? TIGHT_CHARGE : 1) * mass * alpha) / l2;
    L.vx[i] += dx * w;
    L.vy[i] += dy * w;
  }
}

/**
 * One step of the layout. Returns whether it is still moving.
 * @param {Layout} L
 */
export function layoutStep(L) {
  if (L.alpha < ALPHA_MIN && !L.alphaTarget) return false;
  L.alpha += (L.alphaTarget - L.alpha) * ALPHA_DECAY;
  const alpha = L.alpha, restBy = L.tight ? TIGHT_REST : 1, gravity = GRAVITY * (L.tight ? TIGHT_GRAVITY : 1);
  for (const k of L.links) {
    if (!on(L, k.a) || !on(L, k.b)) continue;
    let dx = L.x[k.b] + L.vx[k.b] - L.x[k.a] - L.vx[k.a], dy = L.y[k.b] + L.vy[k.b] - L.y[k.a] - L.vy[k.a];
    if (!dx && !dy) dx = 1e-3;
    const l = Math.sqrt(dx * dx + dy * dy);
    const f = ((l - k.rest * restBy) / l) * alpha * k.strength;
    dx *= f;
    dy *= f;
    L.vx[k.b] -= dx * (1 - k.bias);
    L.vy[k.b] -= dy * (1 - k.bias);
    L.vx[k.a] += dx * k.bias;
    L.vy[k.a] += dy * k.bias;
  }
  if (L.n > 1) {
    const root = quadOf(L);
    for (let i = 0; i < L.n; i++) if (on(L, i)) charge(L, root, i, alpha);
  }
  if (L.group) cohere(L, L.group, COHESION, alpha);
  if (L.sub) cohere(L, L.sub, COHESION_SUB, alpha);
  for (let i = 0; i < L.n; i++) {
    if (L.fixed[i] || !on(L, i)) { L.vx[i] = 0; L.vy[i] = 0; continue; }
    L.vx[i] -= L.x[i] * gravity * alpha;
    L.vy[i] -= L.y[i] * gravity * alpha;
    L.vx[i] *= VELOCITY_DECAY;
    L.vy[i] *= VELOCITY_DECAY;
    L.x[i] += L.vx[i];
    L.y[i] += L.vy[i];
  }
  separateGroups(L, 1);
  return L.alpha >= ALPHA_MIN || L.alphaTarget > 0;
}

/**
 * Runs the layout until it settles, or for `steps` steps at most.
 * @param {Layout} L
 * @param {number} [steps]
 */
export function layoutRun(L, steps = 400) {
  for (let s = 0; s < steps && layoutStep(L); s++);
  separateGroups(L, 4);
  return L;
}

/** Warms the layout up again, as after a node is dragged or the edges change. */
export function layoutReheat(L, alpha = 0.3) {
  L.alpha = Math.max(L.alpha, alpha);
}
