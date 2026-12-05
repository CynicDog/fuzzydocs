// SPDX-License-Identifier: Apache-2.0
// A dictionary made in the page: a shape (levels, the term's label, fields with kinds), records put in, reshaped with
// their places and values kept, read as terms, made from a file's terms, filled from rows pasted from a sheet, saved
// and read back.
import assert from "node:assert/strict";
import { test } from "node:test";
import { defaultShape, dictionaryFromJson, dictionaryFromTerms, dictionaryJson, dictionaryTerms, newDictionary, parseGlossary, putRecord, recordsFromPaste, removeRecord, reshape } from "../../../../src/page/domain/glossary/index.js";

test("records are put into the shape and read as the page's terms, by their fields' kinds", () => {
  let d = newDictionary("영업 사전", defaultShape(), 1);
  d = putRecord(d, { path: ["영업", "매출"], name: "매출액", values: { synonyms: "매출, sales; revenue", type: "NUMBER(18,2)", nothing: "x" } }, 2);
  d = putRecord(d, { path: ["인사"], name: "입사일", values: { synonyms: ["hire date"] } }, 3);
  assert.equal(d.records.length, 2);
  assert.deepEqual(d.records[0].path, ["영업", "매출", ""]);
  assert.deepEqual(d.records[0].values.synonyms, ["매출", "sales", "revenue"]);
  assert.equal(d.records[0].values.nothing, undefined, "a value of no field is dropped");
  const terms = dictionaryTerms(d);
  assert.deepEqual(terms[0], { id: 0, path: ["영업", "매출"], name: "매출액", synonyms: ["매출", "sales", "revenue"], formula: "", korean: "", type: "NUMBER(18,2)", about: "", owner: "", sensitive: false, record: 0 });
  /* replaced by id; removed */
  d = putRecord(d, { id: 0, path: ["영업", "매출"], name: "매출 금액", values: {} }, 4);
  assert.equal(d.records.find((r) => r.id === 0).name, "매출 금액");
  assert.equal(removeRecord(d, 1).records.length, 1);
  assert.throws(() => putRecord(d, { path: [], name: " " }), /no-name/);
});

test("reshaped: a level moved keeps each record's place, a new level is empty, a field taken away takes its values", () => {
  let d = newDictionary("x", defaultShape(), 1);
  d = putRecord(d, { path: ["영업", "매출", "실적"], name: "매출액", values: { synonyms: ["sales"], formula: "a+b" } });
  const s = defaultShape();
  /* 소분류 first, 대분류 gone, a new level named 부서 at the end; 계산식 gone; a sensitivity flag added */
  const shape = { levels: [s.levels[2], s.levels[1], { key: "dept", name: "부서" }], termLabel: "항목", fields: [...s.fields.filter((f) => f.key !== "formula"), { key: "pii", name: "개인정보", kind: "sensitive" }] };
  const r = reshape(d, shape, 2);
  assert.deepEqual(r.records[0].path, ["실적", "매출", ""]);
  assert.equal(r.records[0].values.formula, undefined);
  assert.deepEqual(r.records[0].values.synonyms, ["sales"]);
  assert.equal(r.termLabel, "항목");
  assert.equal(putRecord(r, { id: 0, path: r.records[0].path, name: "매출액", values: { pii: "예" } }).records[0].values.pii, true);
});

test("made from a file's terms, filled from a sheet's rows, saved and read back", () => {
  const g = parseGlossary({ 영업: { 매출: { 실적: { 매출액: { 유사어: ["sales"], 데이터타입: "NUMBER" } } } } });
  let d = dictionaryFromTerms("회사 사전", g.terms, 1);
  assert.equal(d.records.length, 1);
  assert.deepEqual(dictionaryTerms(d)[0].synonyms, ["sales"]);
  const r = recordsFromPaste(d, "대분류\t중분류\t용어\t유사어\t비고\n인사\t채용\t입사일\thire date, 입사 일자\t-\n\t\t\t없음\n재무\t\t예산\tbudget\t");
  assert.equal(r.added, 2, "a row with no term skipped");
  assert.deepEqual(r.unknown, ["비고"]);
  d = r.dict;
  assert.deepEqual(d.records.find((x) => x.name === "입사일").values.synonyms, ["hire date", "입사 일자"]);
  const back = dictionaryFromJson(JSON.parse(JSON.stringify(dictionaryJson(d))), 5);
  assert.equal(back.name, "회사 사전");
  assert.deepEqual(back.records.map((x) => x.name), d.records.map((x) => x.name));
  assert.deepEqual(back.levels, d.levels);
  assert.equal(dictionaryFromJson({ 영업: {} }), null);
});
