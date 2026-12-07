// SPDX-License-Identifier: Apache-2.0
// One connection to PostgreSQL: TLS first when the configuration asks for it (or offers it, "prefer"), the startup,
// the authentication (SCRAM-SHA-256, md5, or cleartext over TLS only), then queries one at a time:
// - `query(sql, params)`: the extended protocol (Parse, Bind, Describe, Execute, Sync), the parameters as text;
// - `simple(sql)`: the simple protocol, several statements at once (the migrations).
// An error from the server is an Error with its SQLSTATE `code`, and the connection stays usable; a lost socket fails
// what was waiting and marks the connection broken. Notices and parameter changes are taken and dropped.

import { connect as tcp } from "node:net";
import { connect as tls } from "node:tls";
import { bindMessage, describePortal, executeMessage, messageReader, parseMessage, passwordMessage, queryMessage, saslInitial, saslResponse, sslRequest, startupMessage, syncMessage, terminateMessage } from "./protocol.js";
import { md5Password, scramFinish, scramStart, scramVerify } from "./scram.js";
import { paramText, parseValue } from "./types.js";

/** An Error made of the server's ErrorResponse: its message, its SQLSTATE as `code`, its detail and position. */
export function serverError(fields) {
  const e = new Error(fields.message || "PostgreSQL error");
  Object.assign(e, { code: fields.code, detail: fields.detail, hint: fields.hint, position: fields.position, severity: fields.severity, constraint: fields.constraint, table: fields.table });
  return e;
}

/* a socket's bytes as messages, each waited for in turn */
function wire(socket) {
  const reader = messageReader(), waiting = [];
  let failed = null;
  const pump = () => {
    while (waiting.length) {
      const m = reader.next();
      if (!m) return;
      waiting.shift().resolve(m);
    }
  };
  socket.on("data", (chunk) => { reader.push(chunk); pump(); });
  const fail = (e) => { failed = failed || e; while (waiting.length) waiting.shift().reject(failed); };
  socket.on("error", fail);
  socket.on("close", () => fail(new Error("PostgreSQL connection closed")));
  return {
    next() {
      const m = reader.next();
      if (m) return Promise.resolve(m);
      if (failed) return Promise.reject(failed);
      return new Promise((resolve, reject) => waiting.push({ resolve, reject }));
    },
    get failed() { return failed; },
  };
}

/* the socket, with TLS when asked for: an SSLRequest first, the server's one byte saying whether it will */
async function open(cfg) {
  const plain = await new Promise((resolve, reject) => {
    const s = tcp({ host: cfg.host, port: cfg.port });
    s.once("connect", () => resolve(s));
    s.once("error", reject);
    s.setTimeout(cfg.connectTimeout || 10000, () => s.destroy(new Error(`PostgreSQL at ${cfg.host}:${cfg.port}: no answer in time`)));
  });
  plain.setTimeout(0);
  if (cfg.ssl === "disable") return { socket: plain, secure: false };
  plain.write(sslRequest());
  const answer = await new Promise((resolve, reject) => { plain.once("data", (b) => resolve(String.fromCharCode(b[0]))); plain.once("error", reject); });
  if (answer !== "S") {
    if (cfg.ssl === "prefer" || cfg.ssl === "allow") return { socket: plain, secure: false };
    plain.destroy();
    throw new Error(`PostgreSQL at ${cfg.host}:${cfg.port} does not take TLS, and sslmode is ${cfg.ssl}`);
  }
  const verify = cfg.ssl === "verify-ca" || cfg.ssl === "verify-full";
  const socket = await new Promise((resolve, reject) => {
    const s = tls({ socket: plain, servername: cfg.ssl === "verify-full" ? cfg.host : undefined, rejectUnauthorized: verify, ca: cfg.ca, checkServerIdentity: cfg.ssl === "verify-full" ? undefined : () => undefined });
    s.once("secureConnect", () => resolve(s));
    s.once("error", reject);
  });
  return { socket, secure: true };
}

/**
 * A connection, opened and authenticated.
 * @param {{ host: string, port: number, user: string, password?: string, database: string, ssl: string, ca?: string, application?: string, connectTimeout?: number }} cfg
 */
