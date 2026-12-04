// SPDX-License-Identifier: Apache-2.0
// A group's outline: the convex hull of its nodes' centres widened by a margin, which is every point within that
// margin of the hull. It is drawn as the hull filled and stroked `2 × margin` wide with round joins and caps, on a
// canvas of its own, so it has no corner, only arcs; then laid on the graph at a low opacity, once, so where its fill
// and its stroke overlap it does not darken. Its rim is the same shape one pixel wider, less the shape.

import { convexHull } from "../../domain/graph/index.js";

let scratch = null;

/** A canvas to draw a group on, as large as asked. */
function canvasOf(w, h) {
  if (!scratch) scratch = document.createElement("canvas");
  if (scratch.width < w || scratch.height < h) {
    scratch.width = Math.max(w, scratch.width);
    scratch.height = Math.max(h, scratch.height);
  }
  return scratch;
}

/** The hull's path, its stroke `width` wide with round joins: a blob around the points. */
function blob(c, hull, ox, oy, width) {
  c.beginPath();
  c.moveTo(hull[0][0] - ox, hull[0][1] - oy);
  for (let i = 1; i < hull.length; i++) c.lineTo(hull[i][0] - ox, hull[i][1] - oy);
  if (hull.length > 2) c.closePath();
  else if (hull.length === 1) c.lineTo(hull[0][0] - ox + 0.01, hull[0][1] - oy);
  c.lineJoin = "round";
  c.lineCap = "round";
  c.lineWidth = width;
  c.stroke();
  if (hull.length > 2) c.fill();
}

/**
 * Draws a group's rounded outline on `ctx` (in CSS pixels; `dpr` the device's pixel ratio).
 * @param {CanvasRenderingContext2D} ctx
 * @param {[number, number][]} points the nodes' centres on screen
 * @param {number} margin how far the outline stands from the centres
 * @param {{ colour: string, fill: number, rim: number, dpr: number }} o
 */
export function drawRoundHull(ctx, points, margin, o) {
  if (!points.length) return;
  const hull = convexHull(points);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of hull) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const pad = margin + 3, dpr = o.dpr;
  const ox = x0 - pad, oy = y0 - pad;
  const w = Math.ceil((x1 - x0 + pad * 2) * dpr), h = Math.ceil((y1 - y0 + pad * 2) * dpr);
  if (w <= 0 || h <= 0 || w > 8192 || h > 8192) return;
  const cv = canvasOf(w, h), c = cv.getContext("2d");
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, w, h);
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.fillStyle = c.strokeStyle = o.colour;
  /* the rim: the blob one pixel wider, less the blob */
  if (o.rim > 0) {
    blob(c, hull, ox, oy, margin * 2 + 2);
    c.globalCompositeOperation = "destination-out";
    blob(c, hull, ox, oy, margin * 2);
    c.globalCompositeOperation = "source-over";
    ctx.save();
    ctx.globalAlpha = o.rim;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(cv, 0, 0, w, h, Math.round(ox * dpr), Math.round(oy * dpr), w, h);
    ctx.restore();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, w, h);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  blob(c, hull, ox, oy, margin * 2);
  ctx.save();
  ctx.globalAlpha = o.fill;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(cv, 0, 0, w, h, Math.round(ox * dpr), Math.round(oy * dpr), w, h);
  ctx.restore();
}
