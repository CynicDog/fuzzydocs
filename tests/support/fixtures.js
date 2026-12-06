// SPDX-License-Identifier: Apache-2.0
// The test drive (tools/fixtures/make.mjs writes it), read as the page is handed its files.

import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const SAMPLE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "fixtures", "insurer", "testdrive");

/**
 * Every file under the test drive, as `{ path, name, size, modified, bytes }`, in path order.
 * @param {string} [root]
 */
export function sampleFiles(root = SAMPLE) {
  const out = [];
  const walk = (dir) => {
    for (const n of readdirSync(dir).sort()) {
      const f = path.join(dir, n);
      if (statSync(f).isDirectory()) walk(f);
      else out.push({ path: path.relative(root, f).split(path.sep).join("/"), name: n, size: statSync(f).size, modified: Date.UTC(2026, 2, 9), bytes: new Uint8Array(readFileSync(f)) });
    }
  };
  walk(root);
  return out;
}

/** One sample file by its path under the folder. */
export function sampleFile(rel) {
  const f = sampleFiles().find((x) => x.path === rel);
  if (!f) throw new Error("no sample file " + rel + "; run node tools/fixtures/make.mjs");
  return f;
}
