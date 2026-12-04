// SPDX-License-Identifier: Apache-2.0
// The soft outline drawn behind a group of nodes: the convex hull (Andrew's monotone chain) of 24 points set around each
// node at its radius plus a margin. The points around a node make the outline round where it turns about that node,
// and straight between nodes; a spline through the hull's corners would overshoot where they are unevenly spaced.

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
 * The outline around circles (x, y, r), `margin` outside them: a closed path of segments, each
 * [x1, y1, x2, y2, x, y], starting at `start`.
 * @param {[number, number, number][]} circles
 * @param {number} margin
 * @returns {{ start: [number, number], curves: number[][] } | null}
 */
export function softHull(circles, margin) {
  if (!circles.length) return null;
  const pts = [];
  for (const [x, y, r] of circles) {
    const R = r + margin;
    for (let k = 0; k < 24; k++) pts.push([x + R * Math.cos((k * Math.PI) / 12), y + R * Math.sin((k * Math.PI) / 12)]);
  }
  const h = convexHull(pts);
  const n = h.length;
  if (n < 3) return null;
  const curves = [];
  /* each side a Bézier segment with its controls on the side itself: straight, in the form a canvas path takes */
  for (let i = 0; i < n; i++) {
    const p1 = h[i], p2 = h[(i + 1) % n];
    curves.push([p1[0] + (p2[0] - p1[0]) / 3, p1[1] + (p2[1] - p1[1]) / 3, p1[0] + ((p2[0] - p1[0]) * 2) / 3, p1[1] + ((p2[1] - p1[1]) * 2) / 3, p2[0], p2[1]]);
  }
  return { start: h[0], curves };
}