export async function connect(cfg) {
  const { socket, secure } = await open(cfg);
  const w = wire(socket);
  const send = (b) => socket.write(b);
  send(startupMessage({ user: cfg.user, database: cfg.database, application_name: cfg.application || "fuzzydocs", client_encoding: "UTF8", DateStyle: "ISO", TimeZone: "UTC" }));
  let scram = null, signature = "";
  for (;;) {
    const m = await w.next();
    if (m.type === "E") { socket.destroy(); throw serverError(m.fields); }
    if (m.type === "R") {
      if (m.auth === "ok") continue;
      if (m.auth === "cleartext") {
        if (!secure) { socket.destroy(); throw new Error("PostgreSQL asked for the password in cleartext over a connection without TLS; refused"); }
        send(passwordMessage(cfg.password || ""));
      } else if (m.auth === "md5") send(passwordMessage(md5Password(cfg.user, cfg.password || "", m.salt)));
      else if (m.auth === "sasl") {
        if (!m.mechanisms.includes("SCRAM-SHA-256")) { socket.destroy(); throw new Error("PostgreSQL offers no SASL mechanism this client knows: " + m.mechanisms.join(", ")); }
        scram = scramStart();
        send(saslInitial("SCRAM-SHA-256", scram.message));
      } else if (m.auth === "sasl-continue") {
        const fin = scramFinish(scram, m.data, cfg.password || "");
        signature = fin.serverSignature;
        send(saslResponse(fin.message));
      } else if (m.auth === "sasl-final") {
        if (!scramVerify(m.data, signature)) { socket.destroy(); throw new Error("SCRAM: the server's signature is wrong"); }
      } else { socket.destroy(); throw new Error("PostgreSQL asks for an authentication this client does not do (code " + m.code + ")"); }
      continue;
    }
    if (m.type === "Z") break;
  }

  /* one operation at a time: each waits for the one before it */
  let chain = Promise.resolve();
  const serial = (fn) => { const run = chain.then(fn, fn); chain = run.catch(() => {}); return run; };

  /* the messages up to ReadyForQuery: results gathered, the first error kept to throw at the end */
  const collect = async (many) => {
    const results = [];
    let cur = { fields: [], rows: [], command: "" }, error = null;
    for (;;) {
      const m = await w.next();
      if (m.type === "T") cur.fields = m.fields;
      else if (m.type === "D") { const row = {}; m.values.forEach((v, i) => { const f = cur.fields[i]; row[f.name] = parseValue(v, f.oid); }); cur.rows.push(row); }
      else if (m.type === "C") { cur.command = m.command; results.push(cur); cur = { fields: [], rows: [], command: "" }; }
      else if (m.type === "I") { results.push(cur); cur = { fields: [], rows: [], command: "" }; }
      else if (m.type === "E") error = error || serverError(m.fields);
      else if (m.type === "Z") break;
    }
    if (error) throw error;
    const tidy = (r) => ({ rows: r.rows, fields: r.fields.map((f) => f.name), command: r.command, rowCount: Number((r.command.match(/(\d+)$/) || [0, r.rows.length])[1]) });
    return many ? results.map(tidy) : tidy(results[results.length - 1] || cur);
  };

  return {
    /**
     * A statement with its parameters ($1, $2, …), as text.
     * @param {string} sql
     * @param {any[]} [params]
     */
    query: (sql, params = []) => serial(async () => {
      if (w.failed) throw w.failed;
      send(Buffer.concat([parseMessage(sql), bindMessage(params.map(paramText)), describePortal(), executeMessage(), syncMessage()]));
      return collect(false);
    }),
    /** Statements run as one text (no parameters): each statement's result. */
    simple: (sql) => serial(async () => {
      if (w.failed) throw w.failed;
      send(queryMessage(sql));
      return collect(true);
    }),
    get broken() { return !!w.failed; },
    close: () => new Promise((resolve) => {
      if (w.failed) { resolve(); return; }
      socket.once("close", resolve);
      socket.end(terminateMessage());
      setTimeout(() => { socket.destroy(); resolve(); }, 1000).unref();
    }),
  };
}
