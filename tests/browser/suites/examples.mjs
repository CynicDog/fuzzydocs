// SPDX-License-Identifier: Apache-2.0
// The page GitHub Pages serves: its example company folder opened by one button, with its dictionary, sensitive,
// permission and schema files; what the tour on Home says to try is there.
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { composePage } from "../../../tools/build/compose.mjs";

export const tests = [
  ["the example company folder: opened by one button, its queries read, its dictionary in use, its registry applied", async ({ browser }) => {
    const out = path.join(mkdtempSync(path.join(tmpdir(), "fuzzydocs-pages-")), "index.html");
    (await import("node:fs")).writeFileSync(out, composePage({ examples: path.join(import.meta.dirname, "../../../examples") }));
    const context = await browser.newContext({ locale: "en-US", viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    await page.goto("file://" + out);
    await page.click("#hometry button[data-try]");
    await page.waitForFunction(() => FUZZYDOCS.app.corpus && FUZZYDOCS.app.corpus.docs.filter((d) => d.sql).length === 4, null, { timeout: 120000 });
    const r = await page.evaluate(() => {
      const a = FUZZYDOCS.app;
      return { glossary: !!a.state.glossary, schema: a.schema && a.schema.size, suspects: a.privacy.suspects.map((s) => s.header), extracts: a.corpus.docs.flatMap((d) => (d.tables || []).filter((t) => t.db).map((t) => t.db.table)).sort(), errors: a.corpus.docs.filter((d) => d.sql).map((d) => d.sql.errors) };
    });
    assert.ok(r.glossary, "the dictionary in use");
    assert.equal(r.schema, 6);
    assert.deepEqual(r.suspects, ["메일주소"]);
    assert.deepEqual(r.extracts, ["CUSTOMERS", "ORDERS", "STAFF"]);
    assert.deepEqual(r.errors, [0, 0, 0, 0]);
    assert.match(await page.textContent("#hometry"), /What to try/);
    /* staff.csv masked; E1004's permission shows it */
    await page.click('#navbar button[data-view="graph"]');
    await page.evaluate(() => FUZZYDOCS.app.select(FUZZYDOCS.app.corpus.docs.findIndex((d) => d.path === "인사/staff.csv")));
    await page.click('#rtabs button[data-tab="content"]');
    assert.match(await page.textContent("#rbody"), /850315-•••••••/);
    await page.evaluate(() => FUZZYDOCS.app.actions.setPrivacy({ employeeId: "E1004" }));
    await page.evaluate(() => FUZZYDOCS.app.select(FUZZYDOCS.app.corpus.docs.findIndex((d) => d.path === "인사/staff.csv")));
    await page.click('#rtabs button[data-tab="content"]');
    assert.match(await page.textContent("#rbody"), /850315-1234567/);
    assert.deepEqual(errors, []);
    await context.close();
  }],
];
