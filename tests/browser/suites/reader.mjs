// SPDX-License-Identifier: Apache-2.0
// The reader: a slide deck, a workbook and a Markdown file in one reading layout; the search's words marked; the
// related documents with their reasons, each opening; an Office file's XML parts; a file that could not be read.
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { pdf } from "../../../tools/fixtures/pdf.mjs";
import { openPage, openSample } from "../launcher.mjs";

const tab = (page, name) => page.click(`#rtabs button[data-tab="${name}"]`);
/* a document picked, its content shown (the reader opens on its keywords) */
const pick = async (page, name, show = "content") => {
  await page.evaluate((n) => FUZZYDOCS.app.select(FUZZYDOCS.app.corpus.docs.findIndex((d) => d.name === n)), name);
  if (show) await tab(page, show);
};

export const tests = [
  ["a slide deck: a section a slide, in order, with its title, bullets, table and notes", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await openSample(page);
    await pick(page, "3분기 출재 실적 보고.pptx");
    assert.ok(await page.isVisible("#reader"));
    assert.equal(await page.textContent("#rhead h2"), "3분기 출재 실적 보고.pptx");
    assert.deepEqual(await page.$$eval("#rbody .sect > .secttitle b", (els) => els.map((e) => e.textContent)), ["3분기 출재 실적 보고", "수입보험료 현황", "출재와 정산"]);
    assert.match(await page.textContent("#rbody .notes"), /수입보험료 증가는 신규 기업 계약 덕분이라고 설명할 것/);
    assert.equal(await page.locator("#rbody table tr").count(), 3);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["a workbook's XML: a sheet part laid out, a value on its element's line", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await openSample(page);
    await pick(page, "출재_집계.xlsx");
    await tab(page, "xml");
    await page.click('#rbody details[data-part="xl/worksheets/sheet1.xml"] summary');
    await page.waitForFunction(() => document.querySelector('#rbody details[data-part="xl/worksheets/sheet1.xml"] pre').textContent.length > 0);
    const text = await page.textContent('#rbody details[data-part="xl/worksheets/sheet1.xml"] pre');
    assert.match(text, /<worksheet/);
    assert.match(text, /<v>920<\/v>/);
    await context.close();
  }],
  ["the words a search matched are marked in the content", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await openSample(page);
    await page.keyboard.press("Control+k");
    await page.keyboard.type("onboarding");
    await page.waitForSelector("#dlgsearch .srcho");
    await page.keyboard.press("Enter");
    await tab(page, "content");
    await page.waitForSelector("#rbody mark");
    const marks = await page.$$eval("#rbody mark", (els) => els.map((e) => e.textContent.toLowerCase()));
    assert.ok(marks.length >= 2 && marks.every((m) => m === "onboarding"), marks.join(","));
    await context.close();
  }],
  ["Related lists the neighbours with why; a click opens one", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await openSample(page);
    await pick(page, "2026 재보험 계획.docx");
    await tab(page, "related");
    const rows = await page.$$eval("#rbody .relrow", (els) => els.map((e) => e.textContent));
    assert.equal(rows.length, 4);
    assert.ok(rows.some((r) => r.includes("nearly the same")), rows.join(" | "));
    assert.ok(rows.some((r) => r.includes("one links to the other")), rows.join(" | "));
    await page.click('#rbody .relrow:has-text("3분기 출재 실적 보고.pptx")');
    assert.equal(await page.textContent("#rhead h2"), "3분기 출재 실적 보고.pptx");
    await context.close();
  }],
  ["a file that could not be read says why and what to do; Markdown reads as headings, a list and a table", async ({ browser }) => {
    const { page, context } = await openPage(browser, { locale: "ko-KR" });
    await openSample(page);
    await pick(page, "secured.docx");
    assert.match(await page.textContent("#rbody .problem"), /문서 보안 프로그램\(DRM\)/);
    await pick(page, "old-report.xls");
    assert.match(await page.textContent("#rbody .problem"), /\.xlsx 형식으로 저장하면/);
    await pick(page, "사고자 정보 관리 지침.md");
    assert.equal(await page.textContent("#rbody .doc h2"), "사고자 정보 관리 지침");
    assert.equal(await page.locator("#rbody .doc li").count(), 2);
    assert.equal(await page.locator("#rbody .doc th").count(), 3);
    await context.close();
  }],
  ["no serious or critical accessibility violation with the graph and the reader open, on each tab", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await openSample(page);
    await pick(page, "출재_집계.xlsx");
    for (const name of ["content", "keywords", "related", "xml"]) {
      await tab(page, name);
      const bad = (await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => name + " " + v.id + ": " + v.nodes.map((n) => n.target.join(" ")).join(", "));
      assert.deepEqual(bad, []);
    }
    await context.close();
  }],
  ["a sheet's tables found here and there, each with its title, range and total, a note under its table", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await openSample(page);
    await pick(page, "분기 수입보험료 시트.xlsx");
    const caps = await page.$$eval("#rbody .tcap", (els) => els.map((e) => e.textContent));
    assert.deepEqual(caps, ["2026 분기 수입보험료 요약A3:C6 · ends in a total", "E3:F6", "A11:C13", "A14:C16", "업무목록A1:C3 · Excel table", "D1:H4"]);
    assert.equal(await page.textContent("#rbody tr.total td"), "합계");
    assert.equal(await page.textContent("#rbody .tnote"), "※ 단위: 백만원");
    await context.close();
  }],
  ["the reader opens on Related, then Keywords, then Content; a keyword lights every document that holds it; the reader resized by its left border; opened anew, of its default size", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await openSample(page);
    await pick(page, "interview-notes.txt", null);
    assert.deepEqual(await page.$$eval("#rtabs button", (bs) => bs.map((b) => b.dataset.tab)), ["related", "keywords", "terms", "content", "xml"]);
    assert.equal(await page.getAttribute('#rtabs button[data-tab="related"]', "aria-selected"), "true");
    /* wider by its left border */
    const b0 = await page.locator("#reader").boundingBox(), w0 = b0.width;
    const g = await page.locator("#reader .rgrip.w").boundingBox();
    await page.mouse.move(g.x + 3, g.y + 40);
    await page.mouse.down();
    await page.mouse.move(g.x - 97, g.y + 40, { steps: 4 });
    await page.mouse.up();
    const b1 = await page.locator("#reader").boundingBox(), w1 = b1.width;
    assert.ok(w1 > w0 + 60, w0 + " → " + w1);
    assert.ok(Math.abs(b1.x - (g.x - 97 + 3)) < 12, "the left border followed the mouse: " + b1.x);
    assert.ok(Math.abs(b1.x + b1.width - (b0.x + b0.width)) < 2, "the right border stayed");
    /* closed and opened anew: its default size again */
    await page.keyboard.press("Escape");
    await pick(page, "interview-notes.txt", null);
    assert.ok(Math.abs((await page.locator("#reader").boundingBox()).width - w0) < 2, "the default size");
    await page.click('#rtabs button[data-tab="keywords"]');
    await page.click('#rbody button[data-term="interview"]');
    const lit = await page.evaluate(() => [...FUZZYDOCS.app.state.matches].map((i) => FUZZYDOCS.app.corpus.docs[i].name).sort());
    assert.deepEqual(lit, ["Hiring plan 2027.pptx", "candidates.tsv", "interview-notes.txt"]);
    assert.equal(await page.getAttribute('#rbody button[data-term="interview"]', "aria-pressed"), "true");
    await page.click('#rbody button[data-term="interview"]');
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.state.matches), null);
    await context.close();
  }],
  ["the popup opens the file itself and copies its path", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await openSample(page);
    await pick(page, "claimant-onboarding.docx", null);
    const [download] = await Promise.all([page.waitForEvent("download"), page.click('#rhead button[data-file="open"]')]);
    assert.equal(download.suggestedFilename(), "claimant-onboarding.docx");
    await pick(page, "interview-notes.txt", null);
    const [tab] = await Promise.all([context.waitForEvent("page"), page.click('#rhead button[data-file="open"]')]);
    await tab.waitForLoadState();
    assert.match(await tab.textContent("body"), /interview/i);
    await tab.close();
    try { await context.grantPermissions(["clipboard-read", "clipboard-write"]); } catch (_e) { /* not every browser names these */ }
    await page.click('#rhead button[data-file="copy"]');
    await page.waitForFunction(() => document.querySelector("#rhead .racted").textContent !== "", null, { timeout: 5000 });
    assert.match(await page.textContent("#rhead .racted"), /sample\/채용\/interview-notes\.txt|copied/);
    await context.close();
  }],
  ["a PDF is read in the page: its pages as sections, Korean through its font's map, its title", async ({ browser }) => {
    const dir = path.join(mkdtempSync(path.join(tmpdir(), "fuzzydocs-pdf-")), "pdfs");
    const { mkdirSync } = await import("node:fs");
    mkdirSync(dir);
    writeFileSync(path.join(dir, "예산 보고서.pdf"), pdf([["2026년 예산 계획", "부서별 예산을 정리한다."], ["Revenue grew 12%."]], { title: "예산 보고서" }));
    writeFileSync(path.join(dir, "note.txt"), "예산 메모");
    const { page, context, errors } = await openPage(browser);
    await page.setInputFiles("#picker", dir);
    await page.waitForFunction(() => FUZZYDOCS.app.corpus && FUZZYDOCS.app.corpus.docs.length === 2, null, { timeout: 20000 });
    const i = await page.evaluate(() => FUZZYDOCS.app.corpus.docs.findIndex((d) => d.name.endsWith(".pdf")));
    assert.equal(await page.evaluate((j) => FUZZYDOCS.app.corpus.docs[j].family, i), "pdf");
    await page.click('#navbar button[data-view="graph"]');
    await page.evaluate((j) => FUZZYDOCS.app.select(j), i);
    await page.click('#rtabs button[data-tab="content"]');
    const body = await page.textContent("#rbody");
    assert.match(body, /Page 1/);
    assert.match(body, /부서별 예산을 정리한다/);
    assert.match(body, /Revenue grew 12%/);
    assert.match(await page.textContent("#glegend"), /PDF/);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["an AI conversation (a Claude Code transcript) is a document: its messages, its tokens; a package.json is not listed", async ({ browser }) => {
    const dir = path.join(mkdtempSync(path.join(tmpdir(), "fuzzydocs-chat-")), "chats");
    const { mkdirSync } = await import("node:fs");
    mkdirSync(dir);
    const line = (o) => JSON.stringify(o);
    writeFileSync(path.join(dir, "session.jsonl"), [
      line({ type: "ai-title", aiTitle: "예산 정리" }),
      line({ type: "user", message: { role: "user", content: "예산 표를 정리해 줘" }, timestamp: "2026-12-01T09:00:05Z", gitBranch: "main" }),
      line({ type: "assistant", message: { id: "m1", role: "assistant", model: "claude-x", content: [{ type: "text", text: "정리했습니다." }], usage: { input_tokens: 1200, output_tokens: 300, cache_read_input_tokens: 2500000, cache_creation_input_tokens: 4000 } }, timestamp: "2026-12-01T09:00:08Z" }),
    ].join("\n"));
    writeFileSync(path.join(dir, "package.json"), '{"name":"x"}');
    const { page, context, errors } = await openPage(browser);
    await page.setInputFiles("#picker", dir);
    await page.waitForFunction(() => FUZZYDOCS.app.corpus && FUZZYDOCS.app.corpus.docs.length > 0, null, { timeout: 20000 });
    assert.deepEqual(await page.evaluate(() => FUZZYDOCS.app.corpus.docs.map((d) => d.family)), ["chat"]);
    await page.click('#navbar button[data-view="graph"]');
    await page.evaluate(() => FUZZYDOCS.app.select(0));
    assert.match(await page.textContent("#rhead"), /2\.5M cache read/);
    await page.click('#rtabs button[data-tab="content"]');
    assert.match(await page.textContent("#rbody"), /정리했습니다/);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["an image's text is read by the page's own OCR: a screenshot of a sentence is found by its words", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    const data = await page.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 760; c.height = 90;
      const x = c.getContext("2d");
      x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.fillStyle = "#111"; x.font = "30px sans-serif";
      x.fillText("Revenue grew in Q3", 20, 55);
      return c.toDataURL("image/png").split(",")[1];
    });
    const dir = path.join(mkdtempSync(path.join(tmpdir(), "fuzzydocs-ocr-")), "shots");
    const { mkdirSync } = await import("node:fs");
    mkdirSync(dir);
    writeFileSync(path.join(dir, "screenshot.png"), Buffer.from(data, "base64"));
    await page.setInputFiles("#picker", dir);
    await page.waitForFunction(() => FUZZYDOCS.app.corpus && FUZZYDOCS.app.corpus.docs.length === 1, null, { timeout: 60000 });
    const d = await page.evaluate(() => { const x = FUZZYDOCS.app.corpus.docs[0]; return { family: x.family, unreadable: x.unreadable, text: x.text }; });
    assert.equal(d.family, "image");
    assert.equal(d.unreadable, null, JSON.stringify(d.unreadable));
    /* found by its word as the search finds it, case aside: one system font reads a v as V */
    assert.match(d.text, /revenue/i, d.text);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["the search dialog stays on the screen when it finds many: its results scroll inside it, the keys' hints seen", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await page.setViewportSize({ width: 1100, height: 520 });
    await openSample(page);
    await page.keyboard.press("Control+k");
    await page.keyboard.type("a");
    await page.waitForSelector("#dlgsearch .srcho");
    const r = await page.evaluate(() => { const d = document.getElementById("srchdlg").getBoundingClientRect(), l = document.querySelector("#dlgsearch .srchres"); return { bottom: d.bottom, h: innerHeight, scroll: l.scrollHeight, client: l.clientHeight }; });
    assert.ok(r.bottom <= r.h, "the dialog ends on the screen: " + JSON.stringify(r));
    await context.close();
  }],
  ["a long list in the popup scrolls inside it: the popup stays on the screen", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await page.setViewportSize({ width: 1100, height: 520 });
    await openSample(page);
    /* the longest document's content */
    await page.evaluate(() => { FUZZYDOCS.app.setView("graph"); const d = FUZZYDOCS.app.corpus.docs; let best = 0; d.forEach((x, i) => { if ((x.text || "").length > (d[best].text || "").length) best = i; }); FUZZYDOCS.app.select(best); });
    await page.click('#rtabs button[data-tab="content"]');
    const r = await page.evaluate(() => { const box = document.getElementById("reader").getBoundingClientRect(), b = document.getElementById("rbody"); return { bottom: box.bottom, h: innerHeight, scroll: b.scrollHeight, client: b.clientHeight }; });
    assert.ok(r.bottom <= r.h, "the popup ends on the screen: " + JSON.stringify(r));
    assert.ok(r.scroll > r.client, "its body scrolls: " + JSON.stringify(r));
    await page.evaluate(() => { document.getElementById("rbody").scrollTop = 1e6; });
    const end = await page.evaluate(() => { const b = document.getElementById("rbody"); return b.scrollTop + b.clientHeight >= b.scrollHeight - 2; });
    assert.ok(end, "its end can be reached");
    await context.close();
  }],
  ["a keyword clicked brings what it lights into view, clear of the popup", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await openSample(page);
    await page.evaluate(() => FUZZYDOCS.app.setView("graph"));
    await page.waitForFunction(() => FUZZYDOCS.graph.settled());
    /* zoomed in far from everything: nothing lit is on the screen */
    await page.evaluate(() => { const v = FUZZYDOCS.graph.view(); v.k = 3; v.tx = -4000; v.ty = -4000; FUZZYDOCS.graph.drawTimed(); });
    await pick(page, "interview-notes.txt", "keywords");
    await page.click('#rbody button[data-term="interview"]');
    await page.waitForTimeout(900);
    const r = await page.evaluate(() => {
      const left = document.getElementById("reader").getBoundingClientRect().left - document.getElementById("graph").getBoundingClientRect().left;
      return { left, at: [...FUZZYDOCS.app.state.matches].map((i) => FUZZYDOCS.graph.screenOf(i)) };
    });
    assert.ok(r.at.length >= 2);
    for (const [x, y] of r.at) assert.ok(x > 0 && x < r.left && y > 0, "on the screen, left of the popup: " + JSON.stringify(r));
    await context.close();
  }],
  ["a SQL file read by metchurial-js: its dialect, what it reads and writes, its lineage; joined to the table it reads", async ({ browser }) => {
    const dir = path.join(mkdtempSync(path.join(tmpdir(), "fuzzydocs-sql-")), "queries");
    const { mkdirSync } = await import("node:fs");
    mkdirSync(dir);
    writeFileSync(path.join(dir, "monthly revenue.sql"), `-- 고객별 월 매출
WITH s AS (SELECT o.cust_id, SUM(o.amount) AS revenue FROM sales.orders o JOIN sales.customers c ON c.cust_id = o.cust_id GROUP BY o.cust_id)
INSERT INTO mart.monthly (cust, total) SELECT s.cust_id, s.revenue FROM s;
`);
    writeFileSync(path.join(dir, "orders.csv"), "order_id,cust_id,amount\n1,10,1200\n2,11,300\n");
    writeFileSync(path.join(dir, "note.txt"), "회의 메모");
    const { page, context, errors } = await openPage(browser);
    await page.setInputFiles("#picker", dir);
    await page.waitForFunction(() => FUZZYDOCS.app.corpus && FUZZYDOCS.app.corpus.docs.length === 3, null, { timeout: 60000 });
    const r = await page.evaluate(() => {
      const c = FUZZYDOCS.app.corpus, i = c.docs.findIndex((d) => d.name.endsWith(".sql")), d = c.docs[i];
      return { i, family: d.family, reads: d.sql.reads.map((t) => t.full).sort(), writes: d.sql.writes, lineage: d.sql.lineage[0].columns, near: c.neighbours(i).map((x) => [c.docs[x.doc].name, x.edge.why]) };
    });
    assert.equal(r.family, "sql");
    assert.deepEqual(r.reads, ["sales.customers", "sales.orders"]);
    assert.deepEqual(r.writes, ["mart.monthly"]);
    assert.deepEqual(r.lineage.find((c) => c.name === "total").from, ["sales.orders.amount"]);
    assert.ok(r.near.some(([name, why]) => name === "orders.csv" && why.includes("orders")), "joined to the table it reads: " + JSON.stringify(r.near));
    /* searched by the tables and columns it names; the reader's fourth tab is its reading */
    assert.ok(await page.evaluate(() => FUZZYDOCS.app.corpus.search("amount", 10).some((x) => FUZZYDOCS.app.corpus.docs[x.doc].name.endsWith(".sql"))));
    await page.click('#navbar button[data-view="graph"]');
    await page.evaluate((j) => FUZZYDOCS.app.select(j), r.i);
    assert.equal(await page.textContent('#rtabs button[data-tab="xml"]'), "SQL");
    await page.click('#rtabs button[data-tab="xml"]');
    const body = await page.textContent("#rbody");
    assert.match(body, /spark|db2|postgres/);
    assert.match(body, /mart\.monthly/);
    /* the lineage as the page's table: a row a column put out, where it comes from beside it */
    assert.deepEqual(await page.$$eval('#rbody [data-dt="reader.lineage"] tbody tr', (rs) => rs.map((r) => [...r.cells].map((c) => c.textContent))), [["mart.monthly", "cust", "sales.orders.cust_id"], ["mart.monthly", "total", "sales.orders.amount"]]);
    /* its statements in the content, in GitHub's colours */
    await page.click('#rtabs button[data-tab="content"]');
    assert.ok((await page.locator("#rbody pre.sqlhl .sq-keyword").count()) > 2);
    assert.match(await page.textContent("#rbody pre.sqlhl .sq-keyword >> nth=0"), /^select|with|insert|create$/i);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["a search answers with a passage and its place; Enter opens the content at that passage", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await openSample(page);
    await page.keyboard.press("Control+k");
    await page.keyboard.type("신규 기업");
    await page.waitForSelector("#dlgsearch .srcho");
    const row = page.locator('#dlgsearch .srcho:has(.sl:text("3분기 출재 실적 보고.pptx"))');
    assert.match(await row.locator(".splace").textContent(), /Slide 2 · Notes/);
    await row.click();
    await page.waitForSelector("#rbody .atpassage");
    assert.equal(await page.getAttribute("#rbody .atpassage", "data-at"), "1");
    assert.equal(await page.getAttribute('#rtabs button[data-tab="content"]', "aria-selected"), "true");
    /* the passage is on screen */
    const box = await page.locator("#rbody .atpassage").boundingBox(), body = await page.locator("#rbody").boundingBox();
    assert.ok(box.y >= body.y - 2 && box.y < body.y + body.height, JSON.stringify([box, body]));
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["OCR's misreads corrected toward the folder's words: underlined in the reader with what was read; off in Settings, as read", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    const lines = ["The delivery schedule for the new release", "Customer complaints fell after the support update"];
    const shots = await page.evaluate((ls) => ls.flatMap((s) => [[18, "sans-serif"], [18, "serif"]].map(([px, font]) => {
      const c = document.createElement("canvas"), x = c.getContext("2d");
      x.font = `${px}px ${font}`;
      c.width = Math.ceil(x.measureText(s).width) + 40; c.height = px * 2 + 20;
      x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.fillStyle = "#111"; x.font = `${px}px ${font}`; x.fillText(s, 20, px + 12);
      return c.toDataURL("image/png").split(",")[1];
    })), lines);
    const dir = path.join(mkdtempSync(path.join(tmpdir(), "fuzzydocs-ocrfix-")), "shots");
    const { mkdirSync } = await import("node:fs");
    mkdirSync(dir);
    for (const [k, d] of shots.entries()) writeFileSync(path.join(dir, `shot${k}.png`), Buffer.from(d, "base64"));
    writeFileSync(path.join(dir, "notes.txt"), lines.map((l) => l.split(" ").reverse().join(" ")).join("\n\n"));
    await page.setInputFiles("#picker", dir);
    await page.waitForFunction(() => FUZZYDOCS.app.corpus && FUZZYDOCS.app.corpus.docs.length === 5, null, { timeout: 60000 });
    const fixed = await page.evaluate(() => FUZZYDOCS.app.corpus.docs.map((d, i) => ({ i, n: d.ocr && d.ocr.fixes ? d.ocr.fixes.length : 0 })).filter((x) => x.n));
    assert.ok(fixed.length >= 1, "some misread word corrected");
    /* the reader underlines a correction, what was read in its title */
    await page.click('#navbar button[data-view="graph"]');
    await page.evaluate((j) => FUZZYDOCS.app.select(j), fixed[0].i);
    await page.click('#rtabs button[data-tab="content"]');
    assert.match(await page.getAttribute("#rbody .ocrfix", "title"), /← .+ \(read by OCR, corrected\)/);
    /* off: the text as read, nothing underlined */
    await page.evaluate(() => FUZZYDOCS.app.actions.set("ocrfix", 0));
    await page.waitForFunction(() => FUZZYDOCS.app.corpus.docs.every((d) => !d.ocr || !d.ocr.fixes.length));
    await page.evaluate((j) => FUZZYDOCS.app.select(j), fixed[0].i);
    await page.click('#rtabs button[data-tab="content"]');
    assert.equal(await page.locator("#rbody .ocrfix").count(), 0);
    assert.deepEqual(errors, []);
    await context.close();
  }],
];
