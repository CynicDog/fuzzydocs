// SPDX-License-Identifier: Apache-2.0
// Runs every browser suite (a module under tests/browser/suites exporting `tests`, a list of [name, async (ctx)])
// in each browser chosen, and prints one line a test: ok, FAIL with why, or skip. Exits 1 when any failed.
//
//   npm run test:browser                      Chromium and WebKit
//   npm run test:browser -- --browsers webkit
import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { browsersChosen, launch } from "./launcher.mjs";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "suites");
const suites = readdirSync(dir).filter((f) => f.endsWith(".mjs")).sort();
let failed = 0, passed = 0;
for (const name of browsersChosen()) {
  const browser = await launch(name);
  for (const file of suites) {
    const { tests } = await import(pathToFileURL(path.join(dir, file)).href);
    for (const [title, fn] of tests) {
      try {
        await fn({ browser, browserName: name });
        passed++;
        console.log(`ok   ${name}  ${file}  ${title}`);
      } catch (e) {
        failed++;
        console.log(`FAIL ${name}  ${file}  ${title}\n     ${String((e && e.stack) || e).split("\n").slice(0, 14).join("\n     ")}`);
      }
    }
  }
  await browser.close();
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
