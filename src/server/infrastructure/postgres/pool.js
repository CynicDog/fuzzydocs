// SPDX-License-Identifier: Apache-2.0
// A few connections shared by the server's requests: one is taken for a query or a transaction and given back; a
// broken one is closed and replaced the next time one is needed. `transaction(fn)` runs fn on one connection between
// BEGIN and COMMIT, and rolls back when fn throws.

import { connect } from "./connection.js";

/**
 * @param {Parameters<typeof connect>[0]} cfg
 * @param {{ size?: number }} [o]
 */
export function createPool(cfg, o = {}) {
  const size = Math.max(1, o.size || 5), idle = [], waiting = [];
  let open = 0, ended = false;
  const take = async () => {
    if (ended) throw new Error("the pool is closed");
    while (idle.length) { const c = idle.pop(); if (!c.broken) return c; open--; }
    if (open < size) {
      open++;
      try { return await connect(cfg); } catch (e) { open--; throw e; }
    }
    return new Promise((resolve, reject) => waiting.push({ resolve, reject }));
  };
  const give = (c) => {
    if (c.broken || ended) { open--; c.close(); if (waiting.length && !ended) take().then(waiting.shift().resolve, (e) => waiting.shift()?.reject(e)); return; }
    if (waiting.length) waiting.shift().resolve(c);
    else idle.push(c);
  };
  const withConnection = async (fn) => {
    const c = await take();
    try { return await fn(c); } finally { give(c); }
  };
  return {
    query: (sql, params) => withConnection((c) => c.query(sql, params)),
    simple: (sql) => withConnection((c) => c.simple(sql)),
    /**
     * fn's work in one transaction: committed when it returns, rolled back when it throws.
     * @template T
     * @param {(tx: { query: (sql: string, params?: any[]) => Promise<any>, simple: (sql: string) => Promise<any> }) => Promise<T>} fn
     * @returns {Promise<T>}
     */
    transaction: (fn) => withConnection(async (c) => {
      await c.query("BEGIN");
      try {
        const out = await fn(c);
        await c.query("COMMIT");
        return out;
      } catch (e) {
        if (!c.broken) await c.query("ROLLBACK").catch(() => {});
        throw e;
      }
    }),
    /** A connection held for fn alone (an advisory lock lives on one session). */
    session: withConnection,
    async end() {
      ended = true;
      for (const w of waiting.splice(0)) w.reject(new Error("the pool is closed"));
      await Promise.all(idle.splice(0).map((c) => c.close()));
    },
    stats: () => ({ size, open, idle: idle.length, waiting: waiting.length }),
  };
}
