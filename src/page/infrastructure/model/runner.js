// SPDX-License-Identifier: Apache-2.0
// The embedding model run in a worker of its own, started from the page's worker script (bootstrap/worker.js), so the
// page never waits on it: the weights are handed over once (transferred, not copied), then texts go in and unit
// vectors come back. A model is a file the person keeps on the PC; nothing is fetched.

/**
 * @param {string} script the worker script's text
 * @returns {{ load: (files: { weights: ArrayBuffer, tokenizer: string, config?: string }) => Promise<{ dims: number, fast: boolean, compact: boolean }>, embed: (texts: string[], role: "query" | "passage") => Promise<Float32Array[]>, compact: () => Promise<Uint8Array>, stop: () => void }}
 */
export function modelRunner(script) {
  const worker = new Worker(URL.createObjectURL(new Blob([script], { type: "text/javascript" })));
  let seq = 0;
  const waiting = new Map();
  worker.onmessage = (e) => {
    const w = waiting.get(e.data.id);
    if (!w) return;
    waiting.delete(e.data.id);
    if (e.data.error) w.reject(new Error(e.data.error));
    else w.resolve(e.data.result);
  };
  worker.onerror = (e) => { for (const w of waiting.values()) w.reject(new Error(e.message || "model worker")); waiting.clear(); };
  const call = (msg, transfer = []) => new Promise((resolve, reject) => { const id = ++seq; waiting.set(id, { resolve, reject }); worker.postMessage({ id, ...msg }, transfer); });
  return {
    load: (files) => call({ op: "model-load", files }, [files.weights]),
    embed: (texts, role) => call({ op: "embed", texts, role }),
    compact: () => call({ op: "model-compact" }),
    stop: () => worker.terminate(),
  };
}
