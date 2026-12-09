// SPDX-License-Identifier: Apache-2.0
// A dictionary as the repository's typed rows and back, losslessly: the built-in Enterprise dictionary (758 terms,
// lists, 공통표준 objects), and a shape of the person's own with nested objects, a group's attributes, a list of
// objects, a free JSON object, a date field holding words, and dismissed forms.

import assert from "node:assert/strict";
import { test } from "node:test";
import { newDictionary, putGroup, putRecord } from "../../../src/page/domain/glossary/index.js";
import { enterpriseDictionary } from "../../../src/page/interface/terms/enterprise.js";
import { dictionaryFromRows, dictionaryRows, isIsoDate } from "../../../src/server/domain/dictionary/index.js";

const roundTrip = (d) => dictionaryFromRows(dictionaryRows(d));

test("the Enterprise dictionary comes back from its rows as it went in", () => {
  const d = enterpriseDictionary("Enterprise Business Dictionary", 1);
  const rows = dictionaryRows(d);
  assert.equal(rows.terms.length, d.records.length);
  assert.ok(rows.text.length > 5000, `${rows.text.length} text values`);
  assert.ok(rows.composite.some((c) => c.kind === "object") && rows.composite.some((c) => c.kind === "array"));
  assert.deepStrictEqual(dictionaryFromRows(rows), d);
});

const CUSTOM = {
  levels: [
    { key: "l1", name: "대분류", type: "object", fields: [{ key: "owner", name: "담당", type: "string", role: "owner" }, { key: "since", name: "시작", type: "date", role: "" }] },
    { key: "l2", name: "중분류", type: "array", fields: [] },
  ],
  top: [{ key: "edition", name: "판", type: "number", role: "" }],
  termAt: 1,
  termLabel: "용어",
  fields: [
    { key: "syn", name: "유사어", type: "array", role: "synonyms" },
    { key: "limit", name: "한도", type: "number", role: "" },
    { key: "active", name: "사용", type: "boolean", role: "" },
    { key: "from", name: "시행일", type: "date", role: "" },
    { key: "std", name: "표준", type: "object", role: "", children: [
      { key: "term", name: "용어", type: "string", role: "" },
      { key: "domain", name: "도메인", type: "object", role: "", children: [{ key: "name", name: "이름", type: "string", role: "" }, { key: "len", name: "길이", type: "number", role: "" }] },
    ] },
    { key: "free", name: "자유", type: "object", role: "" },
  ],
};

test("a shape of one's own: nested objects, a group's attributes, a list of objects, a free object, dismissed forms", () => {
  let d = newDictionary("보험 용어", CUSTOM, 5);
  d = putRecord(d, { path: ["계약", "보험료"], name: "수입보험료", values: { syn: ["원수보험료", "written premium"], limit: 1.25e9, active: true, from: "2025-01-01", std: { term: "수입보험료", domain: { name: "금액", len: 18 } }, free: { a: [1, "두", null, { b: false }], "x/y~z": "", n: null } } }, 6);
  d = putRecord(d, { path: ["계약", ""], name: "계약일", values: { from: "2025년 상반기", active: false, syn: [] } }, 7);
  d = putRecord(d, { path: ["", ""], name: "빈 자리", values: {} }, 8);
  d = putGroup(d, "l1", ["계약"], { owner: "상품팀", since: "2024-07-01" }, 9);
  d = { ...d, readme: "", dismissed: { 0: ["WP_AMT", "wp amt"] } };
  /* a list of objects, which the page's form does not make but a dictionary written by hand can hold */
  d.kinds[0].fields.push({ key: "codes", name: "코드", type: "array", role: "", children: [{ key: "code", name: "코드", type: "string", role: "" }, { key: "n", name: "순번", type: "number", role: "" }] });
  d.records[0].values.codes = [{ code: "A1", n: 1 }, { code: "B2" }, {}];
  const back = roundTrip(d);
  assert.deepStrictEqual(back, d);
  const rows = dictionaryRows(d);
  assert.ok(rows.date.some((r) => r.v === "2025-01-01"), "a date as a date");
  assert.ok(rows.text.some((r) => r.v === "2025년 상반기"), "a date field's words as text");
  assert.ok(rows.text.some((r) => r.path === "/x~1y~0z"), "a free key with / and ~ as a JSON pointer");
  assert.equal(rows.groups.filter((g) => g.attrs_position !== null).length, 1);
});

