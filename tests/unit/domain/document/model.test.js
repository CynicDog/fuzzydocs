// SPDX-License-Identifier: Apache-2.0
// Which files are listed and in which family, and the index's text of a document's blocks.

import assert from "node:assert/strict";
import { test } from "node:test";
import { isNumeric, kindOf, textOf } from "../../../../src/page/domain/document/index.js";

test("a file's family and how it is read come from its extension, in any case", () => {
  assert.deepEqual(kindOf("a/b/Report.DOCX"), { family: "word", how: "ooxml", ext: ".docx" });
  assert.deepEqual(kindOf("model.xlsm"), { family: "excel", how: "ooxml", ext: ".xlsm" });
  assert.deepEqual(kindOf("deck.ppsx"), { family: "powerpoint", how: "ooxml", ext: ".ppsx" });
  assert.deepEqual(kindOf("old.ppt"), { family: "powerpoint", how: "legacy", ext: ".ppt" });
  assert.deepEqual(kindOf("notes.md"), { family: "text", how: "plain", ext: ".md" });
  assert.deepEqual(kindOf("rows.tsv"), { family: "data", how: "plain", ext: ".tsv" });
  assert.deepEqual(kindOf("scan.PNG"), { family: "image", how: "image", ext: ".png" });
  assert.deepEqual(kindOf("report.pdf"), { family: "pdf", how: "pdf", ext: ".pdf" });
  assert.deepEqual(kindOf("session.jsonl"), { family: "chat", how: "chat", ext: ".jsonl" });
  assert.equal(kindOf("movie.mp4"), null);
  assert.equal(kindOf("~$Report.docx"), null);
  assert.equal(kindOf(".hidden.txt"), null);
  assert.equal(kindOf("README"), null);
});

test("the index's text holds headings, list items, table words and slide notes, not number-only cells", () => {
  const text = textOf([
    { type: "heading", level: 1, text: "Budget" },
    { type: "list", items: ["one", "two"] },
    { type: "table", rows: [["dept", "amount"], ["sales", "1,200"], ["dev", "(3.5%)"]] },
    { type: "section", role: "slide", title: "Slide", blocks: [{ type: "paragraph", text: "body" }], notes: "said aloud" },
  ], { title: "T" });
  assert.equal(text, "T\nBudget\none\ntwo\ndept amount\nsales\ndev\nSlide\nbody\nsaid aloud");
  assert.ok(isNumeric("1,200") && isNumeric("-3.5%") && isNumeric("(42)") && !isNumeric("3분기") && !isNumeric("v2"));
});
