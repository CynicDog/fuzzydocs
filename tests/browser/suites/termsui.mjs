// SPDX-License-Identifier: Apache-2.0
// The business terms' screens: the standard columns as chips in one column, in the dictionary's index and in the
// graph's 용어 panel; a mentioned document read at the term; a term drafted from a column name dropped on the form;
// the progress card, for a folder read and a dictionary put in use, never in the way.

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { dictionaryJson } from "../../../src/page/domain/glossary/index.js";
import { enterpriseDictionary } from "../../../src/page/interface/terms/enterprise.js";
import { openPage, openSample } from "../launcher.mjs";

const SAMPLE = path.join(import.meta.dirname, "../../../fixtures/insurer/glossary.test.json");

/* a few sheets headed by a policy's number written three ways, and a claim's */
const policyFolder = () => {
  const dir = path.join(mkdtempSync(path.join(tmpdir(), "fuzzydocs-terms-ui-")), "보험");
  mkdirSync(dir);
  writeFileSync(path.join(dir, "policies.csv"), "POL_NO,CLM_NO,amount\nP-1,C-1,10\nP-2,C-2,20\n");
  writeFileSync(path.join(dir, "export.csv"), "policy_number,amount\nP-1,10\n");
  writeFileSync(path.join(dir, "notes.csv"), "Policy No,note\nP-2,checked\n");
  return dir;
};

