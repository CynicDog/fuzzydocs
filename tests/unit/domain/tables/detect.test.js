// SPDX-License-Identifier: Apache-2.0
// Finding tables in a sheet: side by side, stacked, with a title, notes, a two-row header, a total row, a blank row
// inside, Excel's own tables, and what is no table.

import assert from "node:assert/strict";
import { test } from "node:test";
import { boxOf, detectTables, rangeOf, typesOfRows } from "../../../../src/page/domain/tables/index.js";

/**
 * A sheet from rows written as a picture: "" empty, a number or a date (2026-01-31) as itself, "**text" bold text,
 * "=n" a number made by SUM. `origin` places the picture at a cell.
 */
function sheet(picture, o = {}) {
  const [r0, c0] = o.at || [0, 0];
  const cells = [];
  picture.forEach((row, r) => {
    row.forEach((v, c) => {
    if (v === "" || v === null || v === undefined) return;
    const s = String(v);
    const cell = { r: r0 + r, c: c0 + c, v: s, kind: "text" };
    if (s.startsWith("**")) { cell.v = s.slice(2); cell.bold = true; } else if (s.startsWith("=")) { cell.v = s.slice(1); cell.kind = "number"; cell.sum = true; } else if (/^-?[\d,.]+%?$/.test(s)) cell.kind = "number";
    else if (/^\d{4}-\d{2}-\d{2}$/.test(s)) cell.kind = "date";
    cells.push(cell);
    });
  });
  return { name: o.name || "Sheet1", cells, merges: (o.merges || []).map(boxOf), excelTables: o.excelTables || [] };
}
const summary = (r) => r.tables.map((t) => [t.range, t.title, t.columns.map((c) => c.name + ":" + c.type).join(","), t.rows.length, t.total, t.notes.join("|")]);

test("A1 notation both ways", () => {
  assert.equal(rangeOf({ r0: 2, c0: 1, r1: 19, c1: 5 }), "B3:F20");
  assert.equal(rangeOf({ r0: 0, c0: 27, r1: 0, c1: 27 }), "AB1");
  assert.deepEqual(boxOf("$B$3:F20"), { r0: 2, c0: 1, r1: 19, c1: 5 });
  assert.deepEqual(boxOf("AB1"), { r0: 0, c0: 27, r1: 0, c1: 27 });
});

test("two tables side by side, a title over one, a note under it, a total row", () => {
  const s = sheet([
    ["2026 분기 매출 요약"],
    [],
    ["**부서", "**1분기", "**2분기", "", "**지역", "**매출"],
    ["영업부", "300", "320", "", "서울", "1,200"],
    ["개발부", "560", "600", "", "부산", "800"],
    ["합계", "=860", "=920", "", "대구", "400"],
    [],
    ["※ 단위: 백만원"],
  ]);
  assert.deepEqual(summary(detectTables(s)), [
    ["A3:C6", "2026 분기 매출 요약", "부서:text,1분기:number,2분기:number", 3, true, "※ 단위: 백만원"],
    ["E3:F6", "", "지역:text,매출:number", 3, false, ""],
  ]);
});

test("two tables stacked with no gap: split where a header follows numbers", () => {
  const s = sheet([
    ["품목", "수량", "단가"],
    ["볼펜", "10", "500"],
    ["노트", "5", "1,500"],
    ["**월", "**방문", "**구매"],
    ["1월", "120", "30"],
    ["2월", "140", "35"],
  ], { at: [4, 2] });
  const r = detectTables(s);
  assert.deepEqual(summary(r), [
    ["C5:E7", "", "품목:text,수량:number,단가:number", 2, false, ""],
    ["C8:E10", "", "월:text,방문:number,구매:number", 2, false, ""],
  ]);
});

test("a blank row inside a table does not split it; a blank row before a new header does", () => {
  const inside = sheet([
    ["이름", "점수"],
    ["가", "1"],
    ["나", "2"],
    [],
    ["다", "3"],
    ["라", "4"],
  ]);
  assert.deepEqual(summary(detectTables(inside)), [["A1:B6", "", "이름:text,점수:number", 5, false, ""]]);
  const apart = sheet([
    ["이름", "점수"],
    ["가", "1"],
    [],
    ["도시", "인구"],
    ["서울", "9,400"],
    ["부산", "3,300"],
  ]);
  assert.deepEqual(summary(detectTables(apart)).map((t) => t[0]), ["A1:B2", "A4:B6"]);
});

test("a two-row header under merged cells reads as group / name", () => {
  const s = sheet([
    ["", "상반기", "", "하반기", ""],
    ["지점", "1월", "2월", "7월", "8월"],
    ["강남", "10", "12", "15", "11"],
    ["판교", "8", "9", "10", "12"],
  ], { merges: ["B1:C1", "D1:E1"] });
  assert.deepEqual(detectTables(s).tables[0].columns.map((c) => c.name), ["지점", "상반기 / 1월", "상반기 / 2월", "하반기 / 7월", "하반기 / 8월"]);
});

test("Excel's own table is taken as Excel defines it, and its cells are no other table's", () => {
  const s = sheet([
    ["ID", "Name", "Due"],
    ["1", "audit", "2026-01-31"],
    ["2", "review", "2026-02-28"],
    ["", "", ""],
    ["loose", "note here please"],
  ], { excelTables: [{ ...boxOf("A1:C3"), name: "Tasks", headerRows: 1, totalsRows: 0, columns: ["ID", "Name", "Due"] }] });
  const r = detectTables(s);
  assert.deepEqual(summary(r), [["A1:C3", "Tasks", "ID:number,Name:text,Due:date", 2, false, "loose  note here please"]]);
  assert.equal(r.tables[0].source, "excel");
  assert.equal(r.tables[0].confidence, 1);
});

test("what is no table is a note: a lone number, a sentence, a 1-row strip", () => {
  const s = sheet([
    ["42"],
    [],
    [],
    ["This sheet was exported from the old system and checked by hand."],
    [],
    [],
    ["a", "b", "c"],
  ]);
  const r = detectTables(s);
  assert.deepEqual(r.tables, []);
  assert.deepEqual(r.notes, ["42", "This sheet was exported from the old system and checked by hand.", "a  b  c"]);
});

test("a text-only table with a sparse cell keeps its header and every row", () => {
  const s = sheet([
    ["name", "role", "stage"],
    ["A", "engineer", "final"],
    ["B", "", "phone"],
    ["C", "analyst", "screen"],
  ]);
  assert.deepEqual(summary(detectTables(s)), [["A1:C4", "", "name:text,role:text,stage:text", 3, false, ""]]);
});

test("the types of a text table's columns", () => {
  assert.deepEqual(typesOfRows([["영업부", "1,200", "2026-03-31", "TRUE"], ["개발부", "(3.5%)", "2026/04/01", "false"], ["인사부", "-", "2026-05-02", "true"]]), ["text", "number", "date", "bool"]);
});
