// SPDX-License-Identifier: Apache-2.0
// Text read from an image by its shapes, in the page's own code (no model, no library): the classical method.
// 1. Ink: the image in grey made black and white by Otsu's threshold; dark text on light, or light on dark turned over.
// 2. Lines: rows with ink, gathered by the horizontal profile into lines (a gap of a few blank rows ends one).
// 3. Atoms: in each line, the runs of columns with ink between blank columns. A character is one atom or several side
//    by side (a Hangul syllable's letters often stand apart: 가 is ㄱ and ㅏ).
// 4. Matching: a run of atoms is described by where its ink sits in the line (top, bottom, width, as shares of the
//    line's height) and by its ink's density in a grid over its box; it is compared with the same description of each
//    glyph of a reference set (drawn from the computer's fonts: infrastructure/ocr), first coarsely (a 4×4 grid) to
//    keep the nearest few, then finely (a 10×10 grid).
// 5. Reading: a line's words (atoms apart by more than a third of the line's height) are each read twice, by Latin
//    glyphs and by Hangul ones (digits and signs in both), the cheaper kept, so close Latin letters are not taken for
//    a syllable; in each, the atoms are joined into characters so the word costs least (dynamic programming over where
//    characters begin).
// It reads screenshots and clean print in common fonts; photographs, skewed scans and handwriting it reads poorly.

export const FINE = 10, COARSE = 4;

/** Otsu's threshold of a grey image (0 dark, 255 light): the level that best splits its histogram in two. */
export function otsu(gray) {
  const hist = new Float64Array(256);
  for (const v of gray) hist[v]++;
  const total = gray.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0, wB = 0, best = 0, level = 127;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB, mF = (sum - sumB) / wF, between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) { best = between; level = t; }
  }
  return level;
}

/** Ink (1) and paper (0), the paper the commoner of the two. */
export function inkOf(gray) {
  const level = otsu(gray), ink = new Uint8Array(gray.length);
  let dark = 0;
  for (let i = 0; i < gray.length; i++) if (gray[i] <= level) { ink[i] = 1; dark++; }
  if (dark > gray.length / 2) for (let i = 0; i < ink.length; i++) ink[i] ^= 1;
  return ink;
}

/** The text lines: bands of rows with ink, split where a few blank rows stand. */
export function inkLines(ink, w, h) {
  const rows = new Uint32Array(h);
  for (let y = 0; y < h; y++) { let n = 0; for (let x = 0; x < w; x++) n += ink[y * w + x]; rows[y] = n; }
  const min = Math.max(1, Math.round(w * 0.002)), out = [];
  let start = -1;
  for (let y = 0; y <= h; y++) {
    const on = y < h && rows[y] >= min;
    if (on && start < 0) start = y;
    if (!on && start >= 0) { if (y - start >= 4) out.push({ top: start, bottom: y }); start = -1; }
  }
  /* a line's accents and dots apart from it (a short band close above or below) join it */
  const merged = [];
  for (const l of out) {
    const last = merged[merged.length - 1];
    if (last && l.top - last.bottom < 3 && Math.min(l.bottom - l.top, last.bottom - last.top) < (Math.max(l.bottom - l.top, last.bottom - last.top)) * 0.45) last.bottom = l.bottom;
    else merged.push({ ...l });
  }
  return merged;
}

/** The atoms of a line: runs of columns with ink, each with its ink's box; a run wider than half the line's height
 * also cut where its column of ink is thinnest (letters that touch, as kerned Latin does), the reading joining the
 * pieces again where they are one character. */
export function inkAtoms(ink, w, line) {
  const H = Math.max(1, line.bottom - line.top), col = new Uint16Array(w + 1);
  for (let x = 0; x < w; x++) { let n = 0; for (let y = line.top; y < line.bottom; y++) n += ink[y * w + x]; col[x] = n; }
  const box = (a, b) => {
    let top = line.bottom, bottom = line.top;
    for (let y = line.top; y < line.bottom; y++) for (let xx = a; xx < b; xx++) if (ink[y * w + xx]) { if (y < top) top = y; if (y + 1 > bottom) bottom = y + 1; }
    return { left: a, right: b, top, bottom };
  };
  const out = [];
  let start = -1;
  for (let x = 0; x <= w; x++) {
    const on = x < w && col[x] > 0;
    if (on && start < 0) start = x;
    if (!on && start >= 0) {
      /* the thin columns of a wide run, each a local least, at least a fifth of the line apart */
      const cuts = [start];
      if (x - start > H * 0.5) {
        const thin = Math.max(1, Math.round(H * 0.08));
        for (let c = start + Math.round(H * 0.2); c < x - Math.round(H * 0.2); c++) {
          if (col[c] <= thin && col[c] <= col[c - 1] && col[c] <= col[c + 1] && c - cuts[cuts.length - 1] >= H * 0.2) cuts.push(c);
        }
      }
      cuts.push(x);
      for (let k = 1; k < cuts.length; k++) if (cuts[k] > cuts[k - 1]) { const b = box(cuts[k - 1], cuts[k]); if (b.bottom > b.top) out.push({ ...b, touching: k > 1 }); }
      start = -1;
    }
  }
  return out;
}

