// SPDX-License-Identifier: Apache-2.0
// Conversations with AI assistants, as their tools keep them on disk or export them, read as documents:
// - Claude Code: ~/.claude/projects/<project>/<session>.jsonl, an event a line; the user's and the assistant's messages
//   (text, and tool calls in brief), the session's title, its folder and branch, the models, and the tokens each reply
//   used (input, output, read from and written to the cache);
// - Codex CLI: ~/.codex/sessions/.../rollout-*.jsonl, a response item a line (messages and function calls);
// - ChatGPT's export: conversations.json, each conversation a tree of messages, followed from its last;
// - Claude.ai's export: conversations.json, each conversation its chat_messages.
// A file of one conversation is a document of it; an export of many is a document with a section for each. A .json or
// .jsonl that is none of these is not listed. Thinking and tool results are left out: they are long and not what was
// said.

const MESSAGES_MAX = 20000;
const strip = (s) => String(s || "").replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, "").replace(/<(command-[a-z-]+|local-command-stdout)>[\s\S]*?<\/\1>/g, "").trim();
const brief = (s, n = 240) => { const t = String(s || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
const when = (t) => { const ms = typeof t === "number" ? (t < 1e12 ? t * 1000 : t) : Date.parse(t || ""); return Number.isFinite(ms) ? new Date(ms).toISOString() : ""; };

/** One message as blocks: who and when, then its text as paragraphs, and its tool calls in brief. */
function messageBlocks(m) {
  const head = [m.role === "user" ? "User" : m.role === "assistant" ? "Assistant" : m.role, m.model, m.at ? m.at.slice(0, 16).replace("T", " ") : ""].filter(Boolean).join(" · ");
  const out = [{ type: "heading", level: 4, text: head }];
  for (const p of m.text.split(/\n{2,}/)) if (p.trim()) out.push({ type: "paragraph", text: p.trim() });
  for (const t of m.tools) out.push({ type: "paragraph", text: "⚙ " + t });
  return out;
}

/** A conversation as a section, with its numbers. */
function conversation(title, messages, extra = {}) {
  const shown = messages.filter((m) => m.text || m.tools.length);
  const stats = {
    messages: shown.length, user: shown.filter((m) => m.role === "user").length, tools: shown.reduce((n, m) => n + m.tools.length, 0),
    models: [...new Set(shown.map((m) => m.model).filter(Boolean))],
    first: shown.map((m) => m.at).filter(Boolean).sort()[0] || "", last: shown.map((m) => m.at).filter(Boolean).sort().pop() || "",
    ...extra,
  };
  return { section: { type: "section", role: "chat", title, blocks: shown.slice(0, MESSAGES_MAX).flatMap(messageBlocks) }, stats };
}

/** Claude Code's transcript: its events, a message once by its id (a reply may span lines), the tokens summed. */
function claudeCode(events) {
  const messages = [], seen = new Map(), tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  let title = "", cwd = "", branch = "";
  for (const o of events) {
    if (o.type === "ai-title" || o.type === "summary") { title = o.aiTitle || o.summary || title; continue; }
    if ((o.type !== "user" && o.type !== "assistant") || o.isMeta || !o.message) continue;
    cwd = o.cwd || cwd;
    branch = o.gitBranch || branch;
    const msg = o.message, content = typeof msg.content === "string" ? [{ type: "text", text: msg.content }] : Array.isArray(msg.content) ? msg.content : [];
    const text = strip(content.filter((c) => c.type === "text").map((c) => c.text).join("\n\n"));
    const tools = content.filter((c) => c.type === "tool_use").map((c) => brief(c.name + ": " + (c.input ? c.input.command || c.input.file_path || c.input.description || c.input.prompt || c.input.pattern || c.input.url || JSON.stringify(c.input) : "")));
    if (o.type === "assistant" && msg.usage && msg.id && !seen.has(msg.id)) {
      const u = msg.usage;
      tokens.input += u.input_tokens || 0;
      tokens.output += u.output_tokens || 0;
      tokens.cacheRead += u.cache_read_input_tokens || 0;
      tokens.cacheWrite += u.cache_creation_input_tokens || 0;
    }
    /* a reply split across lines (one a content block) is one message */
    const key = o.type === "assistant" && msg.id ? msg.id : null;
    if (key && seen.has(key)) {
      const m = seen.get(key);
      if (text) m.text = m.text ? m.text + "\n\n" + text : text;
      m.tools.push(...tools);
      continue;
    }
    const m = { role: o.type, text, tools, model: o.type === "assistant" ? msg.model || "" : "", at: when(o.timestamp) };
    if (key) seen.set(key, m);
    messages.push(m);
  }
  if (!messages.length) return null;
  const firstUser = messages.find((m) => m.role === "user" && m.text);
  return [conversation(title || brief(firstUser ? firstUser.text : "", 80), messages, { tokens, cwd, branch, tool: "Claude Code" })];
}

/** Codex CLI's rollout: response items, a message's text parts and function calls. */
function codex(events) {
  const messages = [];
  let cwd = "";
  for (const o of events) {
    const p = o.payload || o;
    if ((o.type === "session_meta" || p.type === "session_meta") && p.cwd) cwd = p.cwd;
    if (p.type === "message" && (p.role === "user" || p.role === "assistant")) {
      const text = strip((Array.isArray(p.content) ? p.content : []).map((c) => c.text || "").join("\n\n"));
      if (/^<(environment_context|user_instructions)>/.test(text)) continue;
      messages.push({ role: p.role, text, tools: [], model: "", at: when(o.timestamp) });
    } else if (p.type === "function_call" && messages.length) {
      let args = p.arguments;
      try { const a = JSON.parse(args); args = Array.isArray(a.command) ? a.command.join(" ") : a.command || args; } catch (_e) { /* as written */ }
      messages[messages.length - 1].tools.push(brief(p.name + ": " + args));
    }
  }
  if (!messages.length) return null;
  const firstUser = messages.find((m) => m.role === "user" && m.text);
  return [conversation(brief(firstUser ? firstUser.text : "", 80), messages, { cwd, tool: "Codex" })];
}

/** ChatGPT's export: each conversation's messages, from its current node back to its root. */
function chatgpt(list) {
  return list.map((c) => {
    const chain = [];
    for (let id = c.current_node, guard = 0; id && c.mapping[id] && guard < MESSAGES_MAX; id = c.mapping[id].parent, guard++) chain.push(c.mapping[id]);
    const nodes = chain.length ? chain.reverse() : Object.values(c.mapping || {});
    const messages = nodes.map((n) => n.message).filter((m) => m && m.author && (m.author.role === "user" || m.author.role === "assistant")).map((m) => ({
      role: m.author.role, text: strip(((m.content && m.content.parts) || []).filter((p) => typeof p === "string").join("\n\n")), tools: [],
      model: (m.metadata && m.metadata.model_slug) || "", at: when(m.create_time),
    }));
    return conversation(c.title || "", messages, { tool: "ChatGPT" });
  }).filter((c) => c.stats.messages);
}

/** Claude.ai's export: each conversation's chat messages. */
function claudeAi(list) {
  return list.map((c) => conversation(c.name || "", (c.chat_messages || []).map((m) => ({
    role: m.sender === "human" ? "user" : "assistant",
    text: strip(m.text || (Array.isArray(m.content) ? m.content.map((x) => x.text || "").join("\n\n") : "")), tools: [], model: "", at: when(m.created_at),
  })), { tool: "Claude" })).filter((c) => c.stats.messages);
}

/**
 * Reads a file as conversations, or says it holds none (null).
 * @param {string} text the file's text
 * @param {string} ext ".jsonl" or ".json"
 * @returns {{ blocks: object[], meta: object, chat: object } | null}
 */
export function readChat(text, ext) {
  let convs = null;
  if (ext === ".jsonl") {
    const events = [];
    for (const line of text.split("\n")) {
      const l = line.trim();
      if (!l.startsWith("{")) continue;
      try { events.push(JSON.parse(l)); } catch (_e) { /* a line cut short */ }
    }
    if (events.some((o) => (o.type === "user" || o.type === "assistant") && o.message)) convs = claudeCode(events);
    else if (events.some((o) => (o.payload || o).type === "message" && (o.payload || o).role)) convs = codex(events);
  } else {
    let v;
    try { v = JSON.parse(text); } catch (_e) { return null; }
    if (Array.isArray(v) && v.some((c) => c && c.mapping && typeof c.mapping === "object")) convs = chatgpt(v);
    else if (Array.isArray(v) && v.some((c) => c && Array.isArray(c.chat_messages))) convs = claudeAi(v);
  }
  if (!convs || !convs.length) return null;
  const sum = (k) => convs.reduce((n, c) => n + (c.stats[k] || 0), 0);
  const tokens = convs.some((c) => c.stats.tokens) ? convs.reduce((t, c) => { for (const [k, v] of Object.entries(c.stats.tokens || {})) t[k] = (t[k] || 0) + v; return t; }, {}) : null;
  const first = convs.map((c) => c.stats.first).filter(Boolean).sort()[0] || "", last = convs.map((c) => c.stats.last).filter(Boolean).sort().pop() || "";
  const models = [...new Set(convs.flatMap((c) => c.stats.models))];
  const chat = { tool: convs[0].stats.tool, conversations: convs.length, messages: sum("messages"), user: sum("user"), tools: sum("tools"), models, tokens, cwd: convs[0].stats.cwd || "", branch: convs[0].stats.branch || "", first, last };
  const meta = { title: convs.length === 1 ? convs[0].section.title : "", creator: models.join(", "), subject: chat.cwd, created: first, modified: last };
  return { blocks: convs.map((c) => c.section), meta, chat };
}
