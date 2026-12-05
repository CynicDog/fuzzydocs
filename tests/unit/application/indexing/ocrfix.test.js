// SPDX-License-Identifier: Apache-2.0
// An image's OCR text corrected before the folder is indexed (#58): toward the other documents' words; the text as read
// kept; both forms searched; corrected again from the text as read; off when asked.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Corpus, correctOcr, passagesJsonl } from "../../../../src/page/application/indexing/index.js";
import { termsOf } from "../../../../src/page/domain/text/index.js";

const folder = () => {
  const c = new Corpus();
  const add = (path, family, lines) => { const blocks = lines.map((text) => ({ type: "paragraph", text })); const text = lines.join("\n"); c.add({ path, name: path, family, meta: {}, blocks, text, tables: [], unreadable: null }, termsOf(text)); };
  add("notes.txt", "text", ["The delivery schedule for the new release.", "Customer support update."]);
  add("shot.png", "image", ["The dehvery scheduIe for the new re|ease"]);
  return c;
};

test("corrected toward the folder's words; the text as read kept; both forms searched; done again from the text as read", async () => {
  const c = folder();
  const r = correctOcr(c, [], 1);
  assert.deepEqual(r, { docs: 1, fixes: 3 });
  const shot = c.docs[1];
  assert.equal(shot.blocks[0].text, "The delivery schedule for the new release");
  assert.deepEqual(shot.ocr.original, ["The dehvery scheduIe for the new re|ease"]);
  assert.deepEqual(shot.ocr.fixes.map((f) => f.from), ["dehvery", "scheduIe", "re|ease"]);
  await c.build({});
  const at = (q) => c.search(q).map((x) => c.docs[x.doc].path);
  assert.ok(at("delivery").includes("shot.png"));
  assert.ok(at("dehvery").includes("shot.png"), "the misread form found too");
  /* the passages export carries what was read and what it was put as */
  const line = passagesJsonl(c).trim().split("\n").map((l) => JSON.parse(l)).find((l) => l.file === "shot.png");
  assert.deepEqual(line.ocr[0], { read: "dehvery", as: "delivery" });
  /* off: the text as read */
  correctOcr(c, [], 0);
  assert.equal(c.docs.find((d) => d.path === "shot.png").blocks[0].text, "The dehvery scheduIe for the new re|ease");
});
