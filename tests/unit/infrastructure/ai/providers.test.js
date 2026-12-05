// SPDX-License-Identifier: Apache-2.0
// The AI providers against a mock server on localhost (#61): the gate closed until opened, and refusing any address
// but the one set; the OpenAI-compatible adapter's embeddings and answers; the Anthropic adapter's headers, body and
// reply.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import { aiGate, anthropicProvider, openaiProvider } from "../../../../src/page/infrastructure/ai/index.js";

let server, base;
const seen = [];
before(async () => {
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => { raw += c; });
    req.on("end", () => {
      const body = JSON.parse(raw || "{}");
      seen.push({ url: req.url, headers: req.headers, body });
      res.setHeader("content-type", "application/json");
      if (req.url === "/v1/embeddings") res.end(JSON.stringify({ data: body.input.map((t, index) => ({ index, embedding: [t.length, 1, 0] })).reverse() }));
      else if (req.url === "/v1/chat/completions") res.end(JSON.stringify({ model: body.model, choices: [{ finish_reason: "stop", message: { role: "assistant", content: "Revenue grew [1]." } }] }));
      else if (req.url === "/v1/messages") res.end(JSON.stringify({ model: body.model, stop_reason: "end_turn", content: [{ type: "thinking", thinking: "" }, { type: "text", text: "예산은 늘었다 [2]." }] }));
      else { res.statusCode = 404; res.end(JSON.stringify({ error: { type: "not_found", message: "no " + req.url } })); }
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

test("the gate: closed until opened; only the address set; errors said by status", async () => {
  const gate = aiGate();
  await assert.rejects(gate.post(base + "/v1/embeddings", {}), /AI is off/);
  gate.open(base);
  await assert.rejects(gate.post("http://example.com/v1/embeddings", {}), /refused/);
  await assert.rejects(gate.post(base + "x/v1", {}), /refused/);
  await assert.rejects(gate.post(base + "/v1/nothing", {}), /404 no \/v1\/nothing/);
  assert.equal(gate.sent(), 1);
  gate.close();
  await assert.rejects(gate.post(base + "/v1/embeddings", {}), /AI is off/);
});

test("OpenAI-compatible: embeddings in order, unit length, e5's prefixes; an answer from the chat", async () => {
  const gate = aiGate();
  gate.open(base);
  const p = openaiProvider({ gate, base: base + "/v1", model: "llama3", embedModel: "e5", where: "pc", prefixes: true });
  assert.equal(p.where, "pc");
  const v = await p.embed(["ab", "abcd"], "passage");
  assert.deepEqual(seen.at(-1).body, { model: "e5", input: ["passage: ab", "passage: abcd"] });
  assert.equal(v.length, 2);
  assert.ok(Math.abs(Math.hypot(...v[0]) - 1) < 1e-6);
  assert.ok(v[1][0] > v[0][0], "in the order sent, though the server answered in reverse");
  const a = await p.answer({ system: "S", user: "U" });
  assert.deepEqual(a, { text: "Revenue grew [1].", refused: false, model: "llama3" });
  assert.deepEqual(seen.at(-1).body.messages, [{ role: "system", content: "S" }, { role: "user", content: "U" }]);
  assert.equal(seen.at(-1).headers.authorization, undefined, "no key, no header");
});

test("Anthropic: the version and browser headers, the key as a bearer, Claude Opus 5.5; the text blocks only", async () => {
  const gate = aiGate();
  gate.open(base);
  const p = anthropicProvider({ gate, base, key: "sk-test" });
  assert.equal(p.embed, undefined, "the Messages API makes no embeddings");
  const a = await p.answer({ system: "S", user: "U" });
  assert.deepEqual(a, { text: "예산은 늘었다 [2].", refused: false, model: "claude-opus-5-5" });
  const r = seen.at(-1);
  assert.equal(r.url, "/v1/messages");
  assert.equal(r.headers["anthropic-version"], "2026-10-21");
  assert.equal(r.headers["anthropic-dangerous-direct-browser-access"], "true");
  assert.equal(r.headers.authorization, "Bearer sk-test");
  assert.deepEqual({ ...r.body }, { model: "claude-opus-5-5", max_tokens: 16000, system: "S", messages: [{ role: "user", content: "U" }] });
  /* the fallback is asked of Anthropic's own address only */
  let sentTo = null;
  const fake = aiGate({ fetch: async (url, init) => { sentTo = { url, init }; return new Response(JSON.stringify({ model: "claude-opus-5-5", stop_reason: "refusal", content: [] }), { status: 200 }); } });
  fake.open("https://api.anthropic.com");
  const refused = await anthropicProvider({ gate: fake, key: "k" }).answer({ system: "S", user: "U" });
  assert.equal(refused.refused, true);
  assert.equal(JSON.parse(sentTo.init.body).fallbacks, "default");
  assert.equal(sentTo.init.headers["anthropic-beta"], "server-side-fallback-2026-07-01");
});
