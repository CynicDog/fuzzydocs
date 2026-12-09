// SPDX-License-Identifier: Apache-2.0
// What is around the views: the bar (the views, Search, the folder line, the progress, Open a folder, Settings), the
// side panel (the documents by type and by folder, and those that could not be read), the panels' resizing, the error
// line, dropping a folder on the page, and the keys that open the search.

import { esc } from "../app/index.js";
import { mountSearch } from "../search/index.js";
import { mountProgress } from "./progress.js";
import { mountTermSide } from "./termside.js";
import { mountTree } from "./tree.js";

const $ = (id) => document.getElementById(id);

/** Reads a remembered value; storage may be refused (a file:// page, a private window). */
export function remembered(key, fallback) {
  try {
    const v = localStorage.getItem("fuzzydocs-" + key);
    return v === null ? fallback : v;
  } catch (_e) {
    return fallback;
  }
}
/** Remembers a value, when storage allows. */
export function remember(key, value) {
  try { localStorage.setItem("fuzzydocs-" + key, String(value)); } catch (_e) { /* not kept */ }
}

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 */
export function mountShell(app) {
  /* the views */
  const views = { home: $("home"), graph: $("graphview"), terms: $("termsview") };
  const nav = $("navbar");
  nav.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-view]");
    if (b) app.setView(b.dataset.view);
  });
  app.on("view", (view) => {
    for (const [name, el] of Object.entries(views)) el.hidden = name !== view;
    for (const b of nav.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.view === view));
    document.body.classList.toggle("onhome", view === "home");
    document.body.classList.toggle("onterms", view === "terms");
  });

  /* the search dialog */
  const dlg = $("srchdlg");
  const dialogSearch = mountSearch($("dlgsearch"), app, {
    onPick(d) {
      dlg.close();
      if (app.state.view === "home") app.setView("graph");
      app.select(d);
    },
    onEscape() { dlg.close(); return true; },
    onLeave() { dlg.close(); },
  });
  const openSearch = () => {
    if (!dlg.open) dlg.showModal();
    dialogSearch.focus();
  };
  $("navsearch").addEventListener("click", openSearch);
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  document.addEventListener("keydown", (e) => {
    const typing = e.target.closest && e.target.closest("input,textarea,select,[contenteditable]");
    if ((e.key === "k" || e.key === "K") && (e.ctrlKey || e.metaKey)) { e.preventDefault(); openSearch(); } else if (e.key === "/" && !typing && !dlg.open) { e.preventDefault(); openSearch(); }
  });

  /* opening a folder */
  let depth = 0;
  const isFiles = (e) => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files");
  document.addEventListener("dragenter", (e) => {
    if (!isFiles(e)) return;
    depth++;
    $("work").dataset.drop = app.t("open.dropNow");
    document.body.classList.add("dragging");
  });
  document.addEventListener("dragleave", (e) => { if (isFiles(e) && --depth <= 0) { depth = 0; document.body.classList.remove("dragging"); } });
  document.addEventListener("dragover", (e) => { if (isFiles(e)) e.preventDefault(); });
  document.addEventListener("drop", (e) => {
    if (!isFiles(e)) return;
    e.preventDefault();
    depth = 0;
    document.body.classList.remove("dragging");
    app.actions.openDrop(e.dataTransfer);
  });

  /* the folder line and the progress */
  const fileline = $("fileline"), loadbar = $("loadbar"), prog = $("loadprog"), loadtext = $("loadtext");
  const lineText = () => {
    const c = app.corpus;
    if (!c) { fileline.innerHTML = ""; return; }
    /* the folder's name in bold where the message puts it, in either language's word order */
    const text = app.t("load.done", { n: c.docs.length.toLocaleString(app.lang), folder: "\u0001" });
    fileline.innerHTML = esc(text).replace("\u0001", `<b>${esc(app.state.folderName || "…")}</b>`);
    fileline.title = text.replace("\u0001", app.state.folderName);
  };
  app.on("busy", (b) => {
    loadbar.hidden = !b;
    if (!b) return;
    prog.max = Math.max(1, b.total || 1);
    prog.value = b.done || 0;
    loadtext.textContent = b.text || "";
  });
  /* and in a card, for work that takes a while */
  mountProgress(app);

  /* errors, said once, until dismissed */
  const err = $("err");
  $("errclose").addEventListener("click", () => { err.hidden = true; });
  app.actions.error = (text) => { $("errtext").textContent = text; err.classList.remove("note"); err.hidden = false; };
  /* a word about what happened, not an error: said in the same place, in the plain colour */
  app.actions.notice = (text) => { $("errtext").textContent = text; err.classList.add("note"); err.hidden = false; };

  /* a path on the disk, as Explorer writes it: the folder's location on the disk, when the person has said it (a page
     is never told where a folder is), then the path below it; else from the folder's name */
  const windows = /Windows/i.test(navigator.userAgent || "");
  const locKey = (label) => "disk-location:" + label;
  app.actions.diskLocation = (label) => remembered(locKey(label), "");
  app.actions.setDiskLocation = (label, where) => remember(locKey(label), String(where || "").trim().replace(/[\\/]+$/, ""));
  /** The root a path is under, and the path below it. */
  app.actions.rootOf = (path) => {
    const roots = app.state.roots || [];
    if (roots.length > 1) { const label = roots.map((r) => r.name).find((n) => path === n || path.startsWith(n + "/")) || ""; return { label, rest: path.slice(label.length).replace(/^\//, "") }; }
    return { label: app.state.folderName || "", rest: path };
  };
  app.actions.diskPath = (path) => {
    const { label, rest } = app.actions.rootOf(path), at = app.actions.diskLocation(label);
    const sep = windows || /^[A-Za-z]:|\\/.test(at) ? "\\" : "/";
    return [at || label, rest].filter(Boolean).join("/").replaceAll("/", sep);
  };

  /* opening folders, from the bar: each added beside those open; the open ones listed, each closed by its × */
  $("openbtn").addEventListener("click", () => app.actions.openFolder());
  const rootsBtn = $("rootsbtn"), rootsPop = $("rootspop");
  const renderRoots = () => {
    const roots = app.state.roots || [];
    rootsBtn.hidden = !roots.length;
    rootsBtn.textContent = app.t("roots.button", { n: roots.length });
    rootsBtn.setAttribute("aria-label", app.t("roots.title"));
    rootsPop.setAttribute("aria-label", app.t("roots.title"));
    rootsPop.innerHTML = roots.map((r, i) => `<div class="rrow"><b title="${esc(r.name)}">${esc(r.name)}</b><span>${esc(app.t("roots.files", { n: r.files.toLocaleString(app.lang) }))}</span><button type="button" data-remove="${i}" aria-label="${esc(app.t("roots.remove", { name: r.name }))}">×</button></div>`).join("") +
      `<button type="button" class="radd" data-add>+ ${esc(app.t("roots.add"))}</button>`;
    if (!roots.length) { rootsPop.hidden = true; rootsBtn.setAttribute("aria-expanded", "false"); }
  };
  rootsBtn.addEventListener("click", () => { rootsPop.hidden = !rootsPop.hidden; rootsBtn.setAttribute("aria-expanded", String(!rootsPop.hidden)); });
  rootsPop.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    rootsPop.hidden = true;
    rootsBtn.setAttribute("aria-expanded", "false");
    if (b.hasAttribute("data-add")) app.actions.openFolder();
    else if (b.dataset.remove !== undefined) app.actions.removeFolder(Number(b.dataset.remove));
  });
  document.addEventListener("click", (e) => { if (!rootsPop.hidden && !e.target.closest(".roots")) { rootsPop.hidden = true; rootsBtn.setAttribute("aria-expanded", "false"); } });
  app.on("corpus", renderRoots);
  app.on("lang", renderRoots);
  renderRoots();

  /* the side panel: the types, the folder tree, the files that could not be read */
  const side = $("side");
  /* the folders, or the business terms: a switch at the head, folders first */
  side.innerHTML = '<div class="sec" id="sidetreesec"><div class="sechead treehead"><span class="sideseg" role="group" id="sideseg"><button type="button" data-side="folders" aria-pressed="true"></button><button type="button" data-side="terms" aria-pressed="false"></button></span><span class="ttools" id="sidetreetools" role="group"></span><span class="ttools" id="sidetermtools" role="group" hidden><button type="button" data-terms-all="open"></button><button type="button" data-terms-all="fold"></button></span></div><div id="sidetree"></div><div id="sideterms" hidden></div></div>';
  const treeSec = $("sidetreesec");
  mountTree($("sidetree"), $("sidetreetools"), app, { remembered, remember });
  const termSide = mountTermSide($("sideterms"), app);
  let sideShows = "folders";
  const renderSide = () => {
    const c = app.corpus;
    treeSec.hidden = !c;
    if (!c) return;
    for (const b of $("sideseg").querySelectorAll("button")) { b.textContent = app.t(b.dataset.side === "folders" ? "side.folders" : "side.terms"); b.setAttribute("aria-pressed", String(b.dataset.side === sideShows)); }
    $("sidetree").hidden = sideShows !== "folders";
    $("sidetreetools").hidden = sideShows !== "folders";
    $("sideterms").hidden = sideShows !== "terms";
    $("sidetermtools").hidden = sideShows !== "terms";
    for (const b of $("sidetermtools").querySelectorAll("button")) b.textContent = app.t(b.dataset.termsAll === "open" ? "side.terms.expand" : "side.terms.collapse");
    if (sideShows === "terms") termSide.render();
  };
  $("sidetermtools").addEventListener("click", (e) => { const b = e.target.closest("button[data-terms-all]"); if (b) termSide.all(b.dataset.termsAll === "open"); });
  $("sideseg").addEventListener("click", (e) => { const b = e.target.closest("button[data-side]"); if (!b) return; sideShows = b.dataset.side; renderSide(); app.emit("side", sideShows); });
  app.on("glossary", () => { termSide.forget(); if (sideShows === "terms") renderSide(); });

  /* the panels' widths, by dragging their grips or with the arrow keys; remembered */
  const grip = (el, cssVar, sign, min, max) => {
    const root = document.documentElement;
    const saved = Number(remembered(cssVar, 0));
    if (saved) root.style.setProperty("--" + cssVar, saved + "px");
    const width = () => parseFloat(getComputedStyle(root).getPropertyValue("--" + cssVar)) || (cssVar === "sidew" ? 300 : 420);
    el.setAttribute("aria-valuemin", String(min));
    el.setAttribute("aria-valuemax", String(max));
    const set = (w, keep = true) => {
      const v = Math.round(Math.max(min, Math.min(max, w)));
      root.style.setProperty("--" + cssVar, v + "px");
      el.setAttribute("aria-valuenow", String(v));
      if (keep) remember(cssVar, v);
      app.emit("resize");
    };
    set(width(), false);
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      const x0 = e.clientX, w0 = width();
      const move = (m) => set(w0 + sign * (m.clientX - x0));
      const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); };
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerup", up);
    });
    el.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); set(width() + sign * (e.key === "ArrowRight" ? 24 : -24)); }
    });
  };
  grip($("sidegrip"), "sidew", 1, 160, 520);

  /* the reader takes its room only while a document is open in it */
  /* the reader is a popup: at the top right and of its default size whenever it opens; moved by dragging its head
     and resized by its borders while it is open (kept on screen, however the window is sized); Esc closes it */
  const reader = $("reader");
  const place = (x, y) => {
    const w = reader.offsetWidth, h = Math.min(reader.offsetHeight, 160);
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, x)), top = Math.max(52, Math.min(window.innerHeight - h, y));
    reader.style.left = left + "px";
    reader.style.right = "auto";
    reader.style.top = top + "px";
    return [left, top];
  };
  let put = null, shownDoc = -1;
  app.on("select", (d) => {
    const open = d >= 0 || !!app.state.link || !!app.state.group || app.state.pane === "keywords";
    const was = !document.body.classList.contains("noreader");
    document.body.classList.toggle("noreader", !open);
    /* opened anew, or on another document: its default place (top right) and size, nothing of the last time */
    const another = d >= 0 && d !== shownDoc;
    shownDoc = d;
    if (open && (!was || another)) {
      put = null;
      for (const p of ["left", "right", "top"]) reader.style.removeProperty(p);
      reader.style.removeProperty("--rw");
      reader.style.removeProperty("--rh");
    } else if (open && put) requestAnimationFrame(() => place(put[0], put[1]));
  });
  reader.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !e.target.closest(".rhead, .rswitch") || e.target.closest("button, a, input")) return;
    e.preventDefault();
    const r = reader.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    reader.classList.add("moving");
    const move = (m) => { put = place(m.clientX - dx, m.clientY - dy); };
    const up = () => {
      reader.classList.remove("moving");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  });
  window.addEventListener("resize", () => { if (put && !document.body.classList.contains("noreader")) place(put[0], put[1]); });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || document.body.classList.contains("noreader") || document.querySelector("dialog[open]")) return;
    if (app.state.selected >= 0 || app.state.link || app.state.group || app.state.pane === "keywords") { e.preventDefault(); app.setPane("close"); }
  });
  app.on("corpus", () => { renderSide(); lineText(); });
  app.on("lang", () => { renderSide(); lineText(); });
  return { openSearch, dialogSearch };
}
