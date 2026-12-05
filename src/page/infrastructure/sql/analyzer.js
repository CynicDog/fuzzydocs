// SPDX-License-Identifier: Apache-2.0
// metchurial-js, run for the page: the bundle (inlined in the page as text, not run, so a folder with no SQL never pays
// for it) is started in a worker of its own the first time a SQL file is read, with the page's summary of a script
// (domain/sql's summarizeSql) beside it, so only the small summary crosses back. A script that takes longer than the
// time allowed is given up, and the document is kept as text.

import { summarizeSql } from "../../domain/sql/index.js";

const SQL_TIMEOUT_MS = 30000;

/**
 * @param {string} bundle metchurial-js's bundle, as text
 * @returns {{ analyze: (sql: string, guess?: string) => Promise<any>, started: () => boolean }}
 */
export function sqlAnalyzer(bundle) {
  let worker = null, seq = 0;
  const waiting = new Map();
  const start = () => {
    const glue = `\n;const summarizeSql = ${summarizeSql.toString()};\n` +
      "self.onmessage = (e) => { const { id, sql, guess } = e.data; let r; try { r = { ok: summarizeSql(self.Metchurial, sql, guess) }; } catch (err) { r = { error: String((err && err.message) || err) }; } self.postMessage({ id, ...r }); };\n";
    worker = new Worker(URL.createObjectURL(new Blob([bundle, glue], { type: "text/javascript" })));
    worker.onmessage = (e) => {
      const w = waiting.get(e.data.id);
      if (!w) return;
      waiting.delete(e.data.id);
      clearTimeout(w.timer);
      if (e.data.error) w.reject(new Error(e.data.error));
      else w.resolve(e.data.ok);
    };
    worker.onerror = (e) => { for (const w of waiting.values()) w.reject(new Error(e.message || "sql worker")); waiting.clear(); };
  };
  return {
    started: () => !!worker,
    analyze(sql, guess) {
      if (!worker) start();
      const id = ++seq;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => { waiting.delete(id); reject(new Error("timeout")); }, SQL_TIMEOUT_MS);
        waiting.set(id, { resolve, reject, timer });
        worker.postMessage({ id, sql, guess: guess || "" });
      });
    },
  };
}
