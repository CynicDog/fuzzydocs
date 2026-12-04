// SPDX-License-Identifier: Apache-2.0
// Conversations read from each tool's files: Claude Code's transcript (a reply over several lines one message, tokens
// summed once, system reminders and meta lines left out), Codex's rollout, ChatGPT's and Claude.ai's exports; a .json
// that is none of them not listed.

import assert from "node:assert/strict";
import { test } from "node:test";
import { readChat } from "../../../../src/page/infrastructure/chat/index.js";
import { extractFile } from "../../../../src/page/infrastructure/extract/index.js";

const lines = (...o) => o.map((x) => JSON.stringify(x)).join("\n");
const texts = (r) => r.blocks.flatMap((s) => s.blocks.map((b) => b.text));

test("Claude Code: messages, a reply over lines as one, tool calls in brief, tokens summed once, the title", () => {
  const r = readChat(lines(
    { type: "ai-title", aiTitle: "Budget review", sessionId: "s" },
    { type: "user", isMeta: true, message: { role: "user", content: "<command-name>/clear</command-name>" }, timestamp: "2026-12-01T09:00:00Z" },
    { type: "user", cwd: "/work/fin", gitBranch: "main", message: { role: "user", content: "예산 표를 정리해 줘<system-reminder>hidden</system-reminder>" }, timestamp: "2026-12-01T09:00:05Z" },
    { type: "assistant", message: { id: "m1", role: "assistant", model: "claude-x", content: [{ type: "thinking", thinking: "secret" }], usage: { input_tokens: 100, output_tokens: 20, cache_read_input_tokens: 5000, cache_creation_input_tokens: 300 } }, timestamp: "2026-12-01T09:00:07Z" },
    { type: "assistant", message: { id: "m1", role: "assistant", model: "claude-x", content: [{ type: "text", text: "표를 읽겠습니다." }, { type: "tool_use", name: "Read", input: { file_path: "/work/fin/budget.xlsx" } }], usage: { input_tokens: 100, output_tokens: 20, cache_read_input_tokens: 5000, cache_creation_input_tokens: 300 } }, timestamp: "2026-12-01T09:00:08Z" },
    { type: "user", message: { role: "user", content: [{ type: "tool_result", content: "long output" }] }, timestamp: "2026-12-01T09:00:09Z" },
    "not json at all",
  ), ".jsonl");
  assert.equal(r.meta.title, "Budget review");
  assert.deepEqual(r.chat.tokens, { input: 100, output: 20, cacheRead: 5000, cacheWrite: 300 });
  assert.equal(r.chat.messages, 2);
  assert.equal(r.chat.tools, 1);
  assert.deepEqual(r.chat.models, ["claude-x"]);
  assert.equal(r.chat.cwd, "/work/fin");
  const t = texts(r);
  assert.ok(t.includes("예산 표를 정리해 줘") && t.includes("표를 읽겠습니다.") && t.includes("⚙ Read: /work/fin/budget.xlsx"), t.join(" | "));
  assert.ok(!t.some((x) => /secret|hidden|long output|clear/.test(x)), "thinking, reminders, tool results and meta lines left out");
});

test("Codex: messages and function calls; its context lines left out", () => {
  const r = readChat(lines(
    { type: "session_meta", payload: { cwd: "/repo" } },
    { timestamp: "2026-12-02T10:00:00Z", type: "response_item", payload: { type: "message", role: "user", content: [{ type: "input_text", text: "<environment_context>x</environment_context>" }] } },
    { timestamp: "2026-12-02T10:00:01Z", type: "response_item", payload: { type: "message", role: "user", content: [{ type: "input_text", text: "fix the test" }] } },
    { timestamp: "2026-12-02T10:00:02Z", type: "response_item", payload: { type: "message", role: "assistant", content: [{ type: "output_text", text: "Running it." }] } },
    { timestamp: "2026-12-02T10:00:03Z", type: "response_item", payload: { type: "function_call", name: "shell", arguments: JSON.stringify({ command: ["npm", "test"] }) } },
  ), ".jsonl");
  assert.equal(r.chat.tool, "Codex");
  assert.deepEqual(texts(r).filter((x) => !x.startsWith("User") && !x.startsWith("Assistant")), ["fix the test", "Running it.", "⚙ shell: npm test"]);
});

test("ChatGPT's export, from each conversation's last message back; Claude.ai's export", () => {
  const gpt = readChat(JSON.stringify([{ title: "Trip", current_node: "c", mapping: {
    a: { message: null, parent: null }, b: { message: { author: { role: "user" }, content: { parts: ["부산 일정?"] }, create_time: 1764500000 }, parent: "a" },
    c: { message: { author: { role: "assistant" }, content: { parts: ["2박 3일을 추천합니다."] }, create_time: 1764500010, metadata: { model_slug: "gpt-x" } }, parent: "b" },
    z: { message: { author: { role: "assistant" }, content: { parts: ["an abandoned branch"] } }, parent: "b" },
  } }]), ".json");
  assert.equal(gpt.chat.tool, "ChatGPT");
  assert.deepEqual(texts(gpt).filter((x) => !/^(User|Assistant)/.test(x)), ["부산 일정?", "2박 3일을 추천합니다."]);
  const claude = readChat(JSON.stringify([{ name: "Notes", chat_messages: [{ sender: "human", text: "요약해 줘", created_at: "2026-12-03T08:00:00Z" }, { sender: "assistant", text: "요약입니다.", created_at: "2026-12-03T08:00:02Z" }] }]), ".json");
  assert.equal(claude.blocks[0].title, "Notes");
  assert.equal(claude.chat.messages, 2);
});

test("a .json that is no conversation, a package.json, is not listed; a transcript is a document of the chat kind", async () => {
  const file = (name, s) => ({ path: name, name, size: s.length, modified: 0, bytes: new TextEncoder().encode(s) });
  assert.equal(await extractFile(file("package.json", '{"name":"x","version":"1.0.0"}')), null);
  const d = await extractFile(file("s.jsonl", lines({ type: "user", message: { role: "user", content: "hello there" }, timestamp: "2026-12-01T09:00:00Z" })));
  assert.equal(d.family, "chat");
  assert.match(d.text, /hello there/);
});
