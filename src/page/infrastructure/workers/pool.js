// SPDX-License-Identifier: Apache-2.0
// The workers that read files, one fewer than the machine's cores (at least one, at most eight). Each worker is
// started from the text of the page's first script, so it carries the readers and nothing of the page's views. The
// page reads a file's bytes and hands them over (transferred, not copied): WebKit cannot read, in a worker, a file
// given to a page opened from file://. A file goes to the worker with the fewest files waiting; each answer settles
// that file's promise. Where a worker cannot be started the files are read on the page itself, in the same code.

import { traceFor } from "../../application/ports/index.js";
import { readOne, tooLarge } from "./read-one.js";

const poolTrace = traceFor("pool");

/**
 * @typedef {{ path: string, name: string, size: number, modified: number, file: Blob }} FileRecord
 * @typedef {{ doc: import("../../domain/document/model.js").Doc, terms: string[] } | null} ReadResult
 */

/**
 * Starts the pool.
 * @param {string} script the workers' script, as text
 * @param {number} [size]
 * @returns {{ read: (f: FileRecord) => Promise<ReadResult>, close: () => void, size: number }}
 */
export function startPool(script, size) {
  const cores = typeof navigator !== "undefined" && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 4;
  const want = Math.max(1, Math.min(8, size ?? cores - 1));
  const workers = [];
  let url = null;
  try {
    url = URL.createObjectURL(new Blob([script], { type: "text/javascript" }));
    for (let i = 0; i < want; i++) {
      const w = new Worker(url);
      const slot = { w, waiting: new Map() };
      w.onmessage = (e) => {
        const { id, result, error } = e.data || {};
        const p = slot.waiting.get(id);
        if (!p) return;
        slot.waiting.delete(id);
        if (error) p.reject(new Error(error));
        else p.resolve(result);
      };
      w.onerror = (e) => {
        poolTrace.warn("a worker failed", String((e && e.message) || ""));
        for (const p of slot.waiting.values()) p.reject(new Error("the worker failed"));
        slot.waiting.clear();
      };
      workers.push(slot);
    }
  } catch (e) {
    poolTrace.warn("no workers; reading on the page", String((e && e.message) || e));
    for (const s of workers) s.w.terminate();
    workers.length = 0;
  }
  poolTrace.on && poolTrace.info("workers", workers.length);
  let next = 0;
  return {
    size: workers.length || 1,
    async read(f) {
      if (!workers.length) return readOne(f);
      const large = tooLarge(f);
      if (large) return large;
      const bytes = await f.file.arrayBuffer();
      const slot = workers.reduce((a, b) => (b.waiting.size < a.waiting.size ? b : a));
      const id = ++next;
      return new Promise((resolve, reject) => {
        slot.waiting.set(id, { resolve, reject });
        slot.w.postMessage({ id, file: { path: f.path, name: f.name, size: f.size, modified: f.modified, bytes } }, [bytes]);
      });
    },
    close() {
      for (const s of workers) {
        s.w.terminate();
        for (const p of s.waiting.values()) p.reject(new Error("closed"));
      }
      workers.length = 0;
      if (url) URL.revokeObjectURL(url);
    },
  };
}
