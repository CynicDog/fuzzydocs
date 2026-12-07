// SPDX-License-Identifier: Apache-2.0
// The server started from its environment (docs/12-deploying.md):
// - FUZZYDOCS_HOST (127.0.0.1) and FUZZYDOCS_PORT (8080) where it listens; FUZZYDOCS_PAGE the page it serves (the
//   repository's index.html by default);
// - DATABASE_URL, or the PG* variables, where the repository is; FUZZYDOCS_DB_SCHEMA its schema (fuzzydocs);
//   FUZZYDOCS_DB_POOL how many connections (5);
// - FUZZYDOCS_TOKEN, when set, the token a write carries.
// It listens at once; /readyz answers 503 until the database is reached and migrated, tried again every few seconds
// (a database that starts after it, as in compose or a cluster, is waited for). SIGTERM and SIGINT stop it: no new
// connections, the requests under way finished, the pool closed, then exit, at most 10 seconds after.

import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { repositoryService } from "../application/repository/index.js";
import { createPool, databaseConfig, safeConfig } from "../infrastructure/postgres/index.js";
import { postgresRepository } from "../infrastructure/repository/index.js";
import { httpHandler } from "../interface/http/index.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

/** A line of JSON on stdout. */
const logLine = (o) => process.stdout.write(JSON.stringify(o) + "\n");

/**
 * The server, started.
 * @param {Record<string, string | undefined>} env
 * @param {{ log?: (o: object) => void, signals?: boolean }} [o]
 */
export async function startServer(env = process.env, o = {}) {
  const log = o.log || logLine;
  const host = env.FUZZYDOCS_HOST || "127.0.0.1", port = Number(env.FUZZYDOCS_PORT ?? 8080);
  const pagePath = env.FUZZYDOCS_PAGE || resolve(ROOT, "index.html");
  let page = null;
  try { page = readFileSync(pagePath); } catch (_e) { log({ level: "warn", msg: "no page to serve", page: pagePath }); }
  const cfg = databaseConfig(env);
  if (!cfg) throw new Error("no database: set DATABASE_URL (postgres://user:password@host:5432/database) or PGHOST and PGDATABASE");
  const pool = createPool(cfg, { size: Number(env.FUZZYDOCS_DB_POOL) || 5 });
  const repo = postgresRepository(pool, { schema: env.FUZZYDOCS_DB_SCHEMA || "fuzzydocs", log });
  let migrated = false, stopping = false;
  const ready = async () => migrated && !stopping && (await repo.ready());
  const server = createServer(httpHandler({ service: repositoryService(repo), ready, page: () => page, token: env.FUZZYDOCS_TOKEN || "", log }));
  server.keepAliveTimeout = 5000;
  await new Promise((r, j) => { server.once("error", j); server.listen(port, host, r); });
  const at = server.address();
  log({ level: "info", msg: "listening", url: `http://${at.address}:${at.port}`, database: safeConfig(cfg), schema: repo.schema, token: env.FUZZYDOCS_TOKEN ? "required for writes" : "none" });

  /* the migrations, tried until the database answers */
  let retry = null;
  const tryMigrate = async () => {
    try {
      const ran = await repo.migrate();
      migrated = true;
      log({ level: "info", msg: "repository ready", migrations: ran });
    } catch (e) {
      log({ level: "warn", msg: "repository not reachable yet", code: e.code, error: e.message });
      if (!stopping) retry = setTimeout(tryMigrate, 3000);
    }
  };
  const migrating = tryMigrate();

  const stop = async () => {
    if (stopping) return;
    stopping = true;
    clearTimeout(retry);
    const force = setTimeout(() => process.exit(1), 10000);
    force.unref();
    /* kept-alive connections closed as soon as their request is answered, so that close does not wait them out */
    const idle = setInterval(() => server.closeIdleConnections(), 50);
    await new Promise((r) => { server.close(r); server.closeIdleConnections(); });
    clearInterval(idle);
    await pool.end();
    clearTimeout(force);
    log({ level: "info", msg: "stopped" });
  };
  if (o.signals !== false) for (const s of ["SIGTERM", "SIGINT"]) process.once(s, () => stop().then(() => process.exit(0)));
  return { server, url: `http://${at.address}:${at.port}`, migrating, stop, repo };
}
