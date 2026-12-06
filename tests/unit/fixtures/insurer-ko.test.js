// SPDX-License-Identifier: Apache-2.0
// The insurer corpus's Korean edition (fixtures/insurer/ko): one Korean document for each English one, every Korean
// document held to the same facts as Korean writes its figures, its SQL the original's, its registry the English one
// with the business terms in Korean, and the Korean reader of figures reading what the edition's rules say it reads.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { checkDocKo, editionProblems, figuresKo, koreanDocs, sqlOnly } from "../../../tools/fixtures/insurer/check-ko.mjs";
import { koreanRegistry } from "../../../tools/fixtures/insurer/registry-ko.mjs";

const ROOT = path.join(import.meta.dirname, "../../../fixtures/insurer");
const facts = JSON.parse(readFileSync(path.join(ROOT, "world/facts.json"), "utf8"));

test("the Korean reader of figures: 만 and 억 to their precision, tables in their unit, dates and articles left out", () => {
  const read = (t) => figuresKo(t).map((f) => (f.kind ? [f.text, f.kind] : [f.text, Math.round(f.value * 1e6) / 1e6, Math.floor(f.tol)]));
  assert.deepEqual(read("총손해 추정액 4,848만 유로, 원수보험료 2억 9,300만 유로, 615,000유로, 61만 5천 유로"), [["4,848만 유로", 48480000, 5000], ["2억 9,300만 유로", 293000000, 50005], ["615,000유로", 615000, 0], ["61만 5천 유로", 615000, 500]]);
  assert.deepEqual(read("합산비율 101.3%, 전년 대비 3.2%p 상승, 139,000건"), [["101.3%", 1.013, 0], ["3.2%p", "difference"], ["139,000", 139000, 0]]);
  assert.deepEqual(read("2025년 2월 17일(월) 10:00, GDPR 제33조 및 제34조, K-IFRS 1117 문단 53, KM-MOT-2025-000123, 제3차 회의"), []);
  assert.deepEqual(read("(단위: 백만 유로)\n\n| 보종 | 2025 | 손해율 | 계약 건수 |\n|---|---|---|---|\n| 자동차 | 136.0 | 71.2 | 206,500 |"), [["136.0백만 유로", 136000000, 50005], ["71.2%", 0.712, 0], ["206,500", 206500, 0]]);
  assert.deepEqual(read("€42.4m"), [["€42.4m", 42400000, 50005]]);
});

test("the edition: one Korean document for each English document", () => {
  assert.deepEqual(editionProblems(), []);
});

test("every Korean document holds to the facts, and its SQL is the original's", () => {
  const docs = koreanDocs();
  assert.ok(docs.length >= 214, `${docs.length} Korean documents`);
  for (const f of docs) assert.deepEqual(checkDocKo(f, facts), [], path.relative(ROOT, f));
});

test("SQL without its comments: the comments go, the strings stay", () => {
  assert.equal(sqlOnly("-- 목적\nSELECT 'a -- b' AS x /* 주석 */ FROM t; -- 끝"), "SELECT 'a -- b' AS x FROM t;");
});

test("the Korean registry: the English tables and columns, each term and description in Korean, as committed", () => {
  const made = koreanRegistry();
  for (const [name, text] of Object.entries(made)) assert.equal(readFileSync(path.join(ROOT, "ko/world/registry", name), "utf8"), text, name);
  const en = JSON.parse(readFileSync(path.join(ROOT, "world/registry/schema.json"), "utf8")), ko = JSON.parse(made["schema.json"]);
  assert.deepEqual(ko.map((t) => [t.server, t.schema, t.table, t.columns.map((c) => [c.name, c.type, c.length, c.keyseq])]), en.map((t) => [t.server, t.schema, t.table, t.columns.map((c) => [c.name, c.type, c.length, c.keyseq])]));
  for (const t of ko) { assert.match(t.description, /[가-힣]/, t.table); for (const c of t.columns) assert.match(c.remarks, /[가-힣]|^(BIC|IBAN)$/, `${t.table}.${c.name}`); }
  const term = (table, column) => ko.find((t) => t.table === table).columns.find((c) => c.name === column).remarks;
  assert.equal(term("CLAIM", "CLM_NO"), "사고번호");
  assert.equal(term("POLICY_HDR", "POL_NO"), "증권번호");
});
