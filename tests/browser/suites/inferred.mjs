// SPDX-License-Identifier: Apache-2.0
// A term's inferred mentions on its page: AR found in the receivables passages, apart from the exact mentions; dismissed
// and kept with the dictionary, the dismissal undone; confirmed as a synonym, after which it is an exact name, undone.

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { openPage } from "../launcher.mjs";

const receivablesFolder = () => {
  const dir = path.join(mkdtempSync(path.join(tmpdir(), "fuzzydocs-inferred-")), "finance");
  mkdirSync(dir);
  writeFileSync(path.join(dir, "close.md"), "# Month-end close\n\nThe AR ledger holds every open invoice. Accounts Receivable is reconciled to the general ledger, and the AR aging is reviewed by customer before the invoice run.\n");
  writeFileSync(path.join(dir, "collections.md"), "# Collections\n\nAR balances over 90 days go to collections; each invoice and its payment terms are checked against Accounts Receivable.\n");
  writeFileSync(path.join(dir, "memo.md"), "# Memo\n\nThese are the receivables we expect: they are due, and they are listed as they stand.\n");
  writeFileSync(path.join(dir, "headsets.md"), "# Headsets\n\nWe tried augmented reality (AR) headsets for the warehouse tour: AR worked, and the headsets were light.\n");
  return dir;
};
const DICTIONARY = [
  { 대분류: "Finance", 중분류: "Receivables", 소분류: "Ledger", 용어: "Accounts Receivable", 유사어: [] },
  { 대분류: "Finance", 중분류: "Receivables", 소분류: "Ledger", 용어: "Invoice", 유사어: [] },
  { 대분류: "Finance", 중분류: "Receivables", 소분류: "Ledger", 용어: "Payment Terms", 유사어: [] },
];

export const tests = [
  ["Inferred mentions: AR on Accounts Receivable's page, apart from its exact mentions; dismissed and undone; confirmed as a synonym and undone", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await page.setInputFiles("#picker", receivablesFolder());
    await page.waitForFunction(() => FUZZYDOCS.app.corpus && FUZZYDOCS.app.corpus.docs.length === 4, null, { timeout: 60000 });
    await page.click('#navbar button[data-view="terms"]');
    await page.click('#termsview button[data-act="new"]');
    await page.click('#termsview button[data-start="file"]');
    await page.setInputFiles('#termsview input[type="file"]', { name: "finance.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(DICTIONARY)) });
    await page.waitForFunction(() => document.querySelector("#termsview .tcount").textContent !== "");
    const id = await page.evaluate(() => FUZZYDOCS.app.state.glossary.terms.find((t) => t.name === "Accounts Receivable").id);
    await page.click(`#termsview .ttree [data-term="${id}"]`);
    const form = page.locator('#termsview .tinferred .tinf[data-inf-key="ar"]');
    await form.waitFor();
    /* found where the receivables are, in capitals, never in "are", nor where AR is augmented reality */
    assert.equal((await page.textContent("#termsview .tinferred h3 small")).trim(), "2");
    const where = await form.locator(".tinf-places .tdoc").allTextContents();
    assert.deepEqual(where.map((s) => s.trim()).sort(), ["close.md", "collections.md"]);
    assert.equal(await form.locator(".tinf-places mark").first().textContent(), "AR");
    assert.match(await form.locator(".tinf-ev").first().textContent(), /name in the passage/);
    /* apart from the exact mentions, which it does not change */
    /* each with its count after its name */
    const exact = async () => (await page.locator("#termsview .tmentions .tdoc").allTextContents()).map((s) => s.trim().replace(/\d+$/, "")).sort();
    assert.deepEqual(await exact(), ["close.md", "collections.md"]);

    /* dismissed: gone, kept with the dictionary; undone: back */
    await form.locator("button[data-inf-dismiss]").click();
    await page.waitForSelector("#termsview .tinferred .tinf-undo");
    assert.equal(await page.locator('#termsview .tinferred .tinf[data-inf-key="ar"]').count(), 0);
    const kept = () => page.evaluate(() => { const d = FUZZYDOCS.terms.list().find((x) => x.name === "finance"); return (d.dismissed || {})[FUZZYDOCS.app.state.glossary.terms.find((t) => t.name === "Accounts Receivable").record] || []; });
    assert.deepEqual(await kept(), ["ar"]);
    await page.click("#termsview .tinferred button[data-inf-undo]");
    await form.waitFor();
    assert.deepEqual(await kept(), []);

    /* confirmed: a synonym, an exact name from then on, no longer inferred; undone */
    await form.locator("button[data-inf-confirm]").click();
    await page.waitForFunction(() => FUZZYDOCS.app.state.glossary.terms.find((t) => t.name === "Accounts Receivable").synonyms.includes("AR"));
    await page.waitForSelector("#termsview .tinferred .tinf-undo");
    assert.equal(await page.locator('#termsview .tinferred .tinf[data-inf-key="ar"]').count(), 0);
    assert.match(await page.textContent("#termsview .tdef"), /AR/, "among its synonyms");
    await page.waitForFunction(() => document.querySelectorAll("#termsview .tmentions .tdoc").length > 2);
    assert.ok((await exact()).includes("headsets.md"), "an exact name counts wherever it is written");
    await page.click("#termsview .tinferred button[data-inf-undo]");
    await page.waitForFunction(() => FUZZYDOCS.app.state.glossary.terms.find((t) => t.name === "Accounts Receivable").synonyms.length === 0);
    await form.waitFor();
    assert.deepEqual(await exact(), ["close.md", "collections.md"]);
    assert.deepEqual(errors, []);
    await context.close();
  }],
];
