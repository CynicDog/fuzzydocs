// SPDX-License-Identifier: Apache-2.0
// The page from file://: it opens with no error, reads the sample folder, lists it, searches it with a typo and in
// Korean, speaks Korean to a Korean browser and English when switched, and has no serious accessibility violation.
import assert from "node:assert/strict";
import AxeBuilder from "@axe-core/playwright";
import { openPage, openSample } from "../launcher.mjs";

export const tests = [
  ["Home opens with no error and says what the page does", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    assert.equal(await page.textContent(".herosub"), "Find anything in your documents, and see which ones belong together.");
    assert.ok(await page.isVisible("#homeopenbtn"));
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["the sample folder is read: 14 documents, 3 unreadable, the graph shown", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await openSample(page);
    const facts = await page.evaluate(() => {
      const c = FUZZYDOCS.app.corpus;
      return { docs: c.docs.length, unreadable: c.docs.filter((d) => d.unreadable).length, edges: c.edges.length, view: FUZZYDOCS.app.state.view };
    });
    assert.deepEqual(facts, { docs: 14, unreadable: 3, edges: 14, view: "graph" });
    assert.match(await page.textContent("#fileline"), /14 documents in sample/);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["the list shows every document; a type unticked hides its documents", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await openSample(page);
    await page.click('#navbar button[data-view="list"]');
    assert.equal(await page.locator("#listview tr.row").count(), 14);
    await page.uncheck('#side input[data-family="word"]');
    assert.equal(await page.locator("#listview tr.row").count(), 10);
    await context.close();
  }],
  ["search forgives a typo and reads Korean with its particle; Enter opens the document", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await openSample(page);
    await page.keyboard.press("Control+k");
    await page.keyboard.type("intervw");
    await page.waitForSelector("#dlgsearch .srcho");
    assert.equal(await page.textContent("#dlgsearch .srcho[aria-selected=true] .sl"), "interview-notes.txt");
    await page.fill("#dlgsearch .srchq", "예산을");
    await page.waitForFunction(() => document.querySelector("#dlgsearch .srcho .sl") && document.querySelector("#dlgsearch .srcho .sl").textContent.includes("예산"));
    await page.keyboard.press("Enter");
    const picked = await page.evaluate(() => FUZZYDOCS.app.corpus.docs[FUZZYDOCS.app.state.selected].name);
    assert.ok(picked.includes("예산"), picked);
    await context.close();
  }],
  ["a Korean browser gets Korean; Settings switches to English at once", async ({ browser }) => {
    const { page, context } = await openPage(browser, { locale: "ko-KR" });
    assert.equal(await page.textContent("#homeopenbtn"), "폴더 열기");
    await page.click("#setbtn");
    await page.click('#setbody button.choice[data-group="lang"][data-v="en"]');
    assert.equal(await page.textContent("#homeopenbtn"), "Open a folder");
    /* the language chosen stays pressed, though the settings were drawn again in English */
    assert.equal(await page.getAttribute('#setbody button.choice[data-group="lang"][data-v="en"]', "aria-checked"), "true");
    assert.equal(await page.getAttribute('#setbody button.choice[data-group="lang"][data-v="ko"]', "aria-checked"), "false");
    await page.click('#setbody button.choice[data-group="palette"][data-v="forest"]');
    assert.equal(await page.getAttribute("html", "data-palette"), "forest");
    assert.equal(await page.getAttribute('#setbody button.choice[data-group="palette"][data-v="forest"]', "aria-checked"), "true");
    assert.equal(await page.locator("#setbody select").count(), 0);
    await context.close();
  }],
  ["no serious or critical accessibility violation on Home and on the list", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    const serious = async () => (await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id + ": " + v.nodes.length);
    assert.deepEqual(await serious(), []);
    await openSample(page);
    await page.click('#navbar button[data-view="list"]');
    assert.deepEqual(await serious(), []);
    await context.close();
  }],
  ["the folder tree: every level, the keyboard opens and picks, a folder filters the list to its subtree", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await openSample(page);
    await page.click('#navbar button[data-view="list"]');
    const items = () => page.$$eval("#sidetree li[role=treeitem]", (els) => els.map((e) => e.dataset.path + "=" + e.querySelector(":scope > .trow .n").textContent));
    assert.deepEqual(await items(), ["=14", "고객=3", "보관=3", "재무=5", "채용=3"]);
    await page.focus('#sidetree li[data-path=""]');
    for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowRight");
    assert.ok((await items()).includes("재무/보고서=1"), (await items()).join(" "));
    assert.equal(await page.getAttribute('#sidetree li[data-path="재무"]', "aria-expanded"), "true");
    await page.keyboard.press("Enter");
    assert.equal(await page.locator("#listview tr.row").count(), 5);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    assert.equal(await page.locator("#listview tr.row").count(), 1);
    await page.click('#sidetree li[data-path=""] > .trow');
    assert.equal(await page.locator("#listview tr.row").count(), 14);
    await context.close();
  }],
  ["the search box's clear button sits at its end and clears it", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await openSample(page);
    await page.keyboard.press("Control+k");
    await page.keyboard.type("예산");
    const input = await page.locator("#dlgsearch .srchq").boundingBox(), x = await page.locator("#dlgsearch .srchx").boundingBox();
    assert.ok(input.x + input.width - (x.x + x.width) >= 6 && input.x + input.width - (x.x + x.width) <= 16, "near the end, inside");
    await page.click("#dlgsearch .srchx");
    assert.equal(await page.inputValue("#dlgsearch .srchq"), "");
    assert.equal(await page.locator("#openbtn").count(), 0, "no Open a folder in the bar");
    await context.close();
  }],
];
