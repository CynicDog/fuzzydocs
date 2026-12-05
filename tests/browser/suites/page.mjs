// SPDX-License-Identifier: Apache-2.0
// The page from file://: it opens with no error, reads the sample folder, lists it, searches it with a typo and in
// Korean, speaks Korean to a Korean browser and English when switched, and has no serious accessibility violation.
import assert from "node:assert/strict";
import AxeBuilder from "@axe-core/playwright";
import { openPage, openSample } from "../launcher.mjs";

/** How many documents the filters leave shown. */
const shownCount = (page) => page.evaluate(() => FUZZYDOCS.app.corpus.docs.filter((_d, i) => FUZZYDOCS.app.visible(i)).length);

export const tests = [
  ["Home opens with no error and says what the page does", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    assert.equal(await page.textContent(".herosub"), "Find anything in your documents, and see which ones belong together.");
    assert.ok(await page.isVisible("#homeopenbtn"));
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["the sample folder is read: 14 documents, 3 unreadable, Home listing them", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await openSample(page, { home: true });
    const facts = await page.evaluate(() => {
      const c = FUZZYDOCS.app.corpus;
      return { docs: c.docs.length, unreadable: c.docs.filter((d) => d.unreadable).length, edges: c.edges.length, view: FUZZYDOCS.app.state.view };
    });
    assert.deepEqual(facts, { docs: 14, unreadable: 3, edges: 14, view: "home" });
    assert.equal(await page.locator("#home #listview .doccard").count(), 14);
    assert.equal(await page.locator("#navbar button").count(), 3, "Home, Graph and Terms");
    assert.match(await page.textContent("#fileline"), /14 documents in sample/);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["Home lists every document and a row opens it in the graph; a type unticked hides its documents", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await openSample(page, { home: true });
    await page.click('#listview .doccard:has-text("interview-notes.txt")');
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.state.view), "graph");
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.corpus.docs[FUZZYDOCS.app.state.selected].name), "interview-notes.txt");
    await page.click('#glegend button[data-family="word"]');
    assert.equal(await shownCount(page), 10);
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
    await openSample(page, { home: true });
    assert.deepEqual(await serious(), []);
    await context.close();
  }],
  ["the folder tree: every level, the keyboard opens and picks, a folder filters the list to its subtree", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await openSample(page);
    const items = () => page.$$eval("#sidetree li[role=treeitem]:not(.tfile)", (els) => els.map((e) => e.dataset.path + "=" + e.querySelector(":scope > .trow .n").textContent));
    assert.deepEqual(await items(), ["=14", "고객=3", "보관=3", "재무=5", "채용=3"]);
    await page.focus('#sidetree li[data-path=""]');
    for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowRight");
    assert.ok((await items()).includes("재무/보고서=1"), (await items()).join(" "));
    assert.equal(await page.getAttribute('#sidetree li[data-path="재무"]', "aria-expanded"), "true");
    await page.keyboard.press("Enter");
    assert.equal(await shownCount(page), 5);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    assert.equal(await shownCount(page), 1);
    await page.click('#sidetree li[data-path=""] > .trow');
    assert.equal(await shownCount(page), 14);
    await context.close();
  }],
  ["the side tree holds folders and files; a file row selects it", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await openSample(page);
    await page.click('#sidetree li[data-path="채용"] > .trow .tchev');
    const files = await page.$$eval('#sidetree li[data-path="채용"] li.tfile .tname', (els) => els.map((e) => e.textContent));
    assert.deepEqual(files, ["candidates.tsv", "Hiring plan 2027.pptx", "interview-notes.txt"]);
    assert.equal(await page.locator("#sidetree canvas").count(), 0, "no arcs in the side tree");
    await page.click('#sidetreetools button[data-all="expand"]');
    assert.equal(await page.locator('#sidetree li[aria-expanded="false"]').count(), 0, "every folder open");
    assert.equal(await page.locator("#sidetree li.tfile").count(), 14, "every file shown");
    assert.equal(await page.textContent('#sidetreetools button[data-all="expand"]'), "Expand all");
    await page.click('#sidetreetools button[data-all="collapse"]');
    assert.equal(await page.locator('#sidetree li[aria-expanded="true"]').count(), 0, "every folder closed");
    await page.click('#sidetree li[data-path="채용"] > .trow .tchev');
    await page.click('#sidetree li.tfile:has-text("interview-notes.txt") > .trow');
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.corpus.docs[FUZZYDOCS.app.state.selected].name), "interview-notes.txt");
    assert.equal(await page.getAttribute('#sidetree li.tfile:has-text("interview-notes.txt")', "aria-selected"), "true");
    assert.ok((await page.locator('#sidetree li.tfile.near').count()) >= 2, "its related files marked");
    /* selected in the graph, a file in a closed folder is shown: its folder opened */
    await page.evaluate(() => FUZZYDOCS.app.select(FUZZYDOCS.app.corpus.docs.findIndex((d) => d.name === "customers.csv")));
    assert.equal(await page.getAttribute('#sidetree li[data-path="고객"]', "aria-expanded"), "true");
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
  ["Ask: the search box's second mode; a question becomes a search, the next builds on its answer; widened by the dictionary", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await openSample(page);
    assert.equal(await page.locator("#ask").count(), 0, "no corner of its own");
    await page.evaluate(() => FUZZYDOCS.app.setView("home"));
    const box = "#homesearch";
    assert.equal(await page.getAttribute(`${box} .srchmode button[data-mode="search"]`, "aria-pressed"), "true", "Search by default");
    assert.ok(await page.isHidden(`${box} .askthread`));
    await page.click(`${box} .srchmode button[data-mode="ask"]`);
    assert.equal(await page.getAttribute(`${box} .srchmode button[data-mode="ask"]`, "aria-pressed"), "true");
    assert.ok(await page.isVisible(`${box} .askthread`), "the hello");
    const ask = async (q) => { await page.fill(`${box} .srchq`, q); await page.keyboard.press("Enter"); return page.locator(`${box} .askmsg.bot`).last(); };
    let a = await ask("Where are the interview notes?");
    assert.match(await a.textContent(), /interview-notes\.txt/);
    a = await ask("채용 파일 몇 개야?");
    assert.match(await a.textContent(), /3/);
    /* the next turn builds on the answer before: its documents, of one kind */
    a = await ask("그 중 파워포인트만");
    assert.match(await a.textContent(), /Hiring plan 2027\.pptx/);
    assert.doesNotMatch(await a.textContent(), /candidates\.tsv/);
    /* the dialog's box shares the mode and the conversation */
    await page.keyboard.press("Control+k");
    assert.equal(await page.getAttribute('#dlgsearch .srchmode button[data-mode="ask"]', "aria-pressed"), "true");
    assert.ok((await page.locator("#dlgsearch .askmsg.me").count()) >= 3);
    await page.click('#dlgsearch [data-ask="reset"]');
    assert.equal(await page.locator("#dlgsearch .askmsg.me").count(), 0);
    await page.keyboard.press("Escape");
    /* with the dictionary: 매출액 is a synonym of 매출, and the question finds the documents holding 매출 */
    await page.evaluate(() => FUZZYDOCS.app.setView("terms"));
    await page.click('#termsview button[data-act="new"]');
    await page.click('#termsview button[data-start="sample"]');
    await page.click('#termsview button[data-act="sample"]');
    await page.evaluate(() => FUZZYDOCS.app.setView("home"));
    a = await ask("3분기 매출액 목표는 어디 있어?");
    assert.match(await a.textContent(), /2026 예산 계획/);
    await a.locator(".asklink[data-light]").click();
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.state.view), "graph");
    assert.ok(await page.evaluate(() => FUZZYDOCS.app.state.matches && FUZZYDOCS.app.state.matches.size > 0));
    /* back to Search: typing searches again */
    await page.evaluate(() => FUZZYDOCS.app.setView("home"));
    await page.click(`${box} .srchmode button[data-mode="search"]`);
    assert.ok(await page.isHidden(`${box} .askthread`));
    await page.fill(`${box} .srchq`, "interview");
    assert.ok((await page.locator(`${box} .srcho`).count()) > 0);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["the space of meaning is made when a folder is read, and made again with the dictionary's terms folded in", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await openSample(page);
    assert.ok(await page.evaluate(() => !!FUZZYDOCS.app.corpus.lsa), "made");
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.corpus.fold.size), 0);
    await page.evaluate(() => FUZZYDOCS.app.setView("terms"));
    await page.click('#termsview button[data-act="new"]');
    await page.click('#termsview button[data-start="sample"]');
    await page.click('#termsview button[data-act="sample"]');
    assert.ok(await page.evaluate(() => FUZZYDOCS.app.corpus.fold.size > 0), "the dictionary folded in");
    assert.ok(await page.evaluate(() => Array.isArray(FUZZYDOCS.app.corpus.searchFused("interview", 10))));
    await page.click('#termsview button[data-act="delete"]');
    await page.click('#termsview button[data-act="delete"]');
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.corpus.fold.size), 0, "deleted, unfolded");
    assert.deepEqual(errors, []);
    await context.close();
  }],
];
