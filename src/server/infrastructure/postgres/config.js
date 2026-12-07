// SPDX-License-Identifier: Apache-2.0
// Where the database is, as libpq is told: DATABASE_URL (postgres://user:password@host:port/database?sslmode=…), or
// else the PG* variables (PGHOST, PGPORT, PGUSER, PGPASSWORD, PGDATABASE, PGSSLMODE, PGSSLROOTCERT). The URL wins over
// the variables for what it says; the variables fill the rest. sslmode is libpq's: disable, allow, prefer (the
// default), require (TLS, the certificate not checked), verify-ca, verify-full.

import { readFileSync } from "node:fs";

const SSL_MODES = new Set(["disable", "allow", "prefer", "require", "verify-ca", "verify-full"]);

/**
 * The connection's settings from the environment; null when nothing says where the database is.
 * @param {Record<string, string | undefined>} env
 */
export function databaseConfig(env) {
  if (!env.DATABASE_URL && !env.PGHOST && !env.PGDATABASE) return null;
  let url = null;
  if (env.DATABASE_URL) {
    url = new URL(env.DATABASE_URL);
    if (!/^postgres(ql)?:$/.test(url.protocol)) throw new Error("DATABASE_URL is not a postgres:// address");
  }
  const q = url ? url.searchParams : new URLSearchParams();
  const ssl = q.get("sslmode") || env.PGSSLMODE || "prefer";
  if (!SSL_MODES.has(ssl)) throw new Error("sslmode " + ssl + " is not one of " + [...SSL_MODES].join(", "));
  const rootCert = q.get("sslrootcert") || env.PGSSLROOTCERT;
  const user = (url && decodeURIComponent(url.username)) || env.PGUSER || "postgres";
  return {
    host: (url && url.hostname.replace(/^\[|\]$/g, "")) || env.PGHOST || "localhost",
    port: Number((url && url.port) || env.PGPORT || 5432),
    user,
    password: (url && url.password ? decodeURIComponent(url.password) : "") || env.PGPASSWORD || "",
    database: (url && decodeURIComponent(url.pathname.replace(/^\//, ""))) || env.PGDATABASE || user,
    ssl,
    ca: rootCert ? readFileSync(rootCert, "utf8") : undefined,
  };
}

/** The settings as they can be shown: the password left out. */
export const safeConfig = (c) => (c ? `${c.user}@${c.host}:${c.port}/${c.database} (sslmode ${c.ssl})` : "none");
