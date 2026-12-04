// SPDX-License-Identifier: Apache-2.0
// Write: a note in Markdown, its preview, [[ to link a document, saved as a download where the folder cannot be
// written, or in place through a folder handle (one a test makes, as the folder picker would give), asking before it
// replaces a file; the note then in the folder's documents, linked to the document it names.
import assert from "node:assert/strict";
import { openPage, openSample } from "../launcher.mjs";

/* a folder handle kept in memory: the calls the page makes of a FileSystemDirectoryHandle */
const MOCK = `(() => {
  const files = new Map();
  const dir = (prefix) => ({
    kind: "directory",
    async queryPermission() { return "granted"; },
    async requestPermission() { return "granted"; },
    async getDirectoryHandle(name, o) { return dir(prefix + name + "/"); },
    async getFileHandle(name, o) {
      const path = prefix + name;
      if (!files.has(path) && !(o && o.create)) { const e = new Error("no " + path); e.name = "NotFoundError"; throw e; }
      return {
        async createWritable() { const parts = []; return { async write(b) { parts.push(b); }, async close() { files.set(path, new Blob(parts)); } }; },
        async getFile() { return new File([files.get(path) || ""], name, { lastModified: Date.now() }); },
      };
    },
  });
  window.MOCK_FILES = files;
  return dir("");
})()`;

async function writeNote(page, name, body) {
  await page.click('#navbar button[data-view="write"]');
  await page.click("#wnew");
  await page.fill("#wname", name);
  await page.fill("#wtext", body);
}

export const tests = [
  ["a note written, previewed, linked with [[ and saved as a download joins the folder's documents", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    await openSample(page);
    await writeNote(page, "meeting", "# Budget meeting\n\nWe went over the totals in ");
    await page.focus("#wtext");
    await page.keyboard.press("End");
    await page.keyboard.type("[[집계");
    await page.waitForSelector("#wpop .wpick");
    assert.match(await page.textContent("#wpop .wpick[aria-selected=true]"), /예산_집계\.xlsx/);
    await page.keyboard.press("Enter");
    assert.match(await page.inputValue("#wtext"), /\[예산_집계\.xlsx\]\(%EC%9E%AC%EB%AC%B4\/%EC%98%88/);
    assert.equal(await page.textContent("#wpreview h2"), "Budget meeting");
    const [download] = await Promise.all([page.waitForEvent("download"), page.click("#wsave")]);
    assert.equal(download.suggestedFilename(), "meeting.md");
    await page.waitForFunction(() => FUZZYDOCS.app.corpus.docs.some((d) => d.path === "meeting.md"));
    const linked = await page.evaluate(() => {
      const c = FUZZYDOCS.app.corpus, i = c.docs.findIndex((d) => d.path === "meeting.md");
      return c.neighbours(i).filter((x) => x.edge.kind === "link").map((x) => c.docs[x.doc].name);
    });
    assert.deepEqual(linked, ["예산_집계.xlsx"]);
    assert.match(await page.textContent("#wstatus"), /download/);
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["saved in place through the folder's handle, asking before replacing a file that is there", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await openSample(page);
    await page.evaluate(`FUZZYDOCS.setRoot(${MOCK})`);
    await writeNote(page, "plan", "- [ ] first");
    await page.selectOption("#wfolder", "재무");
    await page.click("#wsave");
    await page.waitForFunction(() => window.MOCK_FILES.has("재무/plan.md"));
    assert.equal(await page.evaluate(() => window.MOCK_FILES.get("재무/plan.md").text()), "- [ ] first");
    assert.match(await page.textContent("#wstatus"), /Saved plan\.md in the folder/);
    /* a new note of the same name: asked first */
    await writeNote(page, "plan", "second");
    await page.selectOption("#wfolder", "재무");
    await page.click("#wsave");
    await page.waitForSelector("#wask:not([hidden])");
    assert.match(await page.textContent("#wask"), /plan\.md is already in this folder/);
    await page.click('#wask button[data-ask="replace"]');
    await page.waitForFunction(async () => (await window.MOCK_FILES.get("재무/plan.md").text()) === "second");
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.corpus.docs.filter((d) => d.path === "재무/plan.md").length), 1);
    await context.close();
  }],
  ["a Markdown document opens in Write from the reader; the tree's + starts a note in its folder", async ({ browser }) => {
    const { page, context } = await openPage(browser);
    await openSample(page);
    await page.evaluate(() => { FUZZYDOCS.app.setView("graph"); FUZZYDOCS.app.select(FUZZYDOCS.app.corpus.docs.findIndex((d) => d.name === "고객 정보 관리 지침.md")); });
    await page.click("#redit");
    await page.waitForFunction(() => document.querySelector("#wtext").value.startsWith("# 고객 정보 관리 지침"));
    assert.equal(await page.inputValue("#wname"), "고객 정보 관리 지침");
    assert.equal(await page.inputValue("#wfolder"), "고객");
    await page.click('#navbar button[data-view="graph"]');
    await page.hover('#sidetree li[data-path="채용"] > .trow');
    await page.click('#sidetree li[data-path="채용"] > .trow button[data-new]');
    assert.equal(await page.evaluate(() => FUZZYDOCS.app.state.view), "write");
    assert.equal(await page.inputValue("#wfolder"), "채용");
    await context.close();
  }],
];
