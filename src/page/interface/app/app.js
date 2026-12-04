// SPDX-License-Identifier: Apache-2.0
// The page's state and the events its views listen to. Views read the state and call the actions; the actions, which
// need the file system and the workers, are filled in by bootstrap. Events: "corpus" (a folder was read), "edges"
// (the related documents were found again), "select" (a document picked, or none), "filter" (types or folder),
// "query" (what the search matches), "view" (Home, Graph or Documents), "lang" (the language changed), "busy".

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
    state: { view: "home", families: new Set(FAMILIES), folder: "", selected: -1, link: null, popAt: null, query: "", matches: null, folderName: "", busy: false },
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
      app.emit("select", d);
    },
    /** Picks a link (an edge of the graph): its two documents are shown together; no document is selected. */
    selectLink(e) {
      app.state.selected = -1;
      app.state.link = e;
      app.emit("select", -1);
    },
    setView(view) {
      app.state.view = view;
      app.emit("view", view);
    },
    setQuery(query, matches) {
      app.state.query = query;
      app.state.matches = matches;
      app.emit("query", query, matches);
    },
  };
  return app;
}
