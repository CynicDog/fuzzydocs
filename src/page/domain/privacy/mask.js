// SPDX-License-Identifier: Apache-2.0
// Masking by what a value is: a value the dictionary's sensitive terms name (a customer's name in a column the
// dictionary calls 고객명) is masked wherever it is shown or exported, not only in its column.
// - `maskValue` keeps a value's first character and its length, every other letter or digit a dot: 김민수 → 김••,
//   010-1234-5678 → 0••-••••-••••. The length is kept so the places marked in a snippet stay where they were.
// - `masker` finds every occurrence of the values in a text (case aside) and masks it. Values shorter than two
//   characters are masked in their own column only: in running text they would mask every such letter.

const MASK_DOT = "•";

/** A value masked: its first character kept, every other letter or digit a dot, its length kept. */
export function maskValue(v) {
  const s = String(v ?? "");
  let first = true, out = "";
  for (const ch of s) {
    if (/[\p{L}\p{N}]/u.test(ch)) { out += first ? ch : MASK_DOT; first = false; }
    else out += ch;
  }
  return out;
}

/**
 * Masks the values wherever they occur in a text: each as its own type and rule say when given (a Map of value to
 * `{ encType, rule }`, masked by `maskOf`), else by `maskValue`.
 * @param {Iterable<string> | Map<string, { encType: string, rule: string }>} values
 * @param {(v: string, encType: string, rule: string) => string} [maskOf]
 * @returns {{ size: number, text: (s: string) => string, has: (v: string) => boolean }}
 */
export function masker(values, maskOf) {
  const set = new Set(), how = new Map();
  for (const item of values) {
    const [v, info] = Array.isArray(item) ? item : [item, null];
    const t = String(v ?? "").trim().toLowerCase();
    if (!t) continue;
    set.add(t);
    if (info && maskOf) how.set(t, info);
  }
  const long = [...set].filter((v) => [...v].length >= 2).sort((a, b) => b.length - a.length);
  const re = long.length ? new RegExp(long.map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "giu") : null;
  return {
    size: set.size,
    text: (s) => (re && s ? String(s).replace(re, (m) => { const info = how.get(m.toLowerCase()); return info ? maskOf(m, info.encType, info.rule) : maskValue(m); }) : String(s ?? "")),
    has: (v) => set.has(String(v ?? "").trim().toLowerCase()),
  };
}
