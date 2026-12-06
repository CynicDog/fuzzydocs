// SPDX-License-Identifier: Apache-2.0
// metchurial-js, run for the page: the bundle (inlined in the page as text, not run, so a folder with no SQL never pays
// for it) is started in workers of its own (up to four, as the machine's cores allow) as SQL files are read, with the page's summary of a script
// (domain/sql's summarizeSql) beside it, so only the small summary crosses back. A script that takes longer than the
// time allowed is given up, and the document is kept as text.

import { summarizeSql } from "../../domain/sql/index.js";

const SQL_TIMEOUT_MS = 30000;

/**
 * @param {string} bundle metchurial-js's bundle, as text
 * @returns {{ analyze: (sql: string, guess?: string) => Promise<any>, started: () => boolean }}
 */
export function sqlAnalyzer(bundle) {
  /* a few workers, each started when first needed: a folder of many SQL files is read in parallel, not one at a time;
     a script goes to the least busy (a worker per dialect was tried: a folder mostly of one dialect then waits on one) */
  const most = Math.max(1, Math.min(4, ((typeof navigator !== "undefined" && navigator.hardwareConcurrency) || 2) - 1));
  const workers = [];
  let seq = 0, url = "";
  const waiting = new Map();
  const start = () => {
    const glue = `\n;const summarizeSql = ${summarizeSql.toString()};\n` +
      "self.onmessage = (e) => { const { id, sql, guess } = e.data; let r; try { r = { ok: summarizeSql(self.Metchurial, sql, guess) }; } catch (err) { r = { error: String((err && err.message) || err) }; } self.postMessage({ id, ...r }); };\n";
    if (!url) url = URL.createObjectURL(new Blob([bundle, glue], { type: "text/javascript" }));
    const w = { worker: new Worker(url), busy: 0 };
    w.worker.onmessage = (e) => {
      const job = waiting.get(e.data.id);
      if (!job) return;
      waiting.delete(e.data.id);
      clearTimeout(job.timer);
      w.busy--;
      if (e.data.error) job.reject(new Error(e.data.error));
      else job.resolve(e.data.ok);
    };
    w.worker.onerror = (e) => { for (const [id, job] of waiting) if (job.w === w) { waiting.delete(id); job.reject(new Error(e.message || "sql worker")); } w.busy = 0; };
    workers.push(w);
    return w;
  };
  const pick = () => {
    const idle = workers.find((w) => w.busy === 0);
    if (idle) return idle;
    if (workers.length < most) return start();
    return workers.reduce((a, b) => (b.busy < a.busy ? b : a));
  };
  return {
    started: () => workers.length > 0,
    analyze(sql, guess) {
      const w = pick(), id = ++seq;
      w.busy++;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => { waiting.delete(id); w.busy--; reject(new Error("timeout")); }, SQL_TIMEOUT_MS);
        waiting.set(id, { resolve, reject, timer, w });
        w.worker.postMessage({ id, sql, guess: guess || "" });
      });
    },
  };
}
