// SPDX-License-Identifier: Apache-2.0
// The page served by fuzzydocs's server, its dictionaries kept in the server's PostgreSQL repository (DATABASE_URL;
// without one the suite says so and passes over itself): a dictionary of one's own shape opened in the page is in the
// repository, the page says where it is kept, and after a reload, in a new browser context with nothing of its own
// kept, it is there again as it was; so is a registry file opened in the page (the Kestrelmoor schema).

import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { startServer } from "../../../src/server/bootstrap/start.js";
import { createPool, databaseConfig } from "../../../src/server/infrastructure/postgres/index.js";

const DICT = {
  fuzzydocs: "dictionary", version: 3, name: "서버 보험 사전",
  levels: [{ key: "l1", name: "부문", type: "object", fields: [] }],
  top: [], termAt: 0, termLabel: "용어",
  fields: [{ key: "syn", name: "유사어", type: "array", role: "synonyms" }, { key: "limit", name: "한도", type: "number", role: "" }, { key: "from", name: "시행일", type: "date", role: "" }, { key: "std", name: "표준", type: "object", role: "", children: [{ key: "abbr", name: "약어", type: "string", role: "" }] }],
  records: [{ id: 0, path: ["계약"], name: "수입보험료", values: { syn: ["원수보험료"], limit: 1000, from: "2025-01-01", std: { abbr: "WP_AMT" } } }],
  groups: [],
};

export const tests = [
  ["Served by the server: a dictionary of one's own shape kept in its PostgreSQL repository, found again after a reload in a fresh browser", async ({ browser }) => {
    if (!process.env.DATABASE_URL) { console.log("     (no DATABASE_URL: the server's suite passes over itself)"); return; }
    const schema = "fdweb_" + randomBytes(4).toString("hex");
    const srv = await startServer({ ...process.env, FUZZYDOCS_PORT: "0", FUZZYDOCS_DB_SCHEMA: schema }, { log: () => {}, signals: false });
    await srv.migrating;
    let view = null;
    try {
      const open = async () => {
        const context = await browser.newContext({ locale: "ko-KR" });
        const page = await context.newPage();
        const errors = [];
        page.on("pageerror", (e) => errors.push(e.message));
        await page.goto(srv.url + "/");
        await page.click('#navbar button[data-view="terms"]');
        return { context, page, errors };
      };
      const a = await open();
      await a.page.waitForFunction(() => document.querySelector("#termsview .tdwhere")?.textContent.includes("PostgreSQL"));
      await a.page.click('#termsview button[data-act="new"]');
      await a.page.click('#termsview button[data-start="file"]');
      await a.page.setInputFiles('#termsview input[type="file"]', { name: "server.dictionary.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(DICT)) });
      await a.page.waitForFunction(() => document.querySelector("#termsview .tcount").textContent !== "");
      /* written to the repository (the page writes after it shows) */
      const listed = async () => (await fetch(srv.url + "/api/v1/dictionaries").then((r) => r.json())).map((x) => x.dictionary);
      for (let i = 0; i < 50 && !(await listed()).length; i++) await new Promise((r) => setTimeout(r, 100));
      const kept = (await listed()).find((d) => d.name === DICT.name);
      assert.ok(kept, "in the repository");
      assert.deepEqual(kept.records[0].values, DICT.records[0].values);
      view = (await fetch(srv.url + "/api/v1/dictionaries/" + kept.id).then((r) => r.json())).view;
      /* a registry file opened in the page: kept by the server too */
      await a.page.click("#setbtn");
      await a.page.click('#setbody button[data-reg-builtin="schema"]');
      await a.page.waitForFunction(() => FUZZYDOCS.app.schema && FUZZYDOCS.app.schema.size > 50);
      for (let i = 0; i < 50 && (await fetch(srv.url + "/api/v1/registry/schema")).status !== 200; i++) await new Promise((r) => setTimeout(r, 100));
      assert.equal((await fetch(srv.url + "/api/v1/registry/schema").then((r) => r.json())).name, "kestrelmoor-schema.json");
      assert.deepEqual(a.errors, []);
      await a.context.close();
      /* a new browser context keeps nothing of its own: what it shows comes from the server */
      const b = await open();
      await b.page.waitForFunction((name) => [...document.querySelectorAll("#termsview .tdsub[data-dict]")].some((e) => e.textContent.includes(name)), DICT.name);
      assert.match(await b.page.textContent("#termsview .tdwhere"), /서버 저장소 \(PostgreSQL\)/);
      await b.page.waitForFunction(() => document.querySelector("#termsview .ttree")?.textContent.includes("수입보험료"));
      await b.page.waitForFunction(() => FUZZYDOCS.app.schema && FUZZYDOCS.app.schema.size > 50);
      assert.deepEqual(b.errors, []);
      await b.context.close();
    } finally {
      await srv.stop();
      const pool = createPool(databaseConfig(process.env));
      if (view) await pool.query(`drop schema if exists "${view}" cascade`);
      await pool.query(`drop schema if exists "${schema}" cascade`);
      await pool.end();
    }
  }],
];
