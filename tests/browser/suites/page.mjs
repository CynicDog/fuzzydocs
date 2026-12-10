// SPDX-License-Identifier: Apache-2.0
// The page from file://: it opens with no error, reads the test drive, lists it, searches it with a typo and in
// Korean, speaks Korean to a Korean browser and English when switched, and has no serious accessibility violation.
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { openPage, openSample, PAGE_URL } from "../launcher.mjs";

const SAMPLE_DICT = path.join(import.meta.dirname, "../../../fixtures/insurer/glossary.test.json");

/** How many documents the filters leave shown. */
const shownCount = (page) => page.evaluate(() => FUZZYDOCS.app.corpus.docs.filter((_d, i) => FUZZYDOCS.app.visible(i)).length);

export const tests = [
  ["Home opens with no error and says what the page does", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    assert.equal(await page.textContent(".herosub"), "Find anything in your documents, and see which ones belong together.");
    assert.ok(await page.isVisible("#openbtn"));
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["the test drive is read: 14 documents, 3 unreadable, Home listing them", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await openSample(page, { home: true });
    const facts = await page.evaluate(() => {
      const c = FUZZYDOCS.app.corpus;
      return { docs: c.docs.length, unreadable: c.docs.filter((d) => d.unreadable).length, edges: c.edges.length, view: FUZZYDOCS.app.state.view };
    });
    assert.deepEqual(facts, { docs: 14, unreadable: 3, edges: 14, view: "home" });
    /* Home is the search alone: no list of documents, no cards of the folder */
    assert.equal(await page.locator("#home .doccard").count(), 0);
    assert.equal(await page.locator("#homecards .card").count(), 0);
    assert.equal(await page.locator("#navbar button").count(), 3, "Home, Graph and Terms");
    assert.match(await page.textContent("#fileline"), /14 documents in testdrive/);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["a document picked from Home's search opens in the graph; a type unticked hides its documents", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await openSample(page, { home: true });
    await page.fill("#homesearch .srchq", "interview");
    await page.click('#homesearch .srcho:has-text("interview-notes.txt")');
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.state.view), "graph");
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.corpus.docs[FUZZYDOCS.app.state.selected].name), "interview-notes.txt");
    await page.click('#glegend button[data-family="word"]');
    assert.equal(await shownCount(page), 10);
    await context.close();
  }],
  ["Back and Forward stay in the page: Home, the graph with its document, a section of the IT meta, each kept in the address", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await openSample(page, { home: true });
    const at = () => page.evaluate(() => location.hash);
    const view = () => page.evaluate(() => FUZZYDOCS.app.state.view);
    const picked = () => page.evaluate(() => (FUZZYDOCS.app.state.selected >= 0 ? FUZZYDOCS.app.corpus.docs[FUZZYDOCS.app.state.selected].name : ""));
    assert.equal(await at(), "#/home");
    await page.fill("#homesearch .srchq", "interview");
    await page.click('#homesearch .srcho:has-text("interview-notes.txt")');
    await page.waitForFunction(() => location.hash.startsWith("#/graph/"));
    assert.match(decodeURIComponent(await at()), /interview-notes\.txt$/);
    await page.click('#navbar button[data-view="terms"]');
    await page.waitForFunction(() => location.hash.startsWith("#/terms"));
    await page.click("#termsview button[data-govsub]:nth-of-type(2)");
    await page.waitForFunction(() => /^#\/terms\/governance\/./.test(location.hash));
    const section = await at();
    await page.click("#termsview button[data-govsub]:nth-of-type(1)");
    await page.waitForFunction((s) => location.hash !== s, section);
    /* back: the section before, then the graph with its document, then Home */
    await page.goBack();
    await page.waitForFunction((s) => location.hash === s, section);
    assert.equal(await page.getAttribute("#termsview button[data-govsub]:nth-of-type(2)", "aria-pressed"), "true");
    await page.goBack();
    await page.goBack();
    await page.waitForFunction(() => FUZZYDOCS.app.state.view === "graph");
    assert.equal(await picked(), "interview-notes.txt");
    await page.goBack();
    await page.waitForFunction(() => FUZZYDOCS.app.state.view === "home");
    assert.equal(await at(), "#/home");
    /* forward again: the graph and its document */
    await page.goForward();
    await page.waitForFunction(() => FUZZYDOCS.app.state.view === "graph");
    assert.equal(await picked(), "interview-notes.txt");
    assert.equal(await view(), "graph");
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["the page opened at an address goes there: a section of the IT meta, or a document once its folder is read", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await page.goto(PAGE_URL + "#/terms/governance");
    await page.waitForFunction(() => FUZZYDOCS.app.state.view === "terms");
    await page.waitForFunction(() => document.querySelector('#termsview .tdict[data-dict="governance"].on'));
    await page.goto(PAGE_URL + "#/graph/" + encodeURIComponent("채용/interview-notes.txt"));
    await page.waitForFunction(() => FUZZYDOCS.app.state.view === "graph");
    await openSample(page, { home: true });
    await page.waitForFunction(() => FUZZYDOCS.app.state.selected >= 0);
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.corpus.docs[FUZZYDOCS.app.state.selected].name), "interview-notes.txt");
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["search forgives a typo and reads Korean with its particle; Enter opens the document", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await openSample(page);
    await page.keyboard.press("Control+k");
    await page.keyboard.type("intervw");
    await page.waitForSelector("#dlgsearch .srcho");
    assert.equal(await page.textContent("#dlgsearch .srcho[aria-selected=true] .sl"), "interview-notes.txt");
    await page.fill("#dlgsearch .srchq", "출재를");
    await page.waitForFunction(() => document.querySelector("#dlgsearch .srcho .sl") && document.querySelector("#dlgsearch .srcho .sl").textContent.includes("출재"));
    await page.keyboard.press("Enter");
    const picked = await page.evaluate(() => FUZZYDOCS.app.corpus.docs[FUZZYDOCS.app.state.selected].name);
    assert.ok(picked.includes("출재"), picked);
    await context.close();
  }],
  ["a Korean browser gets Korean; Settings switches to English at once", async ({ browser }) => {
    const { page, context } = await openPage(browser, { locale: "ko-KR" });
    assert.equal(await page.textContent("#openbtn"), "폴더 열기");
    await page.click("#setbtn");
    await page.click('#setbody button.choice[data-group="lang"][data-v="en"]');
    assert.equal(await page.textContent("#openbtn"), "Open a folder");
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
    assert.deepEqual(await items(), ["=14", "보관=3", "보상=3", "재보험=5", "채용=3"]);
    await page.focus('#sidetree li[data-path=""]');
    for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowRight");
    assert.ok((await items()).includes("재보험/보고서=1"), (await items()).join(" "));
    assert.equal(await page.getAttribute('#sidetree li[data-path="재보험"]', "aria-expanded"), "true");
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
    /* the row's empty right does nothing; its name picks it */
    await page.click('#sidetree li.tfile:has-text("interview-notes.txt") > .trow', { position: { x: 270, y: 10 } });
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.state.selected), -1);
    await page.click('#sidetree li.tfile:has-text("interview-notes.txt") > .trow .tname');
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.corpus.docs[FUZZYDOCS.app.state.selected].name), "interview-notes.txt");
    assert.equal(await page.getAttribute('#sidetree li.tfile:has-text("interview-notes.txt")', "aria-selected"), "true");
    assert.ok((await page.locator('#sidetree li.tfile.near').count()) >= 2, "its related files marked");
    /* selected in the graph, a file in a closed folder is shown: its folder opened */
    await page.evaluate(() => FUZZYDOCS.app.select(FUZZYDOCS.app.corpus.docs.findIndex((d) => d.name === "claimants.csv")));
    assert.equal(await page.getAttribute('#sidetree li[data-path="보상"]', "aria-expanded"), "true");
    await context.close();
  }],
  ["the search box's clear button sits at its end and clears it", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await openSample(page);
    await page.keyboard.press("Control+k");
    await page.keyboard.type("출재");
    const input = await page.locator("#dlgsearch .srchq").boundingBox(), x = await page.locator("#dlgsearch .srchx").boundingBox();
    assert.ok(input.x + input.width - (x.x + x.width) >= 6 && input.x + input.width - (x.x + x.width) <= 16, "near the end, inside");
    await page.click("#dlgsearch .srchx");
    assert.equal(await page.inputValue("#dlgsearch .srchq"), "");
    /* Open a folder sits in the bar, just left of Settings */
    const open = await page.locator("#openbtn").boundingBox(), set = await page.locator("#setbtn").boundingBox();
    assert.ok(open.x < set.x && set.x - (open.x + open.width) < 20 && Math.abs(open.y - set.y) < 6);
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
    /* an Enter while an input method composes (a Korean syllable half made) asks nothing */
    await page.fill(`${box} .srchq`, "담당");
    await page.evaluate((b) => document.querySelector(b + " .srchq").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", keyCode: 229, isComposing: true, bubbles: true })), box);
    assert.equal(await page.locator(`${box} .askmsg.me`).count(), 0, "nothing asked while composing");
    assert.equal(await page.inputValue(`${box} .srchq`), "담당");
    let a = await ask("Where are the interview notes?");
    /* once there is a conversation, the box is at its bottom; the question at the right with its time, the answer left */
    assert.ok(await page.evaluate((b) => document.querySelector(b + " .srchbox").parentElement.classList.contains("askslot"), box), "the box moved into the conversation");
    await page.waitForTimeout(350);
    const boxAt = await page.locator(`${box} .srchq`).boundingBox(), logAt = await page.locator(`${box} .asklog`).boundingBox();
    assert.ok(boxAt.y > logAt.y + logAt.height - 4, "the box under the conversation");
    assert.ok(await page.locator(`${box} .askturn.me time`).count() >= 1);
    const me = await page.locator(`${box} .askturn.me >> nth=0`).boundingBox(), bot = await page.locator(`${box} .askturn.bot >> nth=0`).boundingBox();
    assert.ok(me.x + me.width > bot.x + bot.width, "the question at the right");
    /* the conversations at the left */
    assert.ok((await page.locator(`${box} .askhist`).boundingBox()).x < logAt.x);
    /* the conversation reaches down to near the window's bottom */
    const th = await page.locator(`${box} .askthread`).boundingBox(), vh = page.viewportSize().height;
    assert.ok(th.y + th.height <= vh && th.y + th.height >= vh - 40, `to the window's bottom: ${th.y + th.height} of ${vh}`);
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
    /* the conversation stays in the history beside, and opens again: its questions asked again */
    assert.equal(await page.locator("#dlgsearch .askhist .askpast").count(), 1);
    assert.match(await page.textContent("#dlgsearch .askhist .askpast"), /interview notes/);
    await page.click("#dlgsearch .askhist .askpast");
    assert.equal(await page.locator("#dlgsearch .askmsg.me").count(), 3);
    assert.match(await page.locator("#dlgsearch .askmsg.bot").last().textContent(), /Hiring plan 2027\.pptx/);
    await page.click('#dlgsearch [data-ask="reset"]');
    await page.keyboard.press("Escape");
    /* with the dictionary: 수입보험료액 is a synonym of 수입보험료, and the question finds the documents holding 수입보험료 */
    await page.evaluate(() => FUZZYDOCS.app.setView("terms"));
    await page.setInputFiles('#termsview input[type="file"]', SAMPLE_DICT);
    await page.waitForSelector("#termsview .tcount");
    await page.evaluate(() => FUZZYDOCS.app.setView("home"));
    a = await ask("3분기 수입보험료액 목표는 어디 있어?");
    assert.match(await a.textContent(), /2026 재보험 계획/);
    await a.locator(".asklink[data-light]").click();
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.state.view), "graph");
    assert.ok(await page.evaluate(() => FUZZYDOCS.app.state.matches && FUZZYDOCS.app.state.matches.size > 0));
    /* back to Search: typing searches again */
    await page.evaluate(() => FUZZYDOCS.app.setView("home"));
    await page.click(`${box} .srchmode button[data-mode="search"]`);
    assert.ok(await page.isHidden(`${box} .askthread`));
    /* back in Search, the box is back at the top */
    assert.equal(await page.evaluate((b) => document.querySelector(b + " .srchbox").parentElement === document.querySelector(b), box), true);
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
    await page.click('#termsview button[data-start="standard"]');
    await page.click('#termsview button[data-act="standard"]');
    assert.ok(await page.evaluate(() => FUZZYDOCS.app.corpus.fold.size > 0), "the dictionary folded in");
    assert.ok(await page.evaluate(() => Array.isArray(FUZZYDOCS.app.corpus.searchFused("interview", 10))));
    await page.click('#termsview button[data-act="delete"]');
    await page.click('#termsview button[data-act="delete"]');
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.corpus.fold.size), 0, "deleted, unfolded");
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["a dictionary's own face with no folder open; a language's words read as documents, searched, beside a folder opened", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await page.evaluate(() => FUZZYDOCS.app.setView("terms"));
    await page.click('#termsview button[data-act="new"]');
    await page.click('#termsview button[data-start="de"]');
    await page.click('#termsview button[data-act="language"][data-lang="de"]');
    await page.waitForSelector("#termsview .tface .tftoday");
    assert.equal(await page.locator("#termsview .tfstat").count(), 0);
    const heads = await page.locator("#termsview .tface .tuse h3").allTextContents();
    assert.ok(heads.some((h) => /Frequency band/i.test(h)) && heads.some((h) => /Gender/i.test(h)), heads.join(" | "));
    /* the term of the day opens its page */
    const word = (await page.textContent("#termsview .tfword")).trim();
    await page.click("#termsview .tftoday button[data-term]");
    assert.ok(word.startsWith((await page.textContent("#termsview .tname1")).trim().split(" ")[0]));
    await page.click("#termsview button[data-home]");
    assert.equal(await page.locator("#termsview .tftoday button").count(), 1);
    /* its words are read as documents, one a band › part of speech: searched from Home, which still offers a folder */
    await page.waitForFunction(() => FUZZYDOCS.app.corpus && FUZZYDOCS.app.corpus.docs.length > 30 && document.querySelector("#loadbar").hidden);
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.state.ownFolders), 0);
    await page.click('#navbar button[data-view="home"]');
    assert.ok(await page.isVisible("#homecards .dropzone"));
    await page.fill("#homesearch .srchq", "Kaffee Zeitung");
    await page.waitForSelector("#homesearch .srcho");
    assert.match(await page.textContent("#homesearch .srcho"), /Kaffee|Zeitung/);
    const words = await page.evaluate(() => FUZZYDOCS.app.corpus.docs.length);
    /* with a folder open, the folder's use instead; the words stay beside it */
    await openSample(page, { home: true });
    await page.waitForFunction((n) => FUZZYDOCS.app.corpus.docs.length > n, words);
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.state.ownFolders), 1);
    await page.evaluate(() => FUZZYDOCS.app.setView("terms"));
    await page.click("#termsview button[data-home]");
    await page.waitForSelector("#termsview .tuse");
    assert.equal(await page.locator("#termsview .tface").count(), 0);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["a language's core vocabulary: Spanish core 3000 added to a folder of Spanish texts; a verb found by the form the text writes, on the map of meaning", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    const base = mkdtempSync(path.join(tmpdir(), "fuzzydocs-es-"));
    const put = (rel, text) => { mkdirSync(path.dirname(path.join(base, rel)), { recursive: true }); writeFileSync(path.join(base, rel), text); };
    put("textos/casa.md", "# La casa\nMi familia tiene una casa grande. Las casas del pueblo son antiguas.");
    put("textos/viaje.md", "# El viaje\nAyer fuimos a la ciudad. Mi hermano tiene un coche nuevo.");
    put("textos/trabajo.md", "# El trabajo\nEl trabajo es difícil, pero tenemos tiempo. La ciudad es grande.");
    put("textos/comida.md", "# La comida\nComemos en casa. El agua está fría y el pan es bueno.");
    await page.setInputFiles("#picker", path.join(base, "textos"));
    await page.waitForFunction(() => FUZZYDOCS.app.corpus && FUZZYDOCS.app.corpus.docs.length === 4 && document.querySelector("#loadbar").hidden);
    await page.evaluate(() => FUZZYDOCS.app.setView("terms"));
    await page.click('#termsview button[data-act="new"]');
    await page.click('#termsview button[data-start="es"]');
    assert.match(await page.textContent("#termsview .tnew .thint"), /3,000|3000/);
    await page.click('#termsview button[data-act="language"][data-lang="es"]');
    await page.waitForFunction(() => document.querySelector("#termsview .tcount").textContent !== "");
    const got = await page.evaluate(() => {
      const g = FUZZYDOCS.app.state.glossary, c = FUZZYDOCS.app.corpus, tener = g.terms.find((t) => t.name === "tener");
      return { n: g.terms.length, korean: tener.korean, about: tener.about, band: tener.path.join(" › "), folded: c.fold.get("tiene") === "\u2237" + tener.id };
    });
    assert.equal(got.n, 3000);
    assert.match(got.about, /have/);
    assert.match(got.korean, /[가-힣]/);
    assert.equal(got.band, "1–500 › Verb");
    assert.ok(got.folded, "tiene, as the text writes it, is tener");
    /* on the map: the verb found by its name, its card with its meaning */
    await page.click('#termsview button[data-tab="map"]');
    await page.waitForSelector("#termsview canvas.mmcanvas");
    await page.fill("#termsview .mmfind input", "tener");
    await page.press("#termsview .mmfind input", "Enter");
    await page.waitForFunction(() => document.querySelector("#termsview canvas.mmcanvas").mapProbe().focus === "tener");
    assert.match(await page.textContent("#termsview .mmd-word .tlk-card"), /have/);
    /* the bands in the index by number: 1–500 first, 2501–3000 last */
    const bands = await page.locator('#termsview .ttree .tcat[aria-level="1"]').allTextContents();
    const order = ["1–500", "501–1000", "1001–1500", "1501–2000", "2001–2500", "2501–3000"];
    assert.equal(bands.length, order.length);
    for (const [i, b] of bands.entries()) assert.ok(b.includes(order[i]), `${b} is ${order[i]}`);
    /* 랜덤: one word at a time with its meaning, the next by →, the card across the whole view */
    await page.click('#termsview button[data-tab="random"]');
    assert.match(await page.textContent("#termsview .trand-at"), /^1 of 3,000$/);
    const word = await page.textContent("#termsview .trand-word");
    assert.match(await page.textContent("#termsview .trand-ko"), /[가-힣]/);
    /* its example plain text under its name, not a quote */
    assert.ok(await page.isVisible('#termsview .tlk-row:has(.tlk-k:text-is("Example"))'));
    assert.equal(await page.locator("#termsview .tlk-quote").count(), 0);
    const [cardW, hostW] = await page.evaluate(() => [document.querySelector("#termsview .trand-card").getBoundingClientRect().width, document.querySelector("#termsview .trand-host").getBoundingClientRect().width]);
    assert.ok(cardW >= hostW - 2, `the card ${cardW} fills ${hostW}`);
    await page.keyboard.press("ArrowRight");
    assert.match(await page.textContent("#termsview .trand-at"), /^2 of 3,000$/);
    assert.match(await page.textContent("#termsview .trand-ko"), /[가-힣]/);
    await page.keyboard.press("ArrowLeft");
    assert.equal(await page.textContent("#termsview .trand-word"), word);
    /* the 랜덤 button again: a new shuffle, from its first word */
    await page.keyboard.press("ArrowRight");
    const wordNow = async () => page.evaluate(() => document.querySelector("#termsview .trand-word").textContent);
    let fresh = false;
    for (let i = 0; i < 3 && !fresh; i++) {
      await page.click('#termsview button[data-tab="random"]');
      assert.match(await page.textContent("#termsview .trand-at"), /^1 of 3,000$/);
      fresh = (await wordNow()) !== word;
    }
    assert.ok(fresh, "a new word after pressing 랜덤");
    /* its page opened from the card; a language's word has no data type, formula, personal-data row or standard column */
    await page.click('#termsview button[data-rand="open"]');
    assert.equal(await page.getAttribute('#termsview button[data-tab="overview"]', "aria-pressed"), "true");
    const rows = await page.locator("#termsview .tdef dt").allTextContents();
    for (const it of ["Data type", "Formula", "Personal data"]) assert.ok(rows.length && !rows.includes(it), rows.join(" | "));
    assert.equal(await page.locator("#termsview .tstdsec").count(), 0);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["folders opened one after another: a parent takes in its open child, a child of an open folder is not added twice, others sit beside", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    const base = mkdtempSync(path.join(tmpdir(), "fuzzydocs-roots-"));
    const put = (rel, text) => { mkdirSync(path.dirname(path.join(base, rel)), { recursive: true }); writeFileSync(path.join(base, rel), text); };
    put("회사/영업/매출 보고.md", "# 매출\n3분기 매출이 목표를 넘었다.");
    put("회사/영업/고객.md", "# 고객\n고객 불만이 줄었다.");
    put("회사/인사/채용.md", "# 채용\n면접 일정을 잡았다.");
    put("개인/메모.md", "# 메모\n개인 메모.");
    /* a folder opened, and the page waited for until it has read it into a new corpus */
    const openDir = async (rel) => {
      await page.evaluate(() => { globalThis.__before = FUZZYDOCS.app.corpus; });
      await page.setInputFiles("#picker", path.join(base, rel));
      await page.waitForFunction(() => FUZZYDOCS.app.corpus && FUZZYDOCS.app.corpus !== globalThis.__before && document.querySelector("#loadbar").hidden);
    };
    const state = () => page.evaluate(() => ({ docs: FUZZYDOCS.app.corpus ? FUZZYDOCS.app.corpus.docs.map((d) => d.path).sort() : [], roots: (FUZZYDOCS.app.state.roots || []).map((r) => r.name) }));
    await openDir("회사/영업");
    assert.deepEqual(await state(), { docs: ["고객.md", "매출 보고.md"], roots: ["영업"] });
    /* the parent: the child becomes part of it */
    await openDir("회사");
    assert.deepEqual(await state(), { docs: ["영업/고객.md", "영업/매출 보고.md", "인사/채용.md"], roots: ["회사"] });
    assert.match(await page.textContent("#errtext"), /회사/);
    /* the child again: already there */
    await page.setInputFiles("#picker", path.join(base, "회사/영업"));
    await page.waitForFunction(() => /영업/.test(document.querySelector("#errtext").textContent) && !document.querySelector("#err").hidden);
    assert.deepEqual((await state()).roots, ["회사"]);
    assert.equal((await state()).docs.length, 3);
    /* another folder: beside it, every path under its folder's name */
    await openDir("개인");
    assert.deepEqual(await state(), { docs: ["개인/메모.md", "회사/영업/고객.md", "회사/영업/매출 보고.md", "회사/인사/채용.md"], roots: ["회사", "개인"] });
    assert.equal(await page.textContent("#rootsbtn"), "2 folders");
    /* one closed from the list */
    await page.click("#rootsbtn");
    await page.click('#rootspop button[data-remove="1"]');
    await page.waitForFunction(() => (FUZZYDOCS.app.state.roots || []).length === 1);
    assert.deepEqual(await state(), { docs: ["영업/고객.md", "영업/매출 보고.md", "인사/채용.md"], roots: ["회사"] });
    /* the same folder again, a file added: read again, nothing twice */
    put("회사/인사/교육.md", "# 교육\n신입 교육.");
    await openDir("회사");
    assert.deepEqual(await state(), { docs: ["영업/고객.md", "영업/매출 보고.md", "인사/교육.md", "인사/채용.md"], roots: ["회사"] });
    rmSync(base, { recursive: true, force: true });
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["a folder's menu: its place on the disk said once, then Explorer's path for it; Home steps aside while searching", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await openSample(page, { home: true });
    /* Home: quiet while something is searched, and back after */
    await page.fill("#homesearch .srchq", "budget");
    assert.ok(await page.evaluate(() => document.getElementById("home").classList.contains("quiet")), "quiet while searching");
    await page.fill("#homesearch .srchq", "");
    assert.ok(await page.evaluate(() => !document.getElementById("home").classList.contains("quiet")));
    /* the side tree's folder row: its menu by a right click */
    await page.evaluate(() => FUZZYDOCS.app.setView("graph"));
    const row = page.locator("#sidetree li[role=treeitem]:not(.tfile) > .trow").nth(1);
    await row.click({ button: "right" });
    assert.ok(await page.isVisible(".tmenu"));
    assert.match(await page.textContent(".tmenu"), /Open in Explorer/);
    await page.click('.tmenu [data-menu="where"]');
    await page.fill(".tmenu input", "D:\\공유\\sample");
    await page.click(".tmenu [data-where-save]");
    await row.click({ button: "right" });
    await page.click('.tmenu [data-menu="explorer"]');
    await page.waitForFunction(() => /\\sample\\/.test(document.querySelector("#errtext").textContent));
    const said = await page.textContent("#errtext");
    assert.match(said, /D:\\공유\\sample\\[^ ]+/, said);
    assert.ok(await page.isHidden(".tmenu"));
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["the folder read survives a reload: the same documents and view at once, marked kept; opened again, only a changed file is read; forgotten, gone", async ({ browser }) => {
    const dir = path.join(mkdtempSync(path.join(tmpdir(), "fuzzydocs-kept-")), "sample");
    cpSync(path.join(import.meta.dirname, "../../../fixtures/insurer/testdrive"), dir, { recursive: true });
    const { page, context, errors } = await openPage(browser);
    await page.setInputFiles("#picker", dir);
    await page.waitForFunction(() => FUZZYDOCS.app.corpus && FUZZYDOCS.app.corpus.docs.length > 0, null, { timeout: 20000 });
    const before = await page.evaluate(() => FUZZYDOCS.app.corpus.docs.map((d) => d.path).sort());
    await page.evaluate(() => FUZZYDOCS.kept.saved());
    /* a document picked in the graph, shown as a tree, grouped by folders too */
    await page.click('#navbar button[data-view="graph"]');
    await page.click('button[data-groups="folders"]');
    await page.click('button[data-shape="tree"]');
    await page.evaluate(() => FUZZYDOCS.app.select(FUZZYDOCS.app.corpus.docs.findIndex((d) => d.path === "채용/interview-notes.txt")));
    await page.reload();
    await page.waitForFunction(() => FUZZYDOCS.app.corpus && FUZZYDOCS.app.state.kept, null, { timeout: 20000 });
    assert.deepEqual(await page.evaluate(() => FUZZYDOCS.app.corpus.docs.map((d) => d.path).sort()), before);
    assert.deepEqual(await page.evaluate(() => FUZZYDOCS.app.state.lastRead), { read: 0, kept: before.length });
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.state.view), "graph");
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.corpus.docs[FUZZYDOCS.app.state.selected].path), "채용/interview-notes.txt");
    assert.equal(await page.getAttribute('button[data-shape="tree"]', "aria-pressed"), "true");
    assert.equal(await page.getAttribute('button[data-groups="folders"]', "aria-pressed"), "true");
    /* search works on the kept copy */
    assert.ok(await page.evaluate(() => FUZZYDOCS.app.corpus.search("candidate").length > 0));
    await page.click('#navbar button[data-view="home"]');
    assert.match(await page.textContent("#homecards .card.kept"), /Kept in this browser/);
    /* a file changed, the folder opened again: that file alone is read */
    writeFileSync(path.join(dir, "채용", "interview-notes.txt"), "Interview notes, changed: a third candidate for the data team.");
    await page.setInputFiles("#picker", dir);
    await page.waitForFunction(() => !FUZZYDOCS.app.state.kept && FUZZYDOCS.app.state.lastRead && FUZZYDOCS.app.state.lastRead.read === 1, null, { timeout: 20000 });
    assert.deepEqual(await page.evaluate(() => FUZZYDOCS.app.state.lastRead), { read: 1, kept: before.length - 1 });
    assert.ok(await page.evaluate(() => FUZZYDOCS.app.corpus.search("data team").length > 0));
    await page.evaluate(() => FUZZYDOCS.kept.saved());
    /* forgotten: a reload starts empty */
    await page.click("#setbtn");
    await page.click("#setbody button[data-forget]");
    await page.click("#setclose");
    await page.reload();
    await page.waitForTimeout(800);
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.corpus), null);
    assert.deepEqual(errors, []);
    await context.close();
    rmSync(path.dirname(dir), { recursive: true, force: true });
  }],
  ["a folder dropped on the page is opened; a folder window the browser refuses falls back to the file input and says to drop", async ({ browser, browserName }) => {
    const { page, context, errors } = await openPage(browser);
    /* no folder yet: Home has a place to drop one, with its own button */
    assert.match(await page.textContent("#homecards .card.dropzone"), /Drop a folder here/);
    /* files dropped anywhere are read, as a folder would be (a drop made up by a script: Chromium's DataTransfer only) */
    if (browserName !== "chromium") { assert.deepEqual(errors, []); await context.close(); return; }
    await page.evaluate(() => {
      const dt = new DataTransfer();
      dt.items.add(new File(["Claims handling notes: a claim is paid after the adjuster's report."], "claims.txt", { type: "text/plain" }));
      dt.items.add(new File(["Interview notes: two candidates for the data team."], "interview.txt", { type: "text/plain" }));
      document.dispatchEvent(new DragEvent("dragenter", { dataTransfer: dt, bubbles: true }));
      document.dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true }));
    });
    await page.waitForFunction(() => FUZZYDOCS.app.corpus && FUZZYDOCS.app.corpus.docs.length === 2, null, { timeout: 20000 });
    assert.ok(await page.evaluate(() => FUZZYDOCS.app.corpus.search("adjuster").length > 0));
    assert.equal(await page.evaluate(() => document.body.classList.contains("dragging")), false);
    assert.equal(await page.locator("#homecards .card.dropzone").count(), 0);
    /* the folder picker refused, as an organisation's settings can: the file input opens instead, and the page says to drop */
    {
      await page.evaluate(() => { window.showDirectoryPicker = () => Promise.reject(new DOMException("blocked", "SecurityError")); });
      const chooser = page.waitForEvent("filechooser");
      await page.click("#openbtn");
      await chooser;
      await page.waitForFunction(() => /drag the folder/i.test(document.querySelector("#errtext").textContent));
      assert.ok(await page.isVisible("#err"));
      /* and the next time, the input at once */
      const again = page.waitForEvent("filechooser");
      await page.click("#openbtn");
      await again;
    }
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["a document written on the page: added under the folder written beside the one open, found by search; saved where the browser asks, else downloaded", async ({ browser, browserName }) => {
    const { page, context, errors } = await openPage(browser);
    await openSample(page, { home: true });
    const before = await page.evaluate(() => FUZZYDOCS.app.corpus.docs.length);
    const write = async (name, text, button) => {
      await page.click("#writebtn");
      await page.fill("#writedlg [data-wr-name]", name);
      await page.fill("#writedlg [data-wr-text]", text);
      await page.click(`#writedlg button[data-wr="${button}"]`);
    };
    /* nothing written: said, and nothing added */
    await page.click("#writebtn");
    await page.click('#writedlg button[data-wr="add"]');
    assert.match(await page.textContent("#writedlg .wrsaid"), /Write or paste/);
    await page.click('#writedlg button[data-wr="close"]');
    await write("", "# Hail memo\nThe adjuster reported hail damage on the warehouse roof.", "add");
    await page.waitForFunction((n) => FUZZYDOCS.app.corpus.docs.length === n + 1, before);
    await page.waitForFunction(() => /Added Hail memo\.md to the folder written/.test(document.querySelector("#errtext").textContent));
    assert.ok(await page.evaluate(() => FUZZYDOCS.app.corpus.search("warehouse").some((r) => FUZZYDOCS.app.corpus.docs[r.doc].name === "Hail memo.md")));
    /* a second one: the first kept beside it */
    await write("follow-up.txt", "Follow-up: the roof repair quote arrived.", "add");
    await page.waitForFunction((n) => FUZZYDOCS.app.corpus.docs.length === n + 2, before);
    assert.deepEqual(await page.evaluate(() => FUZZYDOCS.app.state.roots.map((r) => r.name)), ["testdrive", "written"]);
    if (browserName === "chromium") {
      /* saved where the browser asks */
      await page.evaluate(() => { window.savedText = null; window.showSaveFilePicker = async () => ({ createWritable: async () => { let t = ""; return { write: async (x) => { t += x; }, close: async () => { window.savedText = t; } }; } }); });
      await write("saved", "Saved text.", "save");
      await page.waitForFunction(() => window.savedText === "Saved text.");
      await page.waitForFunction(() => /saved it as a file/.test(document.querySelector("#errtext").textContent));
      /* refused: downloaded */
      await page.evaluate(() => { window.showSaveFilePicker = () => Promise.reject(new DOMException("blocked", "SecurityError")); });
      const download = page.waitForEvent("download");
      await write("down", "Downloaded text.", "save");
      assert.equal((await download).suggestedFilename(), "down.md");
      await page.waitForFunction(() => /downloads/.test(document.querySelector("#errtext").textContent));
    }
    /* kept in this browser: after a reload the written ones are there, and one more is written beside them */
    const written = () => page.evaluate(() => FUZZYDOCS.app.corpus.docs.filter((d) => FUZZYDOCS.app.actions.rootOf(d.path).label === "written").length);
    const n = await written();
    await page.evaluate(() => FUZZYDOCS.kept.saved());
    await page.reload();
    await page.waitForFunction(() => FUZZYDOCS.app.corpus && FUZZYDOCS.app.state.kept, null, { timeout: 20000 });
    assert.equal(await written(), n);
    await write("", "After the reload.", "add");
    await page.waitForFunction((k) => FUZZYDOCS.app.corpus.docs.filter((d) => FUZZYDOCS.app.actions.rootOf(d.path).label === "written").length === k + 1, n);
    assert.deepEqual(errors, []);
    await context.close();
  }],
];
