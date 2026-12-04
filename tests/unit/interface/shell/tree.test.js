// SPDX-License-Identifier: Apache-2.0
// The folder tree of a set of documents: every level, a folder's count its whole subtree's, its families counted.

import assert from "node:assert/strict";
import { test } from "node:test";
import { folderTree } from "../../../../src/page/interface/shell/index.js";

test("folders at every level, counted with their subfolders", () => {
  const root = folderTree([
    { path: "재무/보고서/a.xlsx", family: "excel" },
    { path: "재무/b.docx", family: "word" },
    { path: "재무/보고서/2026/c.pptx", family: "powerpoint" },
    { path: "고객/d.md", family: "text" },
    { path: "e.txt", family: "text" },
  ], "sample");
  assert.equal(root.count, 5);
  assert.deepEqual([...root.children.keys()].sort(), ["고객", "재무"]);
  const finance = root.children.get("재무");
  assert.equal(finance.count, 3);
  assert.equal(finance.path, "재무");
  const reports = finance.children.get("보고서");
  assert.deepEqual([reports.path, reports.depth, reports.count], ["재무/보고서", 2, 2]);
  assert.deepEqual(Object.fromEntries(reports.families), { excel: 1, powerpoint: 1 });
  assert.equal(reports.children.get("2026").path, "재무/보고서/2026");
});
