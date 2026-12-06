// SPDX-License-Identifier: Apache-2.0
// Points in three dimensions seen on a screen, shared by the graph in 3D, a term's map of its words and the dictionary's
// map of meaning. A camera turns round a point it looks at (yaw about the vertical, then pitch about the horizontal),
// sees in perspective from ORBIT_EYE radii of the scene away, and is zoomed (pixels a unit) and moved across the
// screen. Many points are projected at once into typed arrays, so a frame of a thousand costs no allocation. y is up;
// a turned z grows away from the viewer, so a point with a smaller z is nearer and drawn larger.

/** How far the eye is, in radii of the scene: a point a radius nearer is drawn half as large again. */
export const ORBIT_EYE = 3;
/** How far the camera tips up or down: short of straight above or below, where yaw would lose its sense. */
export const PITCH_MAX = 1.45;

/**
 * A point turned as the camera sees it: by `yaw` about the vertical, then by `pitch` about the horizontal.
 * @returns {[number, number, number]}
 */
export function orbitTurn(x, y, z, yaw, pitch) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
  return [x1, y * cp - z1 * sp, y * sp + z1 * cp];
}

/** How much larger a point at turned depth `z` (in radii of the scene) is drawn: 1 at the depth looked at. */
export function perspective(z) {
  return ORBIT_EYE / Math.max(0.25, ORBIT_EYE + z);
}

/**
 * A camera: its turn, its zoom (pixels a unit of the scene), how far the picture is moved on the screen, and the point
 * it turns round (tx, ty, tz).
 * @typedef {{ yaw: number, pitch: number, zoom: number, panX: number, panY: number, tx: number, ty: number, tz: number }} Camera
 * @returns {Camera}
 */
export function createCamera(o = {}) {
  return { yaw: 0, pitch: 0, zoom: 1, panX: 0, panY: 0, tx: 0, ty: 0, tz: 0, ...o };
}

/**
 * Projects `n` points into `out`'s typed arrays: each one's place on the screen, its turned depth in radii (smaller
 * nearer) and how much larger it is drawn. The screen's centre is (cx, cy); `radius` is the scene's, in its units.
 * @param {Camera} cam
 * @param {{ cx: number, cy: number, radius: number }} view
 * @param {ArrayLike<number>} X
 * @param {ArrayLike<number>} Y
 * @param {ArrayLike<number>} Z
 * @param {number} n
 * @param {{ sx: Float32Array, sy: Float32Array, z: Float32Array, f: Float32Array }} out
 */
export function projectPoints(cam, view, X, Y, Z, n, out) {
  const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const inv = 1 / Math.max(1e-9, view.radius), ox = view.cx + cam.panX, oy = view.cy + cam.panY;
  for (let i = 0; i < n; i++) {
    const x = X[i] - cam.tx, y = Y[i] - cam.ty, z = Z[i] - cam.tz;
    const x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
    const y1 = y * cp - z1 * sp, z2 = (y * sp + z1 * cp) * inv;
    const f = ORBIT_EYE / Math.max(0.25, ORBIT_EYE + z2), k = cam.zoom * f;
    out.sx[i] = ox + x1 * k;
    out.sy[i] = oy - y1 * k;
    out.z[i] = z2;
    out.f[i] = f;
  }
  return out;
}

/** Room for `n` projected points. */
export function projection(n) {
  return { sx: new Float32Array(n), sy: new Float32Array(n), z: new Float32Array(n), f: new Float32Array(n) };
}

/** The camera turned by a drag of (dx, dy) pixels; it tips no further than PITCH_MAX. */
export function orbitBy(cam, dx, dy, speed = 0.01) {
  cam.yaw += dx * speed;
  cam.pitch = Math.max(-PITCH_MAX, Math.min(PITCH_MAX, cam.pitch + dy * speed));
  return cam;
}

