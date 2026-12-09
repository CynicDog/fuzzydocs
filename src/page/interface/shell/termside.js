// SPDX-License-Identifier: Apache-2.0
// The business terms in the side panel, beside the folders: the dictionary in use by its groups (its levels, folding),
// each term with how many documents hold one of its names. A term picked lights its documents on the graph; a group
// picked lights its terms' documents together; picked again, the light goes out. A term's ⋯ (or a right click, or the
// context-menu key) opens its menu: its page in Voca, its documents lit, its name copied; the menu closes on a scroll.

import { comparePaths } from "../../domain/glossary/index.js";
import { FAMILIES } from "../../domain/vocabulary/index.js";
import { esc, termDocs } from "../app/index.js";

const SIDE_PAD = 8, SIDE_INDENT = 14;

/**
 * @param {HTMLElement} host
 * @param {ReturnType<import("../app/app.js").createApp>} app
 */
export function mountTermSide(host, app) {
  const open = new Set();
  /* every group open at first, until the person folds one or folds them all */
  let made = null, lit = "", touched = false;
  const allGroups = () => {
    const g = app.state.glossary, out = new Set();
    if (g) for (const t of g.terms) for (let d = 1; d <= t.path.length; d++) out.add(t.path.slice(0, d).join("\u001f"));
    return out;
  };
  /* the documents each term's names are found in (interface/app/termdocs.js), as a set a term */
  const docsOf = () => {
    const docs = termDocs(app);
    if (!docs) return null;
    if (made && made.docs === docs) return made.by;
    made = { docs, by: new Map([...docs].map(([id, m]) => [id, new Set(m.keys())])) };
    return made.by;
  };
  /* a row's documents by their kinds of file: a thin bar of their colours, as the folder tree has */
  const famBar = (set) => {
    const n = new Map();
    for (const d of set) { const f = app.corpus.docs[d].family; n.set(f, (n.get(f) || 0) + 1); }
    return `<span class="tsfam" aria-hidden="true">${FAMILIES.filter((f) => n.get(f)).map((f) => `<i class="f-${f}" style="flex:${n.get(f)}"></i>`).join("")}</span>`;
  };
  const render = () => {
    const g = app.state.glossary, by = docsOf();
    if (!touched) for (const p of allGroups()) open.add(p);
    if (!g || !by) { host.innerHTML = `<p class="tsnone">${esc(app.t(g ? "terms.openFolder" : "side.noDict"))}</p>`; return; }
    /* the terms under their groups, a level at a time */
    const groups = new Map();
    for (const t of g.terms) { const k = t.path.join("\u001f"); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); }
    const rows = [], shownAt = new Set();
    const groupDocs = (prefix) => { const set = new Set(); for (const t of g.terms) if (t.path.slice(0, prefix.length).join("\u001f") === prefix.join("\u001f")) for (const d of by.get(t.id)) set.add(d); return set; };
    for (const [key, terms] of [...groups].sort((a, b) => comparePaths(a[0].split("\u001f"), b[0].split("\u001f")))) {
      const path = key ? key.split("\u001f") : [];
      for (let d = 0; d < path.length; d++) {
        const p = path.slice(0, d + 1).join("\u001f");
        if (shownAt.has(p)) continue;
        shownAt.add(p);
        if (!path.slice(0, d).every((_x, k) => open.has(path.slice(0, k + 1).join("\u001f")))) continue;
        const gd = groupDocs(path.slice(0, d + 1)), n = gd.size;
        rows.push(`<div class="tsrow tsgroup${lit === "g:" + p ? " lit" : ""}" role="treeitem" tabindex="0" aria-level="${d + 1}" aria-expanded="${open.has(p)}" data-tsgroup="${esc(p)}" style="padding-left:${SIDE_PAD + d * SIDE_INDENT}px"><span class="tschev" data-tsfold="${esc(p)}">${open.has(p) ? "▾" : "▸"}</span><span class="tsname">${esc(path[d])}</span>${famBar(gd)}<span class="tsn">${n}</span></div>`);
      }
      if (!path.every((_x, k) => open.has(path.slice(0, k + 1).join("\u001f")))) continue;
      for (const t of terms) {
        const n = by.get(t.id).size;
        rows.push(`<div class="tsrow tsterm${n ? "" : " none"}${lit === "t:" + t.id ? " lit" : ""}" role="treeitem" tabindex="0" aria-level="${path.length + 1}" data-tsterm="${t.id}" style="padding-left:${SIDE_PAD + path.length * SIDE_INDENT + 12}px"><span class="tsname">${esc(t.name)}</span>${t.standard && t.standard[0] ? `<span class="tsstd">${esc(t.standard[0])}</span>` : ""}${famBar(by.get(t.id))}<span class="tsn">${n}</span><button type="button" class="tmore" tabindex="-1" data-tsmore="${t.id}" aria-label="${esc(app.t("tree.menu", { name: t.name }))}">⋯</button></div>`);
      }
    }
    host.innerHTML = `<div class="tsscroll" role="tree" aria-label="${esc(app.t("side.terms"))}">${rows.join("")}</div>`;
  };
  /* a term's menu: its page, its documents lit or let go, its name copied */
  const menu = document.createElement("div");
  menu.className = "tmenu";
  menu.setAttribute("role", "menu");
  menu.hidden = true;
  document.body.appendChild(menu);
  let menuTerm = -1;
  const closeMenu = () => { menu.hidden = true; menuTerm = -1; };
  const openMenu = (id, x, y) => {
    const t = app.state.glossary && app.state.glossary.terms.find((x2) => x2.id === id);
    if (!t) return;
    menuTerm = id;
    const item = (act, text) => `<button type="button" role="menuitem" data-tsmenu="${act}">${esc(text)}</button>`;
    menu.innerHTML = `<p class="tmnote">${esc(t.name)}</p>` + item("page", app.t("term.menu.page")) + item("light", app.t(lit === "t:" + id ? "term.menu.unlight" : "term.menu.light")) + item("copy", app.t("term.menu.copy"));
    menu.hidden = false;
    const r = menu.getBoundingClientRect();
    menu.style.left = Math.min(x, window.innerWidth - r.width - 8) + "px";
    menu.style.top = Math.min(y, window.innerHeight - r.height - 8) + "px";
    menu.querySelector("button")?.focus();
  };
  /* a term lit, or let go: its documents on the graph */
  const lightTerm = (t) => {
    const by = docsOf();
    if (lit === "t:" + t.id) { lit = ""; app.setQuery("", null); } else { lit = "t:" + t.id; app.setQuery(t.name, new Set(by.get(t.id)), { reveal: true }); }
    render();
  };
  menu.addEventListener("click", async (e) => {
    const b = e.target.closest("button[data-tsmenu]");
    if (!b) return;
    const t = app.state.glossary && app.state.glossary.terms.find((x) => x.id === menuTerm);
    closeMenu();
    if (!t) return;
    if (b.dataset.tsmenu === "page") { app.setView("terms"); app.actions.openTerm(t.id); }
    else if (b.dataset.tsmenu === "light") lightTerm(t);
    else { try { await navigator.clipboard.writeText(t.name); app.actions.notice(app.t("term.copied", { name: t.name })); } catch (_e) { app.actions.notice(t.name); } }
  });
  document.addEventListener("mousedown", (e) => { if (!menu.hidden && !menu.contains(e.target)) closeMenu(); });
  document.addEventListener("keydown", (e) => { if (!menu.hidden && e.key === "Escape") closeMenu(); });
  /* it floats where its row was: a scroll of the list (scroll events do not bubble: caught on the way down), the wheel
     anywhere else, or a resize leaves it nowhere, so it closes */
  host.addEventListener("scroll", () => { if (!menu.hidden) closeMenu(); }, { capture: true, passive: true });
  document.addEventListener("wheel", (e) => { if (!menu.hidden && !menu.contains(e.target)) closeMenu(); }, { passive: true });
  window.addEventListener("resize", () => { if (!menu.hidden) closeMenu(); });
  host.addEventListener("contextmenu", (e) => {
    const row = e.target.closest("[data-tsterm]");
    if (!row) return;
    e.preventDefault();
    openMenu(Number(row.dataset.tsterm), e.clientX, e.clientY);
  });

  host.addEventListener("click", (e) => {
    const more = e.target.closest("[data-tsmore]");
    if (more) { e.stopPropagation(); const r = more.getBoundingClientRect(); if (menuTerm === Number(more.dataset.tsmore) && !menu.hidden) closeMenu(); else openMenu(Number(more.dataset.tsmore), r.left, r.bottom + 4); return; }
    const fold = e.target.closest("[data-tsfold]");
    if (fold) { touched = true; const p = fold.dataset.tsfold; if (open.has(p)) open.delete(p); else open.add(p); render(); return; }
    const by = docsOf(), g = app.state.glossary;
    if (!by || !g) return;
    const tr = e.target.closest("[data-tsterm]");
    if (tr) { lightTerm(g.terms.find((x) => x.id === Number(tr.dataset.tsterm))); return; }
    const gr = e.target.closest("[data-tsgroup]");
    if (gr) {
      const p = gr.dataset.tsgroup, prefix = p.split("\u001f");
      if (lit === "g:" + p) { lit = ""; app.setQuery("", null); render(); return; }
      const set = new Set();
      for (const t of g.terms) if (t.path.slice(0, prefix.length).join("\u001f") === p) for (const d of by.get(t.id)) set.add(d);
      lit = "g:" + p;
      if (!open.has(p)) open.add(p);
      app.setQuery(prefix[prefix.length - 1], set, { reveal: true });
      render();
    }
  });
  host.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target.closest("[data-tsterm], [data-tsgroup]")) { e.preventDefault(); e.target.click(); }
    /* the context-menu key (or Shift+F10) on a term: its menu */
    const row = e.target.closest("[data-tsterm]");
    if (row && (e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey))) { e.preventDefault(); const r = row.getBoundingClientRect(); openMenu(Number(row.dataset.tsterm), r.left + 24, r.bottom); }
  });
  app.on("query", (q) => { if (!q && lit) { lit = ""; if (!host.hidden) render(); } });
  return {
    render,
    forget() { made = null; },
    /** Every group opened, or every one folded. */
    all(openAll) { touched = true; open.clear(); if (openAll) for (const p of allGroups()) open.add(p); render(); },
  };
}
