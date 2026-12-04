// SPDX-License-Identifier: Apache-2.0
// A group's outline: the convex hull of its nodes' centres widened by a margin (domain/graph/hull.js: its sides moved
// out, an arc at each corner, so it has no corner). It is one path, filled once at a low opacity and its rim stroked
// once, straight on the graph: no canvas of its own, so a frame with dozens of groups stays cheap.

import { roundHull } from "../../domain/graph/index.js";

/**
 * Draws a group's rounded outline on `ctx`, in its current units.
 * @param {CanvasRenderingContext2D} ctx
 * @param {[number, number][]} points the nodes' centres on screen
 * @param {number} margin how far the outline stands from the centres
 * @param {{ colour: string, fill: number, rim: number }} o
 */
export function drawRoundHull(ctx, points, margin, o) {
  const arcs = roundHull(points, margin);
  if (!arcs.length) return;
  ctx.beginPath();
  for (const [x, y, a0, a1] of arcs) ctx.arc(x, y, margin, a0, a1, false);
  ctx.closePath();
  ctx.save();
  ctx.fillStyle = ctx.strokeStyle = o.colour;
  if (o.fill > 0) { ctx.globalAlpha = o.fill; ctx.fill(); }
  if (o.rim > 0) { ctx.globalAlpha = o.rim; ctx.lineWidth = 1; ctx.stroke(); }
  ctx.restore();
}
