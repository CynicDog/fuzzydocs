// SPDX-License-Identifier: Apache-2.0
// A dictionary's views: its entries grouped by their kind, a level, a field's values (a list's each), and the folders
// and kinds of file using them; none where there is nothing to group by; a view kept in the file and through a reshape.
import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_PLACES, viewNeedsFolder, viewPlaces } from "../../../../src/page/application/glossary/index.js";
import { definitionJson, dictionaryFromJson, dictionaryJson, dictionaryTerms, newDictionary, putRecord, reshape, viewsOf } from "../../../../src/page/domain/glossary/index.js";

const level = (key, name) => ({ key, name, type: "object", fields: [] });
const make = () => {
  let d = newDictionary("V", { levels: [level("area", "Area"), level("subject", "Subject")], kinds: [
    { key: "term", name: "Term", at: 1, fields: [{ key: "sys", name: "Systems", type: "array", role: "" }, { key: "owner", name: "Owner", type: "string", role: "owner" }, { key: "live", name: "Live", type: "boolean", role: "" }] },
    { key: "code", name: "Code value", at: 0, fields: [{ key: "owner", name: "Owner", type: "string", role: "owner" }] },
  ] }, 1);
  d = putRecord(d, { kind: "term", path: ["Pricing", "Rates"], name: "Base Rate", values: { sys: ["PAS", "DWH"], owner: "Pricing", live: true } }, 2);
  d = putRecord(d, { kind: "term", path: ["Claims", "Reserves"], name: "Case Reserve", values: { sys: [], owner: "Claims" } }, 3);
  d = putRecord(d, { kind: "code", path: ["Pricing"], name: "RT01", values: { owner: "Pricing" } }, 4);
  return d;
};
const byName = (d, places) => Object.fromEntries(dictionaryTerms(d).map((t) => [t.name, places.get(t.id)]));

test("a view groups by its ways in turn: a field's value (a list's each, so an entry in two groups), its kind, a level; none where nothing", () => {
  const d = make(), terms = dictionaryTerms(d);
  assert.deepEqual(byName(d, viewPlaces({ key: "v", name: "v", by: ["field:owner", "kind"] }, d, terms)), {
    "Base Rate": [["Pricing", "Term"]], "Case Reserve": [["Claims", "Term"]], RT01: [["Pricing", "Code value"]],
  });
  assert.deepEqual(byName(d, viewPlaces({ key: "v", name: "v", by: ["field:sys", "level:subject"] }, d, terms, { none: "(none)" })), {
    "Base Rate": [["PAS", "Rates"], ["DWH", "Rates"]], "Case Reserve": [["(none)", "Reserves"]], RT01: [["(none)", "(none)"]],
  });
  assert.deepEqual(byName(d, viewPlaces({ key: "v", name: "v", by: ["field:live"] }, d, terms, { yesNo: ["예", "아니요"] }))["Base Rate"], [["예"]]);
  /* a view with no ways: every entry at the top */
  assert.deepEqual([...viewPlaces({ key: "v", name: "v", by: [] }, d, terms).values()], [[[]], [[]], [[]]]);
});

test("a view by use: the top folders and kinds of file of the documents using an entry, each once; none with no folder open", () => {
  const d = make(), terms = dictionaryTerms(d);
  const id = (n) => terms.find((t) => t.name === n).id;
  const docs = [{ path: "pricing/rates.xlsx", family: "sheet" }, { path: "pricing/notes.md", family: "text" }, { path: "readme.md", family: "text" }];
  const uses = new Map([[id("Base Rate"), { columns: new Map([[0, 2]]), mentions: new Set([1, 2]) }]]);
  const v = { key: "u", name: "u", by: ["use:folder", "use:family"] };
  assert.ok(viewNeedsFolder(v));
  assert.deepEqual(viewPlaces(v, d, terms, { uses, docs, root: "Kestrelmoor", none: "—" }).get(id("Base Rate")), [["Kestrelmoor", "sheet"], ["Kestrelmoor", "text"], ["pricing", "sheet"], ["pricing", "text"]]);
  assert.deepEqual(viewPlaces(v, d, terms, { none: "—" }).get(id("Base Rate")), [["—", "—"]], "no folder open");
});

test("an entry's places stop at MAX_PLACES", () => {
  let d = newDictionary("M", { levels: [], kinds: [{ key: "t", name: "T", at: -1, fields: [{ key: "a", name: "A", type: "array", role: "" }, { key: "b", name: "B", type: "array", role: "" }] }] }, 1);
  const many = Array.from({ length: 20 }, (_x, i) => "x" + i);
  d = putRecord(d, { kind: "t", path: [], name: "n", values: { a: many, b: many } }, 2);
  assert.equal(viewPlaces({ key: "v", name: "v", by: ["field:a", "field:b"] }, d, dictionaryTerms(d)).get(dictionaryTerms(d)[0].id).length, MAX_PLACES);
});

test("views are kept as the page keeps them, in the file, and through a reshape (a new shape's own, when it gives them)", () => {
  assert.deepEqual(viewsOf([{ key: "a", name: "A", by: ["kind", "bogus", "use:folder", "use:moon", "level:x", "field:"] }, { key: "a", by: [] }, null]), [
    { key: "a", name: "A", by: ["kind", "use:folder", "level:x"] }, { key: "a2", name: "a2", by: [] },
  ]);
  const views = [{ key: "bySystem", name: "By system", by: ["field:sys", "level:area"] }];
  const d = { ...make(), views };
  const file = dictionaryJson(d);
  assert.deepEqual(file.views, views);
  assert.ok(!("views" in definitionJson("x", { ...d, views: [] })), "no views, no key");
  assert.deepEqual(dictionaryFromJson(JSON.parse(JSON.stringify(file))).views, views);
  assert.deepEqual(reshape(d, { levels: d.levels, kinds: d.kinds }).views, views, "a shape saying none of them keeps them");
  assert.deepEqual(reshape(d, { levels: d.levels, kinds: d.kinds, views: [] }).views, [], "a shape giving its own");
  assert.deepEqual(newDictionary("n").views, []);
});
