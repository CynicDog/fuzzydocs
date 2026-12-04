// SPDX-License-Identifier: Apache-2.0
// Korean writes a noun and its particle as one word: 예산을, 예산은, 예산의 are all 예산. A word is cut back to its stem
// by taking off the longest particle or ending in the list below. This is a list, not a morphological analyser: it
// cuts a one-syllable particle only when two syllables or more remain (국가 stays 국가; 국가가 becomes 국가), and
// it leaves verbs' endings it does not know.

/** Particles and endings, longest first so 에서는 is cut before 는. */
const ENDINGS = [
  "에서부터", "으로부터", "이라고는",
  "에게서", "으로서", "으로써", "이라고", "이라는", "입니다", "습니다", "에서는", "에서도", "에게는", "으로는", "부터는", "까지는", "하였다", "하겠다", "되었다",
  "에서", "에게", "께서", "으로", "로서", "로써", "부터", "까지", "보다", "처럼", "마다", "이나", "이며", "이고", "이다", "라고", "라는", "에는", "에도", "와는", "과는",
  "한다", "하는", "하여", "하며", "하면", "하고", "했다", "된다", "되는", "되어", "들은", "들이", "들을", "들의",
  "은", "는", "이", "가", "을", "를", "의", "에", "로", "와", "과", "도", "만", "께", "들",
];

/** Whether a character is a Hangul syllable (가 to 힣). */
export function isHangul(ch) {
  const c = ch.charCodeAt(0);
  return c >= 0xac00 && c <= 0xd7a3;
}

/**
 * A Korean word's stem: the word with its particle or ending taken off, when what remains is long enough.
 * @param {string} word
 */
export function koreanStem(word) {
  for (const e of ENDINGS) {
    if (word.length > e.length && word.endsWith(e)) {
      const stem = word.slice(0, -e.length);
      if (stem.length >= 2 || (e.length >= 2 && stem.length >= 1 && stem.length + e.length >= 3)) return stem;
    }
  }
  return word;
}

/**
 * A Korean word's two-syllable pieces: 고객정보 gives 고객, 객정, 정보. The search reads these too, so a word
 * written as one (고객정보) finds the same words written apart (고객 정보).
 * @param {string} word
 */
export function hangulBigrams(word) {
  const out = [];
  for (let i = 0; i + 1 < word.length; i++) if (isHangul(word[i]) && isHangul(word[i + 1])) out.push(word.slice(i, i + 2));
  return out;
}
