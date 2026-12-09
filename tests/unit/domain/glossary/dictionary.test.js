// SPDX-License-Identifier: Apache-2.0
// A dictionary made in the page: a shape (levels, the term's label, fields with kinds), records put in, reshaped with
// their places and values kept, read as terms, made from a file's terms, filled from rows pasted from a sheet, saved
// and read back.
import assert from "node:assert/strict";
import { test } from "node:test";
import { COMMON_STD_FIELDS, comparePaths, defaultShape, dictionaryFromJson, dictionaryFromTerms, dictionaryJson, dictionaryTerms, groupValues, newDictionary, parseGlossary, putGroup, putRecord, recordsFromPaste, removeRecord, reshape, ShapeRefusal, shapeJson, termLevels, upgrade } from "../../../../src/page/domain/glossary/index.js";

test("records are put into the shape and read as the page's terms, by their fields' kinds", () => {
  let d = newDictionary("영업 사전", defaultShape(), 1);
  d = putRecord(d, { path: ["영업", "매출"], name: "매출액", values: { synonyms: "매출, sales; revenue", type: "NUMBER(18,2)", nothing: "x" } }, 2);
  d = putRecord(d, { path: ["인사"], name: "입사일", values: { synonyms: ["hire date"] } }, 3);
  assert.equal(d.records.length, 2);
  assert.deepEqual(d.records[0].path, ["영업", "매출", ""]);
  assert.deepEqual(d.records[0].values.synonyms, ["매출", "sales", "revenue"]);
  assert.equal(d.records[0].values.nothing, undefined, "a value of no field is dropped");
  const terms = dictionaryTerms(d);
  assert.deepEqual(terms[0], { id: 0, kind: "term", path: ["영업", "매출"], name: "매출액", synonyms: ["매출", "sales", "revenue"], formula: "", korean: "", label: "", type: "", about: "", owner: "", sensitive: false, record: 0, note: "", sources: [], aboutKo: "", noteKo: "", sourcesKo: [], commonStd: null, extra: {} });
  /* replaced by id; removed */
  d = putRecord(d, { id: 0, path: ["영업", "매출"], name: "매출 금액", values: {} }, 4);
  assert.equal(d.records.find((r) => r.id === 0).name, "매출 금액");
  assert.equal(removeRecord(d, 1).records.length, 1);
  assert.throws(() => putRecord(d, { path: [], name: " " }), /no-name/);
});

test("a note, the Korean definition, note and sources, and the 공통표준 a term maps to are read by their roles", () => {
  const shape = { ...defaultShape(), fields: [...defaultShape().fields,
    { key: "n", name: "Note", type: "string", role: "note" }, { key: "ak", name: "정의(한국어)", type: "string", role: "aboutKo" },
    { key: "nk", name: "주석", type: "string", role: "noteKo" }, { key: "sk", name: "출처", type: "array", role: "sourcesKo" },
    { key: "cs", name: "공통표준", type: "object", role: "commonStd", children: COMMON_STD_FIELDS }, { key: "ref", name: "Reference", type: "string", role: "" }] };
  let d = newDictionary("x", shape, 1);
  d = putRecord(d, { path: ["고객"], name: "Customer Identifier", values: { about: "An identifier.", n: "A note.", ak: "고객을 구별하는 식별자", nk: "주석이다.", sk: "공통표준용어; 개인정보 보호법 제2조", cs: { term: "고객번호", abbr: "CUST_NO", domain: "번호V10", basis: "registered", other: "x" }, ref: "ISO" } }, 2);
  const [t] = dictionaryTerms(d);
  assert.equal(t.note, "A note.");
  assert.equal(t.aboutKo, "고객을 구별하는 식별자");
  assert.equal(t.noteKo, "주석이다.");
  assert.deepEqual(t.sourcesKo, ["공통표준용어", "개인정보 보호법 제2조"]);
  assert.deepEqual(t.commonStd, { term: "고객번호", abbr: "CUST_NO", domain: "번호V10", basis: "registered" });
  /* the roles' fields are not custom: only the reference rides along */
  assert.deepEqual(t.extra, { Reference: "ISO" });
  /* kept by a save and a read back */
  assert.deepEqual(dictionaryTerms(dictionaryFromJson(JSON.parse(JSON.stringify(dictionaryJson(d)))))[0].commonStd, t.commonStd);
});

