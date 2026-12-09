// SPDX-License-Identifier: Apache-2.0
// Where the page is, in the address after `#`, so the browser's Back and Forward move within the page and keep what
// was open: Home (`#/home`), the graph and the document read in it (`#/graph/<its path>`), and a dictionary with its
// view and its term (`#/terms/<dictionary>/<view>/<term>`), a group of it (`#/terms/<dictionary>/overview/g/<its path>`), or
// a section of the IT meta (`#/terms/governance/<section>`).
// Only the part after `#` changes, so it works where the page is served (GitHub Pages) and opened as a file alike.
// A document of a folder not read yet is picked once the folder is read.

const VIEWS = ["home", "graph", "terms"];

/**
 * A place as the part of the address after `#`.
 * @param {{ view: string, doc?: string, at?: string, tab?: string, term?: number, group?: string[], gov?: string }} p
 */
export function routeOf(p) {
  const e = encodeURIComponent;
  if (p.view === "graph") return p.doc ? `#/graph/${e(p.doc)}` : "#/graph";
  if (p.view === "terms") {
    if (!p.at) return "#/terms";
    if (p.at === "governance") return `#/terms/governance${p.gov ? "/" + e(p.gov) : ""}`;
    if (p.at === "new") return "#/terms/new";
    const tab = p.tab || "overview";
    if (tab === "overview" && p.group && p.group.length) return `#/terms/${e(p.at)}/overview/g/${p.group.map(e).join("/")}`;
    return `#/terms/${e(p.at)}/${e(tab)}${tab === "overview" && p.term !== undefined && p.term >= 0 ? "/" + p.term : ""}`;
  }
  return "#/home";
}

/**
 * The place an address names; Home for one the page does not know.
 * @param {string} hash
 */
export function parseRoute(hash) {
  const parts = String(hash || "").replace(/^#\/?/, "").split("/");
  const d = (s) => { try { return decodeURIComponent(s); } catch (_e) { return s; } };
  const view = VIEWS.includes(parts[0]) ? parts[0] : "home";
  if (view === "graph") return { view, doc: parts.length > 1 ? d(parts.slice(1).join("/")) : "" };
  if (view === "terms") {
    const at = parts[1] ? d(parts[1]) : "";
    if (at === "governance") return { view, at, gov: parts[2] ? d(parts[2]) : "" };
    if (parts[3] === "g" && parts.length > 4) return { view, at, tab: "overview", term: -1, group: parts.slice(4).map(d) };
    const term = parts[3] !== undefined && /^\d+$/.test(parts[3]) ? Number(parts[3]) : -1;
    return { view, at, tab: parts[2] ? d(parts[2]) : "overview", term };
  }
  return { view };
}

/**
 * Keeps the address with the place, a new entry in the browser's history each time it changes, and goes to the place
 * an entry names on Back and Forward (and on opening the page at an address).
 * @param {any} app
 * @param {{ place: () => any, go: (p: any) => Promise<void> }} terms
 */
export function mountHistory(app, terms) {
  let applying = false, queued = false, waiting = "";
  const here = () => {
    const v = app.state.view;
    if (v === "graph") {
      const doc = app.state.selected >= 0 && app.corpus ? app.corpus.docs[app.state.selected] : null;
      return { view: v, doc: doc ? doc.path : "" };
    }
    if (v === "terms") return { view: v, ...terms.place() };
    return { view: "home" };
  };
  const record = () => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      if (applying) return;
      /* a document asked for whose folder is not read yet: its address kept until it is */
      if (waiting && app.state.view === "graph" && app.state.selected < 0) return;
      waiting = "";
      const h = routeOf(here());
      if (h !== location.hash) history.pushState(null, "", h);
    });
  };
  /* a document by its path: picked when the folder holding it is read */
  const pickDoc = (path) => {
    if (!path) { if (app.state.selected >= 0) app.select(-1); return; }
    const i = app.corpus ? app.corpus.docs.findIndex((x) => x.path === path) : -1;
    if (i < 0) { waiting = path; return; }
    waiting = "";
    if (app.state.selected !== i) app.select(i);
  };
  const go = async (hash) => {
    const p = parseRoute(hash);
    applying = true;
    try {
      waiting = "";
      if (app.state.view !== p.view) app.setView(p.view);
      if (p.view === "graph") pickDoc(p.doc);
      else if (p.view === "terms") await terms.go(p);
    } finally {
      applying = false;
    }
    /* what could not be gone to (a dictionary since deleted) leaves the address with where the page is */
    if (!waiting) { const h = routeOf(here()); if (h !== location.hash) history.replaceState(null, "", h); }
  };
  addEventListener("popstate", () => { go(location.hash); });
  app.on("view", record);
  app.on("select", record);
  app.on("place", record);
  app.on("corpus", () => {
    if (!waiting || app.state.view !== "graph") return;
    const i = app.corpus ? app.corpus.docs.findIndex((x) => x.path === waiting) : -1;
    if (i >= 0) { waiting = ""; applying = true; app.select(i); applying = false; }
  });
  if (location.hash && location.hash !== "#") go(location.hash);
  else history.replaceState(null, "", routeOf(here()));
}
