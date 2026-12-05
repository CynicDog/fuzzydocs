// SPDX-License-Identifier: Apache-2.0
// Relationships proposed from the dictionary (#49): two columns named by one term join two tables when one is a key
// and the other's values are found in it; the evidence is the share found. Only accepted ones go into Ossie.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ossieModel, proposeRelationships } from "../../../../src/page/application/glossary/index.js";

const term = (name, synonyms = []) => ({ id: name, name, korean: name, synonyms, path: ["고객"], formula: "", type: "", about: "" });
const terms = [term("고객번호", ["cust_id", "Customer ID"]), term("지역", ["region"])];
const table = (columns, rows) => ({ title: "", sheet: "", range: "", columns: columns.map((name) => ({ name, type: "text" })), rows });
const docs = [
  { path: "고객/customers.csv", name: "customers.csv", tables: [table(["고객번호", "이름", "지역"], [["C1", "김", "서울"], ["C2", "이", "부산"], ["C3", "박", "서울"]])] },
  { path: "주문/orders.xlsx", name: "orders.xlsx", tables: [table(["order_id", "cust_id", "region"], [["1", "c1", "서울"], ["2", "C2", "서울"], ["3", "C1 ", "부산"], ["4", "C9", "대구"]])] },
  /* names the term, shares no value: not proposed */
  { path: "old/legacy.csv", name: "legacy.csv", tables: [table(["Customer ID"], [["X1"], ["X2"]])] },
];

test("proposed where one column is a key and the other's values are found in it, from the pointing side to the key", () => {
  const list = proposeRelationships(docs, terms);
  assert.equal(list.length, 1, JSON.stringify(list.map((c) => c.key)));
  const [r] = list;
  assert.equal(r.term, "고객번호");
  assert.deepEqual([r.from.path, r.from.header, r.to.path, r.to.header], ["주문/orders.xlsx", "cust_id", "고객/customers.csv", "고객번호"]);
  /* c1, C2 and "C1 " are found (case and spaces aside); C9 is not: 2 of 3 distinct values */
  assert.equal(r.shared, 2);
  assert.equal(r.from.distinct, 3);
  assert.ok(Math.abs(r.coverage - 2 / 3) < 1e-9);
  /* 지역 names both region columns, but neither holds each value once: no key, no relationship */
  assert.ok(!list.some((c) => c.term === "지역"));
});

test("only accepted relationships are written to Ossie, between the datasets' own names, with their evidence", () => {
  assert.equal(ossieModel(docs, terms, "f").semantic_model[0].relationships, undefined);
  const [r] = proposeRelationships(docs, terms);
  const m = ossieModel(docs, terms, "f", [r]).semantic_model[0];
  assert.equal(m.relationships.length, 1);
  const rel = m.relationships[0];
  assert.deepEqual([rel.from, rel.to, rel.from_columns, rel.to_columns], ["orders", "customers", ["custid"], ["고객번호"]]);
  assert.match(rel.ai_context.instructions, /2 of 3 distinct values/);
});

test("by term: a key that many rows point to, a table saved twice set aside as a copy, a 1:1 pair the key implies set aside; decisions honoured, copies never proposed", async () => {
  const { isCopy, relationGroups, relationState } = await import("../../../../src/page/application/glossary/index.js");
  const dept = [term("부서")];
  const codes = [["영업"], ["개발"], ["인사"]];
  const d = [
    /* the key: each department once */
    { path: "부서.csv", name: "부서.csv", tables: [table(["부서", "장"], codes.map(([x], i) => [x, "p" + i]))] },
    /* many rows pointing to it */
    { path: "직원.csv", name: "직원.csv", tables: [table(["이름", "부서"], [["a", "영업"], ["b", "영업"], ["c", "개발"]])] },
    /* two lists of the departments, each a key of its own, the same columns and rows: one saved twice */
    { path: "예산.docx", name: "예산.docx", tables: [table(["부서", "예산"], codes.map(([x]) => [x, "1"]))] },
    { path: "예산 (최종).docx", name: "예산 (최종).docx", tables: [table(["부서", "예산"], codes.map(([x]) => [x, "2"]))] },
  ];
  const list = proposeRelationships(d, dept);
  const [g] = relationGroups(list);
  assert.equal(g.term, "부서");
  assert.deepEqual(g.keys, ["0#0"], "the table many rows point to");
  assert.equal(g.copies.length, 1);
  assert.ok(isCopy(g.copies[0]) && /예산/.test(g.copies[0].from.path) && /예산/.test(g.copies[0].to.path));
  /* 직원 → 부서 and the budgets ↔ 부서 stay; nothing between two tables that both join the key */
  assert.ok(g.live.some((c) => c.from.path === "직원.csv" && c.to.path === "부서.csv"));
  assert.ok(g.live.every((c) => c.to.path === "부서.csv" || c.from.path === "부서.csv"));
  assert.equal(relationState(g.live[0], {}), "open");
  assert.equal(relationState(g.live[0], { [g.live[0].key]: "accepted" }), "accepted");
  assert.equal(relationState(g.copies[0], { [g.copies[0].key]: "accepted" }), "copy");
});
