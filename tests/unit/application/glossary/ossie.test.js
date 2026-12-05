// SPDX-License-Identifier: Apache-2.0
// The company's data as an Ossie (OSI 0.1.1) semantic model, read from the IT meta: the schema's tables as datasets,
// their columns named by the business terms through their standards, relationships from key standards to their home
// tables (KEYSEQ), confirmed by the folder's queries; written as YAML.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { toYaml } from "../../../../src/page/application/glossary/index.js";
import { assignStandards, conformance, proposeBridge, semanticModel } from "../../../../src/page/application/semantic/index.js";
import { parseGlossary } from "../../../../src/page/domain/glossary/index.js";
import { deriveMeta, learnWords, metaIndex, readWords } from "../../../../src/page/domain/meta/index.js";
import { readSensitive } from "../../../../src/page/domain/privacy/index.js";
import { readSchema, schemaIndex } from "../../../../src/page/domain/schema/index.js";

const out = mkdtempSync(path.join(tmpdir(), "fuzzydocs-ossie-"));
execFileSync(process.execPath, [path.join(import.meta.dirname, "../../../../tools/fixtures/corporate.mjs"), out]);
const reg = (f) => readFileSync(path.join(out, "registry", f), "utf8");
const derived = deriveMeta(readSchema(reg("schema-syscat.csv")).tables, readSensitive(reg("sensitive.json")).entries);
const meta = metaIndex(derived, learnWords(derived, readWords(reg("standard-words.csv"))));
const schema = schemaIndex(readSchema(reg("schema-syscat.csv")).tables);
const terms = parseGlossary(reg("business-dictionary.json")).terms;
const standards = assignStandards(proposeBridge(terms, { columns: meta.columns, words: meta.words }), meta.columns);
const sql = { path: "q.sql", sql: { joins: [{ on: [["SALES.TB_ORD.CUST_NO", "SALES.TB_CUST.CUST_NO"]] }, { on: [["HR.TB_EMP.EMAIL_ADDR", "SALES.TB_CUST.EMAIL_ADDR"]] }], aggregates: [{ fn: "SUM", over: "SALES.TB_ORD.ORD_AMT", as: "매출" }] } };
const m = semanticModel({ name: "가온유통", schema, standards, conformance: conformance(schema, meta), terms, docs: [sql] });
const model = m.semantic_model[0];

test("the schema's tables are the datasets; a column named by its term through its standard, personal data as the IT meta says", () => {
  assert.equal(model.datasets.length, schema.tables.length);
  const cust = model.datasets.find((d) => d.source === "PRDOLTP.SALES.TB_CUST");
  assert.deepEqual(cust.primary_key, ["cust_no"]);
  const phone = cust.fields.find((f) => f.name === "mbl_tel_no");
  assert.equal(phone.label, "휴대전화번호", "its DDL description");
  assert.ok(phone.ai_context.synonyms.includes("휴대폰 번호"), "the term's names");
  assert.match(phone.ai_context.instructions, /Term 휴대전화번호[\s\S]*Personal data \(전화번호, BACK4\)/);
  const ext = JSON.parse(phone.custom_extensions[0].data);
  assert.deepEqual([ext.standard, ext.term, ext.sensitive.rule, ext.conformance], ["MBL_TEL_NO", "휴대전화번호", "BACK4", "standard"]);
  /* a near column (CUST_EMAIL, described 이메일주소) is named through the standard it is near */
  const near = model.datasets.find((d) => d.source === "PRDDW.DW.D_CUST").fields.find((f) => f.name === "cust_email");
  assert.deepEqual([JSON.parse(near.custom_extensions[0].data).near, JSON.parse(near.custom_extensions[0].data).term], ["EMAIL_ADDR", "이메일"]);
  assert.ok(m.stats.named > m.stats.fields / 2);
});

test("relationships: a key standard to its home table on the same server; a query's join confirms one, and adds one", () => {
  const rel = (from, to) => (model.relationships || []).find((r) => r.from === from && r.to === to);
  const ord = rel("sales_tb_ord", "sales_tb_cust");
  assert.deepEqual([ord.from_columns, ord.to_columns], [["cust_no"], ["cust_no"]]);
  assert.deepEqual(JSON.parse(ord.custom_extensions[0].data), { how: "key", confirmed_by: ["q.sql"] });
  assert.ok(rel("hr_tb_emp", "hr_tb_dept"), "DEPT_CD to TB_DEPT");
  assert.ok(rel("dw_mart_cust_mon", "dw_d_cust"), "within PRDDW, to its own customer table");
  assert.ok(!rel("dw_mart_cust_mon", "sales_tb_cust"), "never across servers by a key");
  assert.ok(rel("sales_tb_ord_dtl", "sales_tb_ord"), "ORD_NO to TB_ORD, whose key it is alone");
  assert.ok(!(model.relationships || []).some((r) => r.to === "sales_tb_ord_dtl"), "a composite key is no home");
  assert.equal(JSON.parse(rel("hr_tb_emp", "sales_tb_cust").custom_extensions[0].data).how, "query");
  assert.ok(model.metrics.some((x) => x.name === "매출" && x.expression.dialects[0].expression === 'SUM("ORD_AMT")'));
});

test("written as YAML: the semantic_model list, maps and lists in block style, strings quoted when needed", () => {
  const y = toYaml({ semantic_model: [{ name: "m", datasets: [{ name: "d", source: "a/b.csv", fields: [{ name: "x", expression: { dialects: [{ dialect: "ANSI_SQL", expression: '"x"' }] }, label: "yes" }] }] }] });
  assert.equal(y, [
    "semantic_model:",
    "  - name: m",
    "    datasets:",
    "      - name: d",
    "        source: a/b.csv",
    "        fields:",
    "          - name: x",
    "            expression:",
    "              dialects:",
    "                - dialect: ANSI_SQL",
    '                  expression: "\\"x\\""',
    '            label: "yes"',
  ].join("\n"));
});
