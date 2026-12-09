// SPDX-License-Identifier: Apache-2.0
// The graph: every document drawn inside the canvas once it settles; clicking a document selects it and its
// neighbours; the arrow keys go to its neighbours; Esc and empty space clear; a search marks what it matches. The network
// in 3D, and the Tree by the business terms.
import assert from "node:assert/strict";
import path from "node:path";
import { openPage, openSample } from "../launcher.mjs";

const SAMPLE_GLOSSARY = path.join(import.meta.dirname, "../../../fixtures/insurer/glossary.test.json");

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
    const i = await indexOf(page, "2026 재보험 계획.docx");
    await clickNode(page, i);
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.state.selected), i);
    const near = await page.evaluate((j) => FUZZYDOCS.app.corpus.neighbours(j).map((x) => FUZZYDOCS.app.corpus.docs[x.doc].name).sort(), i);
    assert.deepEqual(near, ["2026 재보험 계획 (최종).docx", "3분기 출재 실적 보고.pptx", "분기 수입보험료 시트.xlsx", "출재_집계.xlsx"]);
    assert.ok(await page.isVisible("#gclear"));
    const box = await page.locator("#graph").boundingBox();
    /* empty space at the graph's left edge (the reader is at the top right corner) */
    await page.mouse.click(box.x + 8, box.y + box.height / 2);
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
  ["topics are found and named; topics and folders group together or alone; groups keep apart; the toolbar zooms", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await settled(page);
    const groups = await page.evaluate(() => { const g = FUZZYDOCS.graph.groups(); const names = (n) => FUZZYDOCS.app.corpus.docs.findIndex((d) => d.name === n); return { by: g.by, same: g.of[names("2026 재보험 계획.docx")] === g.of[names("3분기 출재 실적 보고.pptx")], apart: g.of[names("2026 재보험 계획.docx")] !== g.of[names("interview-notes.txt")], name: g.names[g.of[names("interview-notes.txt")]] }; });
    assert.deepEqual(groups, { by: { topics: true, folders: false }, same: true, apart: true, name: "interview · candidate" });
    await page.click('#ggroups button[data-groups="folders"]');
    assert.deepEqual(await page.evaluate(() => FUZZYDOCS.graph.groups().by), { topics: true, folders: true });
    assert.equal(await page.getAttribute('#ggroups button[data-groups="topics"]', "aria-pressed"), "true");
    assert.equal(await page.getAttribute('#ggroups button[data-groups="folders"]', "aria-pressed"), "true");
    await page.click('#ggroups button[data-groups="topics"]');
    assert.deepEqual(await page.evaluate(() => FUZZYDOCS.graph.groups().by), { topics: false, folders: true });
    await page.waitForFunction(() => FUZZYDOCS.graph.settled(), null, { timeout: 20000 });
    const overlaps = await page.evaluate(() => { const c = FUZZYDOCS.graph.groups().circles(); let o = 0; for (let a = 0; a < c.length; a++) for (let b = a + 1; b < c.length; b++) if (Math.hypot(c[a].x - c[b].x, c[a].y - c[b].y) < c[a].r + c[b].r - 1) o++; return o; });
    assert.equal(overlaps, 0, "no two groups overlap");
    const k0 = await page.evaluate(() => FUZZYDOCS.graph.view().k);
    await page.click("#gzoomin");
    await page.waitForTimeout(500);
    assert.ok((await page.evaluate(() => FUZZYDOCS.graph.view().k)) > k0 * 1.2);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["nothing is dragged about but the view: a drag on a node pans, the node keeps its place", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await settled(page);
    const i = await indexOf(page, "candidates.tsv");
    const [x, y] = await page.evaluate((j) => FUZZYDOCS.graph.screenOf(j), i);
    const before = await page.evaluate((j) => [FUZZYDOCS.graph.layout().x[j], FUZZYDOCS.graph.layout().y[j], FUZZYDOCS.graph.view().tx], i);
    const box = await page.locator("#graph").boundingBox();
    await page.mouse.move(box.x + x, box.y + y);
    await page.mouse.down();
    await page.mouse.move(box.x + x + 80, box.y + y + 30, { steps: 6 });
    await page.mouse.up();
    const after = await page.evaluate((j) => [FUZZYDOCS.graph.layout().x[j], FUZZYDOCS.graph.layout().y[j], FUZZYDOCS.graph.view().tx], i);
    assert.ok(Math.abs(after[0] - before[0]) < 1 && Math.abs(after[1] - before[1]) < 1, `the node stays: ${before} -> ${after}`);
    assert.ok(Math.abs(after[2] - before[2] - 80) < 2, "the view moved");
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
  ["How alike and Links each, under the graph, change the links", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await settled(page);
    const before = await page.evaluate(() => FUZZYDOCS.app.corpus.edges.length);
    await page.locator('#gtune input[data-set="k"]').fill("1");
    await page.waitForFunction((n) => FUZZYDOCS.app.corpus.edges.length < n, before, { timeout: 20000 });
    assert.equal(await page.textContent('#gtune input[data-set="k"] + output'), "1");
    await page.locator('#gtune input[data-set="min"]').fill("0.6");
    await page.waitForFunction(() => FUZZYDOCS.app.corpus.edges.every((e) => e.kind !== "similar" || e.weight >= 0.6), null, { timeout: 20000 });
    await page.click("#setbtn");
    assert.equal(await page.inputValue("#setmin"), "0.6", "Settings shows the same");
    await context.close();
  }],
  ["a link is clicked, in Network and in Tree: its two documents shown, the reader by the click", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await settled(page);
    for (const shape of ["network", "tree"]) {
      await page.evaluate((s) => FUZZYDOCS.graph.setShape(s), shape);
      await page.waitForFunction(() => FUZZYDOCS.graph.settled(), null, { timeout: 20000 });
      await page.waitForTimeout(100);
      const mid = await page.evaluate(() => {
        const e = [...FUZZYDOCS.app.corpus.edges].filter((x) => FUZZYDOCS.graph.edgeMid(x)).sort((a, b) => b.weight - a.weight)[0];
        return FUZZYDOCS.graph.edgeMid(e);
      });
      const box = await page.locator("#graph").boundingBox();
      await page.mouse.click(box.x + mid[0], box.y + mid[1]);
      assert.ok(await page.evaluate(() => !!FUZZYDOCS.app.state.link), shape);
      assert.equal(await page.locator("#rbody .linkcards .doccard").count(), 2, shape);
      await page.waitForTimeout(100);
      const r = await page.locator("#reader").boundingBox(), vw = page.viewportSize().width;
      assert.ok(Math.abs(r.x + r.width - (vw - 8)) < 2 && r.y <= 60, `${shape}: the reader at the top right corner (${Math.round(r.x)}, ${Math.round(r.y)})`);
      await page.keyboard.press("Escape");
      assert.ok(await page.isHidden("#reader"), "Esc closes it");
    }
    await context.close();
  }],
  ["a link is clicked, in Radial: its two documents shown as cards, with how alike and the words they share", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await settled(page);
    await page.click('#gshape button[data-shape="radial"]');
    await page.waitForFunction(() => FUZZYDOCS.graph.settled(), null, { timeout: 20000 });
    /* the middle of the strongest link's drawn path */
    const at = await page.evaluate(() => {
      const e = [...FUZZYDOCS.app.corpus.edges].sort((a, b) => b.weight - a.weight)[0];
      return { a: e.a, b: e.b, mid: FUZZYDOCS.graph.edgeMid(e) };
    });
    const box = await page.locator("#graph").boundingBox();
    await page.mouse.click(box.x + at.mid[0], box.y + at.mid[1]);
    const link = await page.evaluate(() => FUZZYDOCS.app.state.link && [FUZZYDOCS.app.state.link.a, FUZZYDOCS.app.state.link.b]);
    assert.ok(link, "a link is picked");
    const cards = await page.$$eval("#rbody .linkcards .doccard", (els) => els.map((e) => Number(e.dataset.doc)));
    assert.deepEqual(cards, link);
    assert.ok(await page.isVisible("#rbody .linkhow"));
    assert.ok(await page.isHidden("#rtabs"));
    await page.click("#rbody .linkcards .doccard >> nth=1");
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.state.selected), link[1]);
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.state.link), null);
    assert.ok(await page.isVisible("#rtabs"));
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["the Tree moves only up and down: a drag or a sideways wheel does not move it across", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await settled(page);
    await page.click('#gshape button[data-shape="tree"]');
    await page.waitForFunction(() => FUZZYDOCS.graph.settled(), null, { timeout: 20000 });
    /* taller than the view, so it has somewhere to go */
    for (let n = 0; n < 4; n++) await page.click("#gzoomin");
    await page.waitForFunction(() => FUZZYDOCS.graph.settled(), null, { timeout: 20000 });
    const box = await page.locator("#graph").boundingBox();
    const v0 = await page.evaluate(() => ({ ...FUZZYDOCS.graph.view() }));
    await page.mouse.move(box.x + box.width - 60, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width - 260, box.y + box.height / 2 - 120, { steps: 6 });
    await page.mouse.up();
    await page.mouse.wheel(300, 0);
    await page.waitForTimeout(200);
    const v1 = await page.evaluate(() => ({ ...FUZZYDOCS.graph.view() }));
    assert.ok(Math.abs(v1.tx - v0.tx) < 0.5, `not across: ${v0.tx} -> ${v1.tx}`);
    assert.ok(Math.abs(v1.ty - v0.ty) > 40, `up and down: ${v0.ty} -> ${v1.ty}`);
    await page.click("#gzoomin");
    await page.waitForFunction(() => FUZZYDOCS.graph.settled(), null, { timeout: 20000 });
    assert.ok((await page.evaluate(() => FUZZYDOCS.graph.view().k)) > v1.k * 1.2, "it zooms");
    await context.close();
  }],
  ["the reader is dragged by its head; closed and opened anew, it is at its default place", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await settled(page);
    await page.evaluate(() => FUZZYDOCS.app.select(0));
    const r0 = await page.locator("#reader").boundingBox();
    const head = await page.locator("#rhead .rpath").boundingBox();
    await page.mouse.move(head.x + 10, head.y + 5);
    await page.mouse.down();
    await page.mouse.move(head.x - 290, head.y + 105, { steps: 6 });
    await page.mouse.up();
    const r1 = await page.locator("#reader").boundingBox();
    assert.ok(Math.abs(r1.x - (r0.x - 300)) < 3 && Math.abs(r1.y - (r0.y + 100)) < 3, `moved: ${r0.x},${r0.y} -> ${r1.x},${r1.y}`);
    /* another document opened while it is open: back to its default place too */
    await page.evaluate(() => FUZZYDOCS.app.select(2));
    await page.waitForTimeout(100);
    const r3 = await page.locator("#reader").boundingBox();
    assert.ok(Math.abs(r3.x - r0.x) < 2 && Math.abs(r3.y - r0.y) < 2, "another document: the default place");
    await page.evaluate(() => FUZZYDOCS.app.select(-1));
    await page.evaluate(() => FUZZYDOCS.app.select(1));
    await page.waitForTimeout(100);
    const r2 = await page.locator("#reader").boundingBox();
    assert.ok(Math.abs(r2.x - r0.x) < 2 && Math.abs(r2.y - r0.y) < 2, "opened anew at its default place");
    await context.close();
  }],
  ["the side panel's Expand all and Collapse all open and fold every folder of the Tree too", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await settled(page);
    await page.click('#gshape button[data-shape="tree"]');
    await page.waitForFunction(() => FUZZYDOCS.graph.settled(), null, { timeout: 20000 });
    const hiddenCount = () => page.evaluate(() => FUZZYDOCS.app.corpus.docs.filter((_d, i) => !FUZZYDOCS.graph.screenOf(i) || FUZZYDOCS.graph.layout() && FUZZYDOCS.graph.isHidden(i)).length);
    await page.click('#sidetreetools button[data-all="collapse"]');
    assert.equal(await hiddenCount(), 14, "every file folded away into its folder");
    await page.click('#sidetreetools button[data-all="expand"]');
    assert.equal(await hiddenCount(), 0);
    /* folded again, a document found by the search opens its folders in the Tree */
    await page.click('#sidetreetools button[data-all="collapse"]');
    await page.keyboard.press("Control+k");
    await page.keyboard.type("interview-notes");
    await page.waitForSelector("#dlgsearch .srcho");
    await page.keyboard.press("Enter");
    const i = await indexOf(page, "interview-notes.txt");
    assert.equal(await page.evaluate((j) => FUZZYDOCS.graph.isHidden(j), i), false, "its row shown");
    assert.equal(await hiddenCount(), 11, "its folder opened, the other folders folded");
    await context.close();
  }],
  ["the popup is the document's only: no Keywords switch; it opens at the top right corner, as far as it can be dragged", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await settled(page);
    await page.evaluate(() => FUZZYDOCS.app.select(1));
    assert.equal(await page.locator('#rswitch button[data-pane="keywords"]').count(), 0);
    const r0 = await page.locator("#reader").boundingBox(), w = page.viewportSize().width;
    assert.ok(Math.abs(r0.x + r0.width - (w - 8)) < 2, "its right edge at the corner: " + (r0.x + r0.width));
    /* dragged further up and right: it does not move */
    const head = await page.locator("#rhead .rpath").boundingBox();
    await page.mouse.move(head.x + 10, head.y + 5);
    await page.mouse.down();
    await page.mouse.move(head.x + 200, head.y - 100, { steps: 4 });
    await page.mouse.up();
    const r1 = await page.locator("#reader").boundingBox();
    assert.ok(Math.abs(r1.x - r0.x) < 2 && Math.abs(r1.y - r0.y) < 2, `${r0.x},${r0.y} -> ${r1.x},${r1.y}`);
    await context.close();
  }],
  ["many lit at once with a document selected: its own links, and few for each other document", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await settled(page);
    for (const shape of ["tree", "radial", "network"]) {
      await page.evaluate((s) => FUZZYDOCS.graph.setShape(s), shape);
      await page.evaluate(() => { FUZZYDOCS.app.select(0); FUZZYDOCS.app.setQuery("", new Set(FUZZYDOCS.app.corpus.docs.map((_d, i) => i))); });
      await page.waitForFunction(() => FUZZYDOCS.graph.settled());
      const lit = await page.evaluate(() => { FUZZYDOCS.graph.drawTimed(); return FUZZYDOCS.graph.litDrawn(); });
      const per = new Map();
      for (const [a, b] of lit) if (a !== 0 && b !== 0) for (const i of [a, b]) per.set(i, (per.get(i) || 0) + 1);
      const most = Math.max(0, ...per.values()), all = await page.evaluate(() => FUZZYDOCS.app.corpus.edges.length);
      assert.ok(lit.length > 0, shape + ": something lit");
      assert.ok(most <= (shape === "network" ? 3 : 1), shape + ": " + most + " lit links on one document");
      assert.ok(lit.length < all, shape + ": " + lit.length + " of " + all + " links lit");
    }
    await context.close();
  }],
  ["the legend is the types' filter: a type clicked hides its documents, again shows them; 전체 all of them at once", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await settled(page);
    assert.equal(await page.locator("#sidetypes").count(), 0, "not in the side panel");
    const shown = () => page.evaluate(() => FUZZYDOCS.app.corpus.docs.filter((_d, i) => FUZZYDOCS.app.visible(i)).length);
    await page.click('#glegend button[data-family="word"]');
    assert.equal(await shown(), 10);
    assert.equal(await page.getAttribute('#glegend button[data-family="word"]', "aria-pressed"), "false");
    await page.click('#glegend button[data-family="word"]');
    assert.equal(await shown(), 14);
    /* 전체: every type off at once, then on */
    await page.click("#glegend button[data-family-all]");
    assert.equal(await shown(), 0);
    assert.equal(await page.getAttribute("#glegend button[data-family-all]", "aria-pressed"), "false");
    await page.click("#glegend button[data-family-all]");
    assert.equal(await shown(), 14);
    await context.close();
  }],
  ["the Tree's keywords: a slider from 1 to 10, only in the Tree", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await settled(page);
    assert.equal(await page.locator("input[data-tree-words]").count(), 0, "not in the Network");
    await page.click('#gshape button[data-shape="tree"]');
    const s = page.locator("input[data-tree-words]");
    assert.deepEqual([await s.getAttribute("min"), await s.getAttribute("max"), await s.inputValue()], ["1", "10", "3"]);
    await s.fill("7");
    assert.equal(await page.textContent("input[data-tree-words] + output"), "7");
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["the Tree stops at its first and last rows when scrolled", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await settled(page);
    await page.click('#gshape button[data-shape="tree"]');
    await page.waitForFunction(() => FUZZYDOCS.graph.settled(), null, { timeout: 20000 });
    for (let n = 0; n < 4; n++) await page.click("#gzoomin");
    await page.waitForFunction(() => FUZZYDOCS.graph.settled(), null, { timeout: 20000 });
    const box = await page.locator("#graph").boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    const rowsY = () => page.evaluate(() => { const ys = FUZZYDOCS.app.corpus.docs.map((_d, i) => FUZZYDOCS.graph.screenOf(i)[1]); return [Math.min(...ys), Math.max(...ys)]; });
    for (let n = 0; n < 30; n++) await page.mouse.wheel(0, -400);
    await page.waitForTimeout(150);
    const [top] = await rowsY();
    assert.ok(top > 0 && top < 200, `the first rows stay in view at the top: ${top}`);
    for (let n = 0; n < 60; n++) await page.mouse.wheel(0, 400);
    await page.waitForTimeout(150);
    const [, bottom] = await rowsY();
    assert.ok(bottom < box.height && bottom > box.height - 200, `the last row stays in view at the bottom: ${bottom}`);
    await context.close();
  }],
  ["a group clicked in Network: its documents lit, the popup with its numbers, kinds, words and documents", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await settled(page);
    const at = await page.evaluate(() => {
      const circles = FUZZYDOCS.graph.groups().circles().sort((a, b) => b.ids.length - a.ids.length);
      const g = circles[0], v = FUZZYDOCS.graph.view(), L = FUZZYDOCS.graph.layout();
      for (let t = 0; t < 96; t++) {
        const a = (t / 96) * Math.PI * 2, r = g.r * (0.55 + (t % 3) * 0.12), x = g.x + Math.cos(a) * r, y = g.y + Math.sin(a) * r;
        const sx = x * v.k + v.tx, sy = y * v.k + v.ty;
        if (g.ids.every((i) => Math.hypot(L.x[i] - x, L.y[i] - y) * v.k > 22) && circles.slice(1).every((o) => Math.hypot(o.x - x, o.y - y) > o.r) && FUZZYDOCS.graph.edgeAtScreen(sx, sy) === null) return { sx, sy, n: g.ids.length };
      }
      return null;
    });
    assert.ok(at, "a free point inside the largest group");
    const box = await page.locator("#graph").boundingBox();
    await page.mouse.click(box.x + at.sx, box.y + at.sy);
    const g = await page.evaluate(() => FUZZYDOCS.app.state.group && { kind: FUZZYDOCS.app.state.group.kind, n: FUZZYDOCS.app.state.group.members.length });
    assert.deepEqual(g, { kind: "topic", n: at.n });
    assert.ok(await page.isVisible("#rbody .gstats"));
    assert.equal(await page.locator("#rbody .gmembers .relrow").count(), at.n);
    /* a word of the group: only the links sharing it lit */
    const word = await page.getAttribute("#rbody button[data-linkword] >> nth=0", "data-linkword");
    await page.click("#rbody button[data-linkword] >> nth=0");
    const lit = await page.evaluate((w) => { const g = new Set(FUZZYDOCS.app.state.group.members); return FUZZYDOCS.app.corpus.edges.filter((e) => g.has(e.a) && g.has(e.b) && e.why.includes(w)).length; }, word);
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.state.linkWord), word);
    assert.match(await page.textContent("#rbody button[data-linkword] >> nth=0"), new RegExp(String(lit)));
    await page.click("#rbody button[data-linkword] >> nth=0");
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.state.linkWord), "");
    await page.click("#rbody .gmembers .relrow >> nth=0");
    assert.ok(await page.evaluate(() => FUZZYDOCS.app.state.selected >= 0 && !FUZZYDOCS.app.state.group));
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["Compact, in Network: the documents shown are laid out among themselves, nearer each other", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await settled(page);
    assert.ok(await page.isVisible("#gcompact"));
    assert.equal(await page.getAttribute("#gcompact", "aria-pressed"), "false");
    const spread = () => page.evaluate(() => {
      const L = FUZZYDOCS.graph.layout(), ids = FUZZYDOCS.app.corpus.docs.map((_d, i) => i).filter((i) => FUZZYDOCS.app.visible(i));
      const cx = ids.reduce((s, i) => s + L.x[i], 0) / ids.length, cy = ids.reduce((s, i) => s + L.y[i], 0) / ids.length;
      return Math.max(...ids.map((i) => Math.hypot(L.x[i] - cx, L.y[i] - cy)));
    });
    /* the text files only, as a type turned off leaves a few */
    for (const f of ["word", "excel", "powerpoint", "data"]) await page.click(`#glegend button[data-family="${f}"]`).catch(() => {});
    await page.waitForFunction(() => FUZZYDOCS.graph.settled());
    const before = await spread();
    await page.click("#gcompact");
    assert.equal(await page.getAttribute("#gcompact", "aria-pressed"), "true");
    await page.waitForFunction(() => FUZZYDOCS.graph.settled(), null, { timeout: 20000 });
    const after = await spread();
    assert.ok(after < before, `spread ${after} from ${before}`);
    await page.evaluate(() => FUZZYDOCS.graph.setShape("tree"));
    assert.ok(await page.isHidden("#gcompact"), "Network only");
    await context.close();
  }],
  ["Tree zoomed far out: folders' names take turns, never two within a line of each other", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await settled(page);
    await page.evaluate(() => FUZZYDOCS.graph.setShape("tree"));
    await page.waitForFunction(() => FUZZYDOCS.graph.settled());
    const all = await page.evaluate(() => { FUZZYDOCS.graph.drawTimed(); return FUZZYDOCS.graph.folderLabels().length; });
    assert.ok(all >= 3, "at reading size every folder is named: " + all);
    const ys = await page.evaluate(() => { const v = FUZZYDOCS.graph.view(); v.k = 0.12; FUZZYDOCS.graph.drawTimed(); return FUZZYDOCS.graph.folderLabels(); });
    assert.ok(ys.length >= 1 && ys.length < all, `${ys.length} of ${all} named`);
    const sorted = [...ys].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++) assert.ok(sorted[i] - sorted[i - 1] >= 11, "apart: " + sorted.join(", "));
    await context.close();
  }],
  ["Tree: a click picks a file only on its dot or name, a folder only on its name; the empty rest of a row is not either", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await settled(page);
    await page.evaluate(() => FUZZYDOCS.graph.setShape("tree"));
    await page.waitForFunction(() => FUZZYDOCS.graph.settled());
    const box = await page.locator("#graph").boundingBox();
    const at = await page.evaluate(() => { const i = FUZZYDOCS.app.corpus.docs.findIndex((d) => d.name === "claimant-onboarding.docx"); return { i, xy: FUZZYDOCS.graph.screenOf(i) }; });
    /* far to the right of the name: nothing */
    await page.mouse.click(box.x + Math.min(box.width - 60, at.xy[0] + 600), box.y + at.xy[1]);
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.state.selected), -1, "the row's empty right is not the file");
    /* on the name: the file */
    await page.mouse.click(box.x + at.xy[0] + 40, box.y + at.xy[1]);
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.state.selected), at.i);
    await context.close();
  }],
  ["2D and 3D: the switch is Network's alone and remembered; in 3D a drag turns, the wheel zooms, Shift moves, a click selects; back in 2D the view is as it was", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await settled(page);
    const box = await page.locator("#graph").boundingBox();
    const k2 = await page.evaluate(() => FUZZYDOCS.graph.view().k);
    assert.equal(await page.getAttribute('#gdims button[data-dims="2d"]', "aria-pressed"), "true", "2D by default");
    await page.click('#gdims button[data-dims="3d"]');
    await page.waitForFunction(() => FUZZYDOCS.graph.is3d() && FUZZYDOCS.graph.settled(), null, { timeout: 20000 });
    assert.equal(await page.getAttribute('#gdims button[data-dims="3d"]', "aria-pressed"), "true");
    assert.equal(await page.evaluate(() => localStorage.getItem("fuzzydocs-dims")), "3d", "remembered");
    assert.ok(await page.isHidden("#gmini"), "no minimap in 3D; the corner's axes instead");
    const points = await page.evaluate(() => FUZZYDOCS.app.corpus.docs.map((_d, i) => FUZZYDOCS.graph.screenOf(i)));
    for (const [x, y] of points) assert.ok(x > 0 && y > 0 && x < box.width && y < box.height, `${x},${y} in ${box.width}x${box.height}`);
    /* the documents have depth: they do not all lie on one plane */
    const cam = () => page.evaluate(() => FUZZYDOCS.graph.camera());
    const c0 = await cam();
    assert.ok(Math.abs(c0.yaw) > 0.2 && Math.abs(c0.pitch) > 0.2, "turned from the front");
    await page.mouse.move(box.x + 30, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 150, box.y + box.height / 2 + 20, { steps: 6 });
    await page.mouse.up();
    const c1 = await cam();
    assert.ok(Math.abs(c1.yaw - c0.yaw) > 0.5, "a drag turns the camera");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, -300);
    await page.waitForTimeout(100);
    assert.ok((await cam()).zoom > c1.zoom * 1.2, "the wheel zooms");
    await page.keyboard.down("Shift");
    await page.mouse.move(box.x + 40, box.y + 60);
    await page.mouse.down();
    await page.mouse.move(box.x + 120, box.y + 100, { steps: 5 });
    await page.mouse.up();
    await page.keyboard.up("Shift");
    const c2 = await cam();
    assert.ok(Math.abs(c2.yaw - c1.yaw) < 1e-9 && Math.abs(c2.panX - c1.panX) > 40, "Shift and a drag move, not turn");
    await page.click("#gfit");
    await page.waitForFunction(() => FUZZYDOCS.graph.settled(), null, { timeout: 20000 });
    const i = await indexOf(page, "candidates.tsv");
    await clickNode(page, i);
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.state.selected), i, "a click selects in 3D");
    assert.ok(await page.isVisible("#reader"), "and the reader opens");
    await page.keyboard.press("Escape");
    await page.evaluate(() => FUZZYDOCS.app.select(-1));
    /* the Tree has no 3D: the switch is hidden there, and back in Network the graph is in 3D again */
    await page.click('#gshape button[data-shape="tree"]');
    assert.ok(await page.isHidden("#gdims"));
    assert.equal(await page.evaluate(() => FUZZYDOCS.graph.is3d()), false);
    await page.click('#gshape button[data-shape="network"]');
    await page.waitForFunction(() => FUZZYDOCS.graph.settled(), null, { timeout: 20000 });
    assert.equal(await page.evaluate(() => FUZZYDOCS.graph.is3d()), true);
    /* back to 2D: the camera turns to the front and the depths flatten; the view is the camera's */
    await page.click('#gdims button[data-dims="2d"]');
    await page.waitForFunction(() => !FUZZYDOCS.graph.is3d() && FUZZYDOCS.graph.settled(), null, { timeout: 20000 });
    const k = await page.evaluate(() => FUZZYDOCS.graph.view().k);
    assert.ok(k > k2 * 0.3 && k < k2 * 3, `a 2D view near the one left: ${k2} -> ${k}`);
    assert.ok(await page.isVisible("#gmini"));
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["3D as left: a page opened again shows the network in 3D", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await page.evaluate(() => localStorage.setItem("fuzzydocs-dims", "3d"));
    await page.reload();
    await settled(page);
    assert.equal(await page.evaluate(() => FUZZYDOCS.graph.dims()), "3d");
    assert.equal(await page.evaluate(() => FUZZYDOCS.graph.is3d()), true);
    const box = await page.locator("#graph").boundingBox();
    const points = await page.evaluate(() => FUZZYDOCS.app.corpus.docs.map((_d, i) => FUZZYDOCS.graph.screenOf(i)));
    for (const [x, y] of points) assert.ok(x > 0 && y > 0 && x < box.width && y < box.height, `${x},${y} in ${box.width}x${box.height}`);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["the Tree by the business terms while the side panel shows them: subject area, subject, term, documents; by the folders again on 폴더", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await openSample(page, { home: true });
    await page.click('#navbar button[data-view="terms"]');
    await page.click('#termsview button[data-act="new"]');
    await page.click('#termsview button[data-start="file"]');
    await page.setInputFiles('#termsview input[type="file"]', SAMPLE_GLOSSARY);
    await page.waitForFunction(() => document.querySelector("#termsview .tcount").textContent !== "");
    await page.click('#navbar button[data-view="graph"]');
    await page.waitForFunction(() => FUZZYDOCS.graph.settled(), null, { timeout: 20000 });
    await page.click('#gshape button[data-shape="tree"]');
    await page.waitForFunction(() => FUZZYDOCS.graph.settled(), null, { timeout: 20000 });
    const tops = () => page.evaluate(() => FUZZYDOCS.graph.treeRows().filter((r) => r.depth === 0).map((r) => r.name));
    /* the folder's folders, and the dictionary's own documents as a folder of its own beside them */
    const dictName = await page.evaluate(() => FUZZYDOCS.app.state.glossary.name);
    const firstTops = await tops();
    assert.deepEqual(firstTops.filter((x) => x !== dictName), ["보관", "보상", "재보험", "채용"], "the folders first");
    assert.ok(firstTops.includes(dictName), firstTops.join(" | "));
    await page.click('#sideseg button[data-side="terms"]');
    await page.waitForFunction(() => FUZZYDOCS.graph.treeBy() === "terms" && FUZZYDOCS.graph.settled(), null, { timeout: 20000 });
    const check = await page.evaluate(() => {
      const g = FUZZYDOCS.app.state.glossary, rows = FUZZYDOCS.graph.treeRows(), areas = new Set(g.terms.map((t) => t.path[0]).filter(Boolean));
      const out = { tops: rows.filter((r) => r.depth === 0).map((r) => r.name), wrong: [], files: 0 };
      /* each document under a term whose names it holds, the term under its own subject area and subject */
      const parents = [];
      for (const r of rows) {
        parents[r.depth] = r;
        if (r.kind !== "file") continue;
        out.files++;
        const chain = parents.slice(0, r.depth).map((p) => p.name);
        if (chain[0] === "(no term)") continue;
        const t = g.terms.find((x) => x.name === chain[chain.length - 1] && x.path.join("/") === chain.slice(0, -1).join("/"));
        if (!t) out.wrong.push(chain.join(" › ") + ": no such term");
      }
      out.areas = out.tops.every((n) => areas.has(n) || n === "(no term)");
      return out;
    });
    assert.ok(check.areas, check.tops.join(", "));
    assert.deepEqual(check.wrong, []);
    assert.equal(check.files, await page.evaluate(() => FUZZYDOCS.app.corpus.docs.length), "each document once");
    assert.equal(check.tops[check.tops.length - 1], "(no term)", "the documents of no term last");
    await page.click('#sideseg button[data-side="folders"]');
    await page.waitForFunction(() => FUZZYDOCS.graph.treeBy() === "folders" && FUZZYDOCS.graph.settled(), null, { timeout: 20000 });
    assert.deepEqual(await tops(), firstTops);
    assert.deepEqual(errors, []);
    await context.close();
  }],
];
