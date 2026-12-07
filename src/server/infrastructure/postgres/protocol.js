// SPDX-License-Identifier: Apache-2.0
// PostgreSQL's frontend/backend protocol, version 3 (the PostgreSQL documentation, "Message Formats"), as bytes:
// - the messages the client sends, each made whole (a type byte, a length, its fields);
// - a reader that takes the socket's chunks as they come and gives back each complete message the server sent, with
//   the fields of those the client reads (authentication, row description, data rows, errors, ready for query).
// Only what a small client needs: text-format parameters and results, no COPY, no binary formats.

const ENC = new TextEncoder();

/* a message's bytes: its type byte (none for the startup and SSL request), its length, then the parts */
function frame(type, parts) {
  const bodies = parts.map((p) => (p instanceof Uint8Array ? p : ENC.encode(p)));
  const size = 4 + bodies.reduce((n, b) => n + b.length, 0);
  const out = Buffer.alloc(size + (type ? 1 : 0));
  let at = 0;
  if (type) out[at++] = type.charCodeAt(0);
  out.writeInt32BE(size, at);
  at += 4;
  for (const b of bodies) { out.set(b, at); at += b.length; }
  return out;
}
const int16 = (n) => { const b = Buffer.alloc(2); b.writeInt16BE(n); return b; };
const int32 = (n) => { const b = Buffer.alloc(4); b.writeInt32BE(n); return b; };
const cstr = (s) => Buffer.concat([Buffer.from(String(s), "utf8"), Buffer.from([0])]);

/** The startup message: protocol 3.0, the user, the database and the run-time parameters. */
export function startupMessage(params) {
  const parts = [int32(196608)];
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") parts.push(cstr(k), cstr(v));
  parts.push(Buffer.from([0]));
  return frame("", parts);
}
/** The request to talk TLS first, before the startup message. */
export const sslRequest = () => frame("", [int32(80877103)]);
/** A password, as cleartext or md5 answers it. */
export const passwordMessage = (text) => frame("p", [cstr(text)]);
/** SASL's first message: the mechanism and the client-first message. */
export const saslInitial = (mechanism, data) => { const d = Buffer.from(data, "utf8"); return frame("p", [cstr(mechanism), int32(d.length), d]); };
/** SASL's next message. */
export const saslResponse = (data) => frame("p", [Buffer.from(data, "utf8")]);
/** A simple query: one or more statements, run as they are. */
export const queryMessage = (sql) => frame("Q", [cstr(sql)]);
/** Parse: the unnamed statement, its parameters' types left to the server. */
export const parseMessage = (sql) => frame("P", [cstr(""), cstr(sql), int16(0)]);
/**
 * Bind: the unnamed portal to the unnamed statement, every parameter as text (null as -1), every result as text.
 * @param {(string | null)[]} values
 */
export function bindMessage(values) {
  const parts = [cstr(""), cstr(""), int16(0), int16(values.length)];
  for (const v of values) {
    if (v === null) { parts.push(int32(-1)); continue; }
    const b = Buffer.from(v, "utf8");
    parts.push(int32(b.length), b);
  }
  parts.push(int16(0));
  return frame("B", parts);
}
/** Describe the unnamed portal: its row description, or NoData. */
export const describePortal = () => frame("D", [Buffer.from("P", "latin1"), cstr("")]);
/** Execute the unnamed portal, every row. */
export const executeMessage = () => frame("E", [cstr(""), int32(0)]);
export const syncMessage = () => frame("S", []);
export const terminateMessage = () => frame("X", []);

/* the fields an ErrorResponse or NoticeResponse carries, by their code letter */
const ERROR_FIELDS = { S: "severity", V: "severityNonLocalized", C: "code", M: "message", D: "detail", H: "hint", P: "position", W: "where", s: "schema", t: "table", c: "column", d: "dataType", n: "constraint" };

/** A message's fields, for those the client reads; the rest keep their body. */
export function decodeMessage(type, body) {
  let at = 0;
  const i16 = () => { const v = body.readInt16BE(at); at += 2; return v; };
  const i32 = () => { const v = body.readInt32BE(at); at += 4; return v; };
  const str = () => { const end = body.indexOf(0, at); const s = body.toString("utf8", at, end); at = end + 1; return s; };
  switch (type) {
    case "R": {
      const code = i32();
      if (code === 0) return { type, auth: "ok" };
      if (code === 3) return { type, auth: "cleartext" };
      if (code === 5) return { type, auth: "md5", salt: body.subarray(4, 8) };
      if (code === 10) { const mechanisms = []; while (at < body.length - 1) { const m = str(); if (m) mechanisms.push(m); } return { type, auth: "sasl", mechanisms }; }
      if (code === 11) return { type, auth: "sasl-continue", data: body.toString("utf8", 4) };
      if (code === 12) return { type, auth: "sasl-final", data: body.toString("utf8", 4) };
      return { type, auth: "unsupported", code };
    }
    case "T": {
      const n = i16(), fields = [];
      for (let i = 0; i < n; i++) { const name = str(); i32(); i16(); const oid = i32(); i16(); i32(); i16(); fields.push({ name, oid }); }
      return { type, fields };
    }
    case "D": {
      const n = i16(), values = [];
      for (let i = 0; i < n; i++) { const len = i32(); if (len < 0) values.push(null); else { values.push(body.toString("utf8", at, at + len)); at += len; } }
      return { type, values };
    }
    case "C": return { type, command: str() };
    case "Z": return { type, status: String.fromCharCode(body[0]) };
    case "E":
    case "N": {
      const fields = {};
      while (at < body.length && body[at] !== 0) { const code = String.fromCharCode(body[at++]); fields[ERROR_FIELDS[code] || code] = str(); }
      return { type, fields };
    }
    case "S": return { type, name: str(), value: str() };
    case "K": return { type, pid: i32(), key: i32() };
    default: return { type, body };
  }
}

/**
 * A reader of the server's messages: `push` the socket's chunks; `next` gives the next complete message, or null when
 * none is complete yet. A message split across chunks is held until its last byte comes.
 */
export function messageReader() {
  let buf = Buffer.alloc(0);
  return {
    push(chunk) { buf = buf.length ? Buffer.concat([buf, chunk]) : chunk; },
    next() {
      if (buf.length < 5) return null;
      const len = buf.readInt32BE(1);
      if (buf.length < len + 1) return null;
      const type = String.fromCharCode(buf[0]), body = buf.subarray(5, len + 1);
      buf = buf.subarray(len + 1);
      return decodeMessage(type, body);
    },
  };
}