/**
 * The description of ink in a box: where the box sits in its line (top, bottom, width, as shares of the line's
 * height), then its ink's density in a grid of n×n over the box.
 * @param {(x: number, y: number) => number} at ink at a point
 */
export function describe(at, box, line, n) {
  const H = Math.max(1, line.bottom - line.top), bw = Math.max(1, box.right - box.left), bh = Math.max(1, box.bottom - box.top);
  const f = new Float32Array(3 + n * n);
  f[0] = ((box.top - line.top) / H) * 2;
  f[1] = ((line.bottom - box.bottom) / H) * 2;
  f[2] = (bw / H) * 1.5;
  for (let gy = 0; gy < n; gy++) for (let gx = 0; gx < n; gx++) {
    const x0 = box.left + Math.floor((gx * bw) / n), x1 = box.left + Math.max(Math.floor(((gx + 1) * bw) / n), Math.floor((gx * bw) / n) + 1);
    const y0 = box.top + Math.floor((gy * bh) / n), y1 = box.top + Math.max(Math.floor(((gy + 1) * bh) / n), Math.floor((gy * bh) / n) + 1);
    let s = 0, c = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { s += at(x, y); c++; }
    f[3 + gy * n + gx] = c ? s / c : 0;
  }
  return f;
}

const dist = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; } return s / a.length; };

/**
 * The best glyphs for a box: the nearest few by the coarse description, then the nearest by the fine one.
 * @param {{ ch: string, coarse: Float32Array, fine: Float32Array }[]} glyphs
 */
export function nearest(glyphs, coarse, fine, keep = 24) {
  const shortlist = [];
  for (const g of glyphs) {
    const d = dist(g.coarse, coarse);
    if (shortlist.length < keep) { shortlist.push([d, g]); shortlist.sort((a, b) => a[0] - b[0]); }
    else if (d < shortlist[keep - 1][0]) { shortlist[keep - 1] = [d, g]; shortlist.sort((a, b) => a[0] - b[0]); }
  }
  let best = null;
  for (const [, g] of shortlist) { const d = dist(g.fine, fine); if (!best || d < best.d) best = { ch: g.ch, d }; }
  return best;
}

/** The cheapest reading of a run of atoms with a set of glyphs: its text and its cost. */
function readAtoms(atoms, line, at, glyphs) {
  const H = line.bottom - line.top, n = atoms.length;
  const best = new Float64Array(n + 1).fill(Infinity), from = new Int32Array(n + 1), ch = new Array(n + 1);
  best[0] = 0;
  for (let j = 1; j <= n; j++) {
    for (let i = Math.max(0, j - 5); i < j; i++) {
      if (!Number.isFinite(best[i])) continue;
      const span = atoms.slice(i, j);
      const box = { left: span[0].left, right: span[span.length - 1].right, top: Math.min(...span.map((a) => a.top)), bottom: Math.max(...span.map((a) => a.bottom)) };
      if (j - i > 1 && box.right - box.left > H * 1.4) continue;
      const g = nearest(glyphs, describe(at, box, line, COARSE), describe(at, box, line, FINE));
      if (!g) continue;
      const cost = best[i] + g.d + 0.02;
      if (cost < best[j]) { best[j] = cost; from[j] = i; ch[j] = g.ch; }
    }
  }
  let text = "";
  for (let j = n; j > 0; j = from[j]) text = ch[j] + text;
  return { text, cost: best[n] };
}

/**
 * Reads a grey image (w×h bytes, 0 dark) with a reference set of glyphs: its lines of text.
 * @param {Uint8Array} gray
 * @param {number} w
 * @param {number} h
 * @param {{ ch: string, coarse: Float32Array, fine: Float32Array }[]} glyphs
 * @returns {string[]}
 */
export function readImage(gray, w, h, glyphs) {
  const ink = inkOf(gray), at = (x, y) => ink[y * w + x], out = [];
  const latin = glyphs.filter((g) => g.script !== "hangul"), hangul = glyphs.filter((g) => g.script !== "latin");
  for (const line of inkLines(ink, w, h)) {
    const atoms = inkAtoms(ink, w, line), H = line.bottom - line.top;
    if (!atoms.length) continue;
    /* the line's words, each read by the script that fits it better; a word gap wider than the line's usual gap
       between letters, by more than half, and at least a fifth of its height */
    const gaps = [];
    for (let k = 1; k < atoms.length; k++) if (!atoms[k].touching) gaps.push(atoms[k].left - atoms[k - 1].right);
    const sorted = [...gaps].sort((a, b) => a - b), usual = sorted.length ? sorted[Math.floor(sorted.length * 0.4)] : 0;
    const wordGap = Math.max(H * 0.2, usual * 2.2 + 1);
    const words = [[atoms[0]]];
    for (let k = 1; k < atoms.length; k++) {
      if (!atoms[k].touching && atoms[k].left - atoms[k - 1].right > wordGap) words.push([atoms[k]]);
      else words[words.length - 1].push(atoms[k]);
    }
    const text = words.map((ws) => {
      const a = readAtoms(ws, line, at, latin), b = readAtoms(ws, line, at, hangul);
      return a.cost <= b.cost ? a.text : b.text;
    }).join(" ");
    if (text.trim()) out.push(text.trim());
  }
  return out;
}
