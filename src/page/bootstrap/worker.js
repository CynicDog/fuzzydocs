// SPDX-License-Identifier: Apache-2.0
// A worker's entry. The page runs this script too, as its first script, and there it does nothing: only inside a
// worker does it listen for files to read.

import { traceInstall } from "../application/ports/index.js";
import { loadModel } from "../infrastructure/model/index.js";
import { consoleSink } from "../infrastructure/trace/index.js";
import { readOne } from "../infrastructure/workers/index.js";

/** Whether this script runs in a worker, not in the page. */
export const IN_WORKER = typeof WorkerGlobalScope !== "undefined" && typeof self !== "undefined" && self instanceof WorkerGlobalScope;

if (IN_WORKER) {
  traceInstall(consoleSink);
  /* the model, in the one worker the page starts for it (infrastructure/model/runner.js) */
  let model = null;
  self.onmessage = async (e) => {
    const { id, file, op } = e.data || {};
    try {
      if (op === "model-load") {
        const f = e.data.files;
        model = loadModel({ weights: f.weights, tokenizer: JSON.parse(f.tokenizer), config: f.config ? JSON.parse(f.config) : undefined });
        self.postMessage({ id, result: { dims: model.dims, fast: model.fast, compact: model.compact } });
        return;
      }
      if (op === "embed") {
        const vs = e.data.texts.map((t) => model.embed(t, e.data.role));
        self.postMessage({ id, result: vs }, vs.map((v) => v.buffer));
        return;
      }
      if (op === "model-compact") { const b = model.compactFile(); self.postMessage({ id, result: b }, [b.buffer || b]); return; }
      self.postMessage({ id, result: await readOne(file) });
    } catch (err) {
      self.postMessage({ id, error: String((err && err.message) || err) });
    }
  };
}
