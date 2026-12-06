// SPDX-License-Identifier: Apache-2.0
// A name as it is written in a text: its words in order, apart, joined, or with "_", "-", "." or "/" between (Order
// Date, order_date, ORDER-DATE, orderdate), a whole word at both ends:
// - in Latin letters, only a plural or a possessive after it (dates, order's), never more letters: "ar" is not in
//   "are", "order" is not in "border" or "ordered";
// - a name of three letters or fewer is the word itself; one that is also a common English word (so, as, it) counts
//   only written in capitals, as the acronym it is in the dictionary (SO, AS);
// - in Hangul, only a particle or an ending after it (출재는, 출재를, 출재이다), never more syllables: 출재 is not in
//   출재율.
// A word followed by "by" is a query's keyword (ORDER BY, GROUP BY, PARTITION BY), not the name.

const literal = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/* what may follow a Korean name in a sentence: particles and the copula's endings, longest first */
const KO_AFTER = ["으로서", "으로써", "에서는", "에게서", "이었다", "이므로", "입니다", "이라는", "에서", "에게", "에는", "에도", "으로", "로서", "로써", "까지", "부터", "이다", "였다", "이며", "이고", "이나", "이란", "과의", "와의", "보다", "처럼", "마다", "은", "는", "이", "가", "을", "를", "의", "에", "로", "와", "과", "도", "만", "나", "란", "라", "랑"];
/* short English words a dictionary also uses as acronyms: as words they are counted only in capitals */
const COMMON = new Set("a an and are as at be but by do for go he her him his if in is it me my no not of on or our she so the to up us we you all any can did get had has its may new now one out see two use was way who why yes".split(" "));

/**
 * @param {string} name
 * @returns {RegExp | null} global; null for a name of no letters or digits
 */
export function phrasePattern(name) {
  const raw = String(name || "").match(/[\p{L}\p{N}]+/gu);
  if (!raw) return null;
  const words = raw.map((w) => w.toLowerCase()), last = words[words.length - 1];
  const hangul = /[가-힣]$/.test(last), short = words.length === 1 && !hangul && last.length <= 3;
  const after = hangul ? `(?:${KO_AFTER.join("|")})?(?![가-힣])` : short ? "(?![\\p{L}\\p{N}])" : "(?:'s|es|s)?(?![\\p{L}\\p{N}])";
  const notBy = "(?!\\s+by(?![\\p{L}\\p{N}]))";
  /* an acronym that is also a word: its capitals, as written */
  if (short && COMMON.has(last)) return new RegExp(`(?<![\\p{L}\\p{N}])${literal(last.toUpperCase())}${after}${notBy}`, "gu");
  return new RegExp(`(?<![\\p{L}\\p{N}])${words.map(literal).join("[\\s_\\-./]*")}${after}${notBy}`, "giu");
}

/**
 * How often a name is written in a text, as `phrasePattern` reads it.
 * @param {string} text
 * @param {RegExp | null} pattern
 * @param {number} [most] stop counting here
 */
export function phraseCount(text, pattern, most = 100000) {
  if (!pattern || !text) return 0;
  pattern.lastIndex = 0;
  let n = 0;
  while (n < most && pattern.exec(text)) n++;
  return n;
}
