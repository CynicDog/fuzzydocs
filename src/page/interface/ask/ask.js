// SPDX-License-Identifier: Apache-2.0
// Ask: a corner at the bottom right, closed to a circle, open to a short conversation that turns a question into a
// search. It is not a language model: the question's words are read (domain/ask), widened by the company's dictionary
// when one is open, and searched as the search box does (BM25 over the folder); the answer says what was found in
// sentences made from what the search returns: how many, the best documents with the line each matched, the term the
// question names, and, as asked, the latest or who wrote them. A found document opens in the graph's reader; all of
// them can be lit on the graph at once.

import { readQuestion, widen } from "../../domain/ask/index.js";
import { dateText, esc, familyClass, folderOf } from "../app/index.js";

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 */
export function mountAsk(app) {
  const host = document.getElementById("ask");
  host.innerHTML = '<div class="askpanel" role="dialog" hidden><div class="askhead"><b></b><span class="asknote"></span><button type="button" class="dismiss" data-ask="close">×</button></div><div class="asklog" aria-live="polite"></div><form class="askform"><input type="text" autocomplete="off"><button type="submit" class="primary"></button></form></div><button type="button" class="askfab" data-ask="open"></button>';
  const panel = host.querySelector(".askpanel"), log = host.querySelector(".asklog"), form = host.querySelector("form"), input = form.querySelector("input"), fab = host.querySelector(".askfab");
  let asked = 0;
  const label = () => {
    fab.textContent = app.t("ask.fab");
    fab.setAttribute("aria-label", app.t("ask.title"));
    panel.setAttribute("aria-label", app.t("ask.title"));
    panel.querySelector(".askhead b").textContent = app.t("ask.title");
    panel.querySelector(".asknote").textContent = app.t("ask.note");
    panel.querySelector('[data-ask="close"]').setAttribute("aria-label", app.t("reader.close"));
    input.placeholder = app.t("ask.placeholder");
    input.setAttribute("aria-label", app.t("ask.placeholder"));
    form.querySelector("button").textContent = app.t("ask.send");
    if (!asked) log.innerHTML = `<div class="askmsg bot">${esc(app.t("ask.hello"))}</div>`;
  };
  const open = (yes) => {
    panel.hidden = !yes;
    fab.setAttribute("aria-expanded", String(yes));
    host.classList.toggle("open", yes);
    if (yes) input.focus();
  };
  const say = (html, who) => {
    log.insertAdjacentHTML("beforeend", `<div class="askmsg ${who}">${html}</div>`);
    log.scrollTop = log.scrollHeight;
  };
  const docRow = (r) => {
    const d = app.corpus.docs[r.doc];
    const snip = r.snippet ? markSnippet(r.snippet) : "";
    return `<button type="button" class="askdoc" data-doc="${r.doc}"><span class="dot ${familyClass(d.family)}"></span><span class="n">${esc(d.name)}</span><span class="f">${esc(folderOf(d.path) || app.state.folderName)}</span>${snip ? `<span class="s">${snip}</span>` : ""}</button>`;
  };
  const markSnippet = (s) => {
    let out = "", at = 0;
    for (const [a, b] of s.marks) { out += esc(s.text.slice(at, a)) + "<mark>" + esc(s.text.slice(a, b)) + "</mark>"; at = b; }
    return out + esc(s.text.slice(at));
  };

  /** The documents for the question's words: all of them first; a term's names and synonyms tried in its word's place;
   * when no document holds them all, those holding the most of them (`relaxed`). */
  const searchFor = (c, words, terms) => {
    const best = new Map();
    const take = (list, bonus = 0) => { for (const r of list) { const had = best.get(r.doc); if (!had || r.score + bonus > had.score) best.set(r.doc, { ...r, score: r.score + bonus }); } };
    take(c.search(words.join(" "), 300));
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
      if (!h.snippet && r.snippet) h.snippet = r.snippet;
      hits.set(r.doc, h);
    }
    const most = Math.max(0, ...[...hits.values()].map((h) => h.n));
    const results = [...hits.values()].filter((h) => h.n >= Math.max(1, most - 0)).sort((a, b) => b.n - a.n || b.score - a.score);
    return { results, relaxed: true };
  };

  /** The answer to a question: sentences and documents from the search. */
  const answer = (text) => {
    const c = app.corpus;
    if (!c) return esc(app.t("ask.noFolder"));
    const q = readQuestion(text);
    const g = widen(q.words, app.state.glossary ? app.state.glossary.terms : []);
    if (!g.words.length) return esc(app.t("ask.noWords"));
    const { results, relaxed } = searchFor(c, q.words, g.terms);
    let html = "";
    for (const t of g.terms.slice(0, 2)) {
      html += `<div class="askterm"><b>${esc(t.name)}</b>${t.korean && t.korean !== t.name ? ` · ${esc(t.korean)}` : ""}${t.type ? ` · <code>${esc(t.type)}</code>` : ""}${t.formula ? `<div>${esc(app.t("terms.f.formula"))}: <code>${esc(t.formula)}</code></div>` : ""}${t.about ? `<div>${esc(t.about)}</div>` : ""}<button type="button" class="asklink" data-term="${t.id}">${esc(app.t("ask.openTerm"))}</button></div>`;
    }
    if (g.words.length > q.words.length) html += `<p class="asksmall">${esc(app.t("ask.widened", { words: g.words.slice(q.words.length).join(", ") }))}</p>`;
    if (!results.length) return html + esc(app.t("ask.none", { words: q.words.join(", ") }));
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
    } else html += `<p>${esc(app.t("ask.found", { n, words: q.words.join(", ") }))}</p>`;
    const shown = q.intent === "latest" ? [...results].sort((a, b) => (c.docs[b.doc].modified || 0) - (c.docs[a.doc].modified || 0)) : results;
    if (q.intent === "latest") html += `<p>${esc(app.t("ask.latest", { date: dateText(c.docs[shown[0].doc].modified, app.lang) }))}</p>`;
    html += `<div class="askdocs">${shown.slice(0, 5).map(docRow).join("")}</div>`;
    html += `<button type="button" class="asklink" data-light="${esc(JSON.stringify({ q: q.words.join(" "), docs: results.map((r) => r.doc) }))}">${esc(app.t("ask.light", { n }))}</button>`;
    return html;
  };

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    asked++;
    say(esc(text), "me");
    input.value = "";
    say(answer(text), "bot");
  });
  host.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ask], [data-doc], [data-light], [data-term]");
    if (!b) return;
    if (b.dataset.ask) { open(b.dataset.ask === "open" ? panel.hidden : false); return; }
    if (b.dataset.doc !== undefined) { app.setView("graph"); app.select(Number(b.dataset.doc)); return; }
    if (b.dataset.term !== undefined) { app.setView("terms"); if (app.actions.openTerm) app.actions.openTerm(Number(b.dataset.term)); return; }
    const l = JSON.parse(b.dataset.light);
    app.setView("graph");
    app.select(-1);
    app.setQuery(l.q, new Set(l.docs));
  });
  panel.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); open(false); fab.focus(); } });
  app.on("lang", label);
  label();
  return { open, answer };
}
