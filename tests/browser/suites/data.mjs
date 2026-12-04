// SPDX-License-Identifier: Apache-2.0
// Data: a table as a grid with a card a column; a card's value keeps only its rows; a column's name sorts; a column
// dragged onto Documents adds mentioned_at, whose links open the document; a column joined from another table by the
// form; the grid's statement taken to SQL.
import assert from "node:assert/strict";
import AxeBuilder from "@axe-core/playwright";
import { openPage, openSample } from "../launcher.mjs";

async function grid(browser, o) {
  const opened = await openPage(browser, o);
  await openSample(opened.page);
  await opened.page.click('#navbar button[data-view="tables"]');
  await opened.page.waitForSelector("#dgrid thead");
  return opened;
}
const relation = (page, where) => page.evaluate(async (w) => (await FUZZYDOCS.app.actions.sql("SELECT relation FROM found_tables WHERE " + w)).statements[0].result.columns[0].values[0], where);
const openTable = async (page, rel) => { await page.evaluate((r) => FUZZYDOCS.tables.data.open(r), rel); await page.waitForFunction((r) => document.querySelector("#dname").textContent.startsWith(r) && document.querySelector("#dgrid tbody tr"), rel); };
const rows = (page) => page.$$eval("#dgrid tbody tr", (trs) => trs.filter((tr) => tr.querySelector(".rn")).map((tr) => [...tr.querySelectorAll("td")].slice(1).map((td) => td.textContent)));

export const tests = [
  ["a table opens with a card a column; a value keeps its rows; a name sorts", async ({ browser }) => {
    const { page, context, errors } = await grid(browser);
    const csv = await relation(page, "source = 'csv'");
    await openTable(page, csv);
    assert.equal(await page.locator("#dgrid th[data-card]").count(), 4);
    assert.match(await page.textContent('#dgrid th[data-card="3"]'), /우수\s*2/);
    await page.click('#dgrid th[data-card="3"] .dtop[data-value="우수"]');
    await page.waitForFunction(() => document.querySelectorAll("#dgrid tbody tr .rn").length === 2);
    assert.match(await page.textContent("#dchips"), /등급 = 우수/);
    await page.click('#dgrid button[data-sort="1"]');
    await page.click('#dgrid button[data-sort="1"]');
    await page.waitForFunction(() => document.querySelector("#dgrid tbody tr td:nth-child(3)").textContent === "최준호");
    assert.deepEqual((await rows(page)).map((r) => r[1]), ["최준호", "김민수"]);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["a column dragged onto Documents adds mentioned_at; a mention opens the document with the value marked", async ({ browser, browserName }) => {
    const { page, context } = await grid(browser);
    await openTable(page, await relation(page, "sheet = '부서별 예산'"));
    await page.click("#daddbtn");
    /* Playwright drives HTML drag and drop in Chromium; in WebKit the form does the same */
    if (browserName === "chromium") await page.locator('#dgrid th[data-col="0"]').dragTo(page.locator("#dzment"));
    else {
      await page.click('#dadd button.choice[data-group="mkey"][data-v="부서"]');
      await page.click("#dmention");
    }
    await page.waitForSelector("#dgrid a.mention");
    const first = await page.$$eval("#dgrid tbody tr", (trs) => trs.filter((tr) => tr.querySelector(".rn")).map((tr) => [tr.children[1].textContent, tr.querySelector("td.dment").textContent]));
    assert.equal(first.length, 3);
    const sales = first.find(([k]) => k === "영업부");
    assert.match(sales[1], /2026 예산 계획\.docx:\d+/);
    await page.click('#dgrid tr:has(td:text-is("영업부")) a.mention[data-name="3분기 실적 보고.pptx"]');
    await page.waitForFunction(() => FUZZYDOCS.app.state.view === "graph" && FUZZYDOCS.app.corpus.docs[FUZZYDOCS.app.state.selected].name === "3분기 실적 보고.pptx");
    await page.waitForSelector("#rbody mark");
    assert.equal((await page.textContent("#rbody mark")).trim(), "영업부");
    await context.close();
  }],
  ["a column joined from another table by the form; the grid's statement opens in SQL", async ({ browser }) => {
    const { page, context } = await grid(browser, { locale: "ko-KR" });
    const summary = await relation(page, "title = '2026 분기 매출 요약'");
    const budget = await relation(page, "sheet = '부서별 예산'");
    await openTable(page, summary);
    await page.click("#daddbtn");
    await page.click('#dadd button.choice[data-group="jkey"][data-v="부서"]');
    await page.click(`#dadd button.choice[data-group="jtable"][data-v="${budget}"]`);
    await page.click('#dadd .dtarget[data-tkey="부서"]');
    for (const c of ["1분기", "2분기", "3분기"]) await page.click(`#dadd button.choice[data-group="bring"][data-v="${c}"]`);
    assert.equal(await page.getAttribute('#dadd button.choice[data-group="bring"][data-v="합계"]', "aria-checked"), "true");
    await page.click("#djoin");
    await page.waitForFunction((b) => [...document.querySelectorAll("#dgrid thead .dsort")].some((x) => x.textContent.startsWith("합계 (" + b + ")")), budget);
    const r = await rows(page);
    assert.deepEqual(r.map((x) => [x[0], x[x.length - 1]]), [["영업부", "920"], ["개발부", "1740"], ["합계", "NULL"]]);
    await page.click("#dsqlbtn");
    await page.waitForSelector("#tresult .tgrid");
    assert.match(await page.inputValue("#tsql"), /LEFT JOIN a1 ON a1\.k = lower\(trim\(b\."부서"::text\)\)/);
    const bad = (await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id);
    assert.deepEqual(bad, []);
    await context.close();
  }],
];
