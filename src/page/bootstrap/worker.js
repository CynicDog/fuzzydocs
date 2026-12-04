// SPDX-License-Identifier: Apache-2.0
// A worker's entry. The page runs this script too, as its first script, and then it does nothing: only inside a
// worker does it listen for work.

import { traceInstall } from "../application/ports/index.js";
import { consoleSink } from "../infrastructure/trace/index.js";

/** Whether this script runs in a worker, not in the page. */
export const IN_WORKER = typeof WorkerGlobalScope !== "undefined" && typeof self !== "undefined" && self instanceof WorkerGlobalScope;

if (IN_WORKER) traceInstall(consoleSink);
