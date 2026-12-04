// SPDX-License-Identifier: Apache-2.0
// The vendored release is the release, unmodified: every file vendor/paris-parquet.sha256 lists is there with that
// SHA-256, and no other file is. tools/vendor/paris-parquet.mjs writes both; nothing else may change them.

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { ROOT } from "../../tools/build/compose.mjs";

function filesUnder(dir, base = dir) {
  const list = [];
  for (const name of readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) list.push(...filesUnder(full, base));
    else list.push(path.relative(base, full).split(path.sep).join("/"));
  }
  return list;
}

test("vendor/paris-parquet is the tagged release's files, each with its recorded SHA-256", () => {
  const dir = path.join(ROOT, "vendor", "paris-parquet");
  const listed = readFileSync(path.join(ROOT, "vendor", "paris-parquet.sha256"), "utf8").trim().split("\n").map((l) => l.split("  "));
  const version = readFileSync(path.join(ROOT, "vendor", "paris-parquet.version"), "utf8");
  assert.match(version, /^repository: metchurial\/paris-parquet\ntag: v\d+\.\d+\.\d+\ncommit: [0-9a-f]{40}\n/);
  assert.match(version, new RegExp("files: " + listed.length + "\\n"));
  assert.deepEqual(filesUnder(dir), listed.map(([, f]) => f));
  const changed = listed.filter(([sum, f]) => createHash("sha256").update(readFileSync(path.join(dir, f))).digest("hex") !== sum).map(([, f]) => f);
  assert.deepEqual(changed, []);
});