export const tests = [
  ["Terms UI: a mentioned document opens in the reader at the term's first mention, its names marked, the others a step away; 스키마's 표준 컬럼", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser, { locale: "ko-KR" });
    await openSample(page, { home: true });
    await page.click('#navbar button[data-view="terms"]');
    /* IT 메타 › 표준 컬럼, its section and its heading, as 단어 was */
    assert.equal((await page.textContent('#termsview .tdsub[data-govsub="meta"]')).trim(), "표준 컬럼");
    await page.click('#termsview .tdsub[data-govsub="meta"]');
    assert.equal((await page.textContent("#termsview .tmain .tbar1 h2")).trim(), "표준 컬럼");
    await page.click('#termsview button[data-act="new"]');
    await page.click('#termsview button[data-start="file"]');
    await page.setInputFiles('#termsview input[type="file"]', SAMPLE);
    await page.waitForFunction(() => document.querySelector("#termsview .tcount").textContent !== "");
    /* the first term mentioned in a document */
    const ids = await page.$$eval("#termsview .tterm[data-term]", (els) => els.map((e) => e.dataset.term));
    let name = "";
    for (const id of ids) {
      await page.click(`#termsview .tterm[data-term="${id}"]`);
      if (await page.locator("#termsview .tmentions .tdoc").count()) { name = await page.evaluate((i) => FUZZYDOCS.app.state.glossary.terms.find((t) => t.id === Number(i)).name, id); break; }
    }
    assert.ok(name, "a term mentioned in the test drive");
    await page.click("#termsview .tmentions .tdoc >> nth=0");
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.state.view), "graph");
    assert.equal(await page.getAttribute('#rtabs button[data-tab="content"]', "aria-selected"), "true");
    await page.waitForSelector("#rbody .rmention");
    const n = await page.locator("#rbody .doc mark").count();
    assert.ok(n >= 1);
    assert.match(await page.textContent("#rbody .rmtext"), new RegExp(`${name}: 언급 ${n}개 중 1번째`));
    const cur = await page.locator("#rbody .doc mark.cur").boundingBox(), body = await page.locator("#rbody").boundingBox();
    assert.ok(cur.y >= body.y && cur.y <= body.y + body.height, "the mention is in view");
    if (n > 1) {
      await page.click('#rbody .rmention button[data-mention="1"]');
      assert.match(await page.textContent("#rbody .rmtext"), /2번째/);
      await page.click('#rbody .rmention button[data-mention="-1"]');
      assert.match(await page.textContent("#rbody .rmtext"), /1번째/);
    }
    /* another document picked: no term marked */
    await page.click('#rtabs button[data-tab="related"]');
    const other = page.locator("#rbody .relrow >> nth=0");
    if (await other.count()) {
      await other.click();
      await page.click('#rtabs button[data-tab="content"]');
      assert.equal(await page.locator("#rbody .rmention").count(), 0);
    }
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["Terms UI: a column name dropped on 입력 drafts the term (POL_NO as Policy Number, its spellings as synonyms), marked 추천; taken, it stays greyed; not offered while a term is edited; the chips aligned", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await page.setInputFiles("#picker", policyFolder());
    await page.waitForFunction(() => FUZZYDOCS.app.corpus && FUZZYDOCS.app.corpus.docs.length === 3, null, { timeout: 60000 });
    await page.click("#setbtn");
    await page.click('#setbody button[data-reg-builtin="schema"]');
    await page.waitForFunction(() => FUZZYDOCS.app.schema && FUZZYDOCS.app.schema.size > 50);
    await page.click("#setclose");
    await page.click('#navbar button[data-view="terms"]');
    /* the built-in dictionary without its policy terms, so that POL_NO is a column no term names */
    const d = enterpriseDictionary("Enterprise Business Dictionary", 1);
    const noPolicy = { ...d, records: d.records.filter((r) => r.path[0] !== "Policy and cover") };
    await page.click('#termsview button[data-act="new"]');
    await page.click('#termsview button[data-start="file"]');
    await page.setInputFiles('#termsview input[type="file"]', { name: "enterprise.dictionary.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(dictionaryJson(noPolicy))) });
    await page.waitForFunction(() => document.querySelector("#termsview .tcount").textContent !== "");
    /* a dictionary of this size opens at its subjects: three opened, whose terms have standard columns */
    for (const subject of ["Party and role", "Person", "Claim"]) await page.locator("#termsview .ttree .tcat").filter({ hasText: new RegExp(`^.${subject}$`) }).locator(".tchev").click();
    /* the standard columns in the index: neutral chips, one column */
    const tags = await page.$$eval("#termsview .ttree .tstdtag > span", (els) => els.slice(0, 30).map((e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e), box = e.parentElement.getBoundingClientRect(), name = e.closest(".tterm").querySelector(".tlabel"); return { x: Math.round(r.left), room: Math.round(box.width) >= Math.round(parseFloat(getComputedStyle(e.closest("#termsview")).getPropertyValue("--tstdw")) || 112) - 1, fits: name.scrollWidth <= name.clientWidth + 1, border: s.borderTopStyle, bg: s.backgroundColor }; }));
    assert.ok(tags.length > 3, "standard columns shown");
    /* a chip with its room starts where the others do; a name too long for the row pushes its own chip along */
    assert.equal(new Set(tags.filter((t) => t.room).map((t) => t.x)).size, 1, "every chip with its room starts at the same x");
    assert.ok(tags.every((t) => t.room || t.fits), "a chip gives way only to a name");
    assert.ok(tags.every((t) => t.border === "solid" && (t.bg === "rgba(0, 0, 0, 0)" || t.bg === "transparent")), "bordered, uncoloured");
    /* the index narrowed: a term's name is cut only once its chip has given way */
    await page.evaluate(() => document.querySelector("#termsview").style.setProperty("--tindexw", "240px"));
    const cut = await page.$$eval("#termsview .ttree .tterm:has(.tstdtag)", (rows) => rows.slice(0, 30).filter((r) => { const l = r.querySelector(".tlabel"), c = r.querySelector(".tstdtag"); return l.scrollWidth > l.clientWidth + 1 && c.getBoundingClientRect().width > 1; }).map((r) => r.textContent));
    assert.deepEqual(cut, [], "no name cut while its chip still shows");
    await page.evaluate(() => document.querySelector("#termsview").style.removeProperty("--tindexw"));
    /* a term opened from elsewhere, deep in a closed subject: its groups opened, its row in the index's view, lit */
    await page.click('#termsview button[data-tree="shut"]');
    const deep = await page.evaluate(() => { const ts = FUZZYDOCS.app.state.glossary.terms; return ts[ts.length - 5].id; });
    await page.evaluate((id) => FUZZYDOCS.app.actions.openTerm(id), deep);
    const row = page.locator(`#termsview .ttree .tterm[data-term="${deep}"]`);
    assert.equal(await row.getAttribute("aria-selected"), "true");
    assert.ok(await row.evaluate((e) => e.classList.contains("flash")));
    const [rb, tb] = [await row.boundingBox(), await page.locator("#termsview .ttree").boundingBox()];
    assert.ok(rb.y >= tb.y && rb.y + rb.height <= tb.y + tb.height, "the row in the index's view");
    /* 입력 opens on the term picked; 신규 입력 for a new one, where the folder's column names are offered */
    await page.click('#termsview button[data-tab="entry"]');
    await page.click("#termsview [data-reset-rec]");
    const chip = page.locator('#termsview .enpool [data-take="POL_NO"]');
    assert.equal(await chip.getAttribute("draggable"), "true");
    await chip.dragTo(page.locator("#termsview .enform h3"));
    assert.equal(await page.inputValue("#termsview [data-name]"), "Policy Number");
    const synonyms = await page.$$eval('#termsview [data-f-chips="synonyms"] .tchip', (els) => els.map((e) => e.firstChild.textContent));
    assert.deepEqual(synonyms.slice(0, 1), ["POL_NO"]);
    assert.ok(synonyms.includes("policy_number") && synonyms.includes("Policy No"), synonyms.join(", "));
    assert.ok((await page.locator("#termsview .enname .ensug").count()) === 1, "the name marked 추천");
    assert.ok(await page.evaluate(() => document.querySelector("#termsview [data-name]").classList.contains("sug")));
    /* the names the form takes, greyed */
    assert.match(await page.getAttribute('#termsview .enpool .tchip.off[data-taken="POL_NO"]', "title"), /Being registered as Policy Number/);
    assert.equal(await page.locator('#termsview .enpool [data-take="policy_number"]').count(), 0);
    /* a field changed by the person is theirs */
    await page.fill('#termsview [data-f="note"]', "From the policy administration system.");
    await page.click("#termsview [data-name]");
    await page.keyboard.press("End");
    await page.keyboard.type(" ");
    await page.keyboard.press("Backspace");
    assert.equal(await page.locator("#termsview .enname .ensug").count(), 0, "no longer suggested");
    /* nothing kept before 추가 */
    assert.ok(!(await page.evaluate(() => FUZZYDOCS.app.state.glossary.terms.some((t) => t.name === "Policy Number"))));
    await page.click("#termsview [data-save-rec]");
    await page.waitForSelector("#termsview .tname1");
    const t = await page.evaluate(() => FUZZYDOCS.app.state.glossary.terms.find((x) => x.name === "Policy Number"));
    assert.ok(t && t.synonyms.includes("POL_NO"));
    await page.click('#termsview button[data-tab="entry"]');
    await page.click("#termsview [data-reset-rec]");
    assert.match(await page.getAttribute('#termsview .enpool .tchip.off[data-taken="POL_NO"]', "title"), /Registered as Policy Number/);
    /* a chip pressed by the keyboard fills the form too */
    const next = page.locator("#termsview .enpool [data-take] >> nth=0");
    if (await next.count()) {
      await next.focus();
      await page.keyboard.press("Enter");
      assert.notEqual(await page.inputValue("#termsview [data-name]"), "");
      await page.click("#termsview [data-reset-rec]");
    }
    /* editing a term: no list of names to take */
    await page.click("#termsview .enlist [data-edit] >> nth=0");
    assert.equal(await page.locator("#termsview .enpool").count(), 0);
    /* the graph's 용어 panel: standard columns, bars and counts each in one column */
    await page.click('#termsview [data-cancel-rec]');
    await page.click('#navbar button[data-view="graph"]');
    await page.click('#sideseg button[data-side="terms"]');
    await page.waitForSelector("#sideterms [data-tsterm]");
    const cols = await page.evaluate(() => {
      const xs = (s, side) => [...new Set([...document.querySelectorAll(s)].filter((e) => e.offsetParent).map((e) => Math.round(e.getBoundingClientRect()[side])))];
      return { std: xs("#sideterms .tsstd", "left"), fam: xs("#sideterms .tsfam", "left"), n: xs("#sideterms .tsn", "right") };
    });
    assert.equal(cols.fam.length, 1, "the bars in one column");
    assert.equal(cols.n.length, 1, "the counts in one column");
    assert.ok(cols.std.length <= 1, "the standard columns in one column");
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["Terms UI: the progress card tells the phase, how far, for how long; done, it lets the pointer through and goes; a dictionary switched puts it up at once", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await openSample(page);
    const card = page.locator(".fdprog");
    await page.evaluate(() => FUZZYDOCS.app.emit("busy", { phase: "reading", text: "Reading 3 of 9 documents", done: 3, total: 9, kinds: { word: 2, excel: 1 } }));
    await card.waitFor({ state: "visible" });
    assert.match(await card.textContent(), /Reading documents[\s\S]*Reading 3 of 9 documents/);
    assert.equal(await card.locator(".fdp-kinds > span").count(), 2);
    /* at the bottom right, over nothing it needs: what is beside it still takes the pointer */
    const box = await card.boundingBox(), view = page.viewportSize();
    assert.ok(box.x + box.width > view.width - 40 && box.y + box.height > view.height - 40, "bottom right");
    assert.equal(await page.evaluate(() => document.elementFromPoint(20, innerHeight - 20) === document.querySelector(".fdprog")), false);
    /* no button to send it to the background */
    assert.equal(await card.locator("button").count(), 0);
    /* done: said, the pointer let through, then gone */
    await page.evaluate(() => { FUZZYDOCS.app.emit("busy", null); FUZZYDOCS.app.emit("corpus", FUZZYDOCS.app.corpus); });
    await page.waitForFunction(() => document.querySelector(".fdprog").classList.contains("done"));
    assert.equal(await card.evaluate((e) => getComputedStyle(e).pointerEvents), "none");
    await card.waitFor({ state: "hidden" });
    /* two dictionaries: picking the other puts the card up before the work */
    await page.click('#navbar button[data-view="terms"]');
    await page.click('#termsview button[data-act="new"]');
    await page.click('#termsview button[data-start="standard"]');
    await page.click('#termsview button[data-act="standard"]');
    await page.click('#termsview button[data-act="new"]');
    await page.click('#termsview button[data-start="file"]');
    await page.setInputFiles('#termsview input[type="file"]', SAMPLE);
    await page.waitForFunction(() => document.querySelector("#termsview .tcount").textContent === "18 terms");
    const phase = await page.evaluate(() => {
      document.querySelector("#termsview .tdsub[data-dict]").click();
      const c = document.querySelector(".fdprog");
      return { shown: !c.hidden, phase: c.dataset.phase, text: c.textContent };
    });
    assert.deepEqual([phase.shown, phase.phase], [true, "dictionary"]);
    assert.match(phase.text, /Switching dictionary/);
    await page.waitForFunction(() => /Enterprise/.test(document.querySelector("#termsview .tmain>.tbar1 h2").textContent) && FUZZYDOCS.app.state.glossary.terms.length > 100);
    await page.waitForFunction(() => document.querySelector(".fdprog").hidden, null, { timeout: 10000 });
    assert.deepEqual(errors, []);
    await context.close();
  }],
];
