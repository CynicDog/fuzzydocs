// SPDX-License-Identifier: Apache-2.0
// Korean as it is typed. A Hangul syllable is two or three letters (jamo): an initial consonant, a vowel, and maybe a
// final consonant. A one-letter slip (매출 → 메출) changes a whole character, so a search that compares characters
// cannot forgive it. Here words are compared by their letters:
// - `jamoOf`: a word's letters, each marked by its place in the syllable (an initial ㄱ is not a final ㄱ).
// - `jamoDistance`: the optimal string alignment distance over the letters, where the letters people mix up cost
//   half an edit: ㅐ/ㅔ, ㅒ/ㅖ, ㅙ/ㅚ/ㅞ, ㅓ/ㅕ, ㅗ/ㅛ, ㅜ/ㅠ (sounds alike, or a stroke missed), and a doubled consonant
//   against its single one (ㄲ/ㄱ, ㄸ/ㄷ, ㅃ/ㅂ, ㅆ/ㅅ, ㅉ/ㅈ).
// - `koreanEdits`: how far a word of so many syllables may be: none for one, one letter for two or three, two beyond.
// - `chosungOf`: a word's initial consonants (초성), for queries of them only (ㅁㅊ finds 매출).
// - `toHangul` and `toQwerty`: a query typed with the keyboard in the other layout, read through the 2-beolsik
//   layout (aocnf → 매출, ㅠㅕㅇㅎㄷㅅ → budget); `unshiftedKey` matches it with Shift aside (dptks → 예산).

const HANGUL0 = 0xac00, HANGUL1 = 0xd7a3;
const INITIALS = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const VOWELS = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ";
const FINALS = ["", "ㄱ", "ㄲ", "ㄳ", "ㄴ", "ㄵ", "ㄶ", "ㄷ", "ㄹ", "ㄺ", "ㄻ", "ㄼ", "ㄽ", "ㄾ", "ㄿ", "ㅀ", "ㅁ", "ㅂ", "ㅄ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];
/* pairs that cost half an edit, by letter (the place in the syllable must match too) */
const KO_CONFUSED = new Set(["ㅐㅔ", "ㅒㅖ", "ㅙㅚ", "ㅚㅞ", "ㅙㅞ", "ㅓㅕ", "ㅗㅛ", "ㅜㅠ", "ㄱㄲ", "ㄷㄸ", "ㅂㅃ", "ㅅㅆ", "ㅈㅉ"].flatMap((p) => [p, p[1] + p[0]]));

/** Whether a string holds a Hangul syllable. */
export const hasHangul = (s) => /[가-힣]/.test(s);
/** How many Hangul syllables a string holds. */
export const syllablesOf = (s) => { let n = 0; for (const ch of s) { const c = ch.codePointAt(0); if (c >= HANGUL0 && c <= HANGUL1) n++; } return n; };

/**
 * A word's letters, each marked by its place: "i" initial, "v" vowel, "f" final; any other character as itself.
 * @param {string} s
 * @returns {string[]}
 */
export function jamoOf(s) {
  const out = [];
  for (const ch of s) {
    const c = ch.codePointAt(0);
    if (c < HANGUL0 || c > HANGUL1) { out.push(ch); continue; }
    const k = c - HANGUL0, f = k % 28, v = Math.floor(k / 28) % 21, i = Math.floor(k / 588);
    out.push("i" + INITIALS[i], "v" + VOWELS[v]);
    if (f) out.push("f" + FINALS[f]);
  }
  return out;
}

const subCost = (a, b) => (a === b ? 0 : a[0] === b[0] && KO_CONFUSED.has(a.slice(1) + b.slice(1)) ? 0.5 : 1);

/**
 * The distance of two words' letters (`jamoOf`): optimal string alignment, the letters mixed up costing half. Stops
 * early, returning more than `max`, once it cannot come under it.
 * @param {string[]} a
 * @param {string[]} b
 */
export function jamoDistance(a, b, max = Infinity) {
  const n = a.length, m = b.length;
  if (Math.abs(n - m) > max) return max + 1;
  let prev2 = null, prev = new Float64Array(m + 1), cur = new Float64Array(m + 1);
  for (let j = 0; j <= m; j++) prev[j] = j;
  for (let i = 1; i <= n; i++) {
    cur[0] = i;
    let low = cur[0];
    for (let j = 1; j <= m; j++) {
      let d = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + subCost(a[i - 1], b[j - 1]));
      if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, prev2[j - 2] + 1);
      cur[j] = d;
      if (d < low) low = d;
    }
    if (low > max) return max + 1;
    [prev2, prev, cur] = [prev, cur, prev2 || new Float64Array(m + 1)];
  }
  return prev[m];
}

