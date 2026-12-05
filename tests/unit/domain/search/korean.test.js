// SPDX-License-Identifier: Apache-2.0
// Korean as it is typed: typos counted by letters (jamo), the vowels mixed up at half; initial consonants; a word typed
// in the other keyboard layout; and the search finding with each, not finding what is not near.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Corpus } from "../../../../src/page/application/indexing/index.js";
import { chosungOf, compatJamo, isChosung, jamoDistance, jamoOf, koreanEdits, splitCompound, toHangul, toQwerty, unshiftedKey } from "../../../../src/page/domain/search/index.js";
import { termsOf } from "../../../../src/page/domain/text/index.js";

const d = (a, b) => jamoDistance(jamoOf(a), jamoOf(b));

test("a typo counted by letters: the vowels people mix up cost half; a word far off is far", () => {
  assert.deepEqual(jamoOf("맑음"), ["iㅁ", "vㅏ", "fㄺ", "iㅇ", "vㅡ", "fㅁ"]);
  assert.equal(d("메출", "매출"), 0.5, "ㅐ/ㅔ");
  assert.equal(d("매츨", "매출"), 1);
  assert.equal(d("고개", "고객"), 1, "a final dropped");
  assert.equal(d("싸업", "사업"), 0.5, "ㅆ/ㅅ");
  assert.equal(d("매입", "매출"), 3);
  assert.equal(jamoDistance(jamoOf("매입"), jamoOf("매출"), 1), 2, "stops early past the limit");
  assert.deepEqual([1, 2, 3, 4, 6].map(koreanEdits), [0, 1, 1, 2, 2]);
});

test("initial consonants; the other keyboard layout, both ways", () => {
  assert.equal(chosungOf("매출 보고서"), "ㅁㅊ ㅂㄱㅅ");
  assert.ok(isChosung("ㅁㅊ") && !isChosung("ㅁ") && !isChosung("매출"));
  assert.equal(compatJamo("ᄆᄎ"), "ㅁㅊ", "what normalisation made of a lone ㅁㅊ");
  assert.equal(toHangul("aocnf"), "매출");
  assert.equal(toHangul("dkssudgktpdy"), "안녕하세요");
  assert.equal(toHangul("rhror"), "고객");
  assert.equal(toHangul("qkfwn"), "발주");
  assert.equal(toHangul("hello"), "", "not Korean");
  assert.equal(toQwerty("ㅠㅕㅇㅎㄷㅅ"), "budget");
  assert.equal(toQwerty("매출"), "aocnf");
});

test("the search finds Korean typed with a slip, by its initials, or in the wrong layout; and not what is far", async () => {
  const c = new Corpus();
  const docs = [["매출 보고서.md", "3분기 매출이 목표를 넘었다. 매출액 집계."], ["매입 정리.md", "매입 단가를 협상한다."], ["채용.md", "면접 일정. 채용 계획."], ["budget.md", "budget variance review"], ["고객.md", "고객 불만 처리"]];
  for (const [name, text] of docs) c.add({ path: name, name, meta: {}, text }, termsOf(text + " " + name));
  await c.build({});
  const found = (q) => c.search(q, 10).map((r) => c.docs[r.doc].name);
  assert.deepEqual(found("메출"), ["매출 보고서.md"], "ㅐ/ㅔ");
  assert.deepEqual(found("매츨"), ["매출 보고서.md"]);
  assert.deepEqual(found("메출액"), ["매출 보고서.md"]);
  assert.deepEqual(found("채융"), ["채용.md"]);
  assert.deepEqual(found("ㅁㅊ"), ["매출 보고서.md"]);
  assert.deepEqual(found("aocnf"), ["매출 보고서.md"]);
  assert.deepEqual(found("ㅠㅕㅇㅎㄷㅅ"), ["budget.md"]);
  /* the exact word first; a one-syllable word is not stretched */
  assert.equal(found("매출")[0], "매출 보고서.md");
  assert.deepEqual(found("매"), ["매출 보고서.md", "매입 정리.md"].filter((n) => found("매").includes(n)));
  assert.ok(!found("메출").includes("매입 정리.md"), "매입 is three letters from 매출");
});

test("a compound cut at the vocabulary's words: fewest pieces, each two syllables or more; none when it cannot be", () => {
  const has = (w) => ["매출", "보고서", "보고", "고객", "정보", "관리", "시스템"].includes(w);
  assert.deepEqual(splitCompound("매출보고서", has), ["매출", "보고서"]);
  assert.deepEqual(splitCompound("고객정보관리", has), ["고객", "정보", "관리"]);
  assert.equal(splitCompound("매출", has), null, "too short");
  assert.equal(splitCompound("매출분석서", has), null, "a piece the vocabulary lacks");
  assert.equal(splitCompound("sales report", has), null, "Hangul only");
});

test("typed in English mode, Shift is lost to lower case: the same keys, Shift aside", () => {
  assert.equal(toHangul("dptks"), "에산");
  assert.equal(unshiftedKey(jamoOf("에산")), unshiftedKey(jamoOf("예산")));
  assert.equal(unshiftedKey(jamoOf(toHangul("Rkqt"))), unshiftedKey(jamoOf(toHangul("rkqt"))), "까 and 가 by the same keys");
  assert.notEqual(unshiftedKey(jamoOf("매출")), unshiftedKey(jamoOf("메출")));
});
