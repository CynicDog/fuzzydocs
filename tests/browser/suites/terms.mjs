// SPDX-License-Identifier: Apache-2.0
// 용어: a dictionary opened, its tree, the overview and a term's use in the test drive; a bad file refused by name.

import assert from "node:assert/strict";
import path from "node:path";
import { definitionJson, dictionaryJson, newDictionary, putRecord } from "../../../src/page/domain/glossary/index.js";
import { ENTERPRISE_COUNT, ENTERPRISE_TERMS, enterpriseDictionary } from "../../../src/page/interface/terms/enterprise.js";
import { KESTRELMOOR_SCHEMA } from "../../../src/page/interface/terms/kestrelmoor.js";
import { openPage, openSample } from "../launcher.mjs";

const SAMPLE = path.join(import.meta.dirname, "../../../fixtures/insurer/glossary.test.json");
/** A definition's levels as the file nests them (the group fields, outermost first, each with its own fields but the
 * term and the level under it), and its term (the field of role term) with the level it is on, -1 at the top. */
const shapeIn = (d) => {
  const levels = [];
  let term = null, at = -1;
  const read = (fs, depth) => {
    const next = fs.find((f) => f.role === "group"), t = fs.find((f) => f.role === "term");
    if (t) { term = t; at = depth; }
    if (next) { levels.push({ ...next, fields: next.fields.filter((f) => f.role !== "term" && f.role !== "group") }); read(next.fields, levels.length - 1); }
  };
  read(d.fields, -1);
  return { levels, term, at };
};
const termIn = (d) => { const { term, at } = shapeIn(d); return { term, at }; };
/** Every kind of entry in a definition (each field of role term), with the level it is on, outermost first. */
const kindsIn = (d) => {
  const out = [];
  const read = (fs, depth) => {
    for (const f of fs) if (f.role === "term") out.push({ name: f.name, at: depth, fields: f.fields || [] });
    const next = fs.find((f) => f.role === "group");
    if (next) read(next.fields, depth + 1);
  };
  read(d.fields, -1);
  return out;
};

