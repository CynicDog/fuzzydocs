// SPDX-License-Identifier: Apache-2.0
// Korean as it is typed: typos counted by letters (jamo), the vowels mixed up at half; initial consonants; a word typed
// in the other keyboard layout; and the search finding with each, not finding what is not near.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Corpus } from "../../../../src/page/application/indexing/index.js";
import { chosungOf, compatJamo, isChosung, jamoDistance, jamoOf, koreanEdits, toHangul, toQwerty } from "../../../../src/page/domain/search/index.js";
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
