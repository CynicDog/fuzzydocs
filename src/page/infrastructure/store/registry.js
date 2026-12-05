// SPDX-License-Identifier: Apache-2.0
// The company's registry files opened in the page (sensitive, schema, IT meta, standard words), kept in this browser as their text,
// in IndexedDB (database "fuzzydocs-registry", one record a kind), since a schema can be megabytes. Never sent
// anywhere. Where IndexedDB cannot be opened, they are kept for the session only.

const REGISTRY_DB = "fuzzydocs-registry", REGISTRY_DB_VERSION = 1;

/**
 * @returns {{ get: (kind: string) => Promise<{ kind: string, name: string, text: string, at: number } | null>, put: (kind: string, name: string, text: string) => Promise<void>, remove: (kind: string) => Promise<void> }}
 */
export function registryStore() {
  let db = null;
  const memory = new Map();
  const opened = new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") throw new Error("none");
      const req = indexedDB.open(REGISTRY_DB, REGISTRY_DB_VERSION);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains("files")) req.result.createObjectStore("files", { keyPath: "kind" }); };
      req.onsuccess = () => { db = req.result; resolve(); };
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    } catch (_e) {
      resolve();
    }
  });
  const run = (mode, fn) => new Promise((resolve, reject) => {
    const tx = db.transaction("files", mode), req = fn(tx.objectStore("files"));
    tx.oncomplete = () => resolve(req && req.result);
    tx.onerror = () => reject(tx.error);
  });
  return {
    async get(kind) { await opened; return db ? (await run("readonly", (s) => s.get(kind))) || null : memory.get(kind) || null; },
    async put(kind, name, text) { await opened; const r = { kind, name, text, at: Date.now() }; if (db) await run("readwrite", (s) => s.put(r)); else memory.set(kind, r); },
    async remove(kind) { await opened; if (db) await run("readwrite", (s) => s.delete(kind)); else memory.delete(kind); },
  };
}
