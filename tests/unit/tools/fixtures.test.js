// SPDX-License-Identifier: Apache-2.0
// The committed test drive is what tools/fixtures/make.mjs writes: the same files, and in each zip the same entries
// with the same contents. A zip's bytes are not compared: another zlib may deflate the same contents differently.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { zipOpen, zipRead } from "../../../src/page/infrastructure/zip/index.js";
import { sampleFiles } from "../../support/fixtures.js";

/** A file as compared: a zip as its entries' names and contents, anything else as its bytes. */
async function contentsOf(f) {
  if (f.bytes[0] !== 0x50 || f.bytes[1] !== 0x4b) return Buffer.from(f.bytes).toString("base64");
  const zip = zipOpen(f.bytes);
  const out = [];
  for (const e of zip.entries) out.push(e.name + "=" + Buffer.from(await zipRead(zip, e)).toString("base64"));
  return out.join("\n");
}

test("fixtures/insurer/testdrive is current", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "fuzzydocs-"));
  try {
    const make = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "tools", "fixtures", "make.mjs");
    execFileSync(process.execPath, [make, dir], { stdio: "ignore" });
    const made = await Promise.all(sampleFiles(dir).map(async (f) => [f.path, await contentsOf(f)]));
    const kept = await Promise.all(sampleFiles().map(async (f) => [f.path, await contentsOf(f)]));
    assert.deepEqual(kept, made, "run node tools/fixtures/make.mjs and commit fixtures/insurer/testdrive");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
