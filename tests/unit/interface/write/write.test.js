// SPDX-License-Identifier: Apache-2.0
// A written document's file name (src/page/interface/write/write.js): the name given, or the first line, made safe
// for a file and ending in .md unless it is .md or .txt already.

import assert from "node:assert/strict";
import { test } from "node:test";
import { docName } from "../../../../src/page/interface/write/index.js";

test("a written document's name: given, or its first line, safe for a file, as .md unless .md or .txt", () => {
  assert.equal(docName("", "# Storm claims: memo\nThe adjuster reported hail."), "Storm claims memo.md");
  assert.equal(docName("notes.txt", "anything"), "notes.txt");
  assert.equal(docName("회의록", "본문"), "회의록.md");
  assert.equal(docName("", "\n\n  a/b\\c?  \n"), "a b c.md");
  assert.equal(docName("", "   "), "untitled.md");
  assert.equal(docName("", "x".repeat(200)).length, 63);
});
