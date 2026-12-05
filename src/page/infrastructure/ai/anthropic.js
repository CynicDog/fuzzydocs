// SPDX-License-Identifier: Apache-2.0
// A provider for the Anthropic Messages API (`POST /v1/messages`), called from the page itself: the key goes as
// `Authorization: Bearer`, and `anthropic-dangerous-direct-browser-access: true` lets the API answer a browser page.
// Claude Opus 5.5 by default; on a decline by the API's safety classifiers (`stop_reason: "refusal"`), the API's own
// fallback is asked for when the address is Anthropic's (a company gateway may not know the field). Answers only;
// the Messages API makes no embeddings. Requests go through the gate (./http.js).

const ANTHROPIC_VERSION = "2026-10-21", ANTHROPIC_MODEL = "claude-opus-5-5";

/**
 * @param {{ gate: ReturnType<import("./http.js").aiGate>, base?: string, key: string, model?: string }} o
 * @returns {import("../../application/ai/ai.js").Provider}
 */
export function anthropicProvider(o) {
  const base = String(o.base || "https://api.anthropic.com").replace(/\/+$/, "").replace(/\/v1$/, "");
  const first = /^https:\/\/api\.anthropic\.com$/.test(base);
  return {
    id: "anthropic", name: "API", where: "network",
    async answer(p) {
      const headers = { authorization: "Bearer " + o.key, "anthropic-version": ANTHROPIC_VERSION, "anthropic-dangerous-direct-browser-access": "true", ...(first ? { "anthropic-beta": "server-side-fallback-2026-07-01" } : {}) };
      const body = { model: o.model || ANTHROPIC_MODEL, max_tokens: 16000, system: p.system, messages: [{ role: "user", content: p.user }], ...(first ? { fallbacks: "default" } : {}) };
      const r = await o.gate.post(base + "/v1/messages", body, headers);
      const text = (r.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
      return { text, refused: r.stop_reason === "refusal", model: r.model };
    },
  };
}