/** How many letters a Korean word of `syllables` may be off by: none for one syllable, one for two or three, two beyond. */
export const koreanEdits = (syllables) => (syllables < 2 ? 0 : syllables < 4 ? 1 : 2);

/** A word's initial consonants (초성); other characters as themselves. */
export function chosungOf(s) {
  let out = "";
  for (const ch of s) {
    const c = ch.codePointAt(0);
    out += c >= HANGUL0 && c <= HANGUL1 ? INITIALS[Math.floor((c - HANGUL0) / 588)] : ch;
  }
  return out;
}
/* conjoining jamo (what Unicode normalisation makes of a lone ㅁ) back to the letters as typed */
const CONJ_FINALS = "ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ";
/** Lone letters as typed (compatibility jamo), whatever normalisation made of them. */
export function compatJamo(s) {
  let out = "";
  for (const ch of s) {
    const c = ch.codePointAt(0);
    out += c >= 0x1100 && c <= 0x1112 ? INITIALS[c - 0x1100] : c >= 0x1161 && c <= 0x1175 ? VOWELS[c - 0x1161] : c >= 0x11a8 && c <= 0x11c2 ? CONJ_FINALS[c - 0x11a8] : ch;
  }
  return out;
}
/** Whether a query word is initial consonants only, two or more. */
export const isChosung = (q) => /^[ㄱ-ㅎ]{2,}$/.test(q);

/* the 2-beolsik layout: a key to its letter, and back */
const KEYS = { q: "ㅂ", w: "ㅈ", e: "ㄷ", r: "ㄱ", t: "ㅅ", y: "ㅛ", u: "ㅕ", i: "ㅑ", o: "ㅐ", p: "ㅔ", a: "ㅁ", s: "ㄴ", d: "ㅇ", f: "ㄹ", g: "ㅎ", h: "ㅗ", j: "ㅓ", k: "ㅏ", l: "ㅣ", z: "ㅋ", x: "ㅌ", c: "ㅊ", v: "ㅍ", b: "ㅠ", n: "ㅜ", m: "ㅡ", Q: "ㅃ", W: "ㅉ", E: "ㄸ", R: "ㄲ", T: "ㅆ", O: "ㅒ", P: "ㅖ" };
const KEY_OF = Object.fromEntries(Object.entries(KEYS).filter(([k]) => k === k.toLowerCase() || "QWERTOP".includes(k)).map(([k, v]) => [v, k]));
const VOWEL_JOIN = { "ㅗㅏ": "ㅘ", "ㅗㅐ": "ㅙ", "ㅗㅣ": "ㅚ", "ㅜㅓ": "ㅝ", "ㅜㅔ": "ㅞ", "ㅜㅣ": "ㅟ", "ㅡㅣ": "ㅢ" };
const FINAL_JOIN = { "ㄱㅅ": "ㄳ", "ㄴㅈ": "ㄵ", "ㄴㅎ": "ㄶ", "ㄹㄱ": "ㄺ", "ㄹㅁ": "ㄻ", "ㄹㅂ": "ㄼ", "ㄹㅅ": "ㄽ", "ㄹㅌ": "ㄾ", "ㄹㅍ": "ㄿ", "ㄹㅎ": "ㅀ", "ㅂㅅ": "ㅄ" };
const VOWEL_SPLIT = Object.fromEntries(Object.entries(VOWEL_JOIN).map(([k, v]) => [v, k]));
const FINAL_SPLIT = Object.fromEntries(Object.entries(FINAL_JOIN).map(([k, v]) => [v, k]));
const isVowel = (j) => VOWELS.includes(j);

