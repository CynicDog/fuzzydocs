// SPDX-License-Identifier: Apache-2.0
// Text cut into the terms the index counts. Text is normalised (NFKC, so full-width letters and compatibility forms
// read as their plain forms, then lower case) and cut into words by the language-aware word breaker of
// `Intl.Segmenter`. A Korean word is cut back to its stem (./korean.js). A word is left out when it is a stop word,
// shorter than two characters, or only digits and punctuation: no one finds a document by "the", "및" or "2,000".

import { isHangul, koreanStem } from "./korean.js";

/** English and Korean words too common to say anything about a document. */
const STOP = new Set(("a an and are as at be been but by can could did do does for from had has have he her his how i if in into is it its may more most must no not of on or our shall she should so such than that the their them then there these they this those to was we were what when where which while who will with would you your also any each other only over some very just one two all about after before between both during per via through goes went get got new next " +
  "및 등 것 수 이 그 저 때 중 더 각 본 해당 위 의 를 을 는 은 가 에 도 로 와 과 하는 있는 있다 없다 한다 된다 대한 대해 통해 위해 따라 또한 그리고 그러나 하지만 또는 경우 관련 이번 다음 이상 이하 내용 사항").split(" "));

const segmenter = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: "word" }) : null;

/**
 * Text normalised for matching: NFKC, lower case.
 * @param {string} s
 */
export function normalise(s) {
  return String(s).normalize("NFKC").toLowerCase();
}

/** The words of normalised text, by the word breaker, or at non-letters where there is none. */
function wordsOf(text) {
  if (segmenter) {
    const out = [];
    for (const seg of segmenter.segment(text)) if (seg.isWordLike) out.push(seg.segment);
    return out;
  }
  return text.split(/[^\p{L}\p{N}_'-]+/u).filter(Boolean);
}

/**
 * A word as a term, or "" when it is not one: stemmed when Korean, checked against the stop words and the length.
 * @param {string} w a normalised word
 */
export function termOf(w) {
  let t = w.replace(/[\u2018\u2019]/g, "'").replace(/'s$/, "").replace(/^['_-]+|['_-]+$/g, "");
  if (!t) return "";
  if (isHangul(t[t.length - 1])) t = koreanStem(t);
  if (t.length < 2 || STOP.has(t)) return "";
  if (/^[\d.,:/%+-]+$/.test(t)) return "";
  return t;
}

/**
 * The terms of a text, in order, repeated as often as they occur.
 * @param {string} text
 * @returns {string[]}
 */
export function termsOf(text) {
  const out = [];
  for (const w of wordsOf(normalise(text))) {
    const t = termOf(w);
    if (t) out.push(t);
  }
  return out;
}
