// SPDX-License-Identifier: Apache-2.0
// Words OCR misread (dehvery for delivery, 교윽 for 교육, re|ease for release), corrected toward words known to be
// right: the dictionary's terms and synonyms first, then the words of the folder's documents that were not read by OCR.
// - `ocrDistance`: the optimal string alignment distance (Damerau) where the swaps OCR makes cost less than an edit:
//   l, 1, |, I and i alike; O, o and 0; S and 5; B and 8; Z and 2; e and c; a letter pair read as one (rn as m, cl as d,
//   vv as w, li as h); in Hangul, letters by their jamo, the ones drawn alike costing half (ㅡ/ㅜ, ㅗ/ㅜ, ㅏ/ㅓ, ㅇ/ㅁ,
//   ㄱ/ㅋ, ㄷ/ㅌ, ㅂ/ㅍ, ㅈ/ㅊ, ㄴ/ㄹ, ㄴ/ㄷ, ㅐ/ㅔ, ㅐ/ㅒ, ㅒ/ㅖ, …).
// - A Korean word whose particle was misread too (보고서룰) is cut before its last syllable: the stem corrected, and the
//   particle put as the particle nearest it (를).
// - `correctLine`: each word of a line that is not known is matched to the known word nearest it, within as many
//   edits as its length allows (`reach` widens or narrows that). The dictionary is tried first; among the folder's
//   words, a nearer one wins, then a much more frequent one. Two candidates at the same distance, of the same weight,
//   are a tie: no correction is made. Each correction keeps where it is and what was read.

import { jamoOf } from "../search/index.js";
import { normalise, termOf, termsOf } from "../text/index.js";

/* pairs read one for the other, by Latin letter and by jamo (with its place in the syllable) */
const OCR_LATIN = new Set(["l1", "l|", "1|", "lI", "1I", "|I", "li", "iI", "i1", "oO", "o0", "O0", "S5", "s5", "B8", "Z2", "z2", "ec", "nu", "uv", "co"].flatMap((p) => [p, p[1] + p[0]]));
const OCR_JAMO = new Set(["ㅡㅜ", "ㅗㅜ", "ㅏㅓ", "ㅇㅁ", "ㄱㅋ", "ㄷㅌ", "ㅂㅍ", "ㅈㅊ", "ㄴㄹ", "ㅐㅔ", "ㅓㅕ", "ㅗㅛ", "ㅜㅠ", "ㅠㅡ", "ㅣㅏ", "ㄴㄷ", "ㅐㅒ", "ㅒㅖ", "ㅔㅖ", "ㅗㅡ", "ㅁㄸ", "ㅎㅌ"].flatMap((p) => [p, p[1] + p[0]]));
/* letter pairs read as one letter: the pair is put as its letter before the words are compared */
const MERGED = [["rn", "m"], ["cl", "d"], ["vv", "w"], ["li", "h"], ["ii", "u"]];

const isHangulWord = (s) => /[가-힣]/.test(s);
/* the units compared: Hangul by jamo, Latin by letter */
const unitsOf = (s) => (isHangulWord(s) ? jamoOf(s) : [...s]);
const cost = (a, b) => {
  if (a === b) return 0;
  if (a.length === 2 && b.length === 2 && a[0] === b[0] && "ivf".includes(a[0])) return OCR_JAMO.has(a[1] + b[1]) ? 0.5 : 1;
  return OCR_LATIN.has(a + b) ? 0.4 : 1;
};

