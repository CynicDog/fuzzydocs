// SPDX-License-Identifier: Apache-2.0
// The folder read, kept in this browser so a refresh does not lose it: in IndexedDB (database "fuzzydocs-folder"),
// never sent anywhere.
// - "reads": what the workers read of each file (its document and terms), one record a file, keyed as the page's read
//   cache is (folder, path, size, modified time). A file whose size or time changed is another key: read again.
// - "state": the folders open (their names and files' paths, sizes and times, not their contents), when they were
//   read, how they were opened, and the folder picker's directory handles, by folder name.
// A format number is kept with the state: a page that keeps another format starts empty rather than misreading it.
// Writes go in batches, a transaction each, with a pause between, so a folder of thousands of files is kept without
// holding the page. Where IndexedDB cannot be opened, nothing is kept.

const FOLDER_DB = "fuzzydocs-folder", FOLDER_DB_VERSION = 2, KEEP_FORMAT = 1, KEEP_BATCH = 100;

/**
 * @typedef {{ format: number, roots: { name: string, records: { path: string, name: string, size: number, modified: number }[] }[], readAt: number, how: "picker" | "input" | "drop", handles?: Record<string, any> }} KeptState
 * @returns {{ available: () => Promise<boolean>, load: () => Promise<{ state: KeptState, reads: Map<string, any> } | null>, keep: (state: KeptState, reads: Map<string, any>, pause?: () => Promise<void>) => Promise<void>, forget: () => Promise<void>, vectors: (key: string) => Promise<any>, keepVectors: (key: string, list: any) => Promise<void>, usage: () => Promise<{ used: number, quota: number, persisted: boolean } | null> }}
 */
export function folderStore() {
  let db = null;
  const opened = new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") throw new Error("none");
      const req = indexedDB.open(FOLDER_DB, FOLDER_DB_VERSION);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains("reads")) d.createObjectStore("reads");
        if (!d.objectStoreNames.contains("state")) d.createObjectStore("state");
        /* an embedding model's passage vectors, by the model and the file's read key (version 2) */
        if (!d.objectStoreNames.contains("vectors")) d.createObjectStore("vectors");
      };
      req.onsuccess = () => { db = req.result; resolve(); };
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    } catch (_e) {
      resolve();
    }
  });
  const tx = (stores, mode, fn) => new Promise((resolve, reject) => {
    const t = db.transaction(stores, mode), out = fn(t);
    t.oncomplete = () => resolve(out && "result" in out ? out.result : out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
  /* the keys kept, so a later keep writes only what is new and deletes only what is gone */
  let keptKeys = null;
  const keysNow = async () => {
    if (!keptKeys) keptKeys = new Set(await tx("reads", "readonly", (t) => t.objectStore("reads").getAllKeys()));
    return keptKeys;
  };
  return {
    async available() { await opened; return !!db; },
    async load() {
      await opened;
      if (!db) return null;
      const state = await tx("state", "readonly", (t) => t.objectStore("state").get("folder"));
      if (!state || state.format !== KEEP_FORMAT || !Array.isArray(state.roots)) return null;
      const reads = new Map();
      await tx("reads", "readonly", (t) => {
        const req = t.objectStore("reads").openCursor();
        req.onsuccess = () => { const c = req.result; if (c) { reads.set(c.key, c.value); c.continue(); } };
      });
      keptKeys = new Set(reads.keys());
      return { state, reads };
    },
    async keep(state, reads, pause = async () => {}) {
      await opened;
      if (!db) return;
      const have = await keysNow();
      const add = [...reads.keys()].filter((k) => !have.has(k)), gone = [...have].filter((k) => !reads.has(k));
      for (let i = 0; i < add.length; i += KEEP_BATCH) {
        const part = add.slice(i, i + KEEP_BATCH);
        await tx("reads", "readwrite", (t) => { const s = t.objectStore("reads"); for (const k of part) s.put(reads.get(k), k); });
        for (const k of part) have.add(k);
        await pause();
      }
      for (let i = 0; i < gone.length; i += KEEP_BATCH) {
        const part = gone.slice(i, i + KEEP_BATCH);
        await tx("reads", "readwrite", (t) => { const s = t.objectStore("reads"); for (const k of part) s.delete(k); });
        for (const k of part) have.delete(k);
      }
      await tx("state", "readwrite", (t) => t.objectStore("state").put({ ...state, format: KEEP_FORMAT }, "folder"));
      /* asked once: the browser may keep the data under storage pressure */
      try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (_e) { /* not granted */ }
    },
    /** A file's passage vectors from a model, kept; null when none. */
    async vectors(key) { await opened; return db ? (await tx("vectors", "readonly", (t) => t.objectStore("vectors").get(key))) || null : null; },
    async keepVectors(key, list) { await opened; if (db) await tx("vectors", "readwrite", (t) => t.objectStore("vectors").put(list, key)); },
    async forget() {
      await opened;
      if (!db) return;
      await tx(["reads", "state", "vectors"], "readwrite", (t) => { t.objectStore("reads").clear(); t.objectStore("state").clear(); t.objectStore("vectors").clear(); });
      keptKeys = new Set();
    },
    async usage() {
      try {
        if (!navigator.storage || !navigator.storage.estimate) return null;
        const e = await navigator.storage.estimate(), persisted = navigator.storage.persisted ? await navigator.storage.persisted() : false;
        return { used: e.usage || 0, quota: e.quota || 0, persisted };
      } catch (_e) {
        return null;
      }
    },
  };
}
