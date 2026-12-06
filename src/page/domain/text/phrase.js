// SPDX-License-Identifier: Apache-2.0
// A name as it is written in a text: its words in order, apart, joined, or with "_", "-", "." or "/" between (Order
// Date, order_date, ORDER-DATE, orderdate), at the start of a word, with any ending after (dates, 일자는). A word
// followed by "by" is a query's keyword (ORDER BY, GROUP BY, PARTITION BY), not the name.

const literal = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * @param {string} name
 * @returns {RegExp | null} global, case-insensitive; null for a name of no letters or digits
 */
export function phrasePattern(name) {
  const words = String(name || "").toLowerCase().match(/[\p{L}\p{N}]+/gu);
  if (!words) return null;
  return new RegExp(`(?<![\\p{L}\\p{N}])${words.map(literal).join("[\\s_\\-./]*")}(?![\\p{L}\\p{N}]*\\s+by(?![\\p{L}\\p{N}]))`, "giu");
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
