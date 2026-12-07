// SPDX-License-Identifier: Apache-2.0
// The server's HTTP: the page, the probes and the repository's API.
//   GET    /                                   the page (index.html)
//   GET    /healthz                            the process is up: 200 {"ok":true}, the database not asked
//   GET    /readyz                             the repository is reachable and migrated: 200, else 503
//   GET    /api/v1/info                        what keeps the data, and whether writes need a token
//   GET    /api/v1/dictionaries                every dictionary: [{ dictionary, revision }]
//   GET    /api/v1/dictionaries/:key           one: { dictionary, revision, view }
//   PUT    /api/v1/dictionaries/:key           kept whole: { dictionary, revision } → { revision, view, warning }
//   PUT    /api/v1/dictionaries/:key/shape     a new shape: { shape, revision } → as PUT; 409 with the values it would lose
//   DELETE /api/v1/dictionaries/:key
//   GET    /api/v1/registry/:kind              schema, sensitive, ui-sensitive: { kind, name, text, at, skipped }
//   PUT    /api/v1/registry/:kind              { name, text } → as GET
//   DELETE /api/v1/registry/:kind
// With a token set, a write (PUT, DELETE) carries `Authorization: Bearer <token>`, else 401. An error answers
// { error, … } with its status (404, 409, 422; 500 says no more than that). A line of JSON a request is logged: its
// method, path, status and time; never a body, a token or a header.

import { timingSafeEqual } from "node:crypto";

const JSON_TYPE = "application/json; charset=utf-8";

/* the request's body as JSON, at most `limit` bytes */
function readJson(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) { reject(Object.assign(new Error("the request is larger than " + limit + " bytes"), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => {
      if (!chunks.length) { resolve({}); return; }
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); } catch (_e) { reject(Object.assign(new Error("the request's body is not JSON"), { status: 400 })); }
    });
    req.on("error", reject);
  });
}

/**
 * The request handler.
 * @param {{ service: ReturnType<import("../../application/repository/index.js").repositoryService>, ready: () => Promise<boolean>, page: () => Buffer | string | null, token?: string, store?: string, bodyLimit?: number, log?: (o: object) => void }} o
 */
export function httpHandler(o) {
  const log = o.log || (() => {}), limit = o.bodyLimit || 64 * 1024 * 1024;
  const token = o.token ? Buffer.from(o.token) : null;
  const authorized = (req) => {
    if (!token) return true;
    const m = /^Bearer\s+(.+)$/i.exec(req.headers.authorization || "");
    const given = m ? Buffer.from(m[1].trim()) : Buffer.alloc(0);
    return given.length === token.length && timingSafeEqual(given, token);
  };
  const send = (res, status, body, type = JSON_TYPE, extra = {}) => {
    const data = typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body);
    res.writeHead(status, { "content-type": type, "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cache-control": "no-store", ...extra });
    res.end(data);
  };
  const routes = [
    ["GET", /^\/(index\.html)?$/, async (_req, res) => { const html = o.page(); if (!html) send(res, 404, { error: "no page" }); else send(res, 200, html, "text/html; charset=utf-8", { "cache-control": "no-cache" }); }],
    ["GET", /^\/healthz$/, async (_req, res) => send(res, 200, { ok: true })],
    ["GET", /^\/readyz$/, async (_req, res) => { let ok = false; try { ok = await o.ready(); } catch (_e) { ok = false; } send(res, ok ? 200 : 503, { ok }); }],
    ["GET", /^\/api\/v1\/info$/, async (_req, res) => send(res, 200, { store: o.store || "postgresql", token: !!token, version: 1 })],
    ["GET", /^\/api\/v1\/dictionaries$/, async (_req, res) => send(res, 200, await o.service.listDictionaries())],
    ["GET", /^\/api\/v1\/dictionaries\/([^/]+)$/, async (_req, res, [k]) => send(res, 200, await o.service.getDictionary(k))],
    ["PUT", /^\/api\/v1\/dictionaries\/([^/]+)$/, async (req, res, [k]) => { const b = await readJson(req, limit); send(res, 200, await o.service.putDictionary(k, b.dictionary, b.revision)); }],
    ["PUT", /^\/api\/v1\/dictionaries\/([^/]+)\/shape$/, async (req, res, [k]) => { const b = await readJson(req, limit); send(res, 200, await o.service.putShape(k, b.shape, b.revision)); }],
    ["DELETE", /^\/api\/v1\/dictionaries\/([^/]+)$/, async (_req, res, [k]) => { await o.service.deleteDictionary(k); send(res, 204, ""); }],
    ["GET", /^\/api\/v1\/registry\/([^/]+)$/, async (_req, res, [k]) => { const r = await o.service.getRegistry(k); if (r) send(res, 200, r); else send(res, 404, { error: "no " + k + " file kept" }); }],
    ["PUT", /^\/api\/v1\/registry\/([^/]+)$/, async (req, res, [k]) => { const b = await readJson(req, limit); send(res, 200, await o.service.putRegistry(k, b.name, b.text)); }],
    ["DELETE", /^\/api\/v1\/registry\/([^/]+)$/, async (_req, res, [k]) => { await o.service.deleteRegistry(k); send(res, 204, ""); }],
  ];
  return async (req, res) => {
    const started = performance.now();
    const url = new URL(req.url || "/", "http://localhost");
    let status = 500;
    const done = () => log({ t: new Date().toISOString(), method: req.method, path: url.pathname, status, ms: Math.round(performance.now() - started) });
    res.on("finish", () => { status = res.statusCode; done(); });
    try {
      const path = url.pathname;
      const found = routes.filter(([, re]) => re.test(path));
      if (!found.length) { send(res, 404, { error: "not found" }); return; }
      const route = found.find(([m]) => m === req.method || (m === "GET" && req.method === "HEAD"));
      if (!route) { send(res, 405, { error: "method not allowed" }, JSON_TYPE, { allow: found.map(([m]) => m).join(", ") }); return; }
      if ((req.method === "PUT" || req.method === "DELETE") && !authorized(req)) { send(res, 401, { error: "a token is needed to write" }, JSON_TYPE, { "www-authenticate": "Bearer" }); return; }
      const params = route[1].exec(path).slice(1).map(decodeURIComponent);
      await route[2](req, res, params);
    } catch (e) {
      const s = e.status && e.status >= 400 && e.status < 500 ? e.status : 500;
      if (s === 500) log({ t: new Date().toISOString(), level: "error", path: url.pathname, code: e.code, error: e.message });
      if (!res.headersSent) {
        const extra = {};
        for (const k of ["revision", "rejected", "count"]) if (e[k] !== undefined) extra[k] = e[k];
        send(res, s, { error: s === 500 ? "the server could not do it" : e.message, ...extra });
      } else res.end();
    }
  };
}
