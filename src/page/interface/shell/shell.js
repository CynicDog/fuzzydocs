// SPDX-License-Identifier: Apache-2.0
// What is around the views: the bar (the views, Search, the folder line, the progress, Open a folder, Settings), the
// side panel (the documents by type and by folder, and those that could not be read), the panels' resizing, the error
// line, dropping a folder on the page, and the keys that open the search.

import { FAMILIES } from "../../domain/vocabulary/index.js";
import { esc, familyClass } from "../app/index.js";
import { mountSearch } from "../search/index.js";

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
  const views = { home: $("home"), graph: $("graphview"), list: $("listview") };
  const nav = $("navbar");
  nav.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-view]");
    if (b) app.setView(b.dataset.view);
  });
  app.on("view", (view) => {
    for (const [name, el] of Object.entries(views)) el.hidden = name !== view;
    for (const b of nav.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.view === view));
    document.body.classList.toggle("onhome", view === "home");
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
  for (const id of ["openbtn", "homeopenbtn"]) $(id).addEventListener("click", () => app.actions.openFolder());
  let depth = 0;
  const isFiles = (e) => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files");
  document.addEventListener("dragenter", (e) => { if (isFiles(e)) { depth++; document.body.classList.add("dragging"); } });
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

  /* errors, said once, until dismissed */
  const err = $("err");
  $("errclose").addEventListener("click", () => { err.hidden = true; });
  app.actions.error = (text) => { $("errtext").textContent = text; err.hidden = false; };

  /* the side panel */
  const side = $("side");
  const renderSide = () => {
    const c = app.corpus;
    if (!c) { side.innerHTML = ""; return; }
    const count = new Map(), folders = new Map();
    for (const d of c.docs) {
      count.set(d.family, (count.get(d.family) || 0) + 1);
      const top = d.path.includes("/") ? d.path.slice(0, d.path.indexOf("/")) : "";
      if (top) folders.set(top, (folders.get(top) || 0) + 1);
    }
    let html = `<div class="sec"><div class="sechead">${esc(app.t("side.types"))}</div>`;
    for (const f of FAMILIES) {
      if (!count.get(f)) continue;
      html += `<label class="famrow"><input type="checkbox" data-family="${f}"${app.state.families.has(f) ? " checked" : ""}><span class="dot ${familyClass(f)}"></span>${esc(app.t("family." + f))}<span class="n">${count.get(f)}</span></label>`;
    }
    html += "</div>";
    if (folders.size) {
      html += `<div class="sec"><div class="sechead">${esc(app.t("side.folders"))}</div>`;
      html += `<div class="dirrow" role="button" tabindex="0" data-folder="" aria-pressed="${!app.state.folder}">${esc(app.t("side.all"))}<span class="n">${c.docs.length}</span></div>`;
      for (const [name, n] of [...folders].sort((a, b) => a[0].localeCompare(b[0]))) {
        html += `<div class="dirrow" role="button" tabindex="0" data-folder="${esc(name)}" aria-pressed="${app.state.folder === name}" title="${esc(name)}">${esc(name)}<span class="n">${n}</span></div>`;
      }
      html += "</div>";
    }
    const unread = c.docs.map((d, i) => [d, i]).filter(([d]) => d.unreadable);
    if (unread.length) {
      html += `<div class="sec"><div class="sechead">${esc(app.t("side.unread"))} · ${unread.length}</div>`;
      for (const [d, i] of unread.slice(0, 50)) html += `<div class="dirrow" role="button" tabindex="0" data-doc="${i}" title="${esc(d.path)}"><span class="dot hollow"></span>${esc(d.name)}</div>`;
      html += "</div>";
    }
    side.innerHTML = html;
  };
  side.addEventListener("change", (e) => {
    const f = e.target.dataset && e.target.dataset.family;
    if (!f) return;
    if (e.target.checked) app.state.families.add(f); else app.state.families.delete(f);
    app.emit("filter");
  });
  const sideAct = (el) => {
    if (el.dataset.doc !== undefined) { if (app.state.view === "home") app.setView("graph"); app.select(Number(el.dataset.doc)); return; }
    app.state.folder = el.dataset.folder || "";
    app.emit("filter");
    renderSide();
  };
  side.addEventListener("click", (e) => { const el = e.target.closest(".dirrow"); if (el) sideAct(el); });
  side.addEventListener("keydown", (e) => { const el = e.target.closest(".dirrow"); if (el && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); sideAct(el); } });

  /* the panels' widths, by dragging their grips or with the arrow keys; remembered */
  const grip = (el, cssVar, sign, min, max) => {
    const root = document.documentElement;
    const saved = Number(remembered(cssVar, 0));
    if (saved) root.style.setProperty("--" + cssVar, saved + "px");
    const width = () => parseFloat(getComputedStyle(root).getPropertyValue("--" + cssVar)) || (cssVar === "sidew" ? 240 : 420);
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
  grip($("readgrip"), "readw", -1, 280, 900);

  /* the reader takes its room only while a document is open in it */
  app.on("select", (d) => { document.body.classList.toggle("noreader", d < 0); app.emit("resize"); });
  app.on("corpus", () => { renderSide(); lineText(); });
  app.on("lang", () => { renderSide(); lineText(); });
  return { openSearch, dialogSearch };
}
