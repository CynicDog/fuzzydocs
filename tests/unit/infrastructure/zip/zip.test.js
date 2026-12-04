// SPDX-License-Identifier: Apache-2.0
// The zip reader against archives made by tools/fixtures/zip.mjs: deflated and stored, zip64, and the refusals.

import assert from "node:assert/strict";
import { test } from "node:test";
import { ReadRefusal } from "../../../../src/page/domain/document/index.js";
import { zipOpen, zipRead, zipText } from "../../../../src/page/infrastructure/zip/index.js";
import { zipFiles } from "../../../../tools/fixtures/zip.mjs";

const FILES = [["[Content_Types].xml", "<Types/>"], ["word/document.xml", "<w:document>고객 정보 " + "x".repeat(5000) + "</w:document>"]];

test("a deflated archive's entries are listed and read back as they were written", async () => {
  const zip = zipOpen(zipFiles(FILES));
  assert.deepEqual(zip.entries.map((e) => e.name), ["[Content_Types].xml", "word/document.xml"]);
  assert.equal(await zipText(zip, "word/document.xml"), FILES[1][1]);
  assert.equal(zip.byName.get("word/document.xml").method, 8);
});

test("a stored archive and a zip64 archive read the same", async () => {
  for (const o of [{ store: true }, { zip64: true }, { zip64: true, store: true }]) {
    const zip = zipOpen(zipFiles(FILES, o));
    assert.equal(await zipText(zip, "word/document.xml"), FILES[1][1], JSON.stringify(o));
  }
});

test("an archive with a comment after its end record is still found", async () => {
  const bytes = zipFiles(FILES);
  const withComment = Buffer.concat([bytes.subarray(0, bytes.length - 2), Buffer.from([5, 0]), Buffer.from("hello")]);
  assert.equal(await zipText(zipOpen(withComment), "[Content_Types].xml"), "<Types/>");
});

test("a truncated archive, a missing part and an encrypted entry are refused by name", async () => {
  const bytes = zipFiles(FILES);
  assert.throws(() => zipOpen(bytes.subarray(0, bytes.length - 30)), (e) => e instanceof ReadRefusal && e.why === "damaged");
  assert.throws(() => zipOpen(new Uint8Array(10)), (e) => e instanceof ReadRefusal && e.why === "damaged");
  const zip = zipOpen(bytes);
  await assert.rejects(zipRead(zip, "nope.xml"), (e) => e.why === "damaged");
  const locked = zipOpen(zipFiles(FILES, { encrypt: ["word/document.xml"] }));
  await assert.rejects(zipRead(locked, "word/document.xml"), (e) => e.why === "encrypted");
});

test("an entry that unpacks past the size its directory gives is refused", async () => {
  const bytes = Buffer.from(zipFiles(FILES));
  /* the central directory's uncompressed size of the second entry, made smaller than what the data unpacks to */
  const zip = zipOpen(bytes);
  zip.byName.get("word/document.xml").size = 100;
  await assert.rejects(zipRead(zip, "word/document.xml"), (e) => e.why === "too-large");
});