export const tests = [
  ["the menus: 용어 사전 open and IT 메타 folded at first; each card's arrow folds or opens its sections, remembered", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser, { asShipped: true });
    await page.click('#navbar button[data-view="terms"]');
    const subs = (k) => page.locator(`#termsview .tdroot:has(button[data-menufold="${k}"]) + .tdsubs`);
    assert.ok(await subs("dicts").isVisible());
    assert.ok(await subs("gov").isHidden());
    assert.equal(await page.getAttribute('#termsview button[data-menufold="gov"]', "aria-expanded"), "false");
    await page.click('#termsview button[data-menufold="gov"]');
    assert.ok(await subs("gov").isVisible());
    assert.ok(await page.isVisible('#termsview .tdsub[data-govsub="catalog"]'));
    await page.click('#termsview button[data-menufold="dicts"]');
    assert.ok(await subs("dicts").isHidden());
    await page.reload();
    await page.click('#navbar button[data-view="terms"]');
    assert.ok(await subs("gov").isVisible(), "remembered open");
    assert.ok(await subs("dicts").isHidden(), "remembered folded");
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["Terms: a dictionary opened from JSON, its overview, and a term's columns and mentions; its type the IT meta's", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await openSample(page, { home: true });
    await page.click('#navbar button[data-view="terms"]');
    assert.ok(await page.isHidden("#side"), "no side panel here");
    /* 용어 사전 first, then IT 메타; a dictionary added from a JSON file */
    assert.match(await page.textContent("#termsview .tdicts .tdict >> nth=0"), /Dictionaries/);
    assert.match(await page.textContent("#termsview .tdicts .tdict >> nth=1"), /IT meta/);
    assert.match(await page.textContent("#termsview .tmain"), /Standard columns/);
    await page.click('#termsview button[data-act="new"]');
    await page.click('#termsview button[data-start="file"]');
    await page.setInputFiles('#termsview input[type="file"]', SAMPLE);
    await page.waitForFunction(() => document.querySelector("#termsview .tcount").textContent !== "");
    assert.equal(await page.textContent("#termsview .tcount"), "18 terms");
    assert.equal(await page.locator("#termsview .tterm").count(), 18, "a small dictionary opens whole");
    assert.match(await page.textContent("#termsview .tmain"), /Used most[\s\S]*Not registered[\s\S]*Not used/);
    assert.ok((await page.locator('#termsview .tchips .tchip:has-text("항목")').count()) === 1, "a column name no term names");
    /* 마감일 is a term; the test drive's "1분기" is near none, but an unknown name near a term points at it */
    const pointed = await page.$$eval("#termsview .tchip.near", (els) => els.map((e) => e.textContent));
    assert.ok(pointed.every((p) => p.includes("→")), pointed.join(" | "));
    await page.click('#termsview .tterm[data-term] >> text=/^출재$/');
    assert.equal(await page.locator("#termsview .tcolsof tbody tr").count(), 4);
    /* the type is the IT meta's: with none open, the dictionary declares none, and nothing is flagged */
    assert.equal(await page.locator("#termsview .tcolsof tbody tr.off").count(), 0);
    assert.match(await page.textContent("#termsview .tdef"), /Data type\s*The IT meta says/);
    /* the dictionary's name leads back to its front page */
    await page.click("#termsview .tdhome");
    assert.equal(await page.locator("#termsview .tdef").count(), 0);
    assert.match(await page.textContent("#termsview .tmain"), /Used most/);
    /* a name not registered, clicked: 입력 with it in the form */
    await page.click('#termsview .tchips button[data-register="항목"]');
    assert.equal(await page.getAttribute('#termsview button[data-tab="entry"]', "aria-pressed"), "true");
    assert.equal(await page.inputValue("#termsview .enform [data-name]"), "항목");
    await page.click("#termsview .tdhome");
    await page.click('#termsview .tterm[data-term] >> text=/^출재$/');
    await page.fill("#termsview .tfind", "written premium");
    assert.deepEqual(await page.$$eval("#termsview .tterm .tname", (els) => els.map((e) => e.textContent)), ["수입보험료"], "found by a synonym");
    /* a file opens in the graph's reader */
    await page.click("#termsview .ttable .tdoc >> nth=0");
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.state.view), "graph");
    assert.ok(await page.evaluate(() => FUZZYDOCS.app.state.selected >= 0));
    /* the dictionary as JSON, with Save */
    await page.click('#navbar button[data-view="terms"]');
    await page.click('#termsview button[data-tab="json"]');
    assert.ok((await page.locator("#termsview .tcode .ck").count()) > 5, "keys coloured");
    const [file] = await Promise.all([page.waitForEvent("download"), page.click('#termsview .tcode [data-code="save"]')]);
    assert.match(file.suggestedFilename(), /\.dictionary\.json$/);
    /* kept in this browser */
    await page.evaluate(() => FUZZYDOCS.terms.saved());
    await page.reload();
    await page.click('#navbar button[data-view="terms"]');
    await page.waitForFunction(() => document.querySelector("#termsview .tcount").textContent !== "");
    assert.equal(await page.textContent("#termsview .tcount"), "18 terms");
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["Graph: the side panel switched from Folders to Terms; a term lights its documents, a group its terms' documents; again, the light goes out", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await openSample(page, { home: true });
    await page.click('#navbar button[data-view="terms"]');
    await page.click('#termsview button[data-act="new"]');
    await page.click('#termsview button[data-start="file"]');
    await page.setInputFiles('#termsview input[type="file"]', SAMPLE);
    await page.waitForFunction(() => document.querySelector("#termsview .tcount").textContent !== "");
    await page.click('#navbar button[data-view="graph"]');
    assert.equal(await page.getAttribute('#sideseg button[data-side="folders"]', "aria-pressed"), "true", "folders first");
    await page.click('#sideseg button[data-side="terms"]');
    assert.ok(await page.isHidden("#sidetree"));
    /* a group opened, a term in it picked: its documents lit */
    /* every group open at first; folded all, then opened all */
    assert.equal(await page.locator('#sideterms [data-tsgroup][aria-expanded="false"]').count(), 0);
    await page.click('#sidetermtools button[data-terms-all="fold"]');
    assert.equal(await page.locator("#sideterms [data-tsterm]").count(), 0);
    await page.click('#sidetermtools button[data-terms-all="open"]');
    assert.ok((await page.locator("#sideterms [data-tsterm]").count()) > 0);
    /* each row with its files' kinds as a thin bar of their colours */
    assert.ok((await page.locator("#sideterms [data-tsterm]:not(.none) .tsfam i").count()) > 0);
    const term = page.locator("#sideterms [data-tsterm]:not(.none)").first();
    const n = Number(await term.locator(".tsn").textContent());
    await term.click();
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.state.matches.size), n);
    await page.locator("#sideterms [data-tsterm].lit").click();
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.state.matches), null);
    /* a group: its terms' documents together */
    await page.locator("#sideterms [data-tsgroup]").first().click();
    assert.ok(await page.evaluate(() => FUZZYDOCS.app.state.matches.size) >= n);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["Graph: a term's ⋯ in the side panel opens its menu (its page, its documents lit, its name copied), closed by a scroll; the reader's 용어 tab lists the document's terms, lights one's documents, ↗ opens its page", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await openSample(page, { home: true });
    await page.click('#navbar button[data-view="terms"]');
    await page.click('#termsview button[data-act="new"]');
    await page.click('#termsview button[data-start="file"]');
    await page.setInputFiles('#termsview input[type="file"]', SAMPLE);
    await page.waitForFunction(() => document.querySelector("#termsview .tcount").textContent !== "");
    await page.click('#navbar button[data-view="graph"]');
    await page.click('#sideseg button[data-side="terms"]');
    const row = page.locator("#sideterms [data-tsterm]:not(.none)").first();
    const id = Number(await row.getAttribute("data-tsterm")), name = await row.locator(".tsname").textContent();
    /* its ⋯: the menu, under the button */
    await row.hover();
    await row.locator("button[data-tsmore]").click();
    const menu = page.locator(".tmenu:has([data-tsmenu])");
    assert.ok(await menu.isVisible());
    assert.deepEqual(await menu.locator("button").evaluateAll((bs) => bs.map((b) => b.dataset.tsmenu)), ["page", "light", "copy"]);
    /* a scroll of the list closes it */
    await page.evaluate(() => { const el = document.querySelector("#sideterms .tsscroll"); el.scrollTop = 40; el.dispatchEvent(new Event("scroll")); });
    await page.waitForFunction(() => document.querySelector(".tmenu:has([data-tsmenu])").hidden);
    /* opened again by a right click: its documents lit from it, then its page */
    await row.click({ button: "right" });
    await menu.locator('[data-tsmenu="light"]').click();
    assert.ok(await page.evaluate(() => FUZZYDOCS.app.state.matches && FUZZYDOCS.app.state.matches.size > 0));
    const doc = await page.evaluate(() => [...FUZZYDOCS.app.state.matches][0]);
    await row.click({ button: "right" });
    await menu.locator('[data-tsmenu="page"]').click();
    await page.waitForSelector("#termsview .tname1");
    assert.equal((await page.textContent("#termsview .tname1")).startsWith(name), true, "the term's page");
    /* the reader's 용어 tab, right after 키워드: the document's terms, the one lit among them */
    await page.click('#navbar button[data-view="graph"]');
    await page.evaluate((d) => FUZZYDOCS.app.select(d), doc);
    const tabs = await page.$$eval("#rtabs button", (bs) => bs.map((b) => b.dataset.tab));
    assert.equal(tabs[tabs.indexOf("keywords") + 1], "terms");
    await page.click('#rtabs button[data-tab="terms"]');
    assert.ok((await page.locator("#rbody button[data-rterm]").count()) > 0);
    assert.ok((await page.locator(`#rbody button[data-rterm="${id}"]`).count()) === 1, "the term lit is one of the document's");
    /* its ↗ says where it goes inside the panel, not in a tooltip of the browser's */
    assert.equal(await page.getAttribute(`#rbody button[data-rtermpage="${id}"]`, "title"), null);
    assert.equal(await page.getAttribute(`#rbody button[data-rtermpage="${id}"]`, "data-tip"), "Go to the term's page");
    /* picked: its documents lit, and this document read at the term's first mention, its names marked */
    await page.click(`#rbody button[data-rterm="${id}"]`);
    assert.ok(await page.evaluate(() => FUZZYDOCS.app.state.matches && FUZZYDOCS.app.state.matches.size > 0));
    assert.equal(await page.getAttribute('#rtabs button[data-tab="content"]', "aria-selected"), "true");
    await page.waitForSelector("#rbody .rmention");
    assert.match(await page.textContent("#rbody .rmention .rmtext"), new RegExp(`${name}: mention 1 of \\d+`));
    assert.equal(await page.locator("#rbody .doc mark.cur").count(), 1);
    /* the bar's × stops the marking */
    await page.click('#rbody .rmention button[data-mention="0"]');
    assert.equal(await page.locator("#rbody .rmention").count(), 0);
    await page.click('#rtabs button[data-tab="terms"]');
    await page.click(`#rbody button[data-rtermpage="${id}"]`);
    await page.waitForSelector("#termsview .tname1");
    assert.equal((await page.textContent("#termsview .tname1")).startsWith(name), true);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["Terms: the page's tables, on 컬럼으로 사용된 문서: 10 rows a page and page numbers, 25 from a menu; a header sorts descending, ascending, then not; one box finds rows; a column filtered from its popover; the state kept when the page is drawn again; 언급한 문서 20 chips, then more", async ({ browser }) => {
    const { mkdtempSync, writeFileSync, mkdirSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const dir = path.join(mkdtempSync(path.join(tmpdir(), "fuzzydocs-cols-")), "수입보험료들");
    mkdirSync(dir);
    for (let i = 1; i <= 23; i++) writeFileSync(path.join(dir, `지점${String(i).padStart(2, "0")}.csv`), `지점,수입보험료\n본점,${i * 100}\n${i % 3 ? "분점" : ""},${i * 120}\n`);
    const { page, context, errors } = await openPage(browser);
    /* WebKit now and then stalls handing a folder to the input (as tests/browser/launcher.mjs says): loaded again, once */
    try {
      await page.setInputFiles("#picker", dir, { timeout: 20000 });
    } catch (e) {
      if (!/Timeout/.test(String(e && e.message))) throw e;
      await page.reload();
      await page.setInputFiles("#picker", dir);
    }
    await page.waitForFunction(() => FUZZYDOCS.app.corpus && FUZZYDOCS.app.corpus.docs.length === 23, null, { timeout: 60000 });
    await page.click('#navbar button[data-view="terms"]');
    await page.click('#termsview button[data-act="new"]');
    await page.click('#termsview button[data-start="file"]');
    await page.setInputFiles('#termsview input[type="file"]', SAMPLE);
    await page.waitForFunction(() => document.querySelector("#termsview .tcount").textContent !== "");
    const id = await page.evaluate(() => FUZZYDOCS.app.state.glossary.terms.find((t) => t.name === "수입보험료").id);
    await page.click(`#termsview .ttree [data-term="${id}"]`);
    const t = page.locator('#termsview [data-dt="term.cols"]');
    const rows = () => t.locator("tbody tr").count();
    const files = () => t.locator("tbody tr td:nth-child(1) .tdoc").allTextContents();
    assert.equal(await rows(), 10);
    /* page numbers: 1 2 3, the current one marked; the size from a menu */
    assert.deepEqual(await t.locator(".dt-pages button[data-dt-page]:not([aria-label])").allTextContents(), ["1", "2", "3"]);
    assert.equal(await t.locator(".dt-pages [aria-current=page]").textContent(), "1");
    await t.locator('.dt-pages button:text-is("3")').click();
    assert.equal(await rows(), 3, "the last page holds the rest");
    assert.equal(await t.locator(".dt-pages [aria-current=page]").textContent(), "3");
    await t.locator(".dt-pages button[aria-label]").first().click();
    assert.equal(await t.locator(".dt-pages [aria-current=page]").textContent(), "2");
    /* the page is kept when the whole page is drawn again (the term picked again) */
    await page.click(`#termsview .ttree [data-term="${id}"]`);
    assert.equal(await t.locator(".dt-pages [aria-current=page]").textContent(), "2");
    assert.deepEqual(await t.locator("[data-dt-per] option").allTextContents(), ["10 a page", "25 a page", "50 a page", "100 a page"]);
    await t.locator("[data-dt-per]").selectOption("25");
    assert.equal(await rows(), 23);
    assert.equal(await t.locator(".dt-pages button").count(), 0, "one page, no numbers");
    /* a header: descending, then ascending, then as the rows came */
    const given = await files();
    const sorted = [...given].sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
    await t.locator('[data-dt-sort="file"]').click();
    assert.equal(await t.locator('th:has([data-dt-sort="file"])').getAttribute("aria-sort"), "descending");
    assert.match(await t.locator('[data-dt-sort="file"]').textContent(), /↓/);
    assert.deepEqual(await files(), [...sorted].reverse());
    await t.locator('[data-dt-sort="file"]').click();
    assert.equal(await t.locator('th:has([data-dt-sort="file"])').getAttribute("aria-sort"), "ascending");
    assert.deepEqual(await files(), sorted);
    await t.locator('[data-dt-sort="file"]').click();
    assert.equal(await t.locator("th[aria-sort]").count(), 0);
    assert.deepEqual(await files(), given);
    /* one box finds rows in any column; typed a key at a time, it keeps its focus */
    await t.locator("[data-dt-find]").pressSequentially("지점0");
    assert.equal(await rows(), 9);
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.hasAttribute("data-dt-find")), true);
    assert.match(await t.locator(".dt-count").textContent(), /9 of 23 rows/);
    await t.locator("[data-dt-clear]").click();
    assert.equal(await rows(), 23);
    /* no filter row shown: a funnel in a header opens its popover; a column of many values, by its text */
    assert.equal(await t.locator("thead input").count(), 0);
    await t.locator('[data-dt-filter="file"]').click();
    assert.equal(await t.locator(".dt-pop input[data-dt-ftext]").count(), 1);
    await t.locator(".dt-pop input[data-dt-ftext]").fill("지점2");
    assert.equal(await rows(), 4);
    assert.equal(await t.locator('[data-dt-filter="file"].on').count(), 1, "the funnel marked while its filter is on");
    await page.keyboard.press("Escape");
    assert.equal(await t.locator(".dt-pop").count(), 0);
    await t.locator("[data-dt-clear]").click();
    assert.equal(await t.locator('[data-dt-filter="file"].on').count(), 0);
    /* the popover closes on a click outside it, its filter kept */
    await t.locator('[data-dt-filter="file"]').click();
    await t.locator(".dt-pop input[data-dt-ftext]").fill("없는 이름");
    assert.match(await t.locator("tbody").textContent(), /No row matches/);
    await page.click("#termsview .tname1");
    assert.equal(await t.locator(".dt-pop").count(), 0);
    assert.equal(await t.locator('[data-dt-filter="file"].on').count(), 1);
    await t.locator("[data-dt-clear]").click();
    assert.equal(await rows(), 23);
    /* 언급한 문서: 20 chips in a card, then the rest on asking, and folded back */
    const m = page.locator('#termsview [data-more="term.mentions"]');
    assert.equal(await m.locator(".tdoc").count(), 20);
    await m.locator("[data-more-add]").click();
    assert.equal(await m.locator(".tdoc").count(), 23);
    await m.locator("[data-more-less]").click();
    assert.equal(await m.locator(".tdoc").count(), 20);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["Terms: a term in the space of meaning: its nearest words on a plane with their cosines; one picked, the cosine worked out from the two vectors", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await openSample(page, { home: true });
    await page.click('#navbar button[data-view="terms"]');
    await page.click('#termsview button[data-act="new"]');
    await page.click('#termsview button[data-start="file"]');
    await page.setInputFiles('#termsview input[type="file"]', SAMPLE);
    await page.waitForFunction(() => document.querySelector("#termsview .tcount").textContent !== "");
    const id = await page.evaluate(() => FUZZYDOCS.app.state.glossary.terms.find((t) => t.name === "수입보험료").id);
    await page.click(`#termsview .ttree [data-term="${id}"]`);
    assert.ok((await page.locator("#termsview .tspace .spmap .sppt").count()) >= 3);
    /* the map and its words 6:4, the words as tall as the map, scrolling within */
    const [map, words] = [await page.locator("#termsview .spmap").boundingBox(), await page.locator("#termsview .splist").boundingBox()];
    assert.ok(Math.abs(map.height - words.height) <= 1, `as tall: ${map.height} ${words.height}`);
    assert.ok(Math.abs(map.width / (map.width + words.width) - 0.6) < 0.02, `6:4: ${map.width} ${words.width}`);
    /* the second word picked: its cosine is the one worked out, the same as in its row */
    const second = page.locator("#termsview .spword").nth(1);
    const name = (await second.locator(".spname").textContent()).trim(), cos = Number((await second.locator(".spcos").textContent()).trim());
    await second.click();
    assert.match(await page.textContent("#termsview .spcalc"), new RegExp(name));
    assert.ok(Math.abs(Number(await page.textContent("#termsview .spcalc .spres")) - cos) < 0.006);
    assert.equal(await page.locator("#termsview .spvec tbody tr").count(), 3, "a, b and their products");
    /* where the numbers come from, folded: four steps with this folder's counts, two formulas */
    const how = page.locator("#termsview details.sphow");
    assert.equal(await how.getAttribute("open"), null, "folded at first");
    await how.locator("summary").click();
    assert.equal(await how.locator("h4").count(), 4);
    assert.equal(await how.locator("math").count(), 2);
    const k = await page.evaluate(() => FUZZYDOCS.app.corpus.lsa.k);
    assert.match(await how.textContent(), new RegExp(`\\b${k}\\b`), "the folder's own k");
    /* 3D only, no 2D to switch to: the words coloured by one more direction, turned by a drag, the cosines unchanged */
    assert.equal(await page.locator("#termsview button[data-space-dims]").count(), 0, "no 2D/3D switch");
    const s3 = page.locator("#termsview svg[data-space-3d]");
    await s3.waitFor();
    assert.equal(await page.locator("#termsview .tspace svg.spmap").count(), 1, "the one map is the 3D one");
    assert.ok(await s3.locator(".sppt circle").first().evaluate((c) => /hsl/.test(c.getAttribute("style") || "")), "a word's colour is its fourth direction");
    assert.equal(await s3.locator(".spgizmo line").count(), 3, "x, y, z in the corner");
    const gizmo = () => s3.locator(".spgizmo line.gx").getAttribute("x2");
    const gBefore = await gizmo();
    const before = await s3.locator(".sppt circle").first().getAttribute("cx");
    const box = await s3.boundingBox();
    await page.mouse.move(box.x + 20, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(box.x + 120, box.y + 40, { steps: 4 });
    await page.mouse.up();
    assert.notEqual(await s3.locator(".sppt circle").first().getAttribute("cx"), before, "a drag turns the 3D view");
    assert.notEqual(await gizmo(), gBefore, "and the corner's axes with it");
    assert.equal(await page.locator("#termsview .spword").count(), await s3.locator(".sppt").count(), "every word in 3D too");
    /* a word clicked in 3D: the view turns until it faces the viewer, drawn whole */
    const last = (await page.locator("#termsview .spword .spname").last().textContent()).trim();
    await page.click(`#termsview .spword[data-space-pick="${last}"]`);
    await page.waitForTimeout(700);
    assert.equal(await s3.locator(`.sppt.on[data-space-pick="${last}"]`).getAttribute("style"), "opacity:1.00", "the word picked comes to the front");
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["Terms: the dictionary's map of meaning: every word at once in 3D; a word clicked becomes the pivot, joined to its nearest with their cosines; a drag whirls round it; a word found; a term double-clicked opens", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await openSample(page, { home: true });
    await page.click('#navbar button[data-view="terms"]');
    await page.click('#termsview button[data-act="new"]');
    await page.click('#termsview button[data-start="file"]');
    await page.setInputFiles('#termsview input[type="file"]', SAMPLE);
    await page.waitForFunction(() => document.querySelector("#termsview .tcount").textContent !== "");
    await page.click('#termsview button[data-tab="map"]');
    const canvas = page.locator("#termsview canvas.mmcanvas");
    await canvas.waitFor();
    /* a frame drawn now, then what it drew */
    const probe = () => page.evaluate(() => { const el = document.querySelector("#termsview canvas.mmcanvas"); el.mapProbe().drawTimed(); return el.mapProbe(); });
    const still = () => page.waitForFunction(() => !document.querySelector("#termsview canvas.mmcanvas").mapProbe().moving, null, { timeout: 10000 });
    const p0 = await probe();
    const words = await page.evaluate(() => FUZZYDOCS.app.corpus.lsa.terms.size);
    assert.ok(p0.n >= Math.min(30, words / 2), `every word worth a place: ${p0.n} of ${words}`);
    assert.ok(p0.near.length >= 5 && p0.near.every((x) => x.cos > 0 && x.cos <= 1), "spokes to its nearest, with cosines");
    assert.equal(await page.locator("#termsview .mmtrail, #termsview .splist, #termsview .mmlegend").count(), 0, "no trail, no list, no legend");
    /* the pivot is the focal word */
    assert.deepEqual([p0.cam.tx, p0.cam.ty, p0.cam.tz], p0.at);
    /* one of its nearest clicked: the pivot flies to it, the cloud stays */
    const box = await canvas.boundingBox();
    const next = p0.near.find((x) => x.x > 30 && x.y > 30 && x.x < box.width - 30 && x.y < box.height - 30);
    await page.mouse.click(box.x + next.x, box.y + next.y);
    await still();
    const p1 = await probe();
    assert.equal(p1.focus, next.name);
    assert.equal(p1.n, p0.n, "the whole cloud stays");
    for (let a = 0; a < 3; a++) assert.ok(Math.abs([p1.cam.tx, p1.cam.ty, p1.cam.tz][a] - p1.at[a]) < 1e-9, "the pivot is the word clicked");
    /* a drag whirls the cloud round it; the pivot stays */
    await page.mouse.move(box.x + 30, box.y + 30);
    await page.mouse.down();
    await page.mouse.move(box.x + 150, box.y + 70, { steps: 6 });
    await page.mouse.up();
    const p2 = await probe();
    assert.ok(Math.abs(p2.cam.yaw - p1.cam.yaw) > 0.5 && Math.abs(p2.cam.pitch - p1.cam.pitch) > 0.1, "turned on both axes");
    assert.deepEqual([p2.cam.tx, p2.cam.ty, p2.cam.tz], [p1.cam.tx, p1.cam.ty, p1.cam.tz]);
    /* Shift and a drag move the picture, not turn it */
    await page.keyboard.down("Shift");
    await page.mouse.move(box.x + 40, box.y + 60);
    await page.mouse.down();
    await page.mouse.move(box.x + 140, box.y + 110, { steps: 6 });
    await page.mouse.up();
    await page.keyboard.up("Shift");
    const p3 = await probe();
    assert.ok(Math.abs(p3.cam.yaw - p2.cam.yaw) < 1e-9 && Math.abs(p3.cam.panX - p2.cam.panX) > 40, `Shift and a drag move, not turn: ${JSON.stringify([p2.cam, p3.cam])}`);
    /* Shift pressed once the drag has begun: from then on it moves */
    await page.mouse.move(box.x + 40, box.y + 60);
    await page.mouse.down();
    await page.mouse.move(box.x + 50, box.y + 64, { steps: 2 });
    const p4 = await probe();
    await page.keyboard.down("Shift");
    await page.mouse.move(box.x + 150, box.y + 114, { steps: 6 });
    await page.mouse.up();
    await page.keyboard.up("Shift");
    const p5 = await probe();
    assert.ok(Math.abs(p5.cam.yaw - p4.cam.yaw) < 1e-9 && Math.abs(p5.cam.panX - p4.cam.panX) > 40, "Shift pressed mid-drag moves");
    /* a word found */
    await page.fill("#termsview .mmfind input", "수입보험료");
    await page.press("#termsview .mmfind input", "Enter");
    await still();
    assert.equal((await probe()).focus, "수입보험료");
    await page.fill("#termsview .mmfind input", "zzqxv");
    await page.press("#termsview .mmfind input", "Enter");
    assert.match(await page.textContent("#termsview .mmsay"), /zzqxv/);
    /* the focal term double-clicked opens its page */
    const c = await page.evaluate(() => { const el = document.querySelector("#termsview canvas.mmcanvas"); return [el.width / (devicePixelRatio || 1) / 2, el.height / (devicePixelRatio || 1) / 2]; });
    await page.mouse.dblclick(box.x + c[0], box.y + c[1]);
    await page.waitForSelector("#termsview .tname1");
    assert.match(await page.textContent("#termsview .tname1"), /수입보험료/);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["Terms: under the map of meaning, the focal word's cards: its nearest terms (one clicked turns the map to it), the documents and columns that use it, its standard columns and their tables (one opens in 카탈로그)", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await openSample(page, { home: true });
    assert.equal(await page.evaluate((text) => FUZZYDOCS.app.actions.loadRegistry("schema", "kestrelmoor-schema.json", text), KESTRELMOOR_SCHEMA), "");
    await page.click('#navbar button[data-view="terms"]');
    await page.click('#termsview button[data-act="new"]');
    await page.click('#termsview button[data-start="standard"]');
    await page.click('#termsview button[data-act="standard"]');
    await page.waitForFunction(() => document.querySelector("#termsview .tcount").textContent !== "");
    await page.click('#termsview button[data-tab="map"]');
    /* before any click: the focal word, its three cards */
    await page.waitForSelector("#termsview .mmdetail .mmd-word");
    const focal = () => page.evaluate(() => document.querySelector("#termsview canvas.mmcanvas").mapProbe().focus);
    assert.equal((await page.textContent("#termsview .mmd-name")).trim().startsWith(await focal()), true);
    assert.equal(await page.locator("#termsview .mmdetail .mmd-card").count(), 3);
    /* at first, the folder's terms only; "Show all terms" puts every other term on the same map, placed by its names
       and definition, a ring, the rest where they were; found by its name, it is the focal point and its card says
       how it was placed */
    const mapNow = () => page.evaluate(() => ({ probe: document.querySelector("#termsview canvas.mmcanvas").mapProbe(), terms: FUZZYDOCS.app.state.glossary.terms.length }));
    const before = await mapNow();
    assert.equal(before.probe.all, false, "off at first");
    assert.equal(before.probe.placed, 0);
    assert.ok(before.probe.terms < before.terms, `the folder's terms only: ${before.probe.terms} of ${before.terms}`);
    assert.equal(await page.locator("#termsview .mmall input").isChecked(), false);
    await page.check("#termsview .mmall input");
    await page.waitForFunction(() => document.querySelector("#termsview canvas.mmcanvas").mapProbe().all);
    const all = await mapNow();
    assert.equal(all.probe.terms, all.terms, `every term on the map: ${all.probe.terms} of ${all.terms}`);
    assert.ok(all.probe.placed > 0 && all.probe.firstPlaced, `terms placed by their definitions: ${all.probe.placed}`);
    assert.equal(all.probe.n, before.probe.n + all.probe.placed, "the rings added to the same map");
    assert.equal(all.probe.focus, before.probe.focus, "the focal point kept");
    assert.deepEqual(all.probe.at, before.probe.at, "where it was");
    assert.equal(await page.locator("#termsview .mmd-placed").count(), 0, "a term the folder names says nothing of it");
    await page.fill("#termsview .mmfind input", all.probe.firstPlaced);
    await page.press("#termsview .mmfind input", "Enter");
    await page.waitForFunction((name) => document.querySelector("#termsview canvas.mmcanvas").mapProbe().focus === name, all.probe.firstPlaced);
    assert.equal(await page.evaluate(() => document.querySelector("#termsview canvas.mmcanvas").mapProbe().focusPlaced), true);
    await page.waitForSelector("#termsview .mmd-placed");
    /* off again: the ring gone; looked for, it is said to be not in the folder's text */
    await page.uncheck("#termsview .mmall input");
    await page.waitForFunction(() => !document.querySelector("#termsview canvas.mmcanvas").mapProbe().all);
    await page.fill("#termsview .mmfind input", all.probe.firstPlaced);
    await page.press("#termsview .mmfind input", "Enter");
    assert.match(await page.textContent("#termsview .mmsay"), /Show all terms|모든 용어 보기/);
    /* a term found: its definition, its nearest terms, where it is used, its standards and their tables */
    await page.fill("#termsview .mmfind input", "Claim Number");
    await page.press("#termsview .mmfind input", "Enter");
    await page.waitForFunction(() => /^Claim Number/.test(document.querySelector("#termsview .mmd-name").textContent.trim()));
    /* its card's fields, as its dictionary's shape says: its definition among them */
    assert.match(await page.textContent("#termsview .mmd-word .tlk-card"), /Definition.{20,}/, "its definition");
    assert.ok((await page.locator("#termsview .mmd-near [data-mm-focus]").count()) >= 5, "its nearest terms");
    assert.ok((await page.locator("#termsview .mmd-used .tdoc").count()) >= 1, "documents that use it");
    assert.ok((await page.locator("#termsview .mmd-meta .mmd-stds [data-goto-std]").count()) >= 1, "its standard columns");
    assert.ok((await page.locator("#termsview .mmd-meta [data-mm-table]").count()) >= 1, "their tables");
    /* a nearest term clicked: the map turns to it, the cards follow */
    const chip = page.locator("#termsview .mmd-near [data-mm-focus]").first(), name = (await chip.textContent()).replace(/\d\.\d\d$/, "").trim();
    await chip.click();
    await page.waitForFunction((n) => document.querySelector("#termsview .mmd-name").textContent.trim().startsWith(n), name);
    assert.equal(await focal(), name);
    /* back to Claim Number; a table of its standard opens in 카탈로그 */
    await page.fill("#termsview .mmfind input", "Claim Number");
    await page.press("#termsview .mmfind input", "Enter");
    await page.waitForFunction(() => /^Claim Number/.test(document.querySelector("#termsview .mmd-name").textContent.trim()));
    const table = await page.locator("#termsview .mmd-meta [data-mm-table]").first().getAttribute("data-mm-table");
    await page.click("#termsview .mmd-meta [data-mm-table] >> nth=0");
    await page.waitForSelector("#termsview .gitem.on");
    assert.equal(await page.getAttribute("#termsview .gitem.on", "data-gtable"), table);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["Terms: a file with no term is refused by name; a dictionary is deleted when asked twice", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await page.click('#navbar button[data-view="terms"]');
    await page.setInputFiles('#termsview input[type="file"]', { name: "x.json", mimeType: "application/json", buffer: Buffer.from('{"a": {"b": 1}}') });
    await page.waitForSelector("#termsview .problem");
    assert.match(await page.textContent("#termsview .problem"), /No term was found/);
    /* the built-in dictionary: the Enterprise Business Dictionary, its terms under subject areas, each with its definition */
    await page.click('#termsview button[data-start="standard"]');
    assert.match(await page.textContent("#termsview .tnew .thint"), new RegExp(`${ENTERPRISE_COUNT} terms in ${ENTERPRISE_TERMS.length} subject areas`));
    await page.click('#termsview button[data-act="standard"]');
    assert.equal(await page.textContent("#termsview .tcount"), `${ENTERPRISE_COUNT} terms`);
    assert.equal(await page.textContent("#termsview .tbar1 h2"), "Enterprise Business Dictionary");
    /* its index in a panel of its own, between the menus and the page */
    assert.equal(await page.getAttribute("#termsview .tindex", "aria-label"), "Enterprise Business Dictionary index");
    const cols = await page.$$eval("#termsview > *", (els) => els.filter((e) => !e.hidden && e.offsetWidth).map((e) => e.className));
    assert.deepEqual(cols, ["tside", "grip tgrip", "tindex", "grip tgrip", "tmain"]);
    /* each sized by its grip and folded to a rail, both remembered */
    const width = (sel) => page.$eval(sel, (e) => Math.round(e.getBoundingClientRect().width));
    const g = await page.$("#termsview .tindex + .tgrip"), gb = await g.boundingBox(), w0 = await width("#termsview .tindex");
    await page.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2);
    await page.mouse.down();
    await page.mouse.move(gb.x + gb.width / 2 + 80, gb.y + gb.height / 2, { steps: 4 });
    await page.mouse.up();
    assert.ok(Math.abs((await width("#termsview .tindex")) - (w0 + 80)) <= 2, "dragged 80px wider");
    await page.focus("#termsview .tside + .tgrip");
    const s0 = await width("#termsview .tside");
    await page.keyboard.press("ArrowLeft");
    assert.equal(await width("#termsview .tside"), s0 - 24);
    await page.click('#termsview .tside .tfold');
    assert.equal(await width("#termsview .tside"), 34);
    assert.equal(await page.textContent("#termsview .tside .trail-name"), "Dictionaries");
    await page.click('#termsview .tindex .tfold');
    assert.equal(await page.textContent("#termsview .tindex .trail-name"), "Enterprise Business Dictionary");
    assert.equal(await page.$eval("#termsview .tindex + .tgrip", (e) => e.offsetWidth), 0, "a folded panel has no grip");
    await page.click('#termsview .tindex .trail');
    assert.equal(await width("#termsview .tindex"), w0 + 80, "opened at the width it had");
    await page.reload();
    await page.click('#navbar button[data-view="terms"]');
    await page.waitForFunction(() => document.querySelector("#termsview .tcount").textContent !== "");
    assert.equal(await width("#termsview .tside"), 34, "still folded after a reload");
    assert.equal(await width("#termsview .tindex"), w0 + 80, "and the index as wide");
    await page.click('#termsview .tside .trail');
    assert.equal(await width("#termsview .tside"), s0 - 24);
    /* its README first among its views: where it came from, drawn from Markdown; edited and kept */
    assert.deepEqual(await page.$$eval("#termsview .tseg [data-tab]", (els) => els.map((e) => e.dataset.tab)), ["readme", "overview", "entry", "json", "random", "map"]);
    assert.deepEqual(await page.$$eval("#termsview .tswitch [data-tab]", (els) => els.map((e) => e.dataset.tab)), ["random", "map"], "랜덤 and 의미 지도, a switch of their own");
    await page.click('#termsview .tseg [data-tab="readme"]');
    assert.equal(await page.textContent("#termsview .treadme h1"), "Enterprise Business Dictionary");
    assert.match(await page.textContent("#termsview .treadme"), /UN\/CEFACT Web Vocabulary[\s\S]*Silverston/);
    /* the English sources' table, the Korean sources' table, and a row for each subject area */
    assert.equal(await page.$$eval("#termsview .treadme .mdtable tbody tr", (els) => els.length), 6 + 6 + ENTERPRISE_TERMS.length);
    assert.match(await page.textContent("#termsview .treadme"), /한국어로 읽기/);
    await page.click('#termsview [data-act="readme-edit"]');
    await page.fill("#termsview .treadme-in", "# Ours\n\nKept by **data governance**.");
    await page.click('#termsview [data-act="readme-save"]');
    assert.equal(await page.innerHTML("#termsview .treadme h1"), "Ours");
    assert.match(await page.innerHTML("#termsview .treadme p"), /<strong>data governance<\/strong>/);
    await page.click('#termsview .tseg [data-tab="overview"]');
    const gm = await page.evaluate(() => FUZZYDOCS.app.state.glossary.terms.find((t) => t.name === "Gross Margin"));
    assert.deepEqual(gm.path, ["Finance and accounting", "Income statement"]);
    assert.equal(gm.formula, "[Gross Profit] ÷ [Net Revenue] × 100");
    assert.match(gm.about, /^Gross profit as a percentage of net revenue\.$/);
    /* a dictionary of 700 terms opens at its subjects: a subject's terms shown on asking */
    await page.click('#termsview .ttree .tcat:has-text("Income statement") .tchev');
    await page.click(`#termsview .ttree [data-term="${gm.id}"]`);
    assert.match(await page.textContent("#termsview .tdef"), /SourcesCFA Institute/, "the dictionary's sources on the term page");
    await page.click('#termsview button[data-act="delete"]');
    assert.match(await page.textContent('#termsview button[data-act="delete"]'), /sure/);
    await page.click('#termsview button[data-act="delete"]');
    assert.equal(await page.textContent("#termsview .tcount"), "");
    assert.deepEqual(await page.$$eval("#termsview .tdict[data-dict]", (els) => els.map((e) => e.dataset.dict)), ["governance"], "no dictionary left");
    await context.close();
  }],
  ["Terms: the page's bar and the index's head end on one line, on every tab, scrolled or not, wide or narrow", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await page.setViewportSize({ width: 1400, height: 820 });
    await page.click('#navbar button[data-view="terms"]');
    await page.click('#termsview button[data-act="new"]');
    await page.click('#termsview button[data-start="de"]');
    await page.click('#termsview button[data-act="language"][data-lang="de"]');
    await page.waitForFunction(() => document.querySelector("#termsview .tcount").textContent !== "");
    const level = async (what) => {
      await page.waitForFunction(() => {
        const b = (s) => document.querySelector(s).getBoundingClientRect().bottom;
        return Math.abs(b("#termsview .ttools") - b("#termsview .tmain>.tbar1")) < 1;
      }, null, { timeout: 3000 }).catch(() => {});
      const [tools, bar] = await page.$$eval("#termsview .ttools, #termsview .tmain>.tbar1", (els) => els.map((e) => Math.round(e.getBoundingClientRect().bottom)));
      assert.equal(bar, tools, what);
    };
    for (const tab of ["overview", "entry", "json", "shape", "readme"]) {
      await page.click(`#termsview .tbar1 button[data-tab="${tab}"]`);
      await level(tab);
    }
    await page.click('#termsview .tbar1 button[data-tab="shape"]');
    await page.evaluate(() => { document.querySelector("#termsview .tmain").scrollTop = 400; });
    await level("scrolled");
    await page.setViewportSize({ width: 900, height: 820 });
    await level("narrow");
    await context.close();
  }],
  ["Terms: the levels swapped in 설정 regroup the tree, and swapped back regroup it again, no word losing its group; a field's look shows on the card", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await page.click('#navbar button[data-view="terms"]');
    await page.click('#termsview button[data-act="new"]');
    await page.click('#termsview button[data-start="de"]');
    await page.click('#termsview button[data-act="language"][data-lang="de"]');
    await page.waitForFunction(() => document.querySelector("#termsview .tcount").textContent !== "");
    const tops = () => page.locator('#termsview .ttree .tcat[aria-level="1"]').allTextContents();
    const def = async () => JSON.parse(await page.textContent("#termsview .shprev pre"));
    const save = async () => { await page.click('#termsview .tbar1 button[data-act="shape-save"]'); await page.waitForSelector('#termsview .tseg [data-tab="overview"][aria-pressed="true"]'); };
    assert.ok((await tops())[0].includes("1–500"));
    /* the band moved below the part of speech: the word stays the deepest */
    await page.click('#termsview .tbar1 button[data-tab="shape"]');
    await page.click('#termsview [data-move="levels:0:1"]');
    let d = await def();
    assert.deepEqual([shapeIn(d).levels.map((l) => l.key), termIn(d).at], [["pos", "band"], 1]);
    await save();
    assert.ok((await tops())[0].includes("Adjective"), (await tops()).join(" | "));
    /* and back: every word in its band again */
    await page.click('#termsview .tbar1 button[data-tab="shape"]');
    await page.click('#termsview [data-move="levels:0:1"]');
    d = await def();
    assert.deepEqual([shapeIn(d).levels.map((l) => l.key), termIn(d).at], [["band", "pos"], 1]);
    /* the rank, left off the cards, put on them, and the example made small */
    const wordFields = (x) => termIn(x).term.fields;
    assert.equal(wordFields(d).find((f) => f.key === "rank").look, "hidden");
    const at = wordFields(d).findIndex((f) => f.key === "rank"), ex = wordFields(d).findIndex((f) => f.key === "example");
    /* each field's UI folded until opened; open, it stays open while choosing */
    assert.equal(await page.isVisible(`#termsview [data-look="L1/0:${at}:plain"]`), false, "folded at first");
    /* the layers and the kind folded to their lines until opened */
    assert.equal(await page.isVisible('#termsview details[data-ui="rank"] > summary'), false, "objects folded at first");
    await page.click("#termsview [data-foldall]");
    assert.equal(await page.locator("#termsview .shrow.shfolded").count(), 0, "all opened");
    assert.equal(await page.textContent("#termsview [data-foldall]"), "Fold all");
    /* one folded again by its own toggle, the rest left open */
    await page.click("#termsview .shlevel[data-i='0'] > .shmain > .shline > .shfold");
    assert.equal(await page.locator("#termsview .shrow.shfolded").count(), 1);
    assert.equal(await page.textContent("#termsview [data-foldall]"), "Unfold all");
    await page.click("#termsview .shlevel[data-i='0'] > .shmain > .shline > .shfold");
    await page.click('#termsview details[data-ui="rank"] > summary');
    await page.click(`#termsview [data-look="L1/0:${at}:plain"]`);
    assert.ok(await page.isVisible(`#termsview [data-look="L1/0:${at}:hidden"]`), "still open");
    await page.click('#termsview details[data-ui="example"] > summary');
    await page.click(`#termsview [data-size="L1/0:${ex}:small"]`);
    d = await def();
    assert.deepEqual([wordFields(d)[at].look, wordFields(d)[ex].size], ["plain", "small"]);
    await save();
    assert.ok((await tops())[0].includes("1–500"), (await tops()).join(" | "));
    assert.ok(await page.evaluate(() => FUZZYDOCS.app.state.glossary.terms.every((t) => t.path.length === 2 && /–/.test(t.path[0]))), "every word in its band");
    await page.click('#termsview button[data-tab="random"]');
    assert.ok((await page.locator("#termsview .tlk-k").allTextContents()).includes("Rank"));
    /* the example plain text, as it comes, made small */
    assert.ok(await page.isVisible('#termsview .tlk-row.tlk-small:has(.tlk-k:text-is("Example"))'));
    assert.equal(await page.locator("#termsview .tlk-quote").count(), 0, "no quote by default");
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["Terms: on a term's page every field is shown as its shape says: a note as a quote at its size, the sources as chips, the owner under its name", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    const d = enterpriseDictionary("Enterprise Business Dictionary", 1);
    const look = { note: { look: "quote", size: "large" }, noteKo: { look: "code", size: "small" }, reference: { look: "chips" }, aboutKo: { look: "hidden" } };
    const fields = [...d.kinds[0].fields.map((f) => ({ ...f, ...(look[f.key] || {}) })), { key: "owner", name: "Steward", type: "string", role: "owner" }, { key: "internal", name: "Internal", type: "string", role: "", look: "hidden" }];
    const r = d.records.find((x) => x.name === "Earned Exposure");
    /* a level's own fields, one of them hidden */
    const levels = d.levels.map((l, i) => (i === 1 ? { ...l, fields: [{ key: "about", name: "Definition", type: "string", role: "about" }, { key: "secret", name: "Secret", type: "string", role: "", look: "hidden" }] } : { ...l, fields: [{ key: "memo", name: "Memo", type: "string", role: "", look: "hidden" }] }));
    const one = { ...d, levels, kinds: [{ ...d.kinds[0], fields }], records: [{ ...r, values: { ...r.values, owner: "Pricing team", internal: "Not for the page" } }] };
    await page.click('#navbar button[data-view="terms"]');
    await page.click('#termsview button[data-act="new"]');
    await page.click('#termsview button[data-start="file"]');
    await page.setInputFiles('#termsview input[type="file"]', { name: "looks.dictionary.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(dictionaryJson(one))) });
    await page.waitForFunction(() => document.querySelector("#termsview .tcount").textContent !== "");
    await page.click("#termsview .tterm[data-term]");
    const quote = page.locator("#termsview .tdef dd blockquote.tlk-quote p.tlk-qfirst.tlk-large");
    assert.equal(await quote.textContent(), r.values.note);
    assert.equal(await quote.evaluate((e) => getComputedStyle(e).fontSize), "16px");
    const code = page.locator("#termsview .tdef dd .tlk-small code.tlk-code");
    assert.equal(await code.textContent(), r.values.noteKo);
    assert.equal(await code.evaluate((e) => getComputedStyle(e).fontSize), "11px");
    assert.deepEqual(await page.locator("#termsview .tdef dd .tchip").allTextContents(), [...r.values.synonyms, ...r.values.reference]);
    const rows = await page.$$eval("#termsview .tdef dt", (els) => els.map((e) => [e.textContent, e.nextElementSibling.textContent]));
    assert.ok(rows.some(([k, v]) => k === "Steward" && v === "Pricing team"), JSON.stringify(rows));
    /* a field set hidden (숨김) is not on the page: neither an own field nor a role's row */
    assert.ok(!rows.some(([k]) => k === "Internal" || k === "Korean definition"), JSON.stringify(rows));
    assert.ok(!(await page.textContent("#termsview .tmain")).includes(r.values.aboutKo));
    /* nor on a group's page; one whose every field is hidden has no card of fields at all */
    await page.click('#termsview .tcat.pickable[aria-level="1"] .tcname');
    await page.waitForFunction((n) => document.querySelector("#termsview .tname1 .tko")?.textContent === n, levels[0].name);
    assert.equal(await page.locator("#termsview .tmain .tdef").count(), 0, "no empty card");
    await page.click('#termsview .tcat.pickable[aria-level="2"] .tcname');
    assert.deepEqual(await page.$$eval("#termsview .tdef dt", (els) => els.map((e) => e.textContent)), ["Definition"]);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["Terms: a group with a field of its own is picked in the tree: its page (its field, how its terms fall, its terms), 입력 with its field alone, saved; back to it by the address", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await page.click('#navbar button[data-view="terms"]');
    await page.click('#termsview button[data-act="new"]');
    await page.click('#termsview button[data-start="standard"]');
    await page.click('#termsview button[data-act="standard"]');
    await page.waitForFunction(() => document.querySelector("#termsview .tcount").textContent !== "");
    /* a subject area given a definition of its own, in 설정 */
    await page.click('#termsview .tbar1 button[data-tab="shape"]');
    await page.click('#termsview [data-pick="about"]');
    await page.click('#termsview .shpick [data-into="L0"]');
    await page.click('#termsview .tbar1 button[data-act="shape-save"]');
    await page.waitForSelector('#termsview .tseg [data-tab="overview"][aria-pressed="true"]');
    /* the subject areas can be picked by name; the subjects, with no field of their own, only open */
    const area = page.locator('#termsview .ttree .tcat[aria-level="1"]').filter({ hasText: /Actuarial$/ });
    assert.ok(await area.evaluate((e) => e.classList.contains("pickable")));
    assert.equal(await page.locator('#termsview .ttree .tcat.pickable[aria-level="2"]').count(), 0);
    await area.locator(".tcname").click();
    assert.equal(await area.getAttribute("aria-selected"), "true");
    assert.equal((await page.textContent("#termsview .tname1")).trim().split(/\s/)[0], "Actuarial");
    assert.match(await page.textContent("#termsview .tdef"), /—/);
    const heads = await page.locator("#termsview .tuse h3").allTextContents();
    assert.ok(heads.some((h) => /Subject/.test(h)), heads.join(" | "));
    const n = await page.evaluate(() => FUZZYDOCS.app.state.glossary.terms.filter((t) => t.path[0] === "Actuarial").length);
    assert.equal(await page.locator("#termsview .tbox .tchip[data-term]").count(), Math.min(n, 40));
    assert.match(await page.evaluate(() => location.hash), /\/overview\/g\/Actuarial$/);
    /* 입력: the area's place and its own field, nothing of its terms */
    await page.click('#termsview .tseg button[data-tab="entry"]');
    assert.equal(await page.locator("#termsview .enform [data-name]").count(), 0);
    assert.equal(await page.locator("#termsview .enform [data-g]").count(), 1);
    await page.fill("#termsview .enform [data-g]", "The mathematics of insurance risk.");
    await page.click("#termsview [data-save-group]");
    await page.waitForSelector("#termsview .tname1");
    assert.match(await page.textContent("#termsview .tdef"), /mathematics of insurance risk/);
    /* a term then: its own fields in 입력, none of its area's */
    const id = await page.evaluate(() => FUZZYDOCS.app.state.glossary.terms.find((t) => t.path[0] === "Actuarial").id);
    await page.evaluate((i) => FUZZYDOCS.terms.pick(i), id);
    await page.click('#termsview .tseg button[data-tab="entry"]');
    assert.equal(await page.locator("#termsview .enform [data-g]").count(), 0);
    assert.ok((await page.inputValue("#termsview [data-name]")).length > 0);
    /* back to the area's page by the browser's Back */
    await page.goBack();
    await page.goBack();
    await page.waitForFunction(() => /\/overview\/g\/Actuarial$/.test(location.hash));
    await page.waitForFunction(() => document.querySelector("#termsview .tname1") && document.querySelector("#termsview .tname1").textContent.startsWith("Actuarial"));
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["Terms: two kinds of entry on different levels: each tagged in the tree and on its page with its own fields; 입력 picks the kind, its levels and fields follow; kept as that kind", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    const level = (key, name) => ({ key, name, type: "object", fields: [] });
    let d = newDictionary("Kinds", { levels: [level("area", "Area"), level("subject", "Subject")], kinds: [
      { key: "term", name: "Term", at: 1, fields: [{ key: "about", name: "Definition", type: "string", role: "about" }] },
      { key: "code", name: "Code value", at: 0, fields: [{ key: "about", name: "Meaning", type: "string", role: "about" }, { key: "sys", name: "Systems", type: "array", role: "" }] },
    ] }, 1);
    d = putRecord(d, { kind: "term", path: ["Pricing", "Rates"], name: "Base Rate", values: { about: "The rate before any factor." } }, 2);
    d = putRecord(d, { kind: "code", path: ["Pricing"], name: "RT01", values: { about: "Standard rating plan.", sys: ["PAS"] } }, 3);
    await page.click('#navbar button[data-view="terms"]');
    await page.click('#termsview button[data-act="new"]');
    await page.click('#termsview button[data-start="file"]');
    await page.setInputFiles('#termsview input[type="file"]', { name: "kinds.dictionary.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(dictionaryJson(d))) });
    await page.waitForFunction(() => document.querySelector("#termsview .tcount").textContent !== "");
    const termOf = (name) => page.evaluate((n) => FUZZYDOCS.app.state.glossary.terms.find((t) => t.name === n), name);
    const code = await termOf("RT01");
    assert.deepEqual([code.kind, code.path], ["code", ["Pricing"]], "the code value sits on the area");
    await page.evaluate((i) => FUZZYDOCS.terms.pick(i), code.id);
    assert.equal(await page.textContent("#termsview .tname1 .tkindtag"), "Code value");
    const rows = await page.$$eval("#termsview .tdef dt", (els) => els.map((e) => e.textContent));
    assert.ok(rows.includes("Meaning") || (await page.textContent("#termsview .tdef")).includes("Standard rating plan."), rows.join(" | "));
    assert.ok((await page.textContent("#termsview .ttree")).includes("Code value"), "the tree says each row's kind");
    assert.ok(!rows.includes("Synonyms") && !rows.includes("Formula"), "no empty row for a role its kind has not");
    assert.ok(rows.includes("Systems"), "its own field");
    /* 입력: the code value being edited, its kind kept; a new one, then the kind switched to see its levels follow */
    await page.click('#termsview .tseg button[data-tab="entry"]');
    assert.deepEqual(await page.$$eval("#termsview .enkinds button", (bs) => bs.map((b) => [b.textContent, b.getAttribute("aria-pressed"), b.disabled])), [["Code value", "true", false], ["Term", "false", true]], "outermost first, as the file nests them");
    assert.equal(await page.locator("#termsview .enform .enlevel").count(), 1);
    await page.click("#termsview [data-reset-rec]");
    await page.click('#termsview .enkinds button[data-kind="term"]');
    assert.equal(await page.locator("#termsview .enform .enlevel").count(), 2, "a term's place runs to the subject");
    assert.ok(await page.isVisible('#termsview .enform .enrow:has-text("Definition")'));
    await page.click('#termsview .enkinds button[data-kind="code"]');
    assert.equal(await page.locator("#termsview .enform .enlevel").count(), 1);
    assert.ok(await page.isVisible('#termsview .enform .enrow:has-text("Systems")'));
    await page.fill('#termsview .enform [data-level="0"]', "Claims");
    await page.fill("#termsview .enform [data-name]", "CL09");
    await page.fill('#termsview .enform [data-f="about"]', "Closed without payment.");
    await page.click("#termsview [data-save-rec]");
    await page.waitForFunction(() => FUZZYDOCS.app.state.glossary.terms.some((t) => t.name === "CL09"));
    const added = await termOf("CL09");
    assert.deepEqual([added.kind, added.path], ["code", ["Claims"]]);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["Terms: a dictionary's views: the tree switched to one groups the same entries by a field's values and their kind (an entry in two groups), back to their places; a view made in the Shape view, kept in the file", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    const level = (key, name) => ({ key, name, type: "object", fields: [] });
    let d = newDictionary("Views", { levels: [level("area", "Area"), level("subject", "Subject")], kinds: [
      { key: "term", name: "Term", at: 1, fields: [{ key: "sys", name: "Systems", type: "array", role: "" }, { key: "owner", name: "Owner", type: "string", role: "owner" }] },
      { key: "code", name: "Code value", at: 0, fields: [{ key: "owner", name: "Owner", type: "string", role: "owner" }] },
    ] }, 1);
    d = putRecord(d, { kind: "term", path: ["Pricing", "Rates"], name: "Base Rate", values: { sys: ["PAS", "DWH"], owner: "Actuarial" } }, 2);
    d = putRecord(d, { kind: "code", path: ["Pricing"], name: "RT01", values: { owner: "Actuarial" } }, 3);
    d = { ...d, views: [{ key: "bySystem", name: "By system", by: ["field:sys"] }, { key: "byOwner", name: "By owner", by: ["field:owner", "kind"] }] };
    await page.click('#navbar button[data-view="terms"]');
    await page.click('#termsview button[data-act="new"]');
    await page.click('#termsview button[data-start="file"]');
    await page.setInputFiles('#termsview input[type="file"]', { name: "views.dictionary.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(dictionaryJson(d))) });
    await page.waitForFunction(() => document.querySelector("#termsview .tcount").textContent !== "");
    const cats = () => page.$$eval("#termsview .ttree .tcat .tcname", (xs) => xs.map((x) => x.textContent));
    const rows = () => page.$$eval("#termsview .ttree .tterm .tname", (xs) => xs.map((x) => x.textContent));
    assert.ok(await page.isVisible("#termsview .tviewsel"));
    assert.deepEqual(await page.$$eval("#termsview .tviewsel option", (os) => os.map((o) => o.textContent)), ["Their places", "By system", "By owner"]);
    assert.deepEqual(await cats(), ["Pricing", "Rates"]);
    await page.selectOption("#termsview .tviewsel select", "bySystem");
    assert.deepEqual(await cats(), ["DWH", "PAS", "(none)"], "nothing to group by: last");
    assert.deepEqual(await rows(), ["Base Rate", "Base Rate", "RT01"], "a list's each value a group of its own");
    await page.selectOption("#termsview .tviewsel select", "byOwner");
    assert.deepEqual(await cats(), ["Actuarial", "Code value", "Term"]);
    /* a term picked in a view opens its page; the view's groups have no page of their own */
    await page.click('#termsview .ttree .tterm:has-text("Base Rate")');
    assert.equal((await page.textContent("#termsview .tname1")).trim().split(/\s/)[0], "Base");
    assert.equal(await page.locator("#termsview .ttree .tcat.pickable").count(), 0);
    await page.selectOption("#termsview .tviewsel select", "");
    assert.deepEqual(await cats(), ["Pricing", "Rates"]);
    /* a third view made in the Shape view: by area, then by the folders using an entry */
    await page.click('#termsview .tbar1 button[data-tab="shape"]');
    assert.equal(await page.locator("#termsview .shview").count(), 2);
    assert.deepEqual(await page.$$eval('#termsview .shview[data-view="1"] .shvk', (xs) => xs.map((x) => x.textContent)), ["Owner", "Kind of entry"], "a field both kinds have, by its name");
    await page.click('#termsview [data-add="view"]');
    await page.fill('#termsview [data-vname="2"]', "By area and folder");
    await page.selectOption('#termsview select[data-vadd="2"]', "use:folder");
    await page.selectOption('#termsview select[data-vadd="2"]', "level:area");
    await page.click('#termsview [data-vmove="2:1:-1"]');
    assert.deepEqual(await page.$$eval('#termsview .shview[data-view="2"] .shvk', (xs) => xs.map((x) => x.textContent)), ["Area", "Folders using it"]);
    const def = JSON.parse(await page.textContent("#termsview .shprev pre"));
    assert.deepEqual(def.views[2], { key: "view3", name: "By area and folder", by: ["level:area", "use:folder"] });
    await page.click('#termsview .tbar1 button[data-act="shape-save"]');
    await page.waitForSelector('#termsview .tseg [data-tab="overview"][aria-pressed="true"]');
    await page.selectOption("#termsview .tviewsel select", "view3");
    assert.ok(await page.isVisible("#termsview .tviewhint"), "a view by use says a folder is needed");
    assert.deepEqual(await cats(), ["Pricing", "(none)"]);
    const kept = await page.evaluate(() => FUZZYDOCS.terms.list().find((x) => x.name === "Views").views.map((v) => v.key));
    assert.deepEqual(kept, ["bySystem", "byOwner", "view3"]);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["Terms: a kind's layout from the JSON: its label beside the name in the tree and on its page, its page's sections in its order (others left off), its cards' fields; set in the Shape view's Layout", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    const layout = { label: "gloss", card: ["rank", "gloss"], page: ["mentions", "fields"] };
    let d = newDictionary("Laid out", { levels: [], kinds: [{ key: "word", name: "Word", at: -1, layout, fields: [
      { key: "gloss", name: "Gloss", type: "string", role: "" }, { key: "about", name: "Definition", type: "string", role: "about" },
      { key: "rank", name: "Rank", type: "number", role: "", look: "hidden" }, { key: "note", name: "Note", type: "string", role: "" },
    ] }] }, 1);
    d = putRecord(d, { kind: "word", path: [], name: "casa", values: { gloss: "house", about: "A building to live in.", rank: 7, note: "Common." } }, 2);
    await page.click('#navbar button[data-view="terms"]');
    await page.click('#termsview button[data-act="new"]');
    await page.click('#termsview button[data-start="file"]');
    await page.setInputFiles('#termsview input[type="file"]', { name: "laid.dictionary.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(dictionaryJson(d))) });
    await page.waitForFunction(() => document.querySelector("#termsview .tcount").textContent !== "");
    /* the card of the day: its listed fields, in its order, the hidden rank among them, the note not */
    assert.deepEqual(await page.$$eval("#termsview .tlk-card .tlk-k", (xs) => xs.map((x) => x.textContent)), ["Rank", "Gloss"]);
    assert.equal(await page.textContent('#termsview .ttree .tterm:has-text("casa") .tko'), "house");
    await page.click('#termsview .ttree .tterm:has-text("casa")');
    assert.equal(await page.textContent("#termsview .tname1 .tko"), "house");
    /* the mentions first, then the fields; the use, columns and the rest left off */
    const order = await page.$$eval("#termsview .tmain > *", (xs) => xs.map((x) => x.className || x.tagName));
    assert.ok(order.indexOf("tdef") > 0 && order.findIndex((c) => c === "SECTION") < order.indexOf("tdef"), order.join(" "));
    assert.equal(await page.locator("#termsview .tmain .tuse, #termsview .tmain .tinferred").count(), 0);
    /* the Shape view: the kind's layout, the label set again, the note put on its cards, the page as usual */
    await page.click('#termsview .tbar1 button[data-tab="shape"]');
    await page.click("#termsview [data-foldall]");
    await page.click('#termsview .shlayout summary');
    assert.equal(await page.inputValue("#termsview select[data-llabel]"), "gloss");
    await page.selectOption("#termsview select[data-llabel]", "note");
    await page.check('#termsview [data-lcard$=":note"]');
    await page.click('#termsview [data-lreset$=":page"]');
    const def = JSON.parse(await page.textContent("#termsview .shprev pre"));
    assert.deepEqual(def.fields[0].layout, { label: "note", card: ["gloss", "rank", "note"] }, "the card in the fields' order; the page as usual: unsaid");
    await page.click('#termsview .tbar1 button[data-act="shape-save"]');
    await page.waitForSelector('#termsview .tseg [data-tab="overview"][aria-pressed="true"]');
    assert.equal(await page.textContent('#termsview .ttree .tterm:has-text("casa") .tko'), "Common.");
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["Terms: a dictionary's shape drawn, levels and fields added, dragged and reordered, kept across a reload", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    /* tall enough for a drag from the library to a layer without the editor scrolling under it */
    await page.setViewportSize({ width: 1400, height: 1400 });
    await page.click('#navbar button[data-view="terms"]');
    await page.click('#termsview button[data-act="new"]');
    await page.fill("#termsview .tname-in", "제품 사전");
    await page.click('#termsview button[data-start="empty"]');
    assert.equal(await page.inputValue("#termsview .tname-in"), "제품 사전", "the name kept");
    /* two levels; the term (an object) dropped on the second, a synonym dragged into it, an owner added by its + */
    await page.click('#termsview [data-add="level"]');
    await page.fill('#termsview [data-name="levels:0"]', "제품군");
    await page.click('#termsview [data-add="level"]');
    await page.fill('#termsview [data-name="levels:1"]', "모델");
    await page.dragAndDrop('#termsview .shlib[data-lib="term"]', '#termsview .shlist[data-drop="L1"]');
    assert.equal(await page.inputValue('#termsview [data-name="L1:0"]'), "Term", "named in the page's language");
    await page.dragAndDrop('#termsview .shlib[data-lib="synonyms"]', '#termsview .shlist[data-drop="L1/0"]');
    await page.click('#termsview [data-pick="owner"]');
    await page.click('#termsview .shpick [data-into="L1/0"]');
    assert.equal(await page.locator('#termsview .shlist[data-drop="L1/0"] > .shrow').count(), 2, "the term's own fields");
    /* the levels reordered by dragging, then back by the keyboard's way */
    /* a layer dragged by its grip (inside it, the term would be what is dragged), both in view */
    await page.evaluate(() => { document.querySelector("#termsview .tmain").scrollTop = 0; });
    await page.dragAndDrop('#termsview .shrow[data-list="levels"][data-i="1"] > .shgrip', '#termsview .shrow[data-list="levels"][data-i="0"] > .shgrip');
    assert.equal(await page.inputValue('#termsview [data-name="levels:0"]'), "모델");
    await page.click('#termsview [data-move="levels:1:-1"]');
    assert.equal(await page.inputValue('#termsview [data-name="levels:0"]'), "제품군");
    /* the preview is the dictionary's definition, as its file writes it */
    const def = async () => JSON.parse(await page.textContent("#termsview .shprev pre"));
    let d = await def();
    assert.deepEqual([d.fuzzydocs, d.version, shapeIn(d).levels.map((l) => l.name), termIn(d).at, termIn(d).term.name], ["dictionary", 5, ["제품군", "모델"], 1, "Term"]);
    assert.ok(!("levels" in d || "termAt" in d || "termLabel" in d || "top" in d), "each level and the term where it is, nothing else");
    /* 모델 written as an array; a field of my own, a number, dropped onto 제품군 */
    await page.click('#termsview [data-ltype="1:array"]');
    assert.equal(shapeIn(await def()).levels[1].type, "array");
    await page.click('#termsview [data-add="custom"]');
    await page.fill('#termsview [data-libname="c:0"]', "제품군 설명");
    await page.click('#termsview [data-libtype="c:0:number"]');
    await page.dragAndDrop('#termsview .shlib[data-lib="c:0"]', '#termsview .shlist[data-drop="L0"]');
    assert.equal(await page.inputValue('#termsview [data-name="L0:0"]'), "제품군 설명");
    assert.deepEqual(shapeIn(await def()).levels[0].fields.map((f) => [f.name, f.type]), [["제품군 설명", "number"]]);
    /* an object of my own in the term, holding a field of its own */
    await page.click('#termsview [data-add="custom"]');
    await page.fill('#termsview [data-libname="c:1"]', "출처");
    await page.click('#termsview [data-libtype="c:1:object"]');
    await page.dragAndDrop('#termsview .shlib[data-lib="c:1"]', '#termsview .shlist[data-drop="L1/0"]');
    await page.click('#termsview [data-add="custom"]');
    await page.fill('#termsview [data-libname="c:2"]', "시스템");
    /* into the object by the keyboard's way: picked, then put in */
    await page.click('#termsview [data-pick="c:2"]');
    await page.click('#termsview .shpick [data-into="L1/0/2"]');
    d = await def();
    assert.deepEqual(termIn(d).term.fields.filter((f) => f.name === "출처").map((f) => [f.type, f.fields.map((c) => c.name)]), [["object", ["시스템"]]]);
    /* a field moved from the term onto 모델 itself */
    await page.dragAndDrop('#termsview .shrow[data-list="L1/0"][data-i="1"] > .shgrip', '#termsview .shrow[data-list="L1"][data-i="0"] > .shgrip');
    assert.equal(await page.locator('#termsview .shlist[data-drop="L1"] > .shrow').count(), 2);
    /* a field the page reads keeps the type its meaning needs; the term renamed in place */
    assert.ok(await page.isDisabled('#termsview [data-type="L1/1:0:number"]'), "synonyms stay a list");
    await page.fill('#termsview [data-name="L1:1"]', "제품");
    assert.equal(termIn(await def()).term.name, "제품");
    /* a second kind of entry, on 제품군: a new one each time the library's 용어 is put, its own name and fields */
    await page.click('#termsview [data-pick="term"]');
    await page.click('#termsview .shpick [data-into="L0"]');
    await page.fill('#termsview [data-name="L0:1"]', "코드값");
    await page.click('#termsview [data-pick="about"]');
    await page.click('#termsview .shpick [data-into="L0/1"]');
    assert.deepEqual(kindsIn(await def()).map((k) => [k.name, k.at, k.fields.length]), [["코드값", 0, 1], ["제품", 1, 2]]);
    await page.click('#termsview .tbar1 button[data-act="new-create"]');
    assert.match(await page.textContent("#termsview .tbar1 h2"), /제품 사전/);
    /* kept in this browser */
    await page.evaluate(() => FUZZYDOCS.terms.saved());
    await page.reload();
    await page.click('#navbar button[data-view="terms"]');
    await page.waitForSelector('#termsview .tdsub:has-text("제품 사전")');
    await page.click('#termsview .tdsub:has-text("제품 사전")');
    await page.click('#termsview .tbar1 button[data-tab="shape"]');
    assert.equal(await page.inputValue('#termsview [data-name="levels:1"]'), "모델");
    assert.match(await page.textContent('#termsview .shlist[data-drop="L1"]'), /Owner|담당자/);
    assert.equal(await page.inputValue('#termsview [data-name="L0:0"]'), "제품군 설명");
    assert.equal(await page.getAttribute('#termsview [data-type="L0:0:number"]', "aria-pressed"), "true");
    d = JSON.parse(await page.textContent("#termsview .shprev pre"));
    assert.equal(d.name, "제품 사전", "its name, as saved");
    assert.ok(termIn(d).term.fields.some((f) => f.name === "출처" && f.fields.some((c) => c.name === "시스템")));
    assert.deepEqual(kindsIn(d).map((k) => [k.name, k.at]), [["코드값", 0], ["제품", 1]], "both kinds kept, each where it was");
    /* to the letter what JSON으로 보기 writes, but the records */
    const kept = await page.evaluate(() => JSON.parse(JSON.stringify(FUZZYDOCS.terms.list().find((x) => x.name === "제품 사전"))));
    assert.deepEqual(d, definitionJson(kept.name, kept));
    assert.equal(await page.getAttribute('#termsview [data-ltype="1:array"]', "aria-pressed"), "true");
    /* saved from the top bar, its 저장 right after 삭제; the editor has no button of its own; no type or 민감정보 field */
    assert.ok(await page.isHidden("#termsview .tshape-host .shacts"));
    assert.equal(await page.locator('#termsview .shlibs [data-lib="type"], #termsview .shlibs [data-lib="sensitive"]').count(), 0);
    const bar = await page.$$eval("#termsview .tbar1 > button", (bs) => bs.map((b) => b.dataset.act || b.dataset.tab));
    assert.deepEqual(bar.slice(-2), ["delete", "shape-save"]);
    await page.click('#termsview .tbar1 button[data-act="shape-save"]');
    assert.equal(await page.getAttribute('#termsview .tbar1 button[data-tab="overview"]', "aria-pressed"), "true");
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["Terms: the folder counted by the dictionary, a pivot drilled down and up on rows and columns; a cell lists its documents", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await openSample(page, { home: true });
    await page.click('#navbar button[data-view="terms"]');
    await page.setInputFiles('#termsview input[type="file"]', SAMPLE);
    await page.waitForSelector("#termsview .pvt");
    const rows = () => page.$$eval("#termsview .pvt tbody th .pvname", (els) => els.map((e) => e.textContent));
    const top = await rows();
    assert.ok(top.length >= 3, "the first layer's groups: " + top.join(", "));
    /* a row opened: the layer under it; folded back */
    await page.click("#termsview .pvt tbody button[data-row] >> nth=0");
    assert.ok((await rows()).length > top.length);
    await page.click("#termsview .pvt tbody button[data-row] >> nth=0");
    assert.deepEqual(await rows(), top);
    /* rows drilled down a level at a time, then up */
    await page.click('#termsview .pvbar button[data-drill="rows-down"]');
    const one = (await rows()).length;
    assert.ok(one > top.length, "down one level");
    await page.click('#termsview .pvbar button[data-drill="rows-down"]');
    await page.click('#termsview .pvbar button[data-drill="rows-down"]');
    assert.ok((await page.locator("#termsview .pvt tr.pvterm").count()) >= 10, "down to the terms");
    await page.click('#termsview .pvbar button[data-drill="rows-up"]');
    await page.click('#termsview .pvbar button[data-drill="rows-up"]');
    assert.equal((await rows()).length, one, "up two levels");
    /* columns drilled down one level */
    const colsBefore = await page.locator("#termsview .pvt thead th.pvcol").count();
    await page.click('#termsview .pvbar button[data-drill="cols-down"]');
    assert.ok((await page.locator("#termsview .pvt thead th.pvcol").count()) >= colsBefore);
    /* a drilled column's header spans its subtotal and its subfolders, a tier below */
    if (await page.locator("#termsview .pvt thead th.pvparent").count()) {
      assert.equal(await page.locator("#termsview .pvt thead tr").count(), 2);
      assert.ok(Number(await page.getAttribute("#termsview .pvt thead th.pvparent >> nth=0", "colspan")) >= 2);
      assert.match(await page.textContent("#termsview .pvt thead tr >> nth=1"), /Subtotal/);
      /* the subtotal at the end of its group, after what is under it */
      const tier = await page.$$eval("#termsview .pvt thead tr:nth-child(2) th", (ths) => ths.map((t) => t.textContent.trim()));
      const span = Number(await page.getAttribute("#termsview .pvt thead th.pvparent >> nth=0", "colspan"));
      assert.equal(tier[span - 1], "Subtotal", tier.join(" | "));
    }
    /* by kind of file */
    await page.click('#termsview .pvbar button[data-dim="family"]');
    assert.match(await page.textContent("#termsview .pvt thead"), /Excel|CSV|Text|Word/);
    /* a cell, clicked anywhere in it: its documents, each opening in the reader */
    await page.click("#termsview .pvt tbody td[data-cell] >> nth=0", { position: { x: 4, y: 4 } });
    assert.ok((await page.locator("#termsview .pvcell .tdoc").count()) >= 1);
    await page.click("#termsview .pvcell .tdoc >> nth=0");
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.state.view), "graph");
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["Terms: terms put in by hand, helped by the folder: a column name taken, a synonym and a type suggested, the place kept; as JSON", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await openSample(page, { home: true });
    await page.click('#navbar button[data-view="terms"]');
    await page.click('#termsview button[data-act="new"]');
    await page.fill("#termsview .tname-in", "영업 용어");
    await page.click('#termsview button[data-start="default"]');
    await page.click('#termsview .tbar1 button[data-act="new-create"]');
    await page.click('#termsview button[data-tab="entry"]');
    /* a column name the dictionary lacks, taken as the term's name */
    assert.ok((await page.locator("#termsview .enhelp [data-take]").count()) > 0);
    await page.fill('#termsview [data-level="0"]', "영업");
    await page.fill("#termsview [data-name]", "Revenue");
    await page.waitForTimeout(400);
    /* its columns' kind suggests a type; a synonym typed in the list */
    const suggest = page.locator("#termsview [data-type-suggest]");
    if (await suggest.count()) await suggest.first().click();
    await page.fill('#termsview [data-list][data-f="synonyms"]', "매출, sales");
    await page.keyboard.press("Enter");
    assert.equal(await page.locator('#termsview [data-f-chips="synonyms"] .tchip').count(), 2);
    await page.click("#termsview [data-save-rec]");
    /* added: the term's own page, not the form */
    assert.equal((await page.textContent("#termsview .tname1")).trim().split(/\s/)[0], "Revenue");
    /* 입력 from its page: the term in the form, to edit; 신규 입력, the next in its place */
    await page.click('#termsview button[data-tab="entry"]');
    assert.equal(await page.inputValue("#termsview [data-name]"), "Revenue");
    await page.click("#termsview [data-reset-rec]");
    assert.equal(await page.inputValue("#termsview [data-name]"), "");
    assert.equal(await page.inputValue('#termsview [data-level="0"]'), "영업", "the place kept for the next");
    assert.equal(await page.locator("#termsview .enlist tbody tr").count(), 1);
    /* the next term's group suggested by the dictionary's words, with how likely it is */
    await page.fill("#termsview [data-name]", "Revenue Growth");
    await page.waitForTimeout(400);
    const place = page.locator("#termsview .enhelp button[data-place]");
    assert.ok((await place.count()) >= 1, "a group suggested");
    assert.equal(await place.first().locator(".tdot").count(), 1);
    assert.match(await place.first().getAttribute("title"), /\d+%/);
    await page.fill("#termsview [data-name]", "");
    /* 신규 입력 at the row's end, after the message: a new term, in the place the form was at */
    const reset = await page.locator("#termsview [data-reset-rec]").boundingBox(), add = await page.locator("#termsview [data-save-rec]").boundingBox(), form = await page.locator("#termsview .enform").boundingBox();
    assert.ok(add.x + add.width > form.x + form.width - 40 && reset.x < add.x, "the buttons at the end");
    await page.fill("#termsview [data-name]", "임시");
    await page.click("#termsview [data-reset-rec]");
    assert.equal(await page.inputValue("#termsview [data-name]"), "");
    assert.equal(await page.inputValue('#termsview [data-level="0"]'), "영업");
    /* the term is the page's: the dictionary in use has it */
    assert.deepEqual(await page.evaluate(() => FUZZYDOCS.app.state.glossary.terms.map((t) => [t.name, t.synonyms])), [["Revenue", ["매출", "sales"]]]);
    /* a term picked in the sidebar while adding terms: it is the one in the form, marked in the list */
    await page.fill("#termsview [data-name]", "다른 것");
    await page.click('#termsview .tterm[data-term]:has-text("Revenue")');
    assert.equal(await page.inputValue("#termsview [data-name]"), "Revenue");
    assert.equal(await page.locator("#termsview .enlist tr.on").count(), 1);
    assert.match(await page.textContent("#termsview .enlist tr.on"), /Revenue/);
    await page.click("#termsview [data-reset-rec]");
    /* a group folds by its arrow, not by its name */
    const groups = await page.locator("#termsview .tcat").count();
    await page.click("#termsview .tcat >> nth=0", { position: { x: 120, y: 10 } });
    assert.equal(await page.locator("#termsview .tterm").count(), 1, "the name does not fold it");
    await page.click("#termsview .tcat >> nth=0 >> .tchev");
    assert.equal(await page.locator("#termsview .tterm").count(), 0, "the arrow does");
    assert.equal(await page.locator("#termsview .tcat").count(), groups);
    await page.click("#termsview .tcat >> nth=0 >> .tchev");
    /* every group closed to the first level, then every one opened */
    await page.click('#termsview button[data-tree="shut"]');
    assert.equal(await page.locator("#termsview .tterm").count(), 0, "collapse all");
    assert.equal(await page.locator('#termsview .tcat[aria-level="1"]').count(), await page.locator("#termsview .tcat").count(), "only the first level");
    await page.click('#termsview button[data-tree="open"]');
    assert.equal(await page.locator("#termsview .tterm").count(), 1, "expand all");
    assert.equal(await page.locator("#termsview .tcat").count(), groups);
    /* pasted rows */
    await page.click("#termsview .enpaste summary");
    await page.fill("#termsview [data-paste]", "대분류\t용어\t유사어\n인사\t입사일\thire date");
    await page.click("#termsview [data-paste-add]");
    assert.equal(await page.locator("#termsview .enlist tbody tr").count(), 2);
    /* as JSON, coloured, saved */
    await page.click('#termsview button[data-tab="json"]');
    assert.match(await page.textContent("#termsview .tcode pre"), /"입사일"/);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["Terms: a term's formula run on the folder: the table it ran on and its values; one written in words marked where it stops", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await openSample(page, { home: true });
    await page.click('#navbar button[data-view="terms"]');
    await page.click('#termsview button[data-act="new"]');
    await page.click('#termsview button[data-start="file"]');
    await page.setInputFiles('#termsview input[type="file"]', SAMPLE);
    await page.waitForFunction(() => document.querySelector("#termsview .tcount").textContent !== "");
    await page.click('#termsview .tterm[data-term] >> text=출재율');
    const sec = page.locator("#termsview .tformulas");
    assert.match(await sec.textContent(), /3분기 출재 실적 보고\.pptx/);
    assert.match(await sec.textContent(), /95\.94[\s\S]*98/);
    assert.match(await sec.textContent(), /2 rows, 0 blank/);
    await page.click('#termsview .tterm[data-term] >> text=/^출재$/');
    assert.match(await page.textContent("#termsview .tformulas"), /words/);
    assert.equal(await page.textContent("#termsview .tformulas mark"), "출");
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["Privacy: with masking on, a column marked personal data masks its values in the reader, the search's snippets and the passages export; masking turned off shows them", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await openSample(page, { home: true });
    await page.click('#navbar button[data-view="terms"]');
    await page.click('#termsview button[data-act="new"]');
    await page.click('#termsview button[data-start="file"]');
    await page.setInputFiles('#termsview input[type="file"]', SAMPLE);
    await page.waitForFunction(() => document.querySelector("#termsview .tcount").textContent !== "");
    /* 이름 marked personal data (as a suspect is, in IT 메타 › 개인정보 현황) */
    await page.evaluate(() => FUZZYDOCS.app.actions.markSensitive({ column: "이름", encType: "이름" }));
    await page.waitForFunction(() => FUZZYDOCS.app.privacy.matches.some((m) => m.header === "이름"));
    /* masking is off when the page opens: turned on for the session */
    await page.evaluate(() => FUZZYDOCS.app.actions.setMasking(true));
    /* the reader: claimants.csv's 이름 column masked whole, its other columns as they are */
    await page.click('#navbar button[data-view="graph"]');
    const i = await page.evaluate(() => FUZZYDOCS.app.corpus.docs.findIndex((d) => d.path === "보상/claimants.csv"));
    await page.evaluate((j) => FUZZYDOCS.app.select(j), i);
    await page.click('#rtabs button[data-tab="content"]');
    const cells = await page.$$eval("#rbody td.masked", (els) => els.map((e) => e.textContent));
    assert.ok(cells.length >= 3 && cells.includes("김••"), cells.join());
    assert.ok(!(await page.textContent("#rbody")).includes("김민수"));
    assert.match(await page.textContent("#rbody"), /서울/);
    /* a search for the name finds the file; the snippet is masked */
    await page.keyboard.press("Control+k");
    await page.keyboard.type("김민수");
    await page.waitForSelector("#dlgsearch .srcho .sx");
    const snips = await page.$$eval("#dlgsearch .srcho .sx", (els) => els.map((e) => e.textContent));
    assert.ok(snips.length && snips.every((t) => !t.includes("김민수")), snips.join(" | "));
    /* Escape clears the box, then closes it */
    await page.keyboard.press("Escape");
    if (await page.isVisible("#dlgsearch")) await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("#dlgsearch").open);
    /* the export */
    /* the file the export saves, caught as it is made */
    await page.evaluate(() => { const keep = URL.createObjectURL; URL.createObjectURL = (b) => { b.text().then((t) => { window.__jsonl = t; }); return keep.call(URL, b); }; FUZZYDOCS.app.actions.exportPassages(); URL.createObjectURL = keep; });
    await page.waitForFunction(() => typeof window.__jsonl === "string");
    assert.ok(!(await page.evaluate(() => window.__jsonl.includes("김민수"))), "no masked value in the export");
    /* turned off for the session: shown */
    await page.click("#setbtn");
    await page.click('#setbody button.choice[data-group="masking"][data-v="0"]');
    await page.click("#setclose");
    await page.evaluate((j) => FUZZYDOCS.app.select(j), i);
    await page.click('#rtabs button[data-tab="content"]');
    assert.match(await page.textContent("#rbody"), /김민수/);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["Privacy: masking off at the start; the company's sensitive.json opened in Settings; with masking on, the reader masks by type and rule; kept across a reload", async ({ browser }) => {
    const { mkdtempSync, writeFileSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const dir = mkdtempSync(path.join(tmpdir(), "fuzzydocs-reg-"));
    writeFileSync(path.join(dir, "sensitive.json"), JSON.stringify([{ column: "이름", enc_type: "이름" }, { table: "claimants", column: "사고번호", enc_type: "계좌번호", rule: "BACK2" }]));
    const { page, context, errors } = await openPage(browser);
    await openSample(page, { home: true });
    const open = async (kind, file) => {
      await page.click("#setbtn");
      const chooser = page.waitForEvent("filechooser");
      await page.click(`#setbody button[data-reg-open="${kind}"]`);
      await (await chooser).setFiles(path.join(dir, file));
      await page.waitForFunction((k) => FUZZYDOCS.app.privacy.registry.files[k], kind);
      await page.click("#setclose");
    };
    await open("sensitive", "sensitive.json");
    const reader = async () => {
      await page.click('#navbar button[data-view="graph"]');
      await page.evaluate(() => FUZZYDOCS.app.select(FUZZYDOCS.app.corpus.docs.findIndex((d) => d.path === "보상/claimants.csv")));
      await page.click('#rtabs button[data-tab="content"]');
      return page.$$eval("#rbody td.masked", (els) => els.map((e) => e.textContent));
    };
    /* masking is off at the start: values shown as they are */
    let cells = await reader();
    assert.deepEqual(cells, []);
    assert.match(await page.textContent("#rbody"), /김민수/);
    await page.evaluate(() => FUZZYDOCS.app.actions.setMasking(true));
    cells = await reader();
    assert.ok(cells.includes("김••") && cells.includes("10••"), cells.join());
    assert.match(await page.textContent("#rbody"), /서울/);
    /* the file kept across a reload */
    await page.reload();
    await openSample(page, { home: true });
    await page.waitForFunction(() => FUZZYDOCS.app.privacy.registry.files.sensitive);
    await page.evaluate(() => FUZZYDOCS.app.actions.setMasking(true));
    cells = await reader();
    assert.ok(cells.includes("10••"), cells.join());
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["Terms: the built-in dictionaries offered (the business one, Spanish and German core 3000); its README's tree; the insurer's columns take its terms; a Korean name finds its term; an earlier built-in dictionary kept as it is", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await page.click('#navbar button[data-view="terms"]');
    await page.click('#termsview button[data-act="new"]');
    /* + 사전 추가: the usual or an empty shape, a file, or the Enterprise Business Dictionary; no other built-in one */
    assert.deepEqual(await page.$$eval("#termsview .tstarts button", (bs) => bs.map((b) => b.dataset.start)), ["default", "empty", "file", "standard", "es", "de"], "the business dictionary and the two languages' core vocabularies");
    await page.click('#termsview button[data-start="standard"]');
    assert.match(await page.textContent("#termsview .tnew .thint"), new RegExp(`${ENTERPRISE_COUNT} terms in ${ENTERPRISE_TERMS.length} subject areas`));
    await page.click('#termsview button[data-act="standard"]');
    assert.equal(await page.textContent("#termsview .tcount"), `${ENTERPRISE_COUNT} terms`);
    /* a group of a level with no fields says so on hover; the Shape view shows each level's groups under its name */
    assert.match(await page.getAttribute('#termsview .tcat:has-text("Claims development")', "title"), /^Subject: no fields of its own/);
    await page.click('#termsview .tbar1 button[data-tab="shape"]');
    assert.match(await page.textContent("#termsview .shlevel[data-i='0'] .sheg"), /^e\.g\. Party, Product and service, .* and \d+ more$/);
    assert.match(await page.getAttribute("#termsview .shlevel[data-i='1'] .shegs", "title"), /^Party and role, Person, /);
    await page.click('#termsview .tbar1 button[data-tab="overview"]');
    const pathOf = (pick) => page.evaluate((p) => FUZZYDOCS.app.state.glossary.terms.find((t) => t.name === p || t.korean === p).path, pick);
    assert.deepEqual(await pathOf("Customer Identifier"), ["Party", "Party and role"]);
    assert.deepEqual(await pathOf("Case Reserve"), ["Claims", "Claim financials"]);
    assert.deepEqual(await pathOf("보험계약마진"), ["Finance and accounting", "IFRS 17 liabilities"]);
    assert.deepEqual(await pathOf("Chain Ladder"), ["Actuarial", "Reserving methods"]);
    await page.click('#termsview .tseg [data-tab="readme"]');
    const readme = await page.textContent("#termsview .treadme");
    for (const part of ["Business", "Finance and risk", "Insurance"]) assert.match(readme, new RegExp(`${part}: \\d+ terms in \\d+ subject areas`), part);
    assert.match(readme, /Reserving methods \(7\)/);
    /* the registry's columns named by its terms: the insurer's claims table's CLM_NO is a Claim Number */
    await page.click("#setbtn");
    await page.click('#setbody button[data-reg-builtin="schema"]');
    await page.waitForFunction(() => FUZZYDOCS.app.schema && FUZZYDOCS.app.schema.size > 50);
    await page.click("#setclose");
    const claimNo = await page.evaluate(() => FUZZYDOCS.app.schema.tables.find((t) => t.table === "CLAIM").columns.find((c) => c.name === "CLM_NO").remarks);
    assert.equal(claimNo, "Claim Number");
    assert.ok(await page.evaluate(() => FUZZYDOCS.app.state.glossary.terms.some((t) => t.name === "Claim Number")));
    /* a dictionary added from an earlier built-in one, as the page kept it, keeps its own terms and README */
    const old = { ...enterpriseDictionary("Insurance Business Dictionary", 1), readme: "# Insurance Business Dictionary\n\nAn English non-life insurance dictionary." };
    await page.setInputFiles('#termsview input[type="file"]', { name: "insurance.dictionary.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(dictionaryJson(old))) });
    await page.waitForFunction(() => document.querySelector("#termsview .tbar1 h2")?.textContent === "Insurance Business Dictionary");
    await page.click('#termsview .tseg [data-tab="readme"]');
    assert.match(await page.textContent("#termsview .treadme"), /An English non-life insurance dictionary\./);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["Terms: a built-in term's page shows every field as its dictionary's shape says: in its order, under its names (the built-in one named in the page's language when added), 공통표준's parts nested", async ({ browser }) => {
    const addAndOpen = async (page, name) => {
      await page.click('#navbar button[data-view="terms"]');
      if (!(await page.evaluate(() => !!FUZZYDOCS.app.state.glossary))) {
        await page.click('#termsview button[data-act="new"]');
        await page.click('#termsview button[data-start="standard"]');
        await page.click('#termsview button[data-act="standard"]');
      }
      await page.evaluate((n) => FUZZYDOCS.app.actions.openTerm(FUZZYDOCS.app.state.glossary.terms.find((t) => t.name === n).id), name);
      await page.waitForSelector("#termsview .tdef");
      return page.$$eval("#termsview .tdef:not(.tsubdef) > dt", (els) => els.map((e) => e.textContent));
    };
    const ko = await openPage(browser, { locale: "ko-KR" });
    /* the IT meta's data type first and personal data last; between them the shape's fields, 한글명 beside the name */
    assert.deepEqual(await addAndOpen(ko.page, "Customer Identifier"), ["데이터타입", "정의", "주석", "유사어", "계산식", "출처", "한국어 정의", "한국어 주석", "한국어 출처", "공통표준", "개인정보"]);
    const def = (await ko.page.textContent("#termsview .tdef")).replace(/\s+/g, " ");
    assert.match(def, /한국어 정의 ?기업 안에서 한 고객을 다른 모든 고객과 구별하는 식별자/);
    assert.match(def, /주석 ?—/, "a field with no value a dash");
    assert.match(def, /공통표준 ?표준용어 ?고객번호 ?영문약어 ?CUST_NO ?표준도메인 ?번호V10/);
    /* the K-ICS ratio by its legal name, its earlier name a synonym */
    await addAndOpen(ko.page, "K-ICS Ratio");
    assert.match(await ko.page.textContent("#termsview .tname1"), /지급여력비율/);
    assert.match(await ko.page.textContent("#termsview .tdef"), /유사어[\s\S]*K-ICS 비율[\s\S]*한국어 정의\s*지급여력금액을 지급여력기준금액으로 나눈 비율/);
    assert.deepEqual(ko.errors, []);
    await ko.context.close();
    const en = await openPage(browser);
    assert.deepEqual(await addAndOpen(en.page, "Customer Identifier"), ["Data type", "Definition", "Note", "Synonyms", "Formula", "Sources", "Korean definition", "Korean note", "Korean sources", "Public data standard", "Personal data"]);
    assert.deepEqual(en.errors, []);
    await en.context.close();
  }],
  ["Settings: the built-in example registry (Kestrelmoor Insurance's databases and personal data columns) loaded by a button each, kept, and cleared", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await page.click("#setbtn");
    await page.click('#setbody button[data-reg-builtin="schema"]');
    await page.waitForFunction(() => FUZZYDOCS.app.schema && FUZZYDOCS.app.schema.size > 50);
    await page.click('#setbody button[data-reg-builtin="sensitive"]');
    await page.waitForFunction(() => FUZZYDOCS.app.privacy.registry.files.sensitive);
    const got = await page.evaluate(() => ({ tables: FUZZYDOCS.app.schema.size, schema: FUZZYDOCS.app.privacy.registry.files.schema.name, sensitive: FUZZYDOCS.app.privacy.registry.files.sensitive }));
    assert.equal(got.schema, "kestrelmoor-schema.json");
    assert.equal(got.sensitive.name, "kestrelmoor-sensitive.json");
    assert.ok(got.sensitive.entries >= 50, `${got.sensitive.entries} sensitive columns`);
    /* no example offered once a file is in place */
    await page.waitForFunction(() => !document.querySelector("#setbody button[data-reg-builtin]"));
    /* kept across a reload, as a file opened is */
    await page.reload();
    await page.waitForFunction(() => FUZZYDOCS.app.schema && FUZZYDOCS.app.schema.size > 50);
    await page.click("#setbtn");
    await page.click('#setbody button[data-reg-clear="schema"]');
    await page.waitForSelector('#setbody button[data-reg-builtin="schema"]');
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["Schema: each registry empty offers its file and the example company's; 개인정보 현황 opens the sensitive file; 관리 offers the example until a file is in place", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser, { locale: "ko-KR" });
    await page.click('#navbar button[data-view="terms"]');
    await page.click('#termsview .tdsub[data-govsub="privacy"]');
    assert.equal(await page.locator('#termsview .govempty button[data-gov-open="sensitive"]').count(), 1);
    assert.equal((await page.textContent('#termsview .govempty button[data-gov-builtin="sensitive"]')).trim(), "예시 불러오기 - Kestrelmoor");
    await page.click('#termsview button[data-gov-builtin="sensitive"]');
    await page.waitForFunction(() => FUZZYDOCS.app.privacy.registry.files.sensitive);
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.privacy.registry.files.sensitive.name), "kestrelmoor-sensitive.json");
    await page.click('#termsview .tdsub[data-govsub="catalog"]');
    await page.click('#termsview .govempty button[data-gov-builtin="schema"]');
    await page.waitForFunction(() => FUZZYDOCS.app.schema && FUZZYDOCS.app.schema.size > 50);
    await page.click('#termsview .tdsub[data-govsub="files"]');
    await page.waitForSelector('#termsview .rsec[data-kind="schema"] .trel');
    assert.equal(await page.locator("#termsview button[data-gov-builtin]").count(), 0, "no example once both files are in place");
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["Schema: the company's schema opened in Settings; IT meta › Catalog lists its tables, one picked shows its columns, types, terms and extracts; a term's columns in the database", async ({ browser }) => {
    const { mkdtempSync, writeFileSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const dir = mkdtempSync(path.join(tmpdir(), "fuzzydocs-schema-"));
    writeFileSync(path.join(dir, "schema.csv"), "SERVER,SCHEMA,TABLE,COLNAME,TYPENAME,LENGTH,SCALE\ngold,CLM,TBCLAIMANT,사고번호,VARCHAR,10,\ngold,CLM,TBCLAIMANT,이름,VARCHAR,100,\ngold,CLM,TBCLAIMANT,지역,VARCHAR,20,\ngold,CLM,TBETC,X,INTEGER,,\n");
    const { page, context, errors } = await openPage(browser);
    await openSample(page, { home: true });
    await page.click('#navbar button[data-view="terms"]');
    await page.click('#termsview button[data-act="new"]');
    await page.click('#termsview button[data-start="file"]');
    await page.setInputFiles('#termsview input[type="file"]', SAMPLE);
    await page.waitForFunction(() => document.querySelector("#termsview .tcount").textContent !== "");
    await page.click("#setbtn");
    const chooser = page.waitForEvent("filechooser");
    await page.click('#setbody button[data-reg-open="schema"]');
    await (await chooser).setFiles(path.join(dir, "schema.csv"));
    await page.waitForFunction(() => FUZZYDOCS.app.schema && FUZZYDOCS.app.schema.size === 2);
    await page.click("#setclose");
    await page.click('#termsview .tdict[data-dict="governance"]');
    await page.click('#termsview button[data-govsub="catalog"]');
    /* every table listed, by server; the one picked shows its columns, types and the folder's extract of it */
    assert.equal(await page.locator("#termsview button[data-gtable]").count(), 2);
    await page.click('#termsview button[data-gtable*="TBCLAIMANT"]');
    const main = await page.textContent("#termsview .gpane");
    assert.match(main, /gold\.CLM\.TBCLAIMANT/);
    assert.match(main, /VARCHAR\(10\)/);
    assert.match(main, /claimants\.csv/);
    /* a term named in the table opens on its page, with its columns in the database */
    await page.click('#termsview .gpane button.tchip[data-term] >> text=사고번호');
    assert.match(await page.textContent("#termsview .tmain"), /In the database[\s\S]*gold\.CLM\.TBCLAIMANT[\s\S]*사고번호/);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["Governance: the sensitive file opened in the view; columns by name and near name, suspects marked as personal data, what a query exposes", async ({ browser }) => {
    const { mkdirSync, mkdtempSync, readFileSync, writeFileSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const root = mkdtempSync(path.join(tmpdir(), "fuzzydocs-gov-")), dir = path.join(root, "hr");
    mkdirSync(dir);
    writeFileSync(path.join(dir, "people.csv"), "name,contact,rrmo\nKim,kim@a.com,900101-1234567\nLee,lee@b.kr,880202-2345678\nPark,park@c.org,770303-1456789\n");
    writeFileSync(path.join(dir, "export.sql"), "INSERT INTO mart.people (jumin) SELECT a.rrno FROM myschema.tbacct a;\n");
    writeFileSync(path.join(root, "sensitive.json"), JSON.stringify([{ schema: "MYSCHEMA", table: "TBACCT", column: "RRNO", enc_type: "주민번호", rule: "BACK7" }, { column: "name", enc_type: "이름" }]));
    const { page, context, errors } = await openPage(browser);
    await page.setInputFiles("#picker", dir);
    await page.waitForFunction(() => FUZZYDOCS.app.corpus && FUZZYDOCS.app.corpus.docs.length === 2 && FUZZYDOCS.app.corpus.docs.some((d) => d.sql), null, { timeout: 60000 });
    await page.click('#navbar button[data-view="terms"]');
    await page.click('#termsview .tdict[data-dict="governance"]');
    await page.click('#termsview button[data-govsub="files"]');
    const chooser = page.waitForEvent("filechooser");
    await page.click('#termsview button[data-gov-open="sensitive"]');
    await (await chooser).setFiles(path.join(root, "sensitive.json"));
    await page.waitForFunction(() => FUZZYDOCS.app.privacy.registry.files.sensitive);
    await page.click('#termsview button[data-govsub="privacy"]');
    const main = page.locator("#termsview .tmain");
    await page.waitForFunction(() => /Near names/.test(document.querySelector("#termsview .tmain").textContent));
    const text = await main.textContent();
    assert.equal(await page.locator("#termsview .tmain table.gprivt tbody tr").count(), 3);
    assert.match(text, /Near names[\s\S]*Suspects[\s\S]*contact[\s\S]*What the folder's queries expose[\s\S]*mart\.people\.jumin/i);
    assert.match(text, /rrmo[\s\S]*≈[\s\S]*RRNO/);
    assert.match(text, /900101-•••••••/);
    /* the columns' table above their pivot; the sensitive file a click from its editor in 관리, saved as JSON too */
    assert.ok(await page.evaluate(() => { const t = document.querySelector("#termsview .tmain table.gprivt"), p = document.querySelector("#termsview .gpriv-pivot"); return !!(t && p && t.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING); }), "the pivot under the table");
    await page.click('#termsview .tmain button[data-govsub="files"]');
    await page.waitForSelector('#termsview .rsec[data-kind="sensitive"] button[data-reg-json="sensitive"]');
    const download = page.waitForEvent("download");
    await page.click('#termsview button[data-reg-json="sensitive"]');
    const saved = JSON.parse(readFileSync(await (await download).path(), "utf8"));
    assert.deepEqual(saved[0], { schema: "MYSCHEMA", table: "TBACCT", column: "RRNO", enc_type: "주민번호", rule: "BACK7" });
    await page.click('#termsview button[data-govsub="privacy"]');
    assert.match(text, /mart\.people\.jumin[\s\S]*myschema\.tbacct\.rrno/i);
    /* a suspect marked as personal data in the page: masked at once, no longer a suspect */
    await page.click('#termsview button[data-gov-mark="0"]');
    await page.waitForFunction(() => FUZZYDOCS.app.privacy.suspects.length === 0);
    assert.deepEqual(await page.evaluate(() => FUZZYDOCS.app.privacy.registry.uiEntries.map((e) => [e.table, e.column, e.encType])), [["people", "contact", "이메일"]]);
    assert.ok(await page.evaluate(() => FUZZYDOCS.app.privacy.matches.some((m) => m.header === "contact")));
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["IT meta › 개인정보 현황 on the corporate corpus: a pivot of the columns found (kind › name down, folder › file across), and their table sorted, filtered from its headers' popovers, a page at a time", async ({ browser }) => {
    const { execFileSync } = await import("node:child_process");
    const { mkdtempSync, readFileSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const out = mkdtempSync(path.join(tmpdir(), "fuzzydocs-corp-"));
    execFileSync(process.execPath, [path.join(import.meta.dirname, "../../../tools/fixtures/corporate.mjs"), out]);
    const { page, context, errors } = await openPage(browser);
    await page.setInputFiles("#picker", path.join(out, "가온유통"));
    await page.waitForFunction(() => FUZZYDOCS.app.corpus && FUZZYDOCS.app.corpus.docs.filter((d) => d.sql).length === 6, null, { timeout: 120000 });
    for (const [k, f] of [["schema", "schema-syscat.csv"], ["sensitive", "sensitive.json"]]) assert.equal(await page.evaluate(([a, b, c]) => FUZZYDOCS.app.actions.loadRegistry(a, b, c), [k, f, readFileSync(path.join(out, "registry", f), "utf8")]), "");
    await page.waitForFunction(() => FUZZYDOCS.app.privacy.matches.length > 10);
    await page.click('#navbar button[data-view="terms"]');
    await page.click('#termsview .tdict[data-dict="governance"]');
    await page.click('#termsview button[data-govsub="privacy"]');
    const matches = await page.evaluate(() => FUZZYDOCS.app.privacy.matches.map((m) => ({ header: m.header, enc: m.encType || "—" })));
    /* the pivot: a row for each kind, opened to the columns' names; a folder opened down to its files */
    const pv = page.locator("#termsview .gpriv-pivot");
    assert.equal(await pv.locator("tbody tr").count(), new Set(matches.map((m) => m.enc)).size);
    await pv.locator("tbody .pvtog").first().click();
    assert.ok((await pv.locator("tbody tr.pvterm").count()) >= 1, "a kind opens to its columns' names");
    for (let i = 0; i < 6 && !(await pv.locator("thead .pvcol span").allTextContents()).some((t) => /\.(xlsx|csv|sql|md|docx|pptx|json|txt)$/i.test(t)); i++) await pv.locator('thead .pvtog[aria-expanded="false"]').first().click();
    assert.ok((await pv.locator("thead .pvcol span").allTextContents()).some((t) => /\.(xlsx|csv|sql|md|docx|pptx|json|txt)$/i.test(t)), "a folder opens down to its files");
    /* the table: 10 rows a page; all of them on 100 a page */
    const t = page.locator('#termsview [data-dt="gov.priv"]');
    assert.equal(await t.locator("tbody tr").count(), Math.min(10, matches.length));
    await t.locator("[data-dt-per]").selectOption("100");
    const all = Math.min(100, matches.length);
    assert.equal(await t.locator("tbody tr").count(), all);
    /* sorted by kind: descending, then ascending, then as found */
    const cellsOf = (n) => t.locator(`tbody tr td:nth-child(${n})`).allTextContents();
    const inOrder = (xs, dir) => xs.every((x, i) => !i || dir * xs[i - 1].localeCompare(x, "en", { numeric: true }) <= 0);
    const found = await cellsOf(4);
    await t.locator('button[data-dt-sort="type"]').click();
    assert.equal(await t.locator('th[aria-sort="descending"]').count(), 1);
    assert.ok(inOrder(await cellsOf(4), -1), "descending");
    await t.locator('button[data-dt-sort="type"]').click();
    assert.equal(await t.locator('th[aria-sort="ascending"]').count(), 1);
    assert.ok(inOrder(await cellsOf(4), 1), "ascending");
    await t.locator('button[data-dt-sort="type"]').click();
    assert.equal(await t.locator("th[aria-sort]").count(), 0);
    assert.deepEqual(await cellsOf(4), found);
    /* no row of filter boxes: a column filtered from its header's popover */
    assert.equal(await t.locator("thead input").count(), 0);
    /* a column of few values, by ticking them */
    const kinds = [...new Set(matches.map((m) => m.enc))];
    await t.locator('[data-dt-filter="type"]').click();
    assert.equal(await t.locator(".dt-pop input[type=checkbox]").count(), kinds.length);
    await t.locator('.dt-pop [data-dt-every="0"]').click();
    await t.locator(".dt-pop input[type=checkbox]").first().check();
    const kept = await t.locator(".dt-pop label span").first().textContent();
    assert.ok((await cellsOf(4)).every((c) => c.startsWith(kept)), kept);
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.matches(".dt-pop input[type=checkbox]")), true, "the box ticked keeps the focus");
    await page.keyboard.press("Escape");
    assert.equal(await t.locator(".dt-pop").count(), 0);
    assert.equal(await t.locator('[data-dt-filter="type"].on').count(), 1, "the funnel marked while its filter is on");
    await t.locator("[data-dt-clear]").click();
    assert.equal(await t.locator("tbody tr").count(), all);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["IT meta › 카탈로그 on the corporate corpus, master and detail: no page scroll, the list and the table picked each scroll on their own; a table picked keeps the list where it was and opens at its top; ↑ and ↓ pick; a box finds tables; a joined table and a relationship's table open on a click, put in the list's view; 표준 컬럼 laid out the same, its filters kept above, its list never scrolling sideways", async ({ browser }) => {
    const { execFileSync } = await import("node:child_process");
    const { mkdtempSync, readFileSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const out = mkdtempSync(path.join(tmpdir(), "fuzzydocs-corp-"));
    execFileSync(process.execPath, [path.join(import.meta.dirname, "../../../tools/fixtures/corporate.mjs"), out]);
    const { page, context, errors } = await openPage(browser, { height: 520 });
    await page.setInputFiles("#picker", path.join(out, "가온유통"));
    await page.waitForFunction(() => FUZZYDOCS.app.corpus && FUZZYDOCS.app.corpus.docs.filter((d) => d.sql).length === 6, null, { timeout: 120000 });
    for (const [k, f] of [["schema", "schema-syscat.csv"], ["sensitive", "sensitive.json"]]) assert.equal(await page.evaluate(([a, b, c]) => FUZZYDOCS.app.actions.loadRegistry(a, b, c), [k, f, readFileSync(path.join(out, "registry", f), "utf8")]), "");
    await page.click('#navbar button[data-view="terms"]');
    /* the business dictionary, whose key terms make the joins */
    await page.click('#termsview button[data-act="new"]');
    await page.click('#termsview button[data-start="file"]');
    await page.setInputFiles('#termsview input[type="file"]', path.join(out, "registry", "business-dictionary.json"));
    await page.waitForFunction(() => document.querySelector("#termsview .tcount").textContent !== "");
    await page.click('#termsview .tdsub[data-govsub="catalog"]');
    const list = page.locator("#termsview .gsplit .glist");
    assert.ok(await page.evaluate(() => { const m = document.querySelector("#termsview .tmain"); return m.scrollHeight <= m.clientHeight; }), "no page scroll");
    assert.ok(await list.evaluate((el) => el.scrollHeight > el.clientHeight), "the list scrolls inside itself");
    const body = page.locator("#termsview .gpane-body");
    assert.equal(await body.evaluate((el) => getComputedStyle(el).overflowY), "auto", "the detail scrolls on its own");
    const top = await list.evaluate((el) => { el.scrollTop = el.scrollHeight; return el.scrollTop; });
    assert.ok(top > 0);
    /* a table picked low in the list: the list stays where it was */
    const last = page.locator("#termsview .glist button[data-gtable]").last();
    const key = await last.getAttribute("data-gtable");
    await last.click();
    assert.equal(await page.getAttribute("#termsview .glist .gitem.on", "data-gtable"), key);
    assert.equal(await list.evaluate((el) => el.scrollTop), top);
    /* the detail: kept where it was for the same table, at its top for another */
    await body.evaluate((el) => { el.scrollTop = 40; });
    await page.click('#termsview button[data-colfilter="all"]');
    assert.equal(await body.evaluate((el) => el.scrollTop), await body.evaluate((el) => Math.min(40, el.scrollHeight - el.clientHeight)));
    await body.evaluate((el) => { el.scrollTop = 40; });
    /* ↑ picks the table above, the focus kept in the list */
    const keys = await page.$$eval("#termsview .glist button[data-gtable]", (bs) => bs.map((b) => b.dataset.gtable));
    await page.focus("#termsview .glist .gitem.on");
    await page.keyboard.press("ArrowUp");
    assert.equal(await page.getAttribute("#termsview .glist .gitem.on", "data-gtable"), keys[keys.length - 2]);
    assert.equal(await page.evaluate(() => document.activeElement.matches(".gitem.on")), true);
    assert.equal(await body.evaluate((el) => el.scrollTop), 0, "another table opens at its top");
    /* the box finds tables as typed, the page not drawn again */
    await page.locator("#termsview input[data-gmd-find]").pressSequentially("cust");
    const shown = await page.$$eval("#termsview .glist .gitem", (bs) => bs.filter((b) => b.offsetParent).map((b) => b.dataset.gtable));
    assert.ok(shown.length > 0 && shown.every((k) => /cust/i.test(k)), shown.join());
    assert.equal(await page.evaluate(() => document.activeElement.matches("input[data-gmd-find]")), true);
    await page.fill("#termsview input[data-gmd-find]", "");
    const inView = () => page.evaluate(() => { const l = document.querySelector("#termsview .glist"), o = l.querySelector(".gitem.on"), a = l.getBoundingClientRect(), b = o.getBoundingClientRect(); return b.top >= a.top - 1 && b.bottom <= a.bottom + 1; });
    /* a joined table opens on a click, put in the list's view */
    await page.click('#termsview button[data-gtable*="MART_CUST_MON"]');
    const join = page.locator("#termsview .gjoins button[data-gtable-go]").first();
    const to = await join.getAttribute("data-gtable-go");
    await join.click();
    assert.equal(await page.getAttribute("#termsview .glist .gitem.on", "data-gtable"), to);
    assert.ok(await inView(), "the table picked is in the list's view");
    /* a relationship's table, in the semantic model, opens in the catalog */
    await page.click('#termsview .tdsub[data-govsub="model"]');
    const rel = page.locator('#termsview [data-dt="gov.rels"] button[data-gtable-go]').first();
    const relTo = await rel.getAttribute("data-gtable-go");
    await rel.click();
    assert.equal(await page.getAttribute('#termsview .tdsub[data-govsub="catalog"]', "aria-pressed"), "true");
    assert.equal(await page.getAttribute("#termsview .glist .gitem.on", "data-gtable"), relTo);
    assert.ok(await inView());
    /* 표준 컬럼, master and detail as the catalog is: no page scroll, its filters above the workspace */
    await page.click('#termsview .tdsub[data-govsub="meta"]');
    assert.ok(await page.evaluate(() => { const m = document.querySelector("#termsview .tmain"); return m.scrollHeight <= m.clientHeight; }), "no page scroll");
    assert.ok(await list.evaluate((el) => el.scrollHeight > el.clientHeight), "the standards scroll inside their list");
    assert.equal(await page.locator("#termsview .gmd-pane .gpane-body").evaluate((el) => getComputedStyle(el).overflowY), "auto");
    const filtersTop = await page.locator("#termsview .gfilter").evaluate((el) => el.getBoundingClientRect().top);
    /* a standard picked low in the list: the list kept where it was, the filters where they were */
    const stdTop = await list.evaluate((el) => { el.scrollTop = el.scrollHeight; return el.scrollTop; });
    const lastStd = page.locator("#termsview .glist button[data-gstd]").last();
    const std = await lastStd.getAttribute("data-gstd");
    await lastStd.click();
    assert.equal(await page.getAttribute("#termsview .glist .gitem.on", "data-gstd"), std);
    assert.equal(await list.evaluate((el) => el.scrollTop), stdTop);
    assert.equal(await page.locator("#termsview .gfilter").evaluate((el) => el.getBoundingClientRect().top), filtersTop);
    /* ↑ picks the one above; the box finds standards by name */
    const stds = await page.$$eval("#termsview .glist button[data-gstd]", (bs) => bs.map((b) => b.dataset.gstd));
    await page.focus("#termsview .glist .gitem.on");
    await page.keyboard.press("ArrowUp");
    assert.equal(await page.getAttribute("#termsview .glist .gitem.on", "data-gstd"), stds[stds.length - 2]);
    await page.locator("#termsview input[data-gmd-find]").pressSequentially("tel");
    const found = await page.$$eval("#termsview .glist .gitem", (bs) => bs.filter((b) => b.offsetParent).map((b) => b.textContent));
    assert.ok(found.length > 0 && found.every((x) => /tel/i.test(x)), found.join());
    await page.fill("#termsview input[data-gmd-find]", "");
    /* its list wraps or cuts its words, never scrolls sideways, at any width */
    for (const width of [1280, 1000, 760, 420]) {
      await page.setViewportSize({ width, height: 700 });
      const [sw, cw] = await list.evaluate((el) => [el.scrollWidth, el.clientWidth]);
      assert.ok(sw <= cw, `no sideways scroll at ${width}: ${sw} > ${cw}`);
    }
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["Terms and the company's data: on the corporate corpus, each term with its IT meta standard; one chosen on its page; a column named by its standard is the term's; personal data from the standard, and a term marked so masks its standard on every server; IT meta and Catalog under Schema", async ({ browser }) => {
    const { execFileSync } = await import("node:child_process");
    const { mkdtempSync, readFileSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const out = mkdtempSync(path.join(tmpdir(), "fuzzydocs-corp-"));
    execFileSync(process.execPath, [path.join(import.meta.dirname, "../../../tools/fixtures/corporate.mjs"), out]);
    const { page, context, errors } = await openPage(browser);
    await page.setInputFiles("#picker", path.join(out, "가온유통"));
    await page.waitForFunction(() => FUZZYDOCS.app.corpus && FUZZYDOCS.app.corpus.docs.filter((d) => d.sql).length === 6, null, { timeout: 120000 });
    for (const [k, f] of [["schema", "schema-syscat.csv"], ["sensitive", "sensitive.json"]]) assert.equal(await page.evaluate(([a, b, c]) => FUZZYDOCS.app.actions.loadRegistry(a, b, c), [k, f, readFileSync(path.join(out, "registry", f), "utf8")]), "");
    await page.click('#navbar button[data-view="terms"]');
    await page.click('#termsview button[data-act="new"]');
    await page.click('#termsview button[data-start="file"]');
    await page.setInputFiles('#termsview input[type="file"]', path.join(out, "registry", "business-dictionary.json"));
    await page.waitForFunction(() => document.querySelector("#termsview .tcount").textContent !== "");
    const text = () => page.textContent("#termsview .tmain");
    /* the tree names each term's standard: 부서 is two, its key and its label */
    assert.match(await page.textContent("#termsview .ttree"), /고객번호[\s\S]*CUST_NO/);
    assert.match(await page.textContent("#termsview .ttree"), /부서[\s\S]*DEPT_CD \+1/);
    /* a column named by its standard is the term's: CUST_NO is no column the dictionary lacks */
    assert.doesNotMatch(await page.textContent("#termsview .tmain"), /Not registered[\s\S]*\bCUST_NO\b[\s\S]*Not used/);
    /* 부서's page: DEPT_CD its key, DEPT_NM its label */
    const termId = (n) => page.evaluate((x) => FUZZYDOCS.app.state.glossary.terms.find((t) => t.name === x).id, n);
    await page.click(`#termsview .ttree [data-term="${await termId("부서")}"]`);
    assert.match(await text(), /DEPT_CD[\s\S]*key[\s\S]*DEPT_NM[\s\S]*label/);
    /* read only: the IT meta's standards take the business terms, set in IT 메타 › 표준 컬럼 */
    assert.equal(await page.locator("#termsview .tstdsec [data-assign]").count(), 0);
    /* 휴대전화번호: its standard, personal data by it, and the servers' tables that have it */
    await page.click(`#termsview .ttree [data-term="${await termId("휴대전화번호")}"]`);
    assert.match(await text(), /Personal data\s*Yes · 전화번호 · BACK4\s*\(MBL_TEL_NO\)/);
    /* its standard's name leads to IT 메타 › 표준 컬럼, the servers' tables there */
    await page.click('#termsview button[data-goto-std="MBL_TEL_NO"]');
    assert.equal(await page.getAttribute('#termsview .tdsub[data-govsub="meta"]', "aria-pressed"), "true");
    assert.match(await page.textContent("#termsview .gpane"), /MBL_TEL_NO[\s\S]*PRDOLTP[\s\S]*PRDDW[\s\S]*MBL_TELNO[\s\S]*non-standard, near MBL_TEL_NO/);
    /* a table named there leads to the catalog, that table picked */
    await page.click('#termsview .gpane button[data-gtable-go="PRDDW|DW|D_CUST"]');
    assert.equal(await page.getAttribute('#termsview .tdsub[data-govsub="catalog"]', "aria-pressed"), "true");
    assert.match(await page.textContent("#termsview .gpane .gpane-head"), /PRDDW\.DW\.D_CUST/);
    await page.click(`#termsview .tdsub[data-dict]`);
    await page.click(`#termsview .ttree [data-term="${await termId("휴대전화번호")}"]`);
    /* a sheet headed by a synonym (휴대폰 번호) masked as MBL_TEL_NO is; no suspect left */
    assert.ok(await page.evaluate(() => FUZZYDOCS.app.privacy.matches.some((m) => m.header === "휴대폰 번호" && m.rule === "BACK4")));
    assert.deepEqual(await page.evaluate(() => FUZZYDOCS.app.privacy.suspects.length), 0);
    /* 고객번호: not personal data, as the IT meta says; nothing to set on the term */
    await page.click(`#termsview .ttree [data-term="${await termId("고객번호")}"]`);
    assert.match(await text(), /Personal data\s*No\s*\(CUST_NO\)/);
    assert.equal(await page.locator("#termsview [data-term-sens]").count(), 0);
    /* IT 메타 › 표준 컬럼 (Standard columns): a standard picked shows its term and where it is used */
    await page.click('#termsview .tdsub[data-govsub="meta"]');
    /* made from the schema and the sensitive file: 31 standards, MBL_TELNO and CUST_EMAIL near theirs */
    assert.equal(await page.locator("#termsview button[data-gstd]").count(), 31);
    assert.equal(await page.locator('#termsview button[data-gstd="MBL_TELNO"]').count(), 0);
    await page.click('#termsview button[data-metafilter="sensitive"]');
    await page.click('#termsview button[data-gstd="MBL_TEL_NO"]');
    assert.match(await page.textContent("#termsview .gpane"), /휴대전화번호[\s\S]*PRDOLTP[\s\S]*SALES\.TB_CUST/);
    /* DEPT_NM's term chosen again there: 부서 */
    await page.click('#termsview button[data-metafilter="all"]');
    await page.click('#termsview button[data-gstd="DEPT_NM"]');
    /* DEPT_NM's term taken off; kept with the dictionary by the standard */
    await page.click('#termsview .gpane button.gtext[data-assign="DEPT_NM"][data-assign-term=""]');
    assert.equal(await page.evaluate(() => FUZZYDOCS.terms.list().find((d) => d.name === "business-dictionary").standards.DEPT_NM), "");
    assert.deepEqual(await page.evaluate(() => FUZZYDOCS.app.state.glossary.terms.find((t) => t.name === "부서").standard.filter((x) => /^DEPT/.test(x))), ["DEPT_CD"]);
    /* no term: + opens the picker, the term found by name */
    await page.click('#termsview .gpane button.gtext[data-assign="DEPT_NM"][data-assign-term="?"]');
    /* typed a key at a time, as an IME would: the box is kept, only the results drawn again */
    await page.locator("#termsview .gpane input[data-termfind]").pressSequentially("부서");
    assert.equal(await page.inputValue("#termsview .gpane input[data-termfind]"), "부서");
    await page.click('#termsview .gpane button.gopt[data-assign="DEPT_NM"] >> text=부서');
    assert.equal(await page.evaluate(() => FUZZYDOCS.terms.list().find((d) => d.name === "business-dictionary").standards.DEPT_NM), await page.evaluate(() => String(FUZZYDOCS.app.state.glossary.terms.find((t) => t.name === "부서").record)));
    /* 거버넌스 › Schema: one deviation, two non-standard, one near its standard */
    await page.click('#termsview button[data-govsub="catalog"]');
    await page.click('#termsview button[data-gtable*="D_CUST"]');
    assert.match(await page.textContent("#termsview .gpane"), /MBL_TELNO[\s\S]*non-standard, near MBL_TEL_NO[\s\S]*length 200 → 100/);
    /* CUST_EMAIL, described 이메일주소 in its DDL, is near EMAIL_ADDR, and its term is 이메일 */
    assert.match(await page.textContent("#termsview .gpane"), /CUST_EMAIL[\s\S]*이메일주소[\s\S]*non-standard, described as EMAIL_ADDR[\s\S]*이메일/);
    /* its joins, from the key standards */
    await page.click('#termsview button[data-gtable*="MART_CUST_MON"]');
    assert.match(await page.textContent("#termsview .gpane"), /Joins[\s\S]*cust_no[\s\S]*→[\s\S]*dw_d_cust/);
    /* the semantic model (Ossie), read from the IT meta: its relationships and its YAML */
    await page.click('#termsview .tdsub[data-govsub="model"]');
    assert.match(await text(), /9 tables, \d+ columns, \d+ of them named by a business term; \d+ relationships/);
    assert.match(await text(), /sales_tb_ord[\s\S]*→[\s\S]*sales_tb_cust/);
    const [yamlFile] = await Promise.all([page.waitForEvent("download"), page.click('#termsview .tcode [data-code="save"]')]);
    const modelYaml = await (await import("node:fs/promises")).readFile(await yamlFile.path(), "utf8");
    assert.match(modelYaml, /^# Apache Ossie/);
    assert.match(modelYaml, /source: PRDOLTP\.SALES\.TB_CUST/);
    assert.match(modelYaml, /휴대폰 번호/);
    await page.click('#termsview button[data-govsub="catalog"]');
    await page.click('#termsview button[data-gtable*="D_CUST"]');
    /* a wide table's columns found by name, and filtered by standing */
    await page.fill('#termsview [data-dt="gov.cols"] input[data-dt-find]', "tel");
    await page.waitForFunction(() => document.querySelectorAll("#termsview .gcols tbody tr").length === 1);
    assert.match(await page.textContent("#termsview .gcols tbody"), /MBL_TELNO/);
    await page.fill('#termsview [data-dt="gov.cols"] input[data-dt-find]', "");
    await page.waitForFunction(() => document.querySelectorAll("#termsview .gcols tbody tr").length === 6);
    await page.click('#termsview button[data-colfilter="bad"]');
    const shown = await page.$$eval("#termsview .gcols tbody tr", (rs) => rs.map((r) => r.querySelector("td:last-child").textContent.trim()));
    assert.ok(shown.length > 0 && shown.length < 6 && shown.every((x) => x !== "—"), shown.join());
    /* IT 메타 › 관리: the schema edited as rows; MBL_TELNO renamed, the IT meta made again from it */
    await page.click('#termsview .tdsub[data-govsub="files"]');
    await page.locator('#termsview [data-dt="reg.schema"] input[data-dt-find]').pressSequentially("telno");
    await page.waitForFunction(() => document.querySelectorAll('#termsview .rsec[data-kind="schema"] tbody tr').length === 1);
    await page.click('#termsview button[data-reg-edit="schema"]');
    await page.fill('#termsview tr.redit input[data-reg-cell="column"]', "MBL_TEL_NO");
    await page.click('#termsview button[data-reg-save="schema"]');
    await page.waitForFunction(() => !FUZZYDOCS.app.schema.tables.some((t) => t.columns.some((c) => c.name === "MBL_TELNO")));
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.privacy.registry.files.schema.name), "schema-syscat.csv");
    /* the sensitive file: a row added (HIRE_DT), the standard personal data at once; deleted again */
    await page.click('#termsview button[data-reg-add="sensitive"]');
    await page.fill('#termsview tr.redit input[data-reg-cell="column"]', "HIRE_DT");
    await page.fill('#termsview tr.redit input[data-reg-cell="encType"]', "일자");
    await page.click('#termsview button[data-reg-save="sensitive"]');
    await page.waitForFunction(() => FUZZYDOCS.app.meta.physical("HIRE_DT").sensitive);
    await page.waitForFunction(() => /HIRE_DT/.test(document.querySelector('#termsview .rsec[data-kind="sensitive"] tbody').textContent));
    await page.locator('#termsview [data-dt="reg.sensitive"] input[data-dt-find]').pressSequentially("HIRE");
    await page.waitForFunction(() => document.querySelectorAll('#termsview .rsec[data-kind="sensitive"] tbody tr').length === 1);
    await page.click('#termsview button[data-reg-del="sensitive"]');
    await page.waitForFunction(() => !FUZZYDOCS.app.meta.physical("HIRE_DT").sensitive);
    /* no 표준 단어: the IT meta's standards take the business terms, nothing around them */
    assert.equal(await page.locator('#termsview [data-dict="words"]').count(), 0);
    assert.deepEqual(errors, []);
    await context.close();
  }],
];
