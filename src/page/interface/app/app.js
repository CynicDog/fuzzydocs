// SPDX-License-Identifier: Apache-2.0
// The page's state and the events its views listen to. Views read the state and call the actions; the actions, which
// need the file system and the workers, are filled in by bootstrap. Events: "corpus" (a folder was read), "edges"
// (the related documents were found again), "select" (a document picked, or none), "filter" (types or folder),
// "query" (what the search matches), "searchmode" and "asked" (the search boxes' mode and conversation), "view" (Home, Graph or Documents), "lang" (the language changed), "busy".

import { messageOf } from "../../domain/messages/index.js";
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
