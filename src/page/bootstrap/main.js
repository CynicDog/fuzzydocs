// SPDX-License-Identifier: Apache-2.0
// The page's entry: installs the trace and starts the views.

import { traceFor, traceInstall } from "../application/ports/index.js";
import { consoleSink } from "../infrastructure/trace/index.js";

traceInstall(consoleSink);
const pageTrace = traceFor("page");
pageTrace.on && pageTrace.info("started");
