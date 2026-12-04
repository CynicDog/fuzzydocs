// SPDX-License-Identifier: Apache-2.0
// The Tables view, from file://: SQL over everything the page read, run by the vendored engine in the page.
import assert from "node:assert/strict";
import AxeBuilder from "@axe-core/playwright";
import { openPage, openSample } from "../launcher.mjs";

async function tablesView(browser, o) {
  const opened = await openPage(browser, o);
  await openSample(opened.page);
  await opened.page.click('#navbar button[data-view="tables"]');
  await opened.page.click('#tmodes button[data-mode="sql"]');
  return opened;
}
const runSql = async (page, text) => {
  await page.fill("#tsql", text);
  await page.click("#trun");
  await page.waitForFunction(() => !document.querySelector("#trun").disabled && document.querySelector("#tresult").textContent.length > 0, null, { timeout: 30000 });
};
const grid = (page) => page.$$eval("#tresult .tgrid tbody tr", (trs) => trs.map((tr) => [...tr.querySelectorAll("td")].slice(1).map((td) => td.textContent)));

export const tests = [
  ["the catalog is listed; a query runs; a join of found tables and documents runs", async ({ browser }) => {
    const { page, context, errors } = await tablesView(browser);
    const names = await page.$$eval("#tlist summary[data-table]", (els) => els.map((e) => e.dataset.table));
    assert.deepEqual(names.slice(0, 4), ["documents", "folders", "parts", "blocks"]);
    assert.ok(names.includes("t_1") && names.includes("xml_elements"));
    await runSql(page, "SELECT family, count(*) AS n FROM documents GROUP BY family ORDER BY n DESC, family");
    assert.deepEqual((await grid(page))[0], ["excel", "4"]);
    await runSql(page, "SELECT d.name, t.range FROM found_tables t JOIN documents d USING (doc_id) WHERE t.total");
    assert.deepEqual(await grid(page), [["분기 매출 시트.xlsx", "A3:C6"]]);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["a mistake is named with its line and column; xml_elements is made when a statement names it", async ({ browser }) => {
    const { page, context } = await tablesView(browser);
    await runSql(page, "SELECT 1;\nSELECT nme FROM documents;");
    assert.match(await page.textContent("#tresult .problem"), /Failed: \(line 2, column \d+\).*nme/);
    await runSql(page, "SELECT count(DISTINCT part) > 10 AS many FROM xml_elements");
    assert.deepEqual(await grid(page), [["true"]]);
    assert.match(await page.textContent("#tstatus"), /made xml_elements/);
    await context.close();
  }],
  ["a table in the reader opens in Tables with its own query", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await openSample(page);
    await page.evaluate(() => { FUZZYDOCS.app.setView("graph"); FUZZYDOCS.app.select(FUZZYDOCS.app.corpus.docs.findIndex((d) => d.name === "분기 매출 시트.xlsx")); });
    await page.click('#rbody .tcap:has-text("업무목록") button[data-query]');
    await page.waitForFunction(() => document.querySelector("#dname").textContent.includes("업무목록") && document.querySelector("#dgrid tbody tr .rn"), null, { timeout: 30000 });
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.state.view), "tables");
    assert.deepEqual(await page.$$eval("#dgrid thead .dsort", (bs) => bs.map((b) => b.textContent)), ["ID", "업무", "마감일"]);
    assert.deepEqual(await page.$$eval("#dgrid tbody tr:first-child td", (tds) => tds.slice(1).map((td) => td.textContent)), ["1", "예산 점검", "2026-03-31"]);
    await context.close();
  }],
  ["an example runs from its chip; no serious accessibility violation in Tables", async ({ browser }) => {
    const { page, context } = await tablesView(browser, { locale: "ko-KR" });
    await page.click('#texamples button:has-text("거의 같은 문서")');
    await page.waitForSelector("#tresult .tgrid", { timeout: 30000 });
    assert.equal((await grid(page)).length, 1);
    const bad = (await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id + ": " + v.nodes.map((n) => n.target.join(" ")).join(", "));
    assert.deepEqual(bad, []);
    await context.close();
  }],
];
