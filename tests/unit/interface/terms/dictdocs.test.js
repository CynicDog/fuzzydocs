// SPDX-License-Identifier: Apache-2.0
// The dictionary in use read as documents (src/page/interface/terms/dictdocs.js): any dictionary, a document a group,
// each term with its names, meanings and fields as the shape shows them.

import assert from "node:assert/strict";
import { test } from "node:test";
import { dictionaryTerms, newDictionary, putRecord } from "../../../../src/page/domain/glossary/index.js";
import { dictionaryDocs } from "../../../../src/page/interface/terms/dictdocs.js";
import { enterpriseDictionary } from "../../../../src/page/interface/terms/enterprise.js";

test("the Enterprise dictionary as documents: one a subject, each term with its definition, formula and sources", () => {
  const d = enterpriseDictionary();
  const docs = dictionaryDocs(d), terms = dictionaryTerms(d);
  assert.equal(new Set(terms.map((t) => t.path.join("/"))).size, docs.length);
  assert.equal(new Set(docs.map((x) => x.path)).size, docs.length);
  const all = docs.map((x) => x.text).join("\n");
  const gm = terms.find((t) => t.name === "Gross Margin");
  const home = docs.find((x) => x.text.includes("## Gross Margin"));
  assert.equal(home.path, `${gm.path[0]}/${gm.path[1]} (${gm.path[0]}).md`);
  assert.ok(home.text.includes(gm.about));
  assert.ok(home.text.includes(gm.formula));
  for (const t of terms) assert.ok(all.includes(`## ${t.name}`), t.name);
});

test("a dictionary of one level, or none: a document a group, or one of every term", () => {
  const shape = { levels: [{ key: "a", name: "Area", type: "object", fields: [] }], top: [], termAt: 0, termLabel: "Term", fields: [{ key: "about", name: "Definition", type: "string", role: "about" }] };
  let d = newDictionary("one", shape, 1);
  d = putRecord(d, { path: ["Sales"], name: "Revenue", values: { about: "Money in." } }, 1);
  d = putRecord(d, { path: ["Risk"], name: "Exposure", values: { about: "What could be lost." } }, 1);
  assert.deepEqual(dictionaryDocs(d).map((x) => x.path), ["Risk.md", "Sales.md"]);
  let flat = newDictionary("flat", { ...shape, levels: [], termAt: -1 }, 1);
  flat = putRecord(flat, { path: [], name: "Revenue", values: { about: "Money in." } }, 1);
  assert.deepEqual(dictionaryDocs(flat).map((x) => x.path), ["words.md"]);
});
