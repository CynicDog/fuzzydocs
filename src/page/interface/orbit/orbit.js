// SPDX-License-Identifier: Apache-2.0
// Looking round a scene in three dimensions with a pointer, for the graph in 3D and the dictionary's map of meaning:
// a drag turns the camera round the point it looks at, a right drag or a drag with Shift held moves the picture, the wheel
// (or a pinch, on a touchpad as on a screen) zooms about the pointer, and a press that does not move is a click.
// Between moves nothing runs: whoever binds it draws a frame when told the camera changed. The view's corner shows the
// camera's angle as a small x, y, z (domain/graph's gizmoEnds, which a term's map of its words draws too), on the
// scene's own canvas.

import { gizmoEnds, orbitBy, zoomAbout } from "../../domain/graph/index.js";

/** How far a press moves before it is a drag, in pixels. */
const DRAG_SLOP = 3;
/** The axes' colours: x red, y green, z blue, as in modelling tools. */
export const AXIS_COLOURS = { x: "#e5534b", y: "#46a758", z: "#3e7ee8" };

/**
 * Binds the pointer on `el` to a camera.
 * @param {HTMLElement} el
 * @param {{ enabled?: () => boolean, camera: () => import("../../domain/graph/orbit.js").Camera,
 *   view: () => { cx: number, cy: number }, changed: (kind: "orbit" | "pan" | "zoom") => void,
 *   tap?: (sx: number, sy: number, e: PointerEvent) => void, hover?: (sx: number, sy: number, e: PointerEvent) => void,
 *   double?: (sx: number, sy: number, e: MouseEvent) => void, grabbed?: (on: boolean) => void,
 *   zoomMin?: number, zoomMax?: number }} o
 */
export function bindOrbit(el, o) {
  const on = () => (o.enabled ? o.enabled() : true);
  const local = (e) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const zoomMin = o.zoomMin ?? 0.01, zoomMax = o.zoomMax ?? 50;
  /* the pointers down, by id, each where it was last; with two, a pinch */
  const down = new Map();
  let press = null, pinch = 0;
  el.addEventListener("pointerdown", (e) => {
    if (!on()) return;
    el.setPointerCapture(e.pointerId);
    const [sx, sy] = local(e);
    down.set(e.pointerId, [sx, sy]);
    if (down.size === 2) {
      const [a, b] = [...down.values()];
      pinch = Math.hypot(a[0] - b[0], a[1] - b[1]);
      press = press ? { ...press, moved: true } : null;
      return;
    }
    /* a right or middle press moves the picture for the whole drag; Shift, while it is held (pressed after the drag
       began, or let go during it) */
    press = { sx, sy, x: sx, y: sy, moved: false, pan: e.button === 2 || e.button === 1 };
    if (o.grabbed) o.grabbed(true);
  });
  el.addEventListener("pointermove", (e) => {
    if (!on()) return;
    const [sx, sy] = local(e);
    if (!down.has(e.pointerId)) { if (o.hover) o.hover(sx, sy, e); return; }
    down.set(e.pointerId, [sx, sy]);
    const cam = o.camera();
    if (down.size >= 2) {
      const [a, b] = [...down.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch > 0 && d > 0) zoomAbout(cam, o.view(), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, d / pinch, zoomMin, zoomMax);
      pinch = d;
      o.changed("zoom");
      return;
    }
    if (!press) return;
    if (!press.moved && Math.abs(sx - press.sx) + Math.abs(sy - press.sy) > DRAG_SLOP) press.moved = true;
    if (!press.moved) return;
    const dx = sx - press.x, dy = sy - press.y;
    press.x = sx;
    press.y = sy;
    if (press.pan || e.shiftKey) { cam.panX += dx; cam.panY += dy; o.changed("pan"); }
    else { orbitBy(cam, dx, dy); o.changed("orbit"); }
  });
  const up = (e, cancelled) => {
    if (!down.has(e.pointerId)) return;
    down.delete(e.pointerId);
    if (down.size) return;
    const p = press;
    press = null;
    pinch = 0;
    if (o.grabbed) o.grabbed(false);
    if (!cancelled && p && !p.moved && o.tap) { const [sx, sy] = local(e); o.tap(sx, sy, e); }
  };
  el.addEventListener("pointerup", (e) => up(e, false));
  el.addEventListener("pointercancel", (e) => up(e, true));
  el.addEventListener("contextmenu", (e) => { if (on()) e.preventDefault(); });
  el.addEventListener("dblclick", (e) => { if (on() && o.double) { const [sx, sy] = local(e); o.double(sx, sy, e); } });
  el.addEventListener("wheel", (e) => {
    if (!on()) return;
    e.preventDefault();
    const [sx, sy] = local(e);
    zoomAbout(o.camera(), o.view(), sx, sy, Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : e.ctrlKey ? 0.01 : 0.0015)), zoomMin, zoomMax);
    o.changed("zoom");
  }, { passive: false });
}

/**
 * The camera's angle as a small x, y, z at (x, y) on `ctx`: each axis's positive end a dot with its letter, its negative
 * end a faint dot, the far ones dimmer, the nearest drawn last.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ yaw: number, pitch: number }} cam
 * @param {{ ink: string, panel: string }} c the colours of the letters and of the disc behind
 */
export function drawGizmo(ctx, x, y, len, cam, c) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, len + 10, 0, Math.PI * 2);
  ctx.fillStyle = c.panel;
  ctx.globalAlpha = 0.72;
  ctx.fill();
  ctx.font = `600 9px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 1.5;
  ctx.lineCap = "round";
  for (const g of gizmoEnds(cam.yaw, cam.pitch, len)) {
    const colour = AXIS_COLOURS[g.name], far = g.z > 0 ? 0.45 : 1;
    ctx.fillStyle = ctx.strokeStyle = colour;
    if (!g.pos) {
      ctx.globalAlpha = 0.25 * far;
      ctx.beginPath();
      ctx.arc(x + g.x, y + g.y, 3, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.globalAlpha = far;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + g.x, y + g.y);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + g.x, y + g.y, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.fillText(g.name, x + g.x, y + g.y + 0.5);
  }
  ctx.restore();
}

/**
 * A canvas sized to its box at the screen's pixel density.
 * @param {HTMLCanvasElement} canvas
 * @returns {{ w: number, h: number, dpr: number }}
 */
export function fitCanvas(canvas) {
  const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  return { w: r.width, h: r.height, dpr };
}

/** Whether the person asked for less motion: then a camera jumps where it would fly. */
export function lessMotion() {
  return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}