/** The camera zoomed by `by` about the screen point (sx, sy), which stays where it is; the zoom kept in [min, max]. */
export function zoomAbout(cam, view, sx, sy, by, min = 0.01, max = 50) {
  const zoom = Math.max(min, Math.min(max, cam.zoom * by)), r = zoom / cam.zoom;
  const ax = sx - view.cx, ay = sy - view.cy;
  cam.panX = ax - (ax - cam.panX) * r;
  cam.panY = ay - (ay - cam.panY) * r;
  cam.zoom = zoom;
  return cam;
}

/** The shortest turn from angle a to angle b. */
export function angleDelta(a, b) {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}

/** A camera between two, at `u` from 0 to 1: the yaw the short way round, the zoom evenly in scale. */
export function lerpCamera(a, b, u) {
  const mix = (p, q) => p + (q - p) * u;
  return { yaw: a.yaw + angleDelta(a.yaw, b.yaw) * u, pitch: mix(a.pitch, b.pitch), zoom: a.zoom * Math.pow(b.zoom / a.zoom, u), panX: mix(a.panX, b.panX), panY: mix(a.panY, b.panY), tx: mix(a.tx, b.tx), ty: mix(a.ty, b.ty), tz: mix(a.tz, b.tz) };
}

/**
 * The view's corner x, y, z: each axis's two ends turned with the camera, as offsets on the screen (y down) of `len`
 * pixels, the farthest first so that the nearest is drawn last.
 * @returns {{ name: string, pos: boolean, x: number, y: number, z: number }[]}
 */
export function gizmoEnds(yaw, pitch, len = 1) {
  const out = [];
  for (const [name, d] of [["x", [1, 0, 0]], ["y", [0, 1, 0]], ["z", [0, 0, 1]]]) {
    for (const sign of [1, -1]) {
      const [x, y, z] = orbitTurn(d[0] * sign, d[1] * sign, d[2] * sign, yaw, pitch);
      out.push({ name, pos: sign > 0, x: x * len, y: -y * len, z });
    }
  }
  return out.sort((p, q) => q.z - p.z);
}

/**
 * The yaw and pitch that turn a direction nearest to `toward` (by default toward the viewer, a little right of the
 * middle and above it), found over a grid of turns.
 * @param {[number, number, number]} dir
 * @returns {{ yaw: number, pitch: number }}
 */
export function facingTurn(dir, toward = [0.45, 0.25, -1]) {
  const tl = Math.hypot(toward[0], toward[1], toward[2]) || 1, t = toward.map((c) => c / tl);
  let best = null;
  for (let a = 0; a < 144; a++) for (let b = 0; b <= 58; b++) {
    const yaw = (a / 144) * Math.PI * 2, pitch = -PITCH_MAX + (b / 58) * PITCH_MAX * 2;
    const [x, y, z] = orbitTurn(dir[0], dir[1], dir[2], yaw, pitch);
    const d = (x - t[0]) ** 2 + (y - t[1]) ** 2 + (z - t[2]) ** 2;
    if (!best || d < best.d) best = { d, yaw, pitch };
  }
  return { yaw: best.yaw, pitch: best.pitch };
}

/**
 * The centre and radius of the points shown: their mean, and the distance from it that holds all but the farthest
 * twentieth (so one far point does not shrink the rest).
 * @returns {{ x: number, y: number, z: number, r: number }}
 */
export function sceneBounds(X, Y, Z, n, shown = () => true) {
  let cx = 0, cy = 0, cz = 0, m = 0;
  for (let i = 0; i < n; i++) if (shown(i)) { cx += X[i]; cy += Y[i]; cz += Z[i]; m++; }
  if (!m) return { x: 0, y: 0, z: 0, r: 1 };
  cx /= m; cy /= m; cz /= m;
  const d = [];
  for (let i = 0; i < n; i++) if (shown(i)) d.push(Math.hypot(X[i] - cx, Y[i] - cy, Z[i] - cz));
  d.sort((a, b) => a - b);
  return { x: cx, y: cy, z: cz, r: Math.max(1, d[Math.min(d.length - 1, Math.floor(d.length * 0.95))]) };
}
