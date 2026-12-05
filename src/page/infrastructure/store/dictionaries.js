// SPDX-License-Identifier: Apache-2.0
// The dictionaries made in the page, kept in this browser: in IndexedDB (database "fuzzydocs", store "dictionaries",
// one record a dictionary, keyed by its id), so a dictionary of thousands of terms fits. Where IndexedDB cannot be
// opened (some browsers refuse it to a page opened from a file, or in a private window), they are kept in localStorage
// through the page's own `remember`, as one JSON text; and where neither works, for the session only. Nothing leaves
// the browser.

const DB = "fuzzydocs", STORE = "dictionaries", VERSION = 1;

/**
 * @param {{ remembered: (k: string, f: string) => string, remember: (k: string, v: string) => void }} [fallback]
 * @returns {{ list: () => Promise<any[]>, put: (d: any) => Promise<void>, remove: (id: string) => Promise<void>, where: () => string }}
 */
export function dictionaryStore(fallback) {
  let db = null, where = "memory";
  const memory = new Map();
  const opened = new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") throw new Error("none");
      const req = indexedDB.open(DB, VERSION);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: "id" }); };
      req.onsuccess = () => { db = req.result; where = "indexeddb"; resolve(); };
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    } catch (_e) {
      resolve();
    }
  }).then(() => {
    if (db) return;
    try {
      const kept = JSON.parse(fallback ? fallback.remembered("dictionaries", "[]") : "[]");
      for (const d of kept) memory.set(d.id, d);
      if (fallback) where = "local";
    } catch (_e) { /* nothing kept */ }
  });
  const run = (mode, fn) => new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode), store = tx.objectStore(STORE), req = fn(store);
    tx.oncomplete = () => resolve(req && req.result);
    tx.onerror = () => reject(tx.error);
  });
  const keepLocal = () => { if (fallback) fallback.remember("dictionaries", JSON.stringify([...memory.values()])); };
  return {
    async list() {
      await opened;
      const all = db ? await run("readonly", (s) => s.getAll()) : [...memory.values()];
      return all.sort((a, b) => (a.created || 0) - (b.created || 0));
    },
    async put(d) {
      await opened;
      if (db) await run("readwrite", (s) => s.put(d));
      else { memory.set(d.id, d); keepLocal(); }
    },
    async remove(id) {
      await opened;
      if (db) await run("readwrite", (s) => s.delete(id));
      else { memory.delete(id); keepLocal(); }
    },
    /** Where the dictionaries are kept: "indexeddb", "local" or "memory". */
    where: () => where,
  };
}
