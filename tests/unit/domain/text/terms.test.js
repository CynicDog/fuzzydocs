// SPDX-License-Identifier: Apache-2.0
// Terms: Korean stems, two-syllable pieces, stop words, numbers, normalising.

import assert from "node:assert/strict";
import { test } from "node:test";
import { hangulBigrams, koreanStem, termsOf } from "../../../../src/page/domain/text/index.js";

test("a Korean word loses its particle or ending, only while two syllables or more remain", () => {
  assert.deepEqual(["예산을", "예산은", "예산의", "매출에서는", "고객정보는", "정리한다", "인사부의"].map(koreanStem), ["예산", "예산", "예산", "매출", "고객정보", "정리", "인사부"]);
  assert.deepEqual(["국가", "회사", "시도", "고객"].map(koreanStem), ["국가", "회사", "시도", "고객"], "a noun that ends in a particle's syllable keeps it");
  assert.equal(koreanStem("국가가"), "국가");
});

test("a Korean word's two-syllable pieces", () => {
  assert.deepEqual(hangulBigrams("고객정보"), ["고객", "객정", "정보"]);
  assert.deepEqual(hangulBigrams("팀"), []);
  assert.deepEqual(hangulBigrams("a고객"), ["고객"]);
});

test("terms: normalised, stemmed, no stop words, no numbers, no possessive", () => {
  assert.deepEqual(termsOf("본 문서는 2026년 부서별 예산과 3분기 매출을 정리한다."), ["문서", "부서별", "예산", "분기", "매출", "정리"]);
  assert.deepEqual(termsOf("The customer’s FULL-WIDTH ＡＢＣ and 1,200 items"), ["customer", "full", "width", "abc", "items"]);
});
