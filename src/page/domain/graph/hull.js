// SPDX-License-Identifier: Apache-2.0
// The convex hull (Andrew's monotone chain) of a group's node centres, and the outline drawn behind the group: that hull
// widened by a margin, the set of points within the margin of the hull. Its boundary is each side of the hull moved
// out by the margin, joined at each corner by an arc of the margin's radius around it, so it has no corner; it is
// drawn as one path, filled once.

/**
 * The convex hull of points, counter-clockwise, no point repeated.
 * @param {[number, number][]} points
 * @returns {[number, number][]}
 */
export function convexHull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

/**
 * The outline of the points widened by `r`: for each corner of their hull, counter-clockwise, the arc around it from
 * the outward normal of the side before to that of the side after. Drawn in order (each arc joined to the next by a
 * straight line, the side moved out), they close the outline. One point is a circle; two, a capsule.
 * @param {[number, number][]} points
 * @param {number} r
 * @returns {[number, number, number, number][]} [x, y, start angle, end angle] an arc, angles increasing
 */
export function roundHull(points, r) {
  const hull = convexHull(points);
  if (!hull.length || !(r > 0)) return [];
  if (hull.length === 1) return [[hull[0][0], hull[0][1], 0, Math.PI * 2]];
  const n = hull.length, out = [];
  const normal = (a, b) => Math.atan2(-(b[0] - a[0]), b[1] - a[1]);
  for (let i = 0; i < n; i++) {
    const prev = hull[(i - 1 + n) % n], at = hull[i], next = hull[(i + 1) % n];
    let a0 = normal(prev, at), a1 = normal(at, next);
    while (a1 < a0) a1 += Math.PI * 2;
    out.push([at[0], at[1], a0, a1]);
  }
  return out;
}
