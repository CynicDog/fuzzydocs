// SPDX-License-Identifier: Apache-2.0
// PDF read in the page's own code: Latin text through WinAnsi, Korean through a composite font's ToUnicode map,
// paragraphs by spacing, a TJ gap as a space, objects in an object stream, the info as meta; an encrypted file and a
// file that is not a PDF refused by name; a scan said to be one.

import assert from "node:assert/strict";
import { test } from "node:test";
import { extractFile } from "../../../../src/page/infrastructure/extract/index.js";
import { pdf } from "../../../../tools/fixtures/pdf.mjs";

const read = (name, bytes) => extractFile({ path: "p/" + name, name, size: bytes.length, modified: 0, bytes: new Uint8Array(bytes) });
const texts = (d) => d.blocks.map((s) => s.blocks.map((b) => b.text));

test("a page of Latin text and a page of Korean: each a section, its lines made paragraphs", async () => {
  const d = await read("report.pdf", pdf([["Quarterly budget report", "for the sales team.", "", "Revenue grew 12% (Q3)."], ["2026년 예산 계획", "부서별 예산을 정리한다.", "", "매출 목표: 4,800"]], { title: "예산 보고서", author: "Kim" }));
  assert.equal(d.unreadable, null);
  assert.equal(d.family, "pdf");
  assert.deepEqual(texts(d), [["Quarterly budget report for the sales team.", "Revenue grew 12% (Q3)."], ["2026년 예산 계획 부서별 예산을 정리한다.", "매출 목표: 4,800"]]);
  assert.equal(d.meta.title, "예산 보고서");
  assert.equal(d.meta.creator, "Kim");
  assert.equal(d.meta.modified, "2026-03-10T09:00:00Z");
  assert.match(d.text, /부서별 예산/);
});

test("a TJ with a wide gap reads as a space; content not compressed reads alike", async () => {
  const d = await read("tj.pdf", pdf([["Hello wide world"]], { tj: true, compress: false }));
  assert.deepEqual(texts(d), [["Hello wide world"]]);
});

test("objects packed in an object stream, with a cross-reference stream (PDF 1.5)", async () => {
  const d = await read("packed.pdf", pdf([["packed objects read", "고객 정보"]], { objstm: true, title: "묶음" }));
  assert.deepEqual(texts(d), [["packed objects read 고객 정보"]]);
  assert.equal(d.meta.title, "묶음");
});

test("refused by name: encrypted, not a PDF; a page of images only is a scan", async () => {
  assert.equal((await read("locked.pdf", pdf([["secret"]], { encrypt: true }))).unreadable.why, "protected");
  assert.equal((await read("fake.pdf", Buffer.from("not a pdf at all"))).unreadable.why, "damaged");
  const scan = await read("scan.pdf", pdf([null, null]));
  assert.equal(scan.unreadable, null);
  assert.deepEqual(scan.problems.map((p) => p.why), ["scanned"]);
});