function osa(a, b, max) {
  const n = a.length, m = b.length;
  if (Math.abs(n - m) > max) return max + 1;
  let prev2 = null, prev = Array.from({ length: m + 1 }, (_v, j) => j);
  for (let i = 1; i <= n; i++) {
    const cur = new Array(m + 1);
    cur[0] = i;
    let low = cur[0];
    for (let j = 1; j <= m; j++) {
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost(a[i - 1], b[j - 1]));
      if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur[j] = v;
      if (v < low) low = v;
    }
    if (low > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[m];
}

/**
 * How far a word read by OCR is from a known word, OCR's usual swaps costing less than an edit.
 * @param {string} read
 * @param {string} known
 * @param {number} [max] stops early above this
 */
export function ocrDistance(read, known, max = Infinity) {
  const a = read.toLowerCase(), b = known.toLowerCase();
  if (a === b) return 0;
  let d = osa(unitsOf(a), unitsOf(b), max);
  if (!isHangulWord(a)) {
    /* a pair read as one letter (rn for m): compared once more with the pair put as its letter, a little dearer */
    let ma = a, mb = b;
    for (const [pair, one] of MERGED) { ma = ma.split(pair).join(one); mb = mb.split(pair).join(one); }
    if (ma !== a || mb !== b) d = Math.min(d, 0.3 + osa([...ma], [...mb], max));
  }
  return d;
}

/** How far a correction may reach, by the word's length: OCR's misreads in a short word are guessed at less. */
export function ocrReach(word, reach = 1) {
  const n = isHangulWord(word) ? [...word].length * 2 : word.length;
  const base = n <= 3 ? 0 : n <= 5 ? 1 : n <= 9 ? 1.5 : 2;
  return base * reach;
}

/**
 * The known words a misread word is matched against: the dictionary's (each once) and the folder's (with how often).
 * @typedef {{ dictionary: Set<string>, folder: Map<string, number> }} Known
 */

/**
 * The known word nearest a word, or "" when none is near enough or two tie.
 * @param {string} word as the index cuts it (lower case, Korean particles off)
 * @param {Known & { candidates?: (w: string) => Iterable<string> }} known
 * @param {number} [reach] 1 as usual; 0.5 cautious; 1.5 bold
 * @returns {{ to: string, distance: number, from: "dictionary" | "folder" } | null}
 */
export function nearestKnown(word, known, reach = 1) {
  const max = ocrReach(word, reach);
  if (!max) return null;
  const pick = (list, weigh) => {
    let best = null, tie = false;
    for (const w of list) {
      if (w === word || Math.abs(w.length - word.length) > Math.ceil(max) + 1) continue;
      const d = ocrDistance(word, w, max);
      if (d > max) continue;
      const weight = weigh(w);
      if (!best || d < best.distance - 1e-9 || (Math.abs(d - best.distance) < 1e-9 && weight > best.weight * 4)) { best = { to: w, distance: d, weight }; tie = false; }
      else if (Math.abs(d - best.distance) < 1e-9 && weight * 4 >= best.weight) tie = true;
    }
    return best && !tie ? best : null;
  };
  const pool = known.candidates ? [...known.candidates(word)] : null;
  const fromDict = pick(pool ? pool.filter((w) => known.dictionary.has(w)) : known.dictionary, () => 1);
  if (fromDict) return { to: fromDict.to, distance: fromDict.distance, from: "dictionary" };
  const fromFolder = pick(pool ? pool.filter((w) => known.folder.has(w)) : known.folder.keys(), (w) => known.folder.get(w) || 1);
  return fromFolder ? { to: fromFolder.to, distance: fromFolder.distance, from: "folder" } : null;
}

/* the particles a Korean word ends in, one syllable each */
const OCR_PARTICLES = ["은", "는", "이", "가", "을", "를", "의", "에", "로", "와", "과", "도", "만"];
/** The particle a misread syllable is, or "" when none is near. */
function nearestParticle(syllable) {
  if (OCR_PARTICLES.includes(syllable)) return syllable;
  let best = "", bestD = 1;
  for (const p of OCR_PARTICLES) { const d = osa(jamoOf(syllable), jamoOf(p), 1); if (d < bestD) { best = p; bestD = d; } }
  return bestD <= 0.5 ? best : "";
}

/**
 * A line of OCR text corrected: each word whose term (as the index cuts it) is not known is put as the known word
 * nearest it, its particle or ending kept (교윽을 → 교육을), its first capital kept.
 * @param {string} text
 * @param {Known & { candidates?: (w: string) => Iterable<string> }} known
 * @param {number} [reach]
 * @returns {{ text: string, fixes: { start: number, end: number, from: string, to: string, by: "dictionary" | "folder" }[] }}
 */
export function correctText(text, known, reach = 1) {
  const fixes = [];
  let out = "", at = 0;
  for (const m of String(text).matchAll(/[\p{L}\p{N}|_'-]+/gu)) {
    const w = m[0];
    out += text.slice(at, m.index);
    at = m.index + w.length;
    /* the word as the index cuts it: one term, or it is left as read (3분기 is 3 and 분기) */
    const cut = termsOf(normalise(w).replace(/\|/g, "l")), t = cut.length === 1 ? cut[0] : "";
    if (!t || /^[\d.,-]+$/.test(t) || termOf(normalise(w).replace(/\|/g, "l")) !== t) { out += w; continue; }
    if (known.dictionary.has(t) || known.folder.has(t)) {
      /* known once a bar is read as the l it is (re|ease): put so */
      if (w.includes("|")) { const to = w.replace(/\|/g, "l"); fixes.push({ start: out.length, end: out.length + to.length, from: w, to, by: known.dictionary.has(t) ? "dictionary" : "folder" }); out += to; }
      else out += w;
      continue;
    }
    let r = nearestKnown(t, known, reach), tail = "";
    /* a Korean word whose particle was misread too: its stem, then its last syllable as the particle nearest it */
    if (!r && isHangulWord(t) && [...t].length >= 3) {
      const cs = [...t], stem = cs.slice(0, -1).join("");
      const s2 = known.dictionary.has(stem) || known.folder.has(stem) ? { to: stem, from: known.dictionary.has(stem) ? "dictionary" : "folder" } : nearestKnown(stem, known, reach);
      const particle = nearestParticle(cs[cs.length - 1]);
      if (s2 && particle) { r = s2; tail = particle; }
    }
    if (!r) { out += w; continue; }
    if (tail) {
      const to = r.to + tail + w.slice([...t].length);
      fixes.push({ start: out.length, end: out.length + to.length, from: w, to, by: r.from });
      out += to;
      continue;
    }
    /* the term is the word's start (its particle after it); the rest of the word kept */
    const lower = normalise(w).replace(/\|/g, "l"), rest = lower.startsWith(t) ? w.slice([...t].length) : "";
    let to = r.to + rest;
    if (/^\p{Lu}/u.test(w) && !/^\p{Lu}+$/u.test(w)) to = to[0].toUpperCase() + to.slice(1);
    fixes.push({ start: out.length, end: out.length + to.length, from: w, to, by: r.from });
    out += to;
  }
  out += text.slice(at);
  return { text: out, fixes };
}