test("what cannot be kept is refused, not dropped: a nested list in a list of objects, a value of the wrong form", () => {
  /* (written by hand: the page's own shapes have no list of objects) */
  const x = newDictionary("x", { levels: [], termAt: -1, termLabel: "t", fields: [] }, 1);
  const d = { ...x, kinds: [{ ...x.kinds[0], fields: [{ key: "l", name: "l", type: "array", role: "", children: [{ key: "inner", name: "i", type: "array", role: "" }] }] }] };
  assert.throws(() => dictionaryRows(d), /inside a list of objects/);
  const e = { ...newDictionary("y", { levels: [], termAt: -1, termLabel: "t", fields: [{ key: "n", name: "n", type: "number", role: "" }] }, 1) };
  e.records = [{ id: 0, path: [], name: "a", values: { n: [1] } }];
  assert.throws(() => dictionaryRows(e), (err) => err.status === 422);
});

test("kinds of entries, each on its level with fields of its own (keys alike in two kinds), and the fields' looks, come back as they went in", () => {
  const level = (key, fields = []) => ({ key, name: key, type: "object", fields });
  let d = newDictionary("E", { levels: [level("area"), level("subject")], kinds: [
    { key: "term", name: "Term", at: 1, fields: [{ key: "about", name: "Definition", type: "string", role: "about" }, { key: "note", name: "Note", type: "string", role: "note", look: "quote", size: "large" }] },
    { key: "code", name: "Code value", at: 0, fields: [{ key: "about", name: "Meaning", type: "string", role: "about", look: "muted" }], layout: { card: [], label: "about", page: ["fields", "mentions"] } },
    { key: "top", name: "Notice", at: -1, fields: [] },
  ] }, 1);
  d = putRecord(d, { kind: "term", path: ["A", "S"], name: "t", values: { about: "x", note: "y" } }, 2);
  d = putRecord(d, { kind: "code", path: ["A"], name: "c", values: { about: "z" } }, 3);
  d = putRecord(d, { kind: "top", path: [], name: "n", values: {} }, 4);
  d = { ...d, views: [{ key: "byCode", name: "By code", by: ["kind", "field:about", "use:folder"] }, { key: "flat", name: "Flat", by: [] }] };
  const rows = dictionaryRows(d);
  assert.deepEqual(rows.views, [{ view_no: 0, key: "byCode", name: "By code" }, { view_no: 1, key: "flat", name: "Flat" }]);
  assert.deepEqual(rows.viewBy.map((b) => [b.view_no, b.ord, b.source]), [[0, 0, "kind"], [0, 1, "field:about"], [0, 2, "use:folder"]]);
  const none = { label: null, card_set: false, page_set: false };
  assert.deepEqual(rows.kinds, [{ kind_no: 0, key: "term", name: "Term", level_no: 1, ...none }, { kind_no: 1, key: "code", name: "Code value", level_no: 0, label: "about", card_set: true, page_set: true }, { kind_no: 2, key: "top", name: "Notice", level_no: null, ...none }]);
  assert.deepEqual(rows.kindLayout.map((x) => [x.kind_no, x.part, x.ord, x.key]), [[1, "page", 0, "fields"], [1, "page", 1, "mentions"]], "a card of none: set, with no rows");
  assert.deepEqual(rows.terms.map((t) => [t.name, t.kind_no]), [["t", 0], ["c", 1], ["n", 2]]);
  assert.deepStrictEqual(roundTrip(d), d);
  assert.throws(() => dictionaryRows({ ...d, kinds: [...d.kinds, { key: "term", name: "Again", at: 0, fields: [] }] }), /two kinds of entry/);
});

test("a date is kept as a date only when PostgreSQL keeps it as written", () => {
  assert.ok(isIsoDate("2024-02-29"));
  assert.ok(!isIsoDate("2023-02-29"));
  assert.ok(!isIsoDate("0000-01-01"));
  assert.ok(!isIsoDate("2024-1-01"));
});
