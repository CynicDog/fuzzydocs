// SPDX-License-Identifier: Apache-2.0
// The dictionary is read from each shape it is kept in, alike; names compare as data writes them; types map to kinds.

import assert from "node:assert/strict";
import { test } from "node:test";
import { editDistance, editsAllowed, normalName, parseGlossary, spelled, termNames, typeKind } from "../../../../src/page/domain/glossary/index.js";

const want = { path: ["영업", "매출", "실적"], name: "매출액", synonyms: ["매출", "Revenue"], formula: "단가 × 수량", korean: "매출 금액", type: "NUMBER(18,2)", about: "" };
const pick = (t) => ({ path: t.path, name: t.name, synonyms: t.synonyms, formula: t.formula, korean: t.korean, type: t.type, about: t.about });

test("nested objects keyed by name", () => {
  const g = parseGlossary({ 영업: { 매출: { 실적: { 매출액: { 유사어: ["매출", "Revenue"], 계산식: "단가 × 수량", 한글명: "매출 금액", 데이터타입: "NUMBER(18,2)" } } } } });
  assert.deepEqual(g.terms.map(pick), [want]);
});

test("levels as arrays, each naming itself", () => {
  const g = parseGlossary([{ 대분류: "영업", 중분류: [{ 중분류: "매출", 소분류: [{ 소분류: "실적", 용어: [{ 용어: "매출액", 유사어: "매출, Revenue", 계산식: "단가 × 수량", 한글명: "매출 금액", 데이터타입: "NUMBER(18,2)" }] }] }] }]);
  assert.deepEqual(g.terms.map(pick), [want]);
});

test("a flat list, as a sheet exports it, and English keys", () => {
  const flat = parseGlossary([{ 대분류: "영업", 중분류: "매출", 소분류: "실적", 용어: "매출액", 유사어: "매출; Revenue", 계산식: "단가 × 수량", 한글명: "매출 금액", 데이터타입: "NUMBER(18,2)" }]);
  assert.deepEqual(flat.terms.map(pick), [want]);
  const en = parseGlossary({ terms: [{ major: "영업", middle: "매출", minor: "실적", name: "매출액", synonyms: ["매출", "Revenue"], formula: "단가 × 수량", koreanName: "매출 금액", dataType: "NUMBER(18,2)" }] });
  assert.deepEqual(en.terms.map(pick), [want]);
});

test("a file with no term is refused by name", () => {
  assert.throws(() => parseGlossary({ a: { b: 1 } }), /no-terms/);
  assert.throws(() => parseGlossary("{ not json"));
});

test("names compare as data writes them; a term's names each once; types map to kinds", () => {
  assert.equal(normalName("매출 액"), normalName("매출_액"));
  assert.equal(normalName("Unit-Price (KRW)"), "unitpricekrw");
  assert.deepEqual(termNames({ name: "매출액", korean: "매출 액", synonyms: ["매출", "매출액"] }), ["매출액", "매출"]);
  assert.deepEqual(["NUMBER(18,2)", "DECIMAL", "금액", "DATE", "일자", "VARCHAR2(50)", "문자", "Y/N", "BOOLEAN", "blob"].map(typeKind), ["number", "number", "number", "date", "date", "text", "text", "bool", "bool", ""]);
});

test("edits between names: Levenshtein with a swap as one edit; Hangul by its letters; how many a length allows", () => {
  assert.equal(editDistance("kitten", "sitting"), 3);
  assert.equal(editDistance("budget", "bugdet"), 1, "a swap is one edit");
  assert.equal(editDistance("budget", "xxxxxxxxxx", 2), 3, "past the limit, found early");
  assert.equal(editDistance(spelled("매출액"), spelled("매츨액")), 1, "ㅜ for ㅡ: one letter");
  assert.equal(editDistance("매출액", "매츨액"), 1);
  assert.equal(editDistance(spelled("고객번호"), spelled("고객 번호")), 0, "spaces aside");
  assert.deepEqual([3, 4, 6, 7, 11, 12].map(editsAllowed), [0, 1, 1, 2, 2, 3]);
});
