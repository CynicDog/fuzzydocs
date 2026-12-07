// SPDX-License-Identifier: Apache-2.0
// fuzzydocs's server: the page and the repository's API, its settings from the environment (bootstrap/start.js).
//   node src/server/main.mjs          (npm start)

import { startServer } from "./bootstrap/start.js";

startServer().catch((e) => {
  process.stdout.write(JSON.stringify({ level: "error", msg: "could not start", error: e.message }) + "\n");
  process.exit(1);
});
