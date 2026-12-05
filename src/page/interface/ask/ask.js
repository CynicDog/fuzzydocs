// SPDX-License-Identifier: Apache-2.0
// Ask: the search box's second mode, a conversation that turns each question into a search and builds on the answer
// before. It is not a language model: the question's words are read (domain/ask), widened by the company's dictionary
// when one is open, and searched as the search box does (BM25 over the folder). A turn can build on the last answer:
// narrow it (그 중 …, among them …), drop what holds a word (초안은 빼고, except drafts), keep kinds of file (엑셀만, only
// PDFs), or ask the last answer something (최신은?, 누가 썼어?, 몇 개?). The answer says what was found in sentences made
// from what the search returns. One conversation per page: the box on Home and the one in the dialog share it.
//
// Past conversations are kept in this browser, by their questions (the answers depend on the folder open, so a
// conversation opened again is asked again, question by question).

import { readTurn, widen } from "../../domain/ask/index.js";
import { dateText, esc, familyClass, folderOf, placeText, sourceText } from "../app/index.js";
import { aiTurnsOf } from "./aiturn.js";

const askers = new WeakMap();

/**
 * The page's conversation: its messages, and the documents of its last answer.
 * @param {ReturnType<import("../app/app.js").createApp>} app
 */
export function askerOf(app) {
  if (askers.has(app)) return askers.get(app);
  /** @type {{ who: "me" | "bot", html: string }[]} */
  let log = [];
  /** @type {{ results: any[], words: string[] } | null} */
  let last = null;
  /* the past conversations: { id, title, at, questions } */
  const HISTORY_KEY = "fuzzydocs-ask-history";
  let history = [];
  try { history = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); } catch (_e) { history = []; }
  let currentId = "";
  const keepHistory = () => { try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 50))); } catch (_e) { /* not kept */ } };
  const questions = () => log.filter((m) => m.who === "me").map((m) => m.text);
  /* the conversation going on, written into the history as it grows */
  const remember = () => {
    const qs = questions();
    if (!qs.length) return;
    if (!currentId) currentId = "c" + Date.now().toString(36);
    const entry = { id: currentId, title: qs[0].slice(0, 60), at: Date.now(), questions: qs };
    history = [entry, ...history.filter((h) => h.id !== currentId)];
    keepHistory();
  };

  const markSnippet = (raw) => {
    const s = { ...raw, text: app.mask(raw.text) };
    let out = "", at = 0;
    for (const [a, b] of s.marks) { out += esc(s.text.slice(at, a)) + "<mark>" + esc(s.text.slice(a, b)) + "</mark>"; at = b; }
    return out + esc(s.text.slice(at));
  };
  const docRow = (r) => {
    const d = app.corpus.docs[r.doc];
    const snip = r.snippet ? markSnippet(r.snippet) : "";
    const why = r.semantic ? `<span class="s asksem">${esc(app.t("ask.byMeaning"))}</span>` : "";
    const at = r.passage ? ` data-at="${esc(r.passage.at)}"` : "", place = r.passage ? `<span class="splace">${esc(placeText(app, r.passage.place))}</span>` : "";
    return `<button type="button" class="askdoc" data-doc="${r.doc}"${at}><span class="dot ${familyClass(d.family)}"></span><span class="n">${esc(d.name)}</span><span class="f">${esc([folderOf(d.path) || app.state.folderName, sourceText(app, d)].filter(Boolean).join(" · "))}</span>${snip ? `<span class="s">${place}${snip}</span>` : why}</button>`;
  };

  /** The documents for the question's words: all of them first; a term's names and synonyms tried in its word's place;
   * when no document holds them all, those holding the most of them (`relaxed`). */
  const searchFor = (c, words, terms, qv = null) => {
    const best = new Map();
    const take = (list) => { for (const r of list) { const had = best.get(r.doc); if (!had || r.score > had.score) best.set(r.doc, r); } };
    /* the words' search joined to the search by meaning, the dictionary folded in (LSA) */
    take(c.searchFused ? c.searchFused(words.join(" "), 300, qv) : c.search(words.join(" "), 300));
    for (const t of terms) {
      const names = [t.name, t.korean, ...t.synonyms].filter(Boolean);
      const at = words.findIndex((w) => names.some((n) => n.replace(/\s+/g, "").toLowerCase() === w.replace(/\s+/g, "").toLowerCase()));
      if (at < 0) continue;
      for (const n of names) take(c.search(words.map((w, k) => (k === at ? n : w)).join(" "), 300));
    }
    if (best.size || words.length < 2) return { results: [...best.values()].sort((a, b) => b.score - a.score), relaxed: false };
    /* no document holds every word: each word alone, a document ranked by how many it holds, then by score */
    const hits = new Map();
    for (const w of words) for (const r of c.search(w, 300)) {
      const h = hits.get(r.doc) || { ...r, n: 0, score: 0 };
      h.n++;
      h.score += r.score;
      if (!h.snippet && r.snippet) { h.snippet = r.snippet; h.passage = r.passage; }
      hits.set(r.doc, h);
    }
    const most = Math.max(0, ...[...hits.values()].map((h) => h.n));
    const results = [...hits.values()].filter((h) => h.n >= Math.max(1, most)).sort((a, b) => b.n - a.n || b.score - a.score);
    return { results, relaxed: true };
  };
  /* a document holds a word: in its name or its text, ignoring case */
  const holds = (d, w) => (d.name + "\n" + (d.text || "")).toLowerCase().includes(w);

  /** The answer to one turn, as HTML; the conversation's last answer becomes this one's documents. */
  const answer = (text, qv = null) => {
    const c = app.corpus;
    if (!c) return esc(app.t("ask.noFolder"));
    const q = readTurn(text);
    const g = widen(q.words, app.state.glossary ? app.state.glossary.terms : []);
    /* builds on the last answer when it says so, or when it names nothing new to look for */
    const onLast = !!last && (q.narrow || !q.words.length);
    if (!q.words.length && !onLast) return esc(app.t(q.families.length || q.exclude.length ? "ask.noLast" : "ask.noWords"));
    let results, relaxed = false;
    if (onLast && !q.words.length) results = last.results;
    else {
      ({ results, relaxed } = searchFor(c, q.words, g.terms, qv));
      if (onLast) { const before = new Set(last.results.map((r) => r.doc)); results = results.filter((r) => before.has(r.doc)); }
    }
    if (q.families.length) results = results.filter((r) => q.families.includes(c.docs[r.doc].family));
    if (q.exclude.length) results = results.filter((r) => !q.exclude.some((w) => holds(c.docs[r.doc], w)));
    const words = onLast ? [...last.words, ...q.words] : q.words;
    let html = "";
    const how = [];
    if (onLast) how.push(app.t("ask.within", { n: last.results.length }));
    if (q.families.length) how.push(app.t("ask.only", { kinds: q.families.map((f) => app.t("family." + f)).join(", ") }));
    if (q.exclude.length) how.push(app.t("ask.except", { words: q.exclude.join(", ") }));
    if (how.length) html += `<p class="asksmall">${esc(how.join(" · "))}</p>`;
    for (const t of g.terms.slice(0, 2)) {
      html += `<div class="askterm"><b>${esc(t.name)}</b>${t.korean && t.korean !== t.name ? ` · ${esc(t.korean)}` : ""}${t.type ? ` · <code>${esc(t.type)}</code>` : ""}${t.formula ? `<div>${esc(app.t("terms.f.formula"))}: <code>${esc(t.formula)}</code></div>` : ""}${t.about ? `<div>${esc(t.about)}</div>` : ""}<button type="button" class="asklink" data-term="${t.id}">${esc(app.t("ask.openTerm"))}</button></div>`;
    }
    if (g.words.length > q.words.length) html += `<p class="asksmall">${esc(app.t("ask.widened", { words: g.words.slice(q.words.length).join(", ") }))}</p>`;
    if (!results.length) return html + esc(app.t("ask.none", { words: words.join(", ") || "…" }));
    last = { results, words };
    if (relaxed) html += `<p class="asksmall">${esc(app.t("ask.relaxed"))}</p>`;
    const n = results.length;
    if (q.intent === "count") {
      const fams = new Map();
      for (const r of results) { const f = c.docs[r.doc].family; fams.set(f, (fams.get(f) || 0) + 1); }
      html += `<p>${esc(app.t("ask.count", { n }))} ${[...fams].sort((a, b) => b[1] - a[1]).map(([f, k]) => esc(app.t("family." + f)) + " " + k).join(", ")}.</p>`;
    } else if (q.intent === "who") {
      const who = new Map();
      for (const r of results.slice(0, 50)) { const a = (c.docs[r.doc].meta && c.docs[r.doc].meta.creator) || ""; if (a) who.set(a, (who.get(a) || 0) + 1); }
      html += `<p>${esc(who.size ? app.t("ask.who", { who: [...who].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([a, k]) => `${a} (${k})`).join(", ") }) : app.t("ask.whoUnknown"))}</p>`;
    } else if (q.intent !== "latest") html += `<p>${esc(app.t("ask.found", { n, words: words.join(", ") || "…" }))}</p>`;
    const shown = q.intent === "latest" ? [...results].sort((a, b) => (c.docs[b.doc].modified || 0) - (c.docs[a.doc].modified || 0)) : results;
    if (q.intent === "latest") html += `<p>${esc(app.t("ask.latest", { date: dateText(c.docs[shown[0].doc].modified, app.lang) }))}</p>`;
    html += `<div class="askdocs">${shown.slice(0, 5).map(docRow).join("")}</div>`;
    html += `<button type="button" class="asklink" data-light="${esc(JSON.stringify({ q: words.join(" "), docs: results.map((r) => r.doc) }))}">${esc(app.t("ask.light", { n }))}</button>`;
    return html;
  };

  /* a turn answered by an AI too, when one is on: its block drawn below the page's answer, and again as it changes */
  const aiTurns = aiTurnsOf(app, (id) => {
    const m = log.find((x) => x.ai === id);
    if (m) { m.html = m.base + aiTurns.html(id); app.emit("asked"); }
  });
  const asker = {
    /** The conversation so far. */
    log: () => log,
    /** Asks, adds the question and its answer to the conversation, and tells the boxes. */
    ask(text) {
      const t = String(text || "").trim();
      if (!t) return "";
      log.push({ who: "me", html: esc(t), text: t, at: Date.now() });
      const reply = (qv) => {
        const before = last;
        const html = answer(t, qv);
        /* an answer that found documents this turn may be answered by an AI too */
        const id = last && last !== before ? aiTurns.start(t, last.results) : "";
        log.push({ who: "bot", html: html + (id ? aiTurns.html(id) : ""), base: html, ai: id, at: Date.now() });
        remember();
        app.emit("asked");
      };
      /* with an embedding model ready, the question embedded first (in the model's worker), then searched three ways */
      const m = app.model;
      if (m && m.state === "ready" && m.on && app.corpus && app.corpus.vectors && app.corpus.vectors.size) { app.emit("asked"); app.actions.embedQuery(t).then(reply, () => reply(null)); }
      else reply(null);
      return "";
    },
    /** A button of an AI turn's block. */
    aiAct: (id, act, box) => aiTurns.act(id, act, box),
    /** Starts over: no messages, no last answer; the conversation stays in the history. */
    reset() { log = []; last = null; currentId = ""; app.emit("asked"); },
    /** The past conversations, newest first. */
    history: () => history,
    /** The conversation shown, if it is one of the history's. */
    current: () => currentId,
    /** A past conversation opened again: its questions asked again, one by one, against the folder open now. */
    open(id) {
      const h = history.find((x) => x.id === id);
      if (!h) return;
      log = [];
      last = null;
      currentId = h.id;
      for (const q of h.questions) { log.push({ who: "me", html: esc(q), text: q, at: Date.now() }); log.push({ who: "bot", html: answer(q), at: Date.now() }); }
      app.emit("asked");
    },
    /** A past conversation forgotten. */
    forget(id) {
      history = history.filter((h) => h.id !== id);
      if (currentId === id) currentId = "";
      keepHistory();
      app.emit("asked");
    },
  };
  app.on("corpus", () => { last = null; });
  askers.set(app, asker);
  return asker;
}
