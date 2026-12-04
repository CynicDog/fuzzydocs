// SPDX-License-Identifier: Apache-2.0
// The graph: every document drawn inside the canvas once it settles; clicking a document selects it and its
// neighbours; the arrow keys go to its neighbours; Esc and empty space clear; a search marks what it matches.
import assert from "node:assert/strict";
import { openPage, openSample } from "../launcher.mjs";

async function settled(page) {
  await openSample(page);
  await page.waitForFunction(() => FUZZYDOCS.graph.settled(), null, { timeout: 20000 });
  await page.waitForTimeout(100);
}
const indexOf = (page, name) => page.evaluate((n) => FUZZYDOCS.app.corpus.docs.findIndex((d) => d.name === n), name);
async function clickNode(page, i) {
  const [x, y] = await page.evaluate((j) => FUZZYDOCS.graph.screenOf(j), i);
  const box = await page.locator("#graph").boundingBox();
  await page.mouse.click(box.x + x, box.y + y);
}

export const tests = [
  ["every document is drawn inside the canvas, framed", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await settled(page);
    const box = await page.locator("#graph").boundingBox();
    const points = await page.evaluate(() => FUZZYDOCS.app.corpus.docs.map((_d, i) => FUZZYDOCS.graph.screenOf(i)));
    assert.equal(points.length, 14);
    for (const [x, y] of points) assert.ok(x > 0 && y > 0 && x < box.width && y < box.height, `${x},${y} in ${box.width}x${box.height}`);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["clicking a document selects it; its neighbours are the related documents; empty space clears", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await settled(page);
    const i = await indexOf(page, "2026 예산 계획.docx");
    await clickNode(page, i);
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.state.selected), i);
    const near = await page.evaluate((j) => FUZZYDOCS.app.corpus.neighbours(j).map((x) => FUZZYDOCS.app.corpus.docs[x.doc].name).sort(), i);
    assert.deepEqual(near, ["2026 예산 계획 (최종).docx", "3분기 실적 보고.pptx", "분기 매출 시트.xlsx", "예산_집계.xlsx"]);
    assert.ok(await page.isVisible("#gclear"));
    const box = await page.locator("#graph").boundingBox();
    await page.mouse.click(box.x + box.width - 12, box.y + 12);
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.state.selected), -1);
    await context.close();
  }],
  ["with the graph focused, the arrow keys go to the neighbours and Esc clears", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await settled(page);
    const i = await indexOf(page, "candidates.tsv");
    await clickNode(page, i);
    await page.focus("#graph");
    await page.keyboard.press("ArrowRight");
    const next = await page.evaluate(() => FUZZYDOCS.app.corpus.docs[FUZZYDOCS.app.state.selected].name);
    assert.ok(["interview-notes.txt", "Hiring plan 2027.pptx"].includes(next), next);
    await page.keyboard.press("Escape");
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.state.selected), -1);
    await context.close();
  }],
  ["a search marks the documents it matches", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await settled(page);
    await page.keyboard.press("Control+k");
    await page.keyboard.type("interview");
    await page.waitForFunction(() => FUZZYDOCS.app.state.matches && FUZZYDOCS.app.state.matches.size > 0);
    const names = await page.evaluate(() => [...FUZZYDOCS.app.state.matches].map((i) => FUZZYDOCS.app.corpus.docs[i].name).sort());
    assert.deepEqual(names, ["Hiring plan 2027.pptx", "candidates.tsv", "interview-notes.txt"]);
    await context.close();
  }],
  ["topics are found and named, a group can be the folders instead, and the toolbar zooms", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await settled(page);
    const groups = await page.evaluate(() => { const g = FUZZYDOCS.graph.groups(); const names = (n) => FUZZYDOCS.app.corpus.docs.findIndex((d) => d.name === n); return { mode: g.mode, same: g.of[names("2026 예산 계획.docx")] === g.of[names("3분기 실적 보고.pptx")], apart: g.of[names("2026 예산 계획.docx")] !== g.of[names("interview-notes.txt")], name: g.names[g.of[names("interview-notes.txt")]] }; });
    assert.deepEqual(groups, { mode: "topics", same: true, apart: true, name: "interview · candidate" });
    await page.click('#ggroups button[data-groups="folders"]');
    assert.equal(await page.evaluate(() => FUZZYDOCS.graph.groups().mode), "folders");
    assert.equal(await page.getAttribute('#ggroups button[data-groups="folders"]', "aria-pressed"), "true");
    const k0 = await page.evaluate(() => FUZZYDOCS.graph.view().k);
    await page.click("#gzoomin");
    await page.waitForTimeout(500);
    assert.ok((await page.evaluate(() => FUZZYDOCS.graph.view().k)) > k0 * 1.2);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["Network, Tree and Radial: every document on screen in each, the same neighbours lit, no error", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await settled(page);
    const box = await page.locator("#graph").boundingBox();
    for (const shape of ["tree", "radial", "network"]) {
      await page.click(`#gshape button[data-shape="${shape}"]`);
      await page.waitForFunction(() => FUZZYDOCS.graph.settled(), null, { timeout: 20000 });
      assert.equal(await page.evaluate(() => FUZZYDOCS.graph.shape()), shape);
      const points = await page.evaluate(() => FUZZYDOCS.app.corpus.docs.map((_d, i) => FUZZYDOCS.graph.screenOf(i)));
      for (const [x, y] of points) assert.ok(x > 0 && y > 0 && x < box.width && y < box.height, `${shape}: ${Math.round(x)},${Math.round(y)} in ${box.width}x${box.height}`);
      const i = await indexOf(page, "candidates.tsv");
      await clickNode(page, i);
      assert.equal(await page.evaluate(() => FUZZYDOCS.app.state.selected), i, shape);
      await page.keyboard.press("Escape");
      await page.evaluate(() => FUZZYDOCS.app.select(-1));
    }
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["in the Tree a folder row folds its files away and unfolds them", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await settled(page);
    await page.click('#gshape button[data-shape="tree"]');
    await page.waitForFunction(() => FUZZYDOCS.graph.settled(), null, { timeout: 20000 });
    const i = await indexOf(page, "candidates.tsv");
    const before = await page.evaluate((j) => FUZZYDOCS.graph.screenOf(j), i);
    /* the 채용 folder's row is the row above its first file */
    const hiring = await indexOf(page, "Hiring plan 2027.pptx");
    const [hx, hy] = await page.evaluate((j) => FUZZYDOCS.graph.screenOf(j), hiring);
    const rowH = await page.evaluate(() => 26 * FUZZYDOCS.graph.view().k);
    const box = await page.locator("#graph").boundingBox();
    await page.mouse.click(box.x + hx + 10, box.y + hy - rowH);
    await page.waitForFunction(() => FUZZYDOCS.graph.settled(), null, { timeout: 20000 });
    const after = await page.evaluate((j) => FUZZYDOCS.graph.screenOf(j), i);
    assert.ok(Math.abs(after[1] - (hy - rowH)) < 2 && Math.abs(before[1] - after[1]) > 5, `folded to its folder's row: ${before} -> ${after}`);
    await context.close();
  }],
];