test("reshaped: a level moved keeps each record's place, a new level is empty, a field taken away takes its values", () => {
  let d = newDictionary("x", defaultShape(), 1);
  d = putRecord(d, { path: ["영업", "매출", "실적"], name: "매출액", values: { synonyms: ["sales"], formula: "a+b" } });
  const s = defaultShape();
  /* 소분류 first, 대분류 gone, a new level named 부서 at the end; 계산식 gone; a sensitivity flag added */
  const shape = { levels: [s.levels[2], s.levels[1], { key: "dept", name: "부서" }], termLabel: "항목", fields: [...s.fields.filter((f) => f.key !== "formula"), { key: "pii", name: "개인정보", type: "boolean", role: "sensitive" }] };
  const r = reshape(d, shape, 2);
  assert.deepEqual(r.records[0].path, ["실적", "매출", ""]);
  assert.equal(r.records[0].values.formula, undefined);
  assert.deepEqual(r.records[0].values.synonyms, ["sales"]);
  assert.equal(r.kinds[0].name, "항목");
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

test("fields typed, with a role or the person's own; levels as objects or arrays, with attributes of their own", () => {
  const s = defaultShape();
  /* 소분류 an array of groups, with two attributes of its own; a custom number field on the term */
  s.levels[2] = { ...s.levels[2], type: "array", fields: [{ key: "a1", name: "소분류 특성 1", type: "string", role: "" }, { key: "a2", name: "담당 부서", type: "string", role: "owner" }] };
  s.levels.push({ key: "l4", name: "4단계", type: "object", fields: [] });
  s.termAt = 3;
  s.fields.push({ key: "w", name: "가중치", type: "number", role: "" }, { key: "d", name: "시작일", type: "date", role: "" }, { key: "o", name: "메타", type: "object", role: "" });
  assert.deepEqual(shapeJson(s), { 대분류: { 중분류: { 소분류: [{ name: "…", "소분류 특성 1": "…", "담당 부서": "…", "4단계": { 용어: { 유사어: ["…"], 계산식: "…", 한글명: "…", 정의: "…", 가중치: 0, 시작일: "2025-01-01", 메타: {} } } }] } } });
  let d = newDictionary("x", s, 1);
  d = putRecord(d, { path: ["영업", "매출", "실적", "월별"], name: "매출액", values: { w: "1,200", d: "2025.3.7", o: '{"a":1}', synonyms: "sales" } });
  assert.deepEqual(d.records[0].values, { w: 1200, d: "2025-03-07", o: { a: 1 }, synonyms: ["sales"] });
  assert.deepEqual(dictionaryTerms(d)[0].extra, { 가중치: 1200, 시작일: "2025-03-07", 메타: { a: 1 } });
  d = putGroup(d, "l3", ["영업", "매출", "실적"], { a1: "분기 집계", a2: "재무팀" });
  assert.deepEqual(groupValues(d, "l3", ["영업", "매출", "실적"]), { a1: "분기 집계", a2: "재무팀" });
  /* reshaped: 중분류 gone, the group keeps its attributes at its new place */
  const r = reshape(d, { ...s, levels: s.levels.filter((l) => l.key !== "l2") });
  assert.deepEqual(r.groups[0].at, ["영업", "실적"]);
  assert.deepEqual(groupValues(r, "l3", ["영업", "실적"]), { a1: "분기 집계", a2: "재무팀" });
  /* written and read back with its groups */
  const back = dictionaryFromJson(JSON.parse(JSON.stringify(dictionaryJson(d))));
  assert.deepEqual(groupValues(back, "l3", ["영업", "매출", "실적"]), { a1: "분기 집계", a2: "재무팀" });
  assert.equal(back.levels[2].type, "array");
});

test("a dictionary kept by the first version is read as this one keeps it", () => {
  const v1 = { id: "d1", name: "old", version: 1, levels: [{ key: "l1", name: "대분류" }], termLabel: "용어", fields: [{ key: "s", name: "유사어", kind: "synonyms" }, { key: "p", name: "민감", kind: "sensitive" }, { key: "t", name: "메모", kind: "text" }], records: [{ id: 0, path: ["영업"], name: "매출", values: { s: ["sales"] } }] };
  const d = upgrade(v1);
  assert.equal(d.version, 4);
  assert.equal(d.kinds[0].at, 0, "the term after the last layer, as before");
  assert.deepEqual(d.kinds[0].fields, [{ key: "s", name: "유사어", type: "array", role: "synonyms" }, { key: "p", name: "민감", type: "boolean", role: "sensitive" }, { key: "t", name: "메모", type: "string", role: "" }]);
  assert.deepEqual(d.levels, [{ key: "l1", name: "대분류", type: "object", fields: [] }]);
  assert.deepEqual(dictionaryTerms(d)[0].synonyms, ["sales"]);
});

test("the term on any layer, not only the last; fields holding fields of their own, as deep as wanted", () => {
  const shape = {
    levels: [{ key: "a", name: "대분류", type: "object", fields: [] }, { key: "b", name: "중분류", type: "object", fields: [] }, { key: "c", name: "세부", type: "object", fields: [{ key: "memo", name: "메모", type: "string", role: "" }] }],
    top: [{ key: "ver", name: "버전", type: "string", role: "" }],
    termAt: 1,
    termLabel: "용어",
    fields: [{ key: "syn", name: "유사어", type: "array", role: "synonyms" }, { key: "src", name: "출처", type: "object", role: "", children: [{ key: "sys", name: "시스템", type: "string", role: "" }, { key: "tbl", name: "테이블", type: "object", role: "", children: [{ key: "n", name: "이름", type: "string", role: "" }] }] }],
  };
  assert.deepEqual(shapeJson(shape), { 버전: "…", 대분류: { 중분류: { 용어: { 유사어: ["…"], 출처: { 시스템: "…", 테이블: { 이름: "…" } } }, 세부: { 메모: "…" } } } });
  let d = newDictionary("x", shape, 1);
  /* a term's place runs through the layers down to its own: two here */
  d = putRecord(d, { path: ["영업", "매출", "버려짐"], name: "매출액", values: { syn: "sales", src: { sys: "ERP", tbl: '{"n":"SALES"}', junk: 1 } } });
  assert.deepEqual(d.records[0].path, ["영업", "매출"]);
  assert.deepEqual(d.records[0].values.src, { sys: "ERP", tbl: { n: "SALES" } }, "kept by the object's own fields");
  assert.deepEqual(dictionaryTerms(d)[0].path, ["영업", "매출"]);
  /* the term moved to the last layer: its place gains a layer */
  const r = reshape(d, { ...shape, termAt: 2 });
  assert.deepEqual(r.records[0].path, ["영업", "매출", ""]);
  const back = dictionaryFromJson(JSON.parse(JSON.stringify(dictionaryJson(d))));
  assert.equal(back.kinds[0].at, 1);
  assert.equal(back.kinds[0].fields[1].children[1].children[0].name, "이름");
  assert.equal(back.top[0].name, "버전");
});

test("the inferred forms dismissed for a term are kept with its dictionary, in its JSON and back", () => {
  let d = newDictionary("D", defaultShape(), 1);
  d = putRecord(d, { path: ["A", "B", "C"], name: "Accounts Receivable", values: { synonyms: [] } }, 1);
  d = putRecord(d, { path: ["A", "B", "C"], name: "Invoice", values: {} }, 1);
  const json = dictionaryJson({ ...d, dismissed: { 0: ["ar"], 1: [] } });
  assert.deepEqual(json.dismissed, { 0: ["ar"] }, "an empty list is not written");
  assert.deepEqual(dictionaryFromJson(JSON.parse(JSON.stringify(json)), 2).dismissed, { 0: ["ar"] });
  assert.equal(dictionaryJson(d).dismissed, undefined, "none written when none dismissed");
});

test("groups' paths in a tree's order: a level at a time, a group before its subgroups, numbered names by number", () => {
  const paths = [["2501–3000", "Verb"], ["1001–1500", "Noun"], ["1–500", "Verb"], ["501–1000", "Noun"], ["1–500", "Noun"], ["1–500"], ["Policy", "Claims"], ["Claims"]];
  assert.deepEqual([...paths].sort(comparePaths).map((p) => p.join(" › ")), ["1–500", "1–500 › Noun", "1–500 › Verb", "501–1000 › Noun", "1001–1500 › Noun", "2501–3000 › Verb", "Claims", "Policy › Claims"]);
});

test("reshaped with the term above a level: that level's values are held, not lost, and come back with the level", () => {
  const shape = { levels: [{ key: "band", name: "Band", type: "object", fields: [] }, { key: "pos", name: "Part", type: "object", fields: [] }], top: [], termAt: 1, termLabel: "Word", fields: [{ key: "about", name: "English", type: "string", role: "about" }] };
  let d = newDictionary("w", shape, 1);
  d = putRecord(d, { path: ["1–500", "Noun"], name: "Haus", values: { about: "house" } }, 1);
  d = putRecord(d, { path: ["501–1000", "Verb"], name: "gehen", values: { about: "go" } }, 1);
  /* the part of speech moved first, the term with it: the band is below the term */
  const swapped = reshape(d, { ...shape, levels: [shape.levels[1], shape.levels[0]], termAt: 0 }, 2);
  assert.deepEqual(swapped.records.map((r) => r.path), [["Noun"], ["Verb"]]);
  assert.deepEqual(swapped.records.map((r) => r.held), [{ band: "1–500" }, { band: "501–1000" }]);
  /* written and read back, and edited, the held values stay */
  const read = dictionaryFromJson(JSON.parse(JSON.stringify(dictionaryJson(swapped))), 3);
  const edited = putRecord(read, { id: read.records[0].id, path: ["Noun"], name: "Haus", values: { about: "a house" } }, 4);
  assert.deepEqual(edited.records[0].held, { band: "1–500" });
  /* the order put back: every word in its band again */
  const back = reshape(edited, shape, 5);
  assert.deepEqual(back.records.map((r) => r.path), [["1–500", "Noun"], ["501–1000", "Verb"]]);
  assert.ok(back.records.every((r) => !r.held));
  /* the levels swapped with the term kept deepest: regrouped, nothing held */
  const regrouped = reshape(d, { ...shape, levels: [shape.levels[1], shape.levels[0]], termAt: 1 }, 6);
  assert.deepEqual(regrouped.records.map((r) => r.path), [["Noun", "1–500"], ["Verb", "501–1000"]]);
});

test("a field's look and size are kept in the shape and its JSON; an unknown look is dropped", () => {
  const shape = { levels: [], top: [], termAt: -1, termLabel: "Term", fields: [{ key: "ex", name: "Example", type: "string", role: "", look: "quote", size: "large" }, { key: "x", name: "X", type: "string", role: "", look: "sparkle", size: "huge" }] };
  const d = newDictionary("d", shape, 1);
  assert.deepEqual(d.kinds[0].fields[0], { key: "ex", name: "Example", type: "string", role: "", look: "quote", size: "large" });
  assert.deepEqual(d.kinds[0].fields[1], { key: "x", name: "X", type: "string", role: "" });
  const read = dictionaryFromJson(JSON.parse(JSON.stringify(dictionaryJson(d))), 2);
  assert.equal(read.kinds[0].fields[0].look, "quote");
  assert.equal(read.kinds[0].fields[0].size, "large");
});

test("reshaped with a field moved between the term and a level: fitted to its new place, as well as it can be", () => {
  const area = { key: "area", name: "Area", type: "object", fields: [{ key: "desc", name: "Description", type: "string", role: "" }] };
  const shape = { levels: [area], top: [], termAt: 0, termLabel: "Term", fields: [{ key: "about", name: "Definition", type: "string", role: "about" }, { key: "owner", name: "Owner", type: "string", role: "owner" }] };
  let d = newDictionary("e", shape, 1);
  d = putRecord(d, { path: ["Sales"], name: "Revenue", values: { about: "Money in.", owner: "Finance" } }, 1);
  d = putRecord(d, { path: ["Sales"], name: "Discount", values: { about: "Money off.", owner: "Finance" } }, 1);
  d = putRecord(d, { path: ["Sales"], name: "Quota", values: { about: "A target.", owner: "Sales ops" } }, 1);
  d = putRecord(d, { path: ["Risk"], name: "Exposure", values: { about: "What could be lost.", owner: "Risk" } }, 1);
  d = putGroup(d, "area", ["Sales"], { desc: "Selling." });
  d = putGroup(d, "area", ["Risk"], { desc: "Losing." });
  /* the owner moved up onto the area, the area's description down onto the term */
  const up = { ...shape, levels: [{ ...area, fields: [{ key: "owner", name: "Owner", type: "string", role: "owner" }] }], fields: [shape.fields[0], { key: "desc", name: "Description", type: "string", role: "" }] };
  const r = reshape(d, up, 2);
  assert.deepEqual(groupValues(r, "area", ["Sales"]), { owner: "Finance" }, "the owner most of its terms have");
  assert.deepEqual(groupValues(r, "area", ["Risk"]), { owner: "Risk" });
  assert.deepEqual(r.records.map((x) => x.values.desc), ["Selling.", "Selling.", "Selling.", "Losing."], "each term its group's description");
  assert.ok(r.records.every((x) => x.values.owner === undefined), "the owner no longer the term's");
  /* and back: the owner each term's again (its group's), the description the area's again */
  const back = reshape(r, shape, 3);
  assert.deepEqual(back.records.map((x) => x.values.owner), ["Finance", "Finance", "Finance", "Risk"]);
  assert.deepEqual(groupValues(back, "area", ["Sales"]), { desc: "Selling." });
  /* a field taken away takes its values with it */
  const gone = reshape(d, { ...shape, fields: [shape.fields[0]] }, 4);
  assert.ok(gone.records.every((x) => x.values.owner === undefined));
});

test("the file of version 5: one tree of fields; each level a group field holding its own and the level under it, the term a field where it is", () => {
  const shape = {
    levels: [{ key: "area", name: "Subject area", type: "object", fields: [{ key: "def", name: "Definition", type: "string", role: "about" }] }, { key: "subject", name: "Subject", type: "array", fields: [] }],
    top: [{ key: "owner", name: "Owner", type: "string", role: "owner" }], termAt: 1, termLabel: "Term",
    fields: [{ key: "about", name: "Definition", type: "string", role: "about" }, { key: "src", name: "Source", type: "object", role: "", children: [{ key: "sys", name: "System", type: "string", role: "" }] }],
  };
  let d = putRecord(newDictionary("E", shape, 1), { path: ["Actuarial", "Ratemaking"], name: "Pure Premium", values: { about: "Losses per unit of exposure.", src: { sys: "CDW" } } }, 2);
  d = putGroup(d, "area", ["Actuarial"], { def: "The pricing and reserving of insurance." }, 3);
  const file = dictionaryJson(d);
  assert.equal(file.version, 5);
  for (const k of ["levels", "termAt", "termLabel", "top"]) assert.ok(!(k in file), `no ${k}`);
  const [owner, area] = file.fields;
  assert.deepEqual([owner.key, area.key, area.role, area.type], ["owner", "area", "group", "object"]);
  const [def, subject] = area.fields;
  assert.deepEqual([def.key, subject.key, subject.role, subject.type], ["def", "subject", "group", "array"]);
  const [term] = subject.fields;
  assert.deepEqual([term.role, term.name, term.type, term.fields.map((f) => f.key)], ["term", "Term", "object", ["about", "src"]]);
  assert.deepEqual(term.fields[1].fields.map((f) => f.key), ["sys"], "an object's own fields under fields, as a level's");
  assert.ok(!("children" in term.fields[1]));
  /* read back as it was */
  const back = dictionaryFromJson(JSON.parse(JSON.stringify(file)), 4);
  assert.deepEqual([back.levels.map((l) => [l.key, l.type, l.fields.map((f) => f.key)]), back.kinds[0].at, back.kinds[0].name, back.top.map((f) => f.key), back.kinds[0].fields.map((f) => f.key), back.kinds[0].fields[1].children.map((c) => c.key)],
    [[["area", "object", ["def"]], ["subject", "array", []]], 1, "Term", ["owner"], ["about", "src"], ["sys"]]);
  assert.deepEqual(back.records[0].values, d.records[0].values);
  assert.deepEqual(groupValues(back, "area", ["Actuarial"]), { def: "The pricing and reserving of insurance." });
  /* the term moved up to the first level, or to the top, by where it is put in the file */
  const moved = JSON.parse(JSON.stringify(file));
  moved.fields[1].fields.unshift(moved.fields[1].fields[1].fields.pop());
  assert.equal(dictionaryFromJson(moved).kinds[0].at, 0);
  const atTop = JSON.parse(JSON.stringify(file));
  atTop.fields.push(atTop.fields[1].fields[1].fields.pop());
  assert.equal(dictionaryFromJson(atTop).kinds[0].at, -1);
});

test("a file of version 5: a level holding two levels is refused; two kinds are read, each where it is", () => {
  const group = (key, fields = []) => ({ key, name: key, type: "object", role: "group", fields });
  const term = { key: "term", name: "Term", type: "object", role: "term", fields: [] };
  assert.throws(() => dictionaryFromJson({ fuzzydocs: "dictionary", version: 5, name: "x", fields: [group("a", [group("b", [term]), group("c")])] }), (e) => e instanceof ShapeRefusal && e.why === "branch");
  /* two kinds, at the top and on a level: both kept, each where it is */
  const two = dictionaryFromJson({ fuzzydocs: "dictionary", version: 5, name: "x", fields: [term, group("a", [{ ...term, key: "code", name: "Code" }])] });
  assert.deepEqual(two.kinds.map((k) => [k.key, k.name, k.at]), [["term", "Term", -1], ["code", "Code", 0]]);
});

test("a file of version 4 (levels listed, the term a field on its level) is still read", () => {
  const v4 = { fuzzydocs: "dictionary", version: 4, name: "Four", fields: [],
    levels: [{ key: "l1", name: "대분류", type: "object", fields: [{ key: "term", name: "용어", type: "object", role: "term", fields: [{ key: "about", name: "정의", type: "string", role: "about" }] }] }, { key: "l2", name: "중분류", type: "object", fields: [] }],
    records: [{ id: 0, path: ["영업"], name: "매출액", values: { about: "팔아서 번 돈" } }] };
  const d = dictionaryFromJson(v4, 1);
  assert.deepEqual([d.levels.map((l) => l.key), d.kinds[0].at, d.kinds[0].name], [["l1", "l2"], 0, "용어"]);
  assert.equal(dictionaryTerms(d)[0].about, "팔아서 번 돈");
});

test("a file of version 3 (termAt, termLabel, top, the term's fields apart) is still read", () => {
  const v3 = { fuzzydocs: "dictionary", version: 3, name: "Old", levels: [{ key: "l1", name: "대분류", type: "object", fields: [] }], top: [], termAt: 0, termLabel: "용어",
    fields: [{ key: "about", name: "정의", type: "string", role: "about" }, { key: "o", name: "출처", type: "object", role: "", children: [{ key: "s", name: "시스템", type: "string", role: "" }] }],
    records: [{ id: 0, path: ["영업"], name: "매출액", values: { about: "팔아서 번 돈" } }] };
  const d = dictionaryFromJson(v3, 1);
  assert.deepEqual([d.kinds[0].at, d.kinds[0].name, d.kinds[0].fields.map((f) => f.key), d.kinds[0].fields[1].children.map((c) => c.key)], [0, "용어", ["about", "o"], ["s"]]);
  assert.equal(dictionaryTerms(d)[0].about, "팔아서 번 돈");
});

test("kinds of entries: each on its level with its own fields; records of each, read as terms; kept in the file and back", () => {
  const shape = {
    levels: [{ key: "area", name: "Subject area", type: "object", fields: [] }, { key: "subject", name: "Subject", type: "object", fields: [] }],
    kinds: [
      { key: "term", name: "Term", at: 1, fields: [{ key: "about", name: "Definition", type: "string", role: "about" }, { key: "syn", name: "Synonyms", type: "array", role: "synonyms" }] },
      { key: "code", name: "Code value", at: 0, fields: [{ key: "about", name: "Meaning", type: "string", role: "about" }, { key: "sys", name: "System", type: "string", role: "" }] },
    ],
  };
  let d = newDictionary("E", shape, 1);
  d = putRecord(d, { kind: "term", path: ["Actuarial", "Ratemaking"], name: "Pure Premium", values: { about: "Losses per exposure.", syn: "risk premium", sys: "dropped" } });
  d = putRecord(d, { kind: "code", path: ["Actuarial", "dropped"], name: "PP01", values: { about: "Pure premium, gross", sys: "CDW", syn: "dropped" } });
  assert.deepEqual(d.records.map((r) => [r.kind, r.path, Object.keys(r.values)]), [["term", ["Actuarial", "Ratemaking"], ["about", "syn"]], ["code", ["Actuarial"], ["about", "sys"]]]);
  /* an entry edited keeps its kind */
  d = putRecord(d, { id: 1, path: ["Actuarial"], name: "PP01", values: { sys: "ODS" } });
  assert.equal(d.records[1].kind, "code");
  const terms = dictionaryTerms(d);
  assert.deepEqual(terms.map((t) => [t.kind, t.path, t.about, t.synonyms, t.extra]), [["term", ["Actuarial", "Ratemaking"], "Losses per exposure.", ["risk premium"], {}], ["code", ["Actuarial"], "", [], { System: "ODS" }]]);
  /* the layers each kind's place runs through; the tree's down to the deepest */
  assert.deepEqual([termLevels(d, "term").length, termLevels(d, "code").length, termLevels(d).length], [2, 1, 2]);
  /* the file: both kinds where they are, and every record's kind */
  const file = dictionaryJson(d);
  const area = file.fields[0];
  assert.deepEqual(area.fields.map((f) => [f.key, f.role]), [["code", "term"], ["subject", "group"]]);
  assert.deepEqual(area.fields[1].fields.map((f) => [f.key, f.role]), [["term", "term"]]);
  const back = dictionaryFromJson(JSON.parse(JSON.stringify(file)), 2);
  assert.deepEqual(back.kinds.map((k) => [k.key, k.name, k.at, k.fields.map((f) => f.key)]), [["code", "Code value", 0, ["about", "sys"]], ["term", "Term", 1, ["about", "syn"]]]);
  assert.deepEqual(back.records.map((r) => [r.kind, r.name]), [["term", "Pure Premium"], ["code", "PP01"]]);
  /* rows pasted for a kind are of it */
  const pasted = recordsFromPaste(d, "Subject area\tCode value\tSystem\nClaims\tCL02\tCDW", 3, "code");
  assert.deepEqual(pasted.dict.records.at(-1), { id: 2, kind: "code", path: ["Claims"], name: "CL02", values: { sys: "CDW" } });
});

test("reshaped with kinds: a kind moved to another level, a field moved from a kind onto a level, a kind taken away with its entries", () => {
  const level = (key, fields = []) => ({ key, name: key, type: "object", fields });
  let d = newDictionary("E", { levels: [level("area"), level("subject")], kinds: [
    { key: "term", name: "Term", at: 1, fields: [{ key: "owner", name: "Owner", type: "string", role: "owner" }] },
    { key: "code", name: "Code", at: 1, fields: [] },
  ] }, 1);
  d = putRecord(d, { kind: "term", path: ["A", "S1"], name: "t1", values: { owner: "Pricing" } });
  d = putRecord(d, { kind: "term", path: ["A", "S1"], name: "t2", values: { owner: "Pricing" } });
  d = putRecord(d, { kind: "code", path: ["A", "S2"], name: "c1", values: {} });
  /* the owner moved onto the subject; the code kind moved up to the area */
  const r = reshape(d, { levels: [level("area"), level("subject", [{ key: "owner", name: "Owner", type: "string", role: "owner" }])], kinds: [{ key: "term", name: "Term", at: 1, fields: [] }, { key: "code", name: "Code", at: 0, fields: [] }] }, 2);
  assert.deepEqual(groupValues(r, "subject", ["A", "S1"]), { owner: "Pricing" }, "the value most of its entries had");
  assert.deepEqual(r.records.map((x) => [x.name, x.path, x.values]), [["t1", ["A", "S1"], {}], ["t2", ["A", "S1"], {}], ["c1", ["A"], {}]]);
  assert.deepEqual(r.records[2].held, { subject: "S2" }, "its subject kept, should it go back down");
  /* the code kind taken away: its entries go with it */
  const gone = reshape(r, { levels: r.levels, kinds: [r.kinds[0]] }, 3);
  assert.deepEqual(gone.records.map((x) => x.name), ["t1", "t2"]);
});

test("a dictionary of the earlier version: its one term its one kind, keyed term, and every record of it", () => {
  const v3 = { id: "d", name: "old", version: 3, levels: [{ key: "l1", name: "대분류", type: "object", fields: [] }], top: [], termAt: 0, termLabel: "용어", fields: [{ key: "about", name: "정의", type: "string", role: "about" }], records: [{ id: 0, path: ["영업"], name: "매출", values: { about: "x" } }], groups: [] };
  const d = upgrade(v3);
  assert.deepEqual([d.version, d.kinds, d.records[0].kind, "termAt" in d, "fields" in d], [4, [{ key: "term", name: "용어", at: 0, fields: [{ key: "about", name: "정의", type: "string", role: "about" }] }], "term", false, false]);
  assert.equal(upgrade(d), d);
});