/** Letters joined into syllables, as a Korean keyboard does while typing (2-beolsik). */
export function composeJamo(letters) {
  let out = "", L = "", V = "", T = "";
  const flush = () => {
    if (L && V) out += String.fromCharCode(HANGUL0 + INITIALS.indexOf(L) * 588 + VOWELS.indexOf(V) * 28 + FINALS.indexOf(T));
    else out += L + V + T;
    L = V = T = "";
  };
  for (const j of letters) {
    if (isVowel(j)) {
      if (L && !V) V = j;
      else if (L && V && !T && VOWEL_JOIN[V + j]) V = VOWEL_JOIN[V + j];
      else if (L && V && T) {
        /* the final moves to start the next syllable; of a double final, its second letter */
        const split = FINAL_SPLIT[T];
        const nextL = split ? split[1] : T;
        T = split ? split[0] : "";
        flush();
        L = nextL;
        V = j;
      } else { flush(); out += j; }
    } else if (INITIALS.includes(j) || FINALS.includes(j)) {
      if (L && V && !T && FINALS.includes(j)) T = j;
      else if (L && V && T && FINAL_JOIN[T + j]) T = FINAL_JOIN[T + j];
      else { flush(); if (INITIALS.includes(j)) L = j; else out += j; }
    } else { flush(); out += j; }
  }
  flush();
  return out;
}

/* the letters typed with Shift on a Korean keyboard, and the key's letter without it */
const UNSHIFT = { "ㅃ": "ㅂ", "ㅉ": "ㅈ", "ㄸ": "ㄷ", "ㄲ": "ㄱ", "ㅆ": "ㅅ", "ㅒ": "ㅐ", "ㅖ": "ㅔ" };
/**
 * A word's letters (`jamoOf`) with Shift taken off, as one string: a word typed in English mode reaches the search in
 * lower case, so ㅖ (Shift+P) comes as ㅔ, and 예산 typed so is dptks, read as 에산. Two words with the same key are
 * the same keys pressed, Shift aside.
 * @param {string[]} jamo
 */
export const unshiftedKey = (jamo) => jamo.map((j) => j[0] + (UNSHIFT[j.slice(1)] || j.slice(1))).join("");

/** A word typed with the keyboard in English mode, read as the Korean it would have been; "" when it is not one. */
export function toHangul(s) {
  if (!/^[a-zA-Z]{2,}$/.test(s)) return "";
  const letters = [...s].map((ch) => KEYS[ch] || KEYS[ch.toLowerCase()]);
  const out = composeJamo(letters);
  return syllablesOf(out) && !/[ㄱ-ㅣ]/.test(out) ? out : "";
}

/** A word typed with the keyboard in Korean mode, read as the keys pressed (English); "" when it is not one. */
export function toQwerty(s) {
  if (!/^[가-힣ㄱ-ㅣ]{1,}$/.test(s)) return "";
  let out = "";
  for (const ch of s) {
    const c = ch.codePointAt(0);
    const parts = c >= HANGUL0 && c <= HANGUL1 ? (() => { const k = c - HANGUL0, f = FINALS[k % 28], v = VOWELS[Math.floor(k / 28) % 21], i = INITIALS[Math.floor(k / 588)]; return [i, ...(VOWEL_SPLIT[v] || v), ...(FINAL_SPLIT[f] || f)]; })() : [...(VOWEL_SPLIT[ch] || FINAL_SPLIT[ch] || ch)];
    for (const p of parts) { if (!p) continue; const key = KEY_OF[p]; if (!key) return ""; out += key; }
  }
  return out.toLowerCase();
}

/**
 * A Korean compound cut at the words a vocabulary has: 매출보고서 → 매출 + 보고서. Of the ways to cut it into known
 * words of two syllables or more, the one with fewest pieces (then the longest first piece); null when there is none
 * with two pieces or more.
 * @param {string} word
 * @param {(piece: string) => boolean} has
 * @returns {string[] | null}
 */
export function splitCompound(word, has) {
  const s = [...word], n = s.length;
  if (n < 4 || n > 16 || !s.every((c) => c >= "가" && c <= "힣")) return null;
  /* best[i]: the fewest pieces covering the first i syllables, and where the last piece starts */
  const best = Array.from({ length: n + 1 }, () => ({ pieces: Infinity, from: -1 }));
  best[0].pieces = 0;
  for (let i = 0; i < n; i++) {
    if (best[i].pieces === Infinity) continue;
    for (let j = i + 2; j <= n; j++) {
      if (i === 0 && j === n) continue;
      if (!has(s.slice(i, j).join(""))) continue;
      const p = best[i].pieces + 1;
      if (p < best[j].pieces || (p === best[j].pieces && i < best[j].from)) best[j] = { pieces: p, from: i };
    }
  }
  if (best[n].pieces === Infinity) return null;
  const out = [];
  for (let j = n; j > 0; j = best[j].from) out.unshift(s.slice(best[j].from, j).join(""));
  return out.length >= 2 ? out : null;
}
