// SPDX-License-Identifier: Apache-2.0
// Many vectors seen along their main directions, fast enough for thousands: the rows of a flat array (n rows of k),
// each scaled to length 1 (so that what shows is their angles, as a cosine sees them), centred, and projected on their
// `dims` main directions, found by power iteration over typed arrays from a fixed start, each with the earlier ones
// taken off. The same rows always lie the same way: each direction's sign is set so that the farthest row along it is
// on its positive side. projectAxes (lsa.js) does the same for a few vectors given one by one.

/**
 * @param {ArrayLike<number>} rows n × k, row after row
 * @param {number} n
 * @param {number} k
 * @param {number} [dims]
 * @param {number} [iterations]
 * @returns {{ at: Float64Array, spread: number[], mean: Float64Array, axes: Float64Array[] }} each row's place
 *   (n × dims), each direction's variance, and the mean and the directions (signed), to place another vector by
 */
export function principalAxes(rows, n, k, dims = 3, iterations = 40) {
  const X = new Float64Array(n * k), mean = new Float64Array(k);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let c = 0; c < k; c++) s += rows[i * k + c] * rows[i * k + c];
    const l = Math.sqrt(s) || 1;
    for (let c = 0; c < k; c++) { const v = rows[i * k + c] / l; X[i * k + c] = v; mean[c] += v / n; }
  }
  for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) X[i * k + c] -= mean[c];
  const at = new Float64Array(n * dims), axes = [], spread = [], s = new Float64Array(n);
  for (let a = 0; a < Math.min(dims, k); a++) {
    let w = Float64Array.from({ length: k }, (_x, c) => Math.sin(c * 12.9898 + a * 78.233) + 0.5);
    for (let it = 0; it < iterations; it++) {
      for (let i = 0; i < n; i++) { let t = 0; for (let c = 0; c < k; c++) t += X[i * k + c] * w[c]; s[i] = t; }
      const next = new Float64Array(k);
      for (let i = 0; i < n; i++) { const si = s[i]; for (let c = 0; c < k; c++) next[c] += X[i * k + c] * si; }
      for (const ax of axes) { let d = 0; for (let c = 0; c < k; c++) d += next[c] * ax[c]; for (let c = 0; c < k; c++) next[c] -= d * ax[c]; }
      let l = 0;
      for (let c = 0; c < k; c++) l += next[c] * next[c];
      l = Math.sqrt(l) || 1;
      for (let c = 0; c < k; c++) next[c] /= l;
      w = next;
    }
    let far = 0, v = 0;
    for (let i = 0; i < n; i++) { let t = 0; for (let c = 0; c < k; c++) t += X[i * k + c] * w[c]; s[i] = t; if (Math.abs(t) > Math.abs(far)) far = t; v += t * t / n; }
    const sign = far < 0 ? -1 : 1;
    for (let i = 0; i < n; i++) at[i * dims + a] = s[i] * sign;
    /* the direction kept with its sign, so that another vector is placed as these are */
    if (sign < 0) for (let c = 0; c < k; c++) w[c] = -w[c];
    axes.push(w);
    spread.push(v);
  }
  return { at, spread, mean, axes };
}

/** Another vector placed along directions found by principalAxes: scaled to length 1, centred by their mean. */
export function placeOnAxes(v, mean, axes) {
  let s = 0;
  for (let c = 0; c < mean.length; c++) s += v[c] * v[c];
  const l = Math.sqrt(s) || 1;
  return axes.map((w) => { let t = 0; for (let c = 0; c < mean.length; c++) t += (v[c] / l - mean[c]) * w[c]; return t; });
}
