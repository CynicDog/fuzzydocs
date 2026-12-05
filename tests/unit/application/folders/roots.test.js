// SPDX-License-Identifier: Apache-2.0
// Folders opened one after another: the same folder again, a folder inside one open, a folder holding one open, and a
// stranger, told apart by name and contents; labels made unique; paths under their folder when more than one is open.
import assert from "node:assert/strict";
import { test } from "node:test";
import { allRecords, placeFolder, rootLabels } from "../../../../src/page/application/folders/index.js";

const root = (name, paths) => ({ name, records: paths.map((path) => ({ path, size: 1, modified: 1 })) });
const company = root("회사", ["영업/2025/a.xlsx", "영업/2025/b.docx", "영업/2024/c.md", "인사/채용/d.pdf", "e.txt"]);

test("a subfolder of an open folder is already there; its parent takes it in; the same folder is read again", () => {
  assert.deepEqual(placeFolder([company], root("2025", ["a.xlsx", "b.docx"])), { kind: "inside", root: 0, at: "영업/2025" });
  assert.deepEqual(placeFolder([company], root("영업", ["2025/a.xlsx", "2025/b.docx", "2024/c.md"])), { kind: "inside", root: 0, at: "영업" });
  /* the same folder with a file added and one gone is still itself */
  assert.deepEqual(placeFolder([company], root("회사", ["영업/2025/a.xlsx", "영업/2025/b.docx", "영업/2024/c.md", "인사/채용/d.pdf", "new.txt"])), { kind: "same", root: 0 });
  /* a parent opened after its child */
  const sales = root("영업", ["2025/a.xlsx", "2025/b.docx", "2024/c.md"]);
  assert.deepEqual(placeFolder([sales], company), { kind: "contains", within: [{ root: 0, at: "영업" }] });
});

test("a stranger is new: another folder, a folder of the same name holding other files, loose files", () => {
  assert.deepEqual(placeFolder([company], root("개인", ["x.md", "y.md"])), { kind: "new" });
  assert.deepEqual(placeFolder([company], root("2025", ["z.pptx", "w.pptx", "v.pptx"])), { kind: "new" }, "a 2025 with other files");
  assert.deepEqual(placeFolder([company], root("", ["a.xlsx"])), { kind: "new" });
  assert.deepEqual(placeFolder([], company), { kind: "new" });
});

test("labels unique; with more than one folder open, paths start with its label", () => {
  assert.deepEqual(rootLabels([{ name: "2025" }, { name: "x" }, { name: "2025" }]), ["2025", "x", "2025 (2)"]);
  assert.deepEqual(allRecords([company]).map((r) => r.path).slice(0, 1), ["영업/2025/a.xlsx"]);
  const two = allRecords([root("a", ["1.md"]), root("a", ["2.md"])]);
  assert.deepEqual(two.map((r) => r.path), ["a/1.md", "a (2)/2.md"]);
});
