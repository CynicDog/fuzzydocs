// SPDX-License-Identifier: Apache-2.0
// A folder walked when the browser refuses some of it (src/page/infrastructure/files/files.js): as Chromium on Windows
// does for a path past 260 characters, or a OneDrive file not on the computer. The rest is listed; the refused named.

import assert from "node:assert/strict";
import { test } from "node:test";
import { folderFromDrop, folderFromHandle } from "../../../../src/page/infrastructure/files/index.js";

const malformed = () => Object.assign(new Error("A URI supplied to the API was malformed, or the resulting Data URL has exceeded the URL length limitations for Data URLs."), { name: "EncodingError" });
const fileOf = (name) => ({ name, size: 3, lastModified: 1 });

/* webkitGetAsEntry's entries: a file gives its File or refuses; a folder lists its entries in batches or refuses */
const fileEntry = (name, bad = false) => ({ isDirectory: false, name, file: (ok, no) => (bad ? no(malformed()) : ok(fileOf(name))) });
const dirEntry = (name, children, bad = false) => ({
  isDirectory: true, name,
  createReader: () => { let given = false; return { readEntries: (ok, no) => { if (bad) return no(malformed()); const batch = given ? [] : children; given = true; ok(batch); } }; },
});
const dropOf = (...entries) => ({ items: entries.map((e) => ({ kind: "file", webkitGetAsEntry: () => e })), files: [] });

test("a dropped folder: a file and a folder the browser refuses are left out and named, the rest listed", async () => {
  const f = await folderFromDrop(dropOf(dirEntry("Shared", [
    fileEntry("a.docx"),
    fileEntry("very long name.xlsx", true),
    dirEntry("deep", [fileEntry("c.md")], true),
    dirEntry("ok", [fileEntry("b.pdf")]),
  ])));
  assert.equal(f.root, "Shared");
  assert.deepEqual(f.records.map((r) => r.path), ["a.docx", "ok/b.pdf"]);
  assert.deepEqual(f.refused.map((r) => r.path), ["very long name.xlsx", "deep/"]);
  assert.match(f.refused[0].why, /^EncodingError: A URI supplied/);
});

test("a dropped folder the browser refuses whole: nothing listed, the refusal kept to tell", async () => {
  const f = await folderFromDrop(dropOf(dirEntry("Shared", [], true)));
  assert.deepEqual([f.records.length, f.refused.length], [0, 1]);
});

test("a picked folder: a file whose getFile fails and a folder that cannot be listed are left out, named", async () => {
  const file = (name, bad = false) => ({ kind: "file", name, getFile: async () => { if (bad) throw malformed(); return fileOf(name); } });
  const dir = (name, children, bad = false) => ({ kind: "directory", name, async *values() { if (bad) throw malformed(); yield* children; } });
  const f = await folderFromHandle(dir("Shared", [file("a.docx"), file("b.xlsx", true), dir("deep", [file("c.md")], true), dir("ok", [file("d.pdf")])]));
  assert.deepEqual(f.records.map((r) => r.path), ["a.docx", "ok/d.pdf"]);
  assert.deepEqual(f.refused.map((r) => r.path), ["b.xlsx", "deep/"]);
});
