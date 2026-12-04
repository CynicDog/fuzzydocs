// SPDX-License-Identifier: Apache-2.0
// The link a note writes to a document: relative to the note's folder, each part encoded.

import assert from "node:assert/strict";
import { test } from "node:test";
import { relativePath } from "../../../../src/page/interface/write/index.js";

test("a link from a note's folder to a document, up and down the folders", () => {
  assert.equal(relativePath("재무", "재무/예산_집계.xlsx"), "%EC%98%88%EC%82%B0_%EC%A7%91%EA%B3%84.xlsx");
  assert.equal(relativePath("", "고객/customers.csv"), "%EA%B3%A0%EA%B0%9D/customers.csv");
  assert.equal(relativePath("채용/2027", "재무/plan a.docx"), "../../%EC%9E%AC%EB%AC%B4/plan%20a.docx");
  assert.equal(relativePath("재무/보고서", "재무/x.md"), "../x.md");
});
