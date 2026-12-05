// SPDX-License-Identifier: Apache-2.0
// The page's state and the events its views listen to. Views read the state and call the actions; the actions, which
// need the file system and the workers, are filled in by bootstrap. Events: "corpus" (a folder was read), "edges"
// (the related documents were found again), "select" (a document picked, or none), "filter" (types or folder),
// "query" (what the search matches), "searchmode" and "asked" (the search boxes' mode and conversation), "view" (Home, Graph or Documents), "lang" (the language changed), "busy".

import { normalName } from "../../domain/glossary/index.js";
import { messageOf } from "../../domain/messages/index.js";
import { formFor, granted, maskByRule, matchColumn } from "../../domain/privacy/index.js";
import { FAMILIES } from "../../domain/vocabulary/index.js";

/**
 * @typedef {{ view: string, families: Set<string>, folder: string, selected: number, query: string,
 *   matches: Set<number> | null, folderName: string, busy: boolean }} AppState
 */

export function createApp() {
  const listeners = new Map();
  const app = {
    /** @type {import("../../application/indexing/corpus.js").Corpus | null} */
    corpus: null,
    lang: "en",
    /** @type {AppState} */
    state: { view: "home", families: new Set(FAMILIES), folder: "", selected: -1, link: null, group: null, linkWord: "", pane: "doc", pickedFrom: null, searchMode: "search", query: "", matches: null, folderName: "", busy: false },
    /** @type {Record<string, (...a: any[]) => any>} */
    actions: {},
    /** the AI turned on (bootstrap sets it, docs/concepts/ai.md): its kind, provider, where it runs, its settings */
    ai: { kind: "off", label: "", conf: null, provider: null, answers: false, hasKey: false },
    /** what the dictionary marks sensitive (bootstrap fills it): the headers, the values' masker; `on` for the session */
    privacy: { on: true, names: new Set(), masker: null, forms: null, columns: 0, matches: [], suspects: [], registry: { index: null, strict: false, permissions: [], employeeId: "", files: {} } },
    /** Text with the sensitive values in it masked, while masking is on. */
    mask(s) {
      const p = app.privacy;
      if (!p.on) return String(s ?? "");
      const v = p.masker && p.masker.size ? p.masker.text(s) : String(s ?? "");
      return p.forms && p.forms.kinds.length ? p.forms.text(v) : v;
    },
    /**
     * How a column is masked, while masking is on: by the dictionary (a term marked 개인정보) or by the company's
     * sensitive file (its entry's type and rule, matched as the file says, unless a permission grants it); null when
     * it is not. `at` is where the column is (the names its table goes by).
     */
    cellRule(header, at = {}, always = false) {
      const p = app.privacy, r = p.registry;
      if (!p.on && !always) return null;
      let rule = null;
      /* the registry first (it carries a rule), then the dictionary's 개인정보: by the type its name says, else all but
         its first letter */
      const m = r.index && r.index.size ? matchColumn(r.index, header, at, { strict: r.strict }) : null;
      if (m) rule = { encType: m.entry.encType, rule: m.entry.rule, from: "sensitive file" };
      else if (p.names.has(normalName(header))) { const f = formFor(header); rule = { encType: f ? f.kind : "", rule: "", from: "dictionary" }; }
      if (!rule) return null;
      /* a permission for the employee set: shown as it is */
      return granted(r.permissions, r.employeeId, header, at) ? { ...rule, granted: true } : rule;
    },
    /** A cell, masked whole by its column's rule when its column is sensitive, else as text. */
    maskCell(header, v, at) { const r = app.cellRule(header, at); return r ? (r.granted ? String(v ?? "") : maskByRule(v, r.encType, r.rule)) : app.mask(v); },
    /** Whether a word is a sensitive value (a keyword that is a customer's name), hidden while masking is on. */
    hides(t) { const p = app.privacy; return p.on && !!p.masker && p.masker.has(t); },
    /** A document's keywords as shown: those that are sensitive values left out. */
    keywords(d, k) { return app.corpus.keywords(d, k + 4).filter(([t]) => !app.hides(t)).slice(0, k); },
    /** Whether a column's header names a sensitive term (and masking is on). */
    masks(header, at) { const r = app.cellRule(header, at); return !!r && !r.granted; },
    /** A message in the page's language. */
    t(key, params) { return messageOf(app.lang, key, params); },
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, []);
      listeners.get(event).push(fn);
    },
    emit(event, ...args) { for (const fn of listeners.get(event) || []) fn(...args); },
    /** Whether a document is shown under the type and folder filters. */
    visible(d) {
      const doc = app.corpus && app.corpus.docs[d];
      if (!doc) return false;
      if (!app.state.families.has(doc.family)) return false;
      return !app.state.folder || doc.path.startsWith(app.state.folder + "/");
    },
    select(d) {
      app.state.selected = d;
      app.state.link = null;
      app.state.group = null;
      app.state.linkWord = "";
      if (d >= 0) app.state.pane = "doc";
      /* a document picked anywhere (a search's Enter, a related document, a card, the side tree) ends a search's or a
         keyword's highlight, as a click on the graph does: what is picked is lit, with its neighbours */
      app.state.pickedFrom = d >= 0 && app.state.matches && app.state.matches.has(d) ? { doc: d, query: app.state.query } : null;
      if (d >= 0 && app.state.matches) {
        app.state.query = "";
        app.state.matches = null;
        app.emit("query", "", null);
      }
      app.emit("select", d);
    },
    /** Shows the popup's document or its keywords; "close" closes it (and the selection). */
    setPane(pane) {
      if (pane === "close") { app.state.pane = "doc"; app.select(-1); return; }
      app.state.pane = pane;
      app.emit("select", app.state.selected);
    },
    /** Picks a group of the graph ({ kind: "topic" | "folder", name, members }): its documents are lit and the popup
     * tells about it; no document is selected. */
    selectGroup(g) {
      app.state.selected = -1;
      app.state.link = null;
      app.state.group = g;
      app.state.linkWord = "";
      app.state.pane = "doc";
      app.emit("select", -1);
    },
    /** Within the group picked, lights only the links whose shared words hold `word` ("" for all of the group). */
    setLinkWord(word) {
      app.state.linkWord = word;
      app.emit("query");
    },
    /** Picks a link (an edge of the graph): its two documents are shown together; no document is selected. */
    selectLink(e) {
      app.state.selected = -1;
      app.state.group = null;
      app.state.link = e;
      app.state.linkWord = "";
      app.state.pane = "doc";
      app.emit("select", -1);
    },
    setView(view) {
      app.state.view = view;
      app.emit("view", view);
    },
    /** The search boxes' mode: "search" (as typed) or "ask" (a conversation). */
    setSearchMode(mode) {
      app.state.searchMode = mode === "ask" ? "ask" : "search";
      app.emit("searchmode", app.state.searchMode);
    },
    /** What the search (or a keyword, or an answer) lights; `o.reveal` brings it into view on the graph. */
    setQuery(query, matches, o) {
      app.state.query = query;
      app.state.matches = matches;
      app.emit("query", query, matches, o);
    },
  };
  return app;
}
