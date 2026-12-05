// SPDX-License-Identifier: Apache-2.0
// The corpus counted by the dictionary: a term's documents (its columns and its mentions); rows by the dictionary's
// layers down to its terms, opening and folding; columns by folder (opening to subfolders), kind or year; a document
// counted once for a row; the columns past the first few gathered; a cell's documents.
import assert from "node:assert/strict";
import { test } from "node:test";
import { columnIndex, columnPath, pivotCell, pivotTable, termUses } from "../../../../src/page/application/glossary/index.js";
import { Corpus } from "../../../../src/page/application/indexing/index.js";
import { termsOf } from "../../../../src/page/domain/text/index.js";

const table = (names) => [{ columns: names.map((name) => ({ name, type: "number" })), rows: [names.map(() => 1)] }];
async function folder() {
  const c = new Corpus();
  const docs = [
    ["영업/2025/실적.xlsx", "매출 실적 정리", table(["매출", "고객명"]), 2025],
    ["영업/2024/실적.xlsx", "작년 매출", table(["매출액"]), 2024],
    ["영업/메모.md", "고객 불만과 매출 이야기", [], 2025],
    ["인사/채용.md", "채용 계획", table(["직무"]), 2025],
  ];
  for (const [path, text, tables, year] of docs) c.add({ path, name: path.split("/").pop(), family: path.endsWith("md") ? "text" : "excel", meta: {}, text, tables, modified: Date.UTC(year, 2, 1) }, termsOf(text));
  await c.build({});
  const terms = [
    { id: 0, path: ["영업", "매출"], name: "매출", synonyms: ["매출액"], korean: "", formula: "", type: "", about: "" },
    { id: 1, path: ["영업", "고객"], name: "고객명", synonyms: ["고객"], korean: "", formula: "", type: "", about: "" },
    { id: 2, path: ["인사"], name: "직무", synonyms: [], korean: "", formula: "", type: "", about: "" },
  ];
  return { c, terms, uses: termUses(terms, c, columnIndex(c.docs)) };
}
const at = (c, name) => c.docs.findIndex((d) => d.path === name);

test("a term's documents: its columns, by any of its names, and its mentions in text", async () => {
  const { c, uses } = await folder();
  assert.deepEqual([...uses.get(0).columns.keys()].map((d) => c.docs[d].path).sort(), ["영업/2024/실적.xlsx", "영업/2025/실적.xlsx"]);
  assert.deepEqual([...uses.get(0).mentions].map((d) => c.docs[d].path).sort(), ["영업/2024/실적.xlsx", "영업/2025/실적.xlsx", "영업/메모.md"]);
  assert.deepEqual(columnPath({ path: "a/b/c.md" }, "folder"), ["a", "a/b"]);
  assert.deepEqual(columnPath({ path: "c.md" }, "folder"), ["."]);
});

test("rows by the dictionary's layers, opened to its terms; columns by folder, opened to subfolders; a document once a row", async () => {
  const { c, terms, uses } = await folder();
  const levels = [{ name: "대분류" }, { name: "중분류" }];
  let t = pivotTable({ levels, terms, uses, docs: c.docs });
  assert.deepEqual(t.rows.map((r) => [r.label, r.total]), [["영업", 3], ["인사", 1]], "영업: three documents, each once");
  assert.deepEqual(t.cols.map((x) => x.key), ["영업", "인사"]);
  assert.equal(t.rows[0].values.get("영업"), 3);
  /* opened: 영업 › 매출, 고객; 매출 › its term; 영업 the column › its subfolders */
  t = pivotTable({ levels, terms, uses, docs: c.docs, rowsOpen: new Set(["영업", "영업\u0000매출"]), colsOpen: new Set(["영업"]) });
  assert.deepEqual(t.rows.map((r) => [r.depth, r.label]), [[0, "영업"], [1, "매출"], [2, "매출"], [1, "고객"], [0, "인사"]]);
  assert.equal(t.rows[2].term, 0);
  assert.deepEqual(t.cols.map((x) => x.key), ["영업", "영업/2024", "영업/2025", "인사"]);
  assert.equal(t.rows[1].values.get("영업/2024"), 1);
  /* the columns measure counts columns; by kind */
  t = pivotTable({ levels, terms, uses, docs: c.docs, measure: "columns", dim: "family" });
  assert.equal(t.rows[0].values.get("excel"), 3, "매출 ×2 (매출, 매출액) and 고객명");
  /* the columns past the first gathered */
  t = pivotTable({ levels, terms, uses, docs: c.docs, maxCols: 1 });
  assert.deepEqual(t.cols.map((x) => x.key), ["영업", "\u0001rest"]);
  assert.equal(t.rows[1].values.get("\u0001rest"), 1);
  /* a cell's documents */
  const cell = pivotCell({ uses, docs: c.docs }, t.rows[0], { key: "영업" });
  assert.equal(cell[0], at(c, "영업/2025/실적.xlsx"), "the most used first");
  assert.equal(cell.length, 3);
});
