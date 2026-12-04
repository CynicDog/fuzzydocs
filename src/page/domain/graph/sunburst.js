// SPDX-License-Identifier: Apache-2.0
// The Sunburst shape of the graph (after D3's sequences sunburst, Kerry Rodden): the folder tree as rings, the root at
// the centre, each folder a ring further out, each file a slice of the outermost ring of its branch. A slice's angle is
// its share of the documents under the root shown; a folder can be made the root, so its branch fills the circle.

/** The hole at the centre, as a share of the radius; the circle's radius in the graph's units. */
export const SUN_HOLE = 0.24, SUN_RADIUS = 300;

/**
 * @typedef {{ path: string, name: string, depth: number, a0: number, a1: number, r0: number, r1: number,
 *   doc: number, count: number, family: string }} Slice
 */

/**
 * The slices of the sunburst under `rootPath` ("" for the whole folder).
 * @param {{ path: string, name: string, family: string, unreadable?: object }[]} docs
 * @param {(d: number) => boolean} [shown]
 * @param {string} [rootPath]
 * @returns {{ slices: Slice[], total: number, depth: number, x: Float64Array, y: Float64Array, hidden: Uint8Array,
 *   at: (r: number, a: number) => Slice | null }}
 */
export function sunburstLayout(docs, shown = () => true, rootPath = "") {
  const node = (name, path) => ({ name, path, folders: new Map(), files: [], count: 0, families: new Map() });
  const root = node("", rootPath);
  const prefix = rootPath ? rootPath + "/" : "";
  docs.forEach((d, i) => {
    if (!shown(i) || (prefix && !d.path.startsWith(prefix))) return;
    const parts = d.path.slice(prefix.length).split("/").slice(0, -1);
    const fam = d.unreadable ? "none" : d.family;
    let at = root;
    const touch = (n) => { n.count++; n.families.set(fam, (n.families.get(fam) || 0) + 1); };
    touch(at);
    parts.forEach((p, k) => {
      if (!at.folders.has(p)) at.folders.set(p, node(p, prefix + parts.slice(0, k + 1).join("/")));
      at = at.folders.get(p);
      touch(at);
    });
    at.files.push(i);
  });
  /* how many rings: the deepest file's depth */
  const deepest = (n, d) => Math.max(n.files.length ? d + 1 : 0, ...[...n.folders.values()].map((f) => deepest(f, d + 1)));
  const depth = Math.max(1, deepest(root, 0));
  const ring = (k) => SUN_RADIUS * (SUN_HOLE + ((1 - SUN_HOLE) * k) / depth);
  const slices = [];
  const x = new Float64Array(docs.length), y = new Float64Array(docs.length), hidden = new Uint8Array(docs.length).fill(1);
  const byName = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  const place = (n, d, a0, a1) => {
    const per = n.count ? (a1 - a0) / n.count : 0;
    let a = a0;
    for (const f of [...n.folders.values()].sort((p, q) => byName(p.name, q.name))) {
      const fam = [...f.families].sort((p, q) => q[1] - p[1])[0][0];
      slices.push({ path: f.path, name: f.name, depth: d + 1, a0: a, a1: a + per * f.count, r0: ring(d), r1: ring(d + 1), doc: -1, count: f.count, family: fam });
      place(f, d + 1, a, a + per * f.count);
      a += per * f.count;
    }
    /* a file's slice reaches the outermost ring, so every file sits on the rim */
    for (const i of [...n.files].sort((p, q) => byName(docs[p].name, docs[q].name))) {
      const s = { path: docs[i].path, name: docs[i].name, depth: d + 1, a0: a, a1: a + per, r0: ring(d), r1: ring(depth), doc: i, count: 1, family: docs[i].unreadable ? "none" : docs[i].family };
      slices.push(s);
      const mid = (s.a0 + s.a1) / 2, r = ring(depth) - (ring(depth) - ring(depth - 1)) / 2;
      x[i] = r * Math.cos(mid);
      y[i] = r * Math.sin(mid);
      hidden[i] = 0;
      a += per;
    }
  };
  /* from twelve o'clock, clockwise on screen */
  place(root, 0, -Math.PI / 2, (3 * Math.PI) / 2);
  /** The slice at radius r and angle a (any turn), or null. */
  const at = (r, a) => {
    let t = a;
    while (t < -Math.PI / 2) t += 2 * Math.PI;
    while (t >= (3 * Math.PI) / 2) t -= 2 * Math.PI;
    for (const s of slices) if (r >= s.r0 && r < s.r1 && t >= s.a0 && t < s.a1) return s;
    return null;
  };
  return { slices, total: root.count, depth, x, y, hidden, at };
}
