// SPDX-License-Identifier: Apache-2.0
// A provider speaking the OpenAI-compatible HTTP interface (`/v1/embeddings`, `/v1/chat/completions`), which
// Ollama, LM Studio, Microsoft Foundry Local, llama.cpp, Azure OpenAI's compatible endpoint and most company gateways
// serve. Requests go through the gate (./http.js). e5-style models take "query: " and "passage: " before each text.

/**
 * @param {{ gate: ReturnType<import("./http.js").aiGate>, base: string, key?: string, model?: string, embedModel?: string, where?: "pc" | "network", prefixes?: boolean }} o
 * @returns {import("../../application/ai/ai.js").Provider}
 */
export function openaiProvider(o) {
  const base = String(o.base || "").replace(/\/+$/, "").replace(/\/v1$/, "");
  const headers = o.key ? { authorization: "Bearer " + o.key } : {};
  const unit = (v) => { let s = 0; for (const x of v) s += x * x; const n = Math.sqrt(s) || 1; return Float32Array.from(v, (x) => x / n); };
  return {
    id: "openai", name: o.where === "pc" ? "this PC's server" : "API", where: o.where || "network",
    ...(o.embedModel ? {
      async embed(texts, role) {
        const input = o.prefixes ? texts.map((t) => (role === "query" ? "query: " : "passage: ") + t) : texts;
        const r = await o.gate.post(base + "/v1/embeddings", { model: o.embedModel, input }, headers);
        return [...r.data].sort((a, b) => a.index - b.index).map((d) => unit(d.embedding));
      },
    } : {}),
    ...(o.model ? {
      async answer(p) {
        const r = await o.gate.post(base + "/v1/chat/completions", { model: o.model, messages: [{ role: "system", content: p.system }, { role: "user", content: p.user }] }, headers);
        const c = r.choices && r.choices[0];
        return { text: (c && c.message && c.message.content) || "", refused: !!(c && c.finish_reason === "content_filter"), model: r.model || o.model };
      },
    } : {}),
  };
}
