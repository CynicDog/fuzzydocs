// SPDX-License-Identifier: Apache-2.0
// The one gate the page's network requests go through, and the only module that calls `fetch` (an architecture test
// holds it to that). It is closed until a provider is turned on, and then lets through only requests to the one
// address set for it. Each request is counted, for the page to show; none is retried.

const AI_TIMEOUT_MS = 120000;

/**
 * @param {{ fetch?: typeof fetch }} [o]
 * @returns {{ open: (base: string) => void, close: () => void, base: () => string, sent: () => number, post: (url: string, body: any, headers?: Record<string, string>) => Promise<any> }}
 */
export function aiGate(o = {}) {
  let base = "", sent = 0;
  const call = o.fetch || ((...a) => globalThis.fetch(...a));
  return {
    open(b) { base = String(b || "").replace(/\/+$/, ""); },
    close() { base = ""; },
    base: () => base,
    sent: () => sent,
    async post(url, body, headers = {}) {
      if (!base) throw new Error("AI is off: no request is sent");
      if (url !== base && !url.startsWith(base + "/")) throw new Error(`refused: ${url} is not the address set (${base})`);
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), AI_TIMEOUT_MS);
      sent++;
      try {
        const res = await call(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal: ctl.signal });
        const text = await res.text();
        let json = null;
        try { json = JSON.parse(text); } catch (_e) { /* not JSON */ }
        if (!res.ok) throw new Error(`${res.status} ${(json && json.error && (json.error.message || json.error.type)) || text.slice(0, 200)}`);
        return json;
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
