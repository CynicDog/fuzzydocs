// SPDX-License-Identifier: Apache-2.0
// The dictionaries and the registry files kept by fuzzydocs's server (src/server, docs/11-repository.md) in its
// PostgreSQL repository, when the page is served by it: the same calls as the browser's stores (list, put, remove;
// get, put, remove), over its API. Which one keeps them is decided once, when the page starts: served over http(s)
// and the server's /readyz answering, the server's; else (a file opened from disk, a page served by anything else,
// the server not ready) this browser's, exactly as before. The documents themselves are never sent: they are read in
// the browser, whichever keeps the dictionaries; and nothing goes to any address but the page's own origin.
// A dictionary is written at the revision it was read at; when someone else wrote it since (409), the server's copy
// is read again and `onConflict` is told, so that the page shows the dictionary as it now is. When the server wants a
// token for writes (401), `askToken` is asked once; the token is kept for the tab's session (sessionStorage).

const TOKEN_KEY = "fuzzydocs.token";

/* a fetch of the API with the token, if any; the answer's JSON, or an Error with its status */
function repoApi(base, getToken) {
  return async (method, path, body) => {
    const headers = { accept: "application/json" };
    if (body !== undefined) headers["content-type"] = "application/json";
    const token = getToken();
    if (token) headers.authorization = "Bearer " + token;
    /* only the server that served the page: its own origin, never another address */
    const url = new URL(path, base);
    if (url.origin !== new URL(base).origin) throw new Error("the repository is the page's own server only");
    const res = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store", credentials: "same-origin" });
    if (res.status === 204) return null;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || `the server answered ${res.status}`), { status: res.status, data });
    return data;
  };
}

/**
 * Whether the page is served by fuzzydocs's server and its repository is ready.
 * @param {Location} [where]
 */
export async function serverReady(where = globalThis.location) {
  if (!where || !/^https?:$/.test(where.protocol) || typeof fetch === "undefined") return false;
  try {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 2500);
    const res = await fetch(new URL("readyz", where.href), { cache: "no-store", signal: ctl.signal });
    clearTimeout(timer);
    if (!res.ok) return false;
    const info = await fetch(new URL("api/v1/info", where.href), { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    return !!(info && info.store);
  } catch (_e) {
    return false;
  }
}

/**
 * The stores, the server's or the browser's as `serverReady` decides.
 * @param {{ dictionaries: any, registry: any }} browser the browser's own stores, used when there is no server
 * @param {{ base?: string, ready?: Promise<boolean>, askToken?: () => string | null, onConflict?: (d: any) => void, session?: Storage | null }} [o]
 */
export function repositoryStores(browser, o = {}) {
  const base = o.base || (globalThis.location ? globalThis.location.href : "http://localhost/");
  const session = o.session !== undefined ? o.session : globalThis.sessionStorage || null;
  const decided = o.ready || serverReady();
  let token = (session && session.getItem(TOKEN_KEY)) || "", onServer = false;
  decided.then((on) => { onServer = on; });
  const call = repoApi(base, () => token);
  /* a write, asking once for the token when the server wants one */
  const write = async (method, path, body) => {
    try {
      return await call(method, path, body);
    } catch (e) {
      if (e.status !== 401 || !o.askToken) throw e;
      const given = o.askToken();
      if (!given) throw e;
      token = given;
      if (session) session.setItem(TOKEN_KEY, token);
      return call(method, path, body);
    }
  };
  const revisions = new Map();
  const enc = encodeURIComponent;

  const dictionaries = {
    async list() {
      if (!(await decided)) return browser.dictionaries.list();
      const all = await call("GET", "api/v1/dictionaries");
      for (const x of all) revisions.set(x.dictionary.id, x.revision);
      return all.map((x) => x.dictionary);
    },
    async put(d) {
      if (!(await decided)) return browser.dictionaries.put(d);
      try {
        const r = await write("PUT", "api/v1/dictionaries/" + enc(d.id), { dictionary: d, revision: revisions.has(d.id) ? revisions.get(d.id) : null });
        revisions.set(d.id, r.revision);
      } catch (e) {
        if (e.status !== 409) throw e;
        /* written by someone else since: the server's copy read again, the page told */
        const now = await call("GET", "api/v1/dictionaries/" + enc(d.id)).catch(() => null);
        if (now) revisions.set(d.id, now.revision);
        else revisions.delete(d.id);
        if (o.onConflict) o.onConflict(now ? now.dictionary : d);
        throw Object.assign(new Error(e.message), { status: 409, conflict: true });
      }
    },
    async remove(id) {
      if (!(await decided)) return browser.dictionaries.remove(id);
      await write("DELETE", "api/v1/dictionaries/" + enc(id)).catch((e) => { if (e.status !== 404) throw e; });
      revisions.delete(id);
    },
    /** Where the dictionaries are kept: "server", or the browser's "indexeddb", "local" or "memory". */
    where: () => (onServer ? "server" : browser.dictionaries.where()),
  };

  const registry = {
    async get(kind) {
      if (!(await decided)) return browser.registry.get(kind);
      return call("GET", "api/v1/registry/" + enc(kind)).catch((e) => { if (e.status === 404) return null; throw e; });
    },
    async put(kind, name, text) {
      if (!(await decided)) return browser.registry.put(kind, name, text);
      await write("PUT", "api/v1/registry/" + enc(kind), { name, text });
    },
    async remove(kind) {
      if (!(await decided)) return browser.registry.remove(kind);
      await write("DELETE", "api/v1/registry/" + enc(kind));
    },
  };

  return { dictionaries, registry, onServer: decided };
}
