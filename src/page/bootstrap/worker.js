// SPDX-License-Identifier: Apache-2.0
// A worker's entry. The page runs this script too, as its first script, and there it does nothing: only inside a
// worker does it listen for files to read.

import { traceInstall } from "../application/ports/index.js";
import { consoleSink } from "../infrastructure/trace/index.js";
import { readOne } from "../infrastructure/workers/index.js";

/** Whether this script runs in a worker, not in the page. */
export const IN_WORKER = typeof WorkerGlobalScope !== "undefined" && typeof self !== "undefined" && self instanceof WorkerGlobalScope;

if (IN_WORKER) {
  traceInstall(consoleSink);
  self.onmessage = async (e) => {
    const { id, file } = e.data || {};
    try {
      self.postMessage({ id, result: await readOne(file) });
    } catch (err) {
      self.postMessage({ id, error: String((err && err.message) || err) });
    }
  };
}
