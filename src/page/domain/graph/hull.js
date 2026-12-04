// SPDX-License-Identifier: Apache-2.0
// The convex hull (Andrew's monotone chain) of a group's node centres. The outline drawn behind the group is that hull
// widened by a margin, drawn with round joins (interface/graph/hulls.js): the set of points within the margin of the
// hull, which has no corner, only arcs.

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
