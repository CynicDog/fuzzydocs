// SPDX-License-Identifier: Apache-2.0
// AI (#61), in the page: nothing sent while it is off; handed off, a prompt to copy and a reply pasted back with its
// citations made links; this PC's server (a mock on localhost), what is sent shown first and sent only on Send, the
// answer's citations opening the reader at the passage; the badge saying it is on, and turning it off.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { openPage, openSample } from "../launcher.mjs";

const box = "#homesearch";
const askIn = async (page, q) => {
  await page.evaluate(() => FUZZYDOCS.app.setView("home"));
  if ((await page.getAttribute(`${box} .srchmode button[data-mode="ask"]`, "aria-pressed")) !== "true") await page.click(`${box} .srchmode button[data-mode="ask"]`);
  await page.fill(`${box} .srchq`, q);
  await page.keyboard.press("Enter");
  return page.locator(`${box} .askmsg.bot`).last();
};
/* Settings › AI, as a person sets it */
const setAi = async (page, kind, fields = {}) => {
  await page.click("#setbtn");
  await page.click(`#setbody button.choice[data-group="aikind"][data-v="${kind}"]`);
  for (const [k, v] of Object.entries(fields)) await page.fill(`#setbody [data-ai-field="${k}"]`, v);
  /* a server or an API by Apply; off and hand-off as chosen */
  if (kind === "pc" || kind === "api") await page.click("#setbody button[data-ai-apply]");
  const state = await page.textContent("#setbody .aistate");
  await page.click("#setclose");
  return state;
};

export const tests = [
  ["AI: off, the page sends nothing anywhere; handed off, a prompt to copy and a reply pasted back with its citations as links", async ({ browser }) => {
    const { page, context, errors } = await openPage(browser);
    const away = [];
    page.on("request", (r) => { if (!r.url().startsWith("file:") && !r.url().startsWith("data:") && !r.url().startsWith("blob:")) away.push(r.url()); });
    await openSample(page, { home: true });
    assert.ok(await page.isHidden("#aibadge"), "no badge while off");
    let a = await askIn(page, "budget");
    assert.equal(await a.locator(".askai").count(), 0, "no AI block while off");
    assert.match(await setAi(page, "handoff"), /hand/i);
    assert.equal(await page.textContent("#aibadge"), "AI: hand off");
    a = await askIn(page, "budget");
    const ai = a.locator(".askai");
    assert.match(await ai.textContent(), /For an AI of your own/);
    assert.match(await ai.locator(".aisent pre").textContent(), /\[1\] .+\n[\s\S]*Question: budget/);
    await ai.locator("textarea").fill("The budget is 1,200 [1]; see also [9].");
    await ai.locator('button[data-ai-act="paste"]').click();
    const done = page.locator(`${box} .askmsg.bot`).last().locator(".askai");
    assert.equal(await done.locator(".askcite").count(), 1);
    assert.match(await done.textContent(), /\[9\], which was not sent/);
    await done.locator(".askcite").click();
    await page.waitForSelector("#rbody .atpassage");
    assert.deepEqual(away, [], "nothing sent anywhere: " + away.join(", "));
    assert.deepEqual(errors, []);
    await context.close();
  }],
  ["AI: this PC's server, what is sent shown first, sent on Send only to the address set; the answer cites the passages; the badge turns it off", async ({ browser }) => {
    const got = [];
    const server = createServer((req, res) => {
      res.setHeader("access-control-allow-origin", "*");
      res.setHeader("access-control-allow-headers", "content-type, authorization");
      if (req.method === "OPTIONS") { res.end(); return; }
      let raw = "";
      req.on("data", (c) => { raw += c; });
      req.on("end", () => {
        const body = JSON.parse(raw || "{}");
        got.push({ url: req.url, body });
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify({ model: body.model, choices: [{ finish_reason: "stop", message: { content: "The 2026 budget is planned by department [1][2]." } }] }));
      });
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const base = `http://127.0.0.1:${server.address().port}`;
    const { page, context, errors } = await openPage(browser);
    await openSample(page, { home: true });
    /* this PC's server is localhost only */
    assert.match(await setAi(page, "pc", { base: "http://example.com:11434", model: "m" }), /not on this PC/);
    assert.ok(await page.isHidden("#aibadge"));
    await setAi(page, "pc", { base, model: "llama3.2" });
    assert.equal(await page.textContent("#aibadge"), "AI: this PC");
    const a = await askIn(page, "budget");
    const ai = a.locator(".askai");
    assert.match(await ai.textContent(), /To be sent to this PC/);
    assert.equal(got.length, 0, "nothing sent before Send");
    await ai.locator('button[data-ai-act="send"]').click();
    await page.waitForFunction((b) => { const all = document.querySelectorAll(b + " .askmsg.bot .askai"), last = all[all.length - 1]; return last && (last.querySelector(".askprose") || last.querySelector(".askwarn")); }, box, { timeout: 20000 });
    assert.equal(await page.locator(`${box} .askmsg.bot`).last().locator(".askprose").count(), 1, await page.locator(`${box} .askmsg.bot`).last().textContent());
    assert.equal(got.length, 1);
    assert.equal(got[0].url, "/v1/chat/completions");
    assert.equal(got[0].body.model, "llama3.2");
    assert.match(got[0].body.messages[1].content, /\[1\] .+[\s\S]*Question: budget/);
    const done = page.locator(`${box} .askmsg.bot`).last().locator(".askai");
    /* [1][2] cited: each one sent is a link; one not sent is said so */
    const sent = (got[0].body.messages[1].content.match(/^\[\d+\] /gm) || []).length;
    assert.ok(sent >= 1);
    assert.equal(await done.locator(".askcite").count(), Math.min(2, sent));
    if (sent < 2) assert.match(await done.textContent(), /\[2\], which was not sent/);
    assert.match(await done.textContent(), /llama3\.2 · this PC/);
    /* off from the badge: no AI block, nothing more sent */
    await page.click("#aibadge");
    assert.ok(await page.isHidden("#aibadge"));
    const b = await askIn(page, "hiring");
    assert.equal(await b.locator(".askai").count(), 0);
    assert.equal(got.length, 1);
    assert.deepEqual(errors, []);
    await context.close();
    server.close();
  }],
];
