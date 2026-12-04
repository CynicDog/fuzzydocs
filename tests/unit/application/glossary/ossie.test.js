// SPDX-License-Identifier: Apache-2.0
// The sample folder and dictionary as an Ossie (OSI 0.1.1) semantic model: datasets for the tables the dictionary
// names, fields carrying their term's synonyms and agreement, metrics from formulas; written as YAML.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { ossieModel, toYaml } from "../../../../src/page/application/glossary/index.js";
import { parseGlossary } from "../../../../src/page/domain/glossary/index.js";
import { extractFile } from "../../../../src/page/infrastructure/extract/index.js";
import { sampleFiles } from "../../../support/fixtures.js";

const docs = (await Promise.all(sampleFiles().map((f) => extractFile(f)))).filter(Boolean);
const g = parseGlossary(readFileSync(path.join(import.meta.dirname, "../../../../fixtures/glossary.sample.json"), "utf8"));

test("datasets for the tables the dictionary names; a field carries its term", () => {
  const m = ossieModel(docs, g.terms, "sample").semantic_model[0];
  assert.equal(m.name, "sample");
  const customers = m.datasets.find((d) => d.source === "고객/customers.csv");
  assert.ok(customers, m.datasets.map((d) => d.source).join(", "));
  const id = customers.fields.find((f) => f.label === "고객번호");
  assert.deepEqual(id.expression, { dialects: [{ dialect: "ANSI_SQL", expression: '"고객번호"' }] });
  assert.ok(id.ai_context.synonyms.includes("Customer ID"));
  assert.match(id.ai_context.instructions, /고객 > 고객 정보 > 기본/);
  const ext = JSON.parse(id.custom_extensions[0].data);
  assert.deepEqual([ext.declared_type, ext.values_seen, ext.agrees], ["VARCHAR(10)", "number", false]);
  const due = m.datasets.flatMap((d) => d.fields).find((f) => f.label === "마감일");
  assert.deepEqual(due.dimension, { is_time: true });
  assert.ok(m.metrics.some((x) => x.name === "집행률" && x.expression.dialects[0].expression === "집행 ÷ 예산 × 100"));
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
