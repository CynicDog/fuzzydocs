// SPDX-License-Identifier: Apache-2.0
// A kind's layout: what it says kept (its card's fields, the field beside its entries' names, its page's sections), what
// cannot be read dropped, written in the file on its kind and read back, and the label read from the entries' values.
import assert from "node:assert/strict";
import { test } from "node:test";
import { definitionJson, dictionaryFromJson, dictionaryJson, dictionaryTerms, layoutOf, newDictionary, PAGE_SECTIONS, putRecord, reshape } from "../../../../src/page/domain/glossary/index.js";

const shape = (layout) => ({ levels: [], kinds: [
  { key: "word", name: "Word", at: -1, fields: [{ key: "gloss", name: "Gloss", type: "string", role: "" }, { key: "forms", name: "Forms", type: "array", role: "" }, { key: "korean", name: "한글명", type: "string", role: "korean" }], ...(layout ? { layout } : {}) },
] });

test("a layout keeps what it says and can be read; none, when it says nothing", () => {
  assert.equal(layoutOf(undefined), undefined);
  assert.equal(layoutOf({}), undefined);
  assert.deepEqual(layoutOf({ card: ["a", "a", 3, "b"], label: "", page: ["use", "moon", "fields", "use"] }), { card: ["a", "b"], page: ["use", "fields"] });
  assert.deepEqual(layoutOf({ card: [] }), { card: [] }, "a card of nothing is a card of nothing");
  assert.ok(PAGE_SECTIONS.includes("fields") && PAGE_SECTIONS.includes("mentions"));
});

test("an entry's label is its kind's layout's field (a list's first), else its Korean name", () => {
  let d = newDictionary("L", shape(), 1);
  d = putRecord(d, { kind: "word", path: [], name: "casa", values: { gloss: "house", forms: ["casas", "casita"], korean: "집" } }, 2);
  assert.equal(dictionaryTerms(d)[0].label, "집");
  assert.equal(dictionaryTerms(reshape(d, shape({ label: "gloss" })))[0].label, "house");
  assert.equal(dictionaryTerms(reshape(d, shape({ label: "forms" })))[0].label, "casas");
});

test("a layout is written on its kind in the file and read back; one with none writes no key", () => {
  const layout = { card: ["forms"], label: "gloss", page: ["fields", "mentions"] };
  const d = newDictionary("L", shape(layout), 1);
  const file = dictionaryJson(d);
  assert.deepEqual(file.fields[0].layout, layout);
  assert.deepEqual(dictionaryFromJson(JSON.parse(JSON.stringify(file))).kinds[0].layout, layout);
  assert.ok(!("layout" in definitionJson("x", shape()).fields[0]));
  assert.ok(!("layout" in newDictionary("L", shape()).kinds[0]));
});
