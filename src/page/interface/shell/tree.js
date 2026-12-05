// SPDX-License-Identifier: Apache-2.0
// The folder tree in the side panel, folders and files: every folder of the folder opened, at every level, with how
// many documents it holds and a thin bar of their families' colours; an open folder's files under its subfolders, each
// with its heaviest words, the selected document's related files marked. Two buttons collapse every folder or expand
// every one.
//
// Picking a folder shows only what is under it, in the graph and the search; picking a file selects it. It follows the
// ARIA tree pattern: ↑ and ↓ move, → opens a folder or goes to its first child, ← closes it or goes to its parent, Home
// and End go to the first and last, Enter and Space pick. Which folders are open is remembered, by their paths.

import { FAMILIES } from "../../domain/vocabulary/index.js";
import { esc, familyClass } from "../app/index.js";

const PAD = 8, INDENT = 14;

/**
 * @typedef {{ name: string, path: string, depth: number, count: number, families: Map<string, number>,
 *   children: Map<string, TreeNode>, files: number[] }} TreeNode
 */

/**
 * The folders of a set of documents' paths, as a tree under a root of path "", each with the documents directly in it.
 * @param {{ path: string, family: string }[]} docs
 * @param {string} rootName
 * @returns {TreeNode}
 */
export function folderTree(docs, rootName) {
  const node = (name, path, depth) => ({ name, path, depth, count: 0, families: new Map(), children: new Map(), files: [] });
  const root = node(rootName, "", 0);
  docs.forEach((d, i) => {
    const parts = d.path.split("/").slice(0, -1);
    let at = root;
    const touch = (n) => { n.count++; n.families.set(d.family, (n.families.get(d.family) || 0) + 1); };
    touch(at);
    parts.forEach((p, k) => {
      if (!at.children.has(p)) at.children.set(p, node(p, parts.slice(0, k + 1).join("/"), k + 1));
      at = at.children.get(p);
      touch(at);
    });
    at.files.push(i);
  });
  return root;
}

/**
 * Mounts the tree in `host`, its collapse and expand buttons in `tools`.
 * @param {HTMLElement} host
 * @param {HTMLElement} tools
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {{ remembered: (k: string, f: string) => string, remember: (k: string, v: string) => void }} store
 */
export function mountTree(host, tools, app, store) {
  let root = null, focused = "";
  let open = new Set();
  try { open = new Set(JSON.parse(store.remembered("tree-open", "[]"))); } catch (_e) { open = new Set(); }
  const keep = () => store.remember("tree-open", JSON.stringify([...open].slice(-2000)));
  host.innerHTML = '<div class="tscroll"></div>';
  const scroll = host.querySelector(".tscroll");
  tools.innerHTML = '<button type="button" data-all="expand"></button><button type="button" data-all="collapse"></button>';
  const label = () => { for (const b of tools.querySelectorAll("button")) b.textContent = app.t("side." + b.dataset.all); };
  tools.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-all]");
    if (!b || !root) return;
    open = new Set();
    if (b.dataset.all === "expand") {
      const walk = (n) => { for (const c of n.children.values()) { open.add(c.path); walk(c); } };
      walk(root);
    }
    keep();
    render();
    /* the graph's Tree opens or folds every folder too */
    app.emit("folders", b.dataset.all);
  });

  const sorted = (n) => [...n.children.values()].sort((a, b) => a.name.localeCompare(b.name, app.lang));
  const files = (n) => n.files.filter((i) => app.visible(i)).sort((a, b) => app.corpus.docs[a].name.localeCompare(app.corpus.docs[b].name, app.lang));
  const isOpen = (n) => n === root || open.has(n.path);
  /** The rows shown, in order: { node } for a folder, { doc, depth } for a file. */
  const rows = () => {
    const out = [];
    const walk = (n) => {
      out.push({ node: n, key: n.path, depth: n.depth });
      if (!isOpen(n)) return;
      for (const c of sorted(n)) walk(c);
      for (const i of files(n)) out.push({ doc: i, key: "#" + i, depth: n.depth + 1 });
    };
    if (root) walk(root);
    return out;
  };
  const bar = (n) => {
    const parts = FAMILIES.filter((f) => n.families.get(f)).map((f) => `<i class="f-${f}" style="flex:${n.families.get(f)}"></i>`).join("");
    return `<span class="tbar" aria-hidden="true">${parts}</span>`;
  };

  const render = () => {
    if (!root) { scroll.innerHTML = ""; return; }
    const sel = app.state.folder, doc = app.state.selected, c = app.corpus;
    const near = new Set(doc >= 0 ? c.neighbours(doc).map((x) => x.doc) : []);
    const html = [];
    const item = (n) => {
      const kids = n.children.size > 0 || n.files.length > 0;
      const expanded = isOpen(n);
      const label = n === root ? n.name || app.t("side.all") : n.name;
      const more = `<button type="button" class="tmore" tabindex="-1" aria-label="${esc(app.t("tree.menu", { name: label }))}">⋯</button>`;
      html.push(`<li role="treeitem" data-path="${esc(n.path)}" aria-level="${n.depth + 1}" aria-selected="${n.path === sel}"${kids && n !== root ? ` aria-expanded="${expanded}"` : ""} tabindex="${n.path === focused ? 0 : -1}">` +
        `<div class="trow" style="padding-left:${PAD + n.depth * INDENT}px"><span class="tchev" aria-hidden="true">${kids && n !== root ? (expanded ? "▾" : "▸") : ""}</span>` +
        `<span class="tname" title="${esc(n.path || label)}">${esc(label)}</span>${bar(n)}<span class="n">${n.count.toLocaleString(app.lang)}</span>${more}</div>`);
      if (expanded) {
        html.push('<ul role="group">');
        for (const k of sorted(n)) item(k);
        for (const i of files(n)) {
          const d = c.docs[i], key = "#" + i;
          const words = d.unreadable ? "" : app.keywords(i, 2).map(([t]) => `<span>${esc(t)}</span>`).join("");
          html.push(`<li role="treeitem" class="tfile${near.has(i) ? " near" : ""}" data-doc="${i}" data-path="${key}" aria-level="${n.depth + 2}" aria-selected="${i === doc}" tabindex="${key === focused ? 0 : -1}">` +
            `<div class="trow" style="padding-left:${PAD + (n.depth + 1) * INDENT}px"><span class="dot ${familyClass(d.family)}${d.unreadable ? " hollow" : ""}" aria-hidden="true"></span>` +
            `<span class="tname" title="${esc(d.path)}">${esc(d.name)}</span><span class="tkw" aria-hidden="true">${words}</span><button type="button" class="tmore" tabindex="-1" aria-label="${esc(app.t("tree.menu", { name: d.name }))}">⋯</button></div></li>`);
        }
        html.push("</ul>");
      }
      html.push("</li>");
    };
    item(root);
    scroll.innerHTML = `<ul class="ftree" role="tree" aria-label="${esc(app.t("side.folders"))}">${html.join("")}</ul>`;
  };
  const nodeAt = (path) => {
    if (!root) return null;
    if (!path) return root;
    let n = root;
    for (const p of path.split("/")) { n = n.children.get(p); if (!n) return null; }
    return n;
  };
  const focus = (key) => {
    focused = key;
    render();
    const el = scroll.querySelector(`li[data-path="${CSS.escape(key)}"]`);
    if (el) el.focus();
  };
  const pick = (key) => {
    focused = key;
    if (key.startsWith("#")) {
      const i = Number(key.slice(1));
      if (app.state.view !== "graph") app.setView("graph");
      app.select(i);
      return;
    }
    app.state.folder = key;
    app.emit("filter");
    render();
  };
  const toggle = (path, to) => {
    const n = nodeAt(path);
    if (!n || n === root || !(n.children.size || n.files.length)) return;
    const want = to ?? !open.has(path);
    if (want) open.add(path); else open.delete(path);
    keep();
    render();
  };

  /* a row's menu, by a right click, its ⋯, or the context-menu key: open in Explorer (its path copied: a page cannot
     start Explorer), copy the path, show only this folder, fold or unfold, and where the opened folder is on the disk */
  const menu = document.createElement("div");
  menu.className = "tmenu";
  menu.setAttribute("role", "menu");
  menu.hidden = true;
  document.body.appendChild(menu);
  let menuKey = "";
  const closeMenu = () => { menu.hidden = true; menuKey = ""; };
  const pathOfKey = (key) => (key.startsWith("#") ? app.corpus.docs[Number(key.slice(1))].path : key);
  const openMenu = (key, x, y) => {
    menuKey = key;
    const file = key.startsWith("#"), n = file ? null : nodeAt(key), label = app.actions.rootOf ? app.actions.rootOf(pathOfKey(key) || "").label || app.state.folderName : app.state.folderName;
    const item = (act, text) => `<button type="button" role="menuitem" data-menu="${act}">${esc(text)}</button>`;
    menu.innerHTML = item("explorer", app.t(file ? "tree.menu.explorerFile" : "tree.menu.explorer")) + item("copy", app.t("tree.menu.copy")) +
      (file ? item("open", app.t("reader.openFile")) : item("only", app.t("tree.menu.only")) + (n && n !== root && (n.children.size || n.files.length) ? item(open.has(key) ? "fold" : "unfold", app.t(open.has(key) ? "tree.menu.fold" : "tree.menu.unfold")) : "")) +
      `<div class="tmsep"></div>` + item("where", app.t("tree.menu.where", { name: label })) +
      `<p class="tmnote">${esc(app.actions.diskLocation && app.actions.diskLocation(label) ? app.actions.diskLocation(label) : app.t("tree.where.unknown"))}</p>`;
    menu.hidden = false;
    const r = menu.getBoundingClientRect();
    menu.style.left = Math.min(x, window.innerWidth - r.width - 8) + "px";
    menu.style.top = Math.min(y, window.innerHeight - r.height - 8) + "px";
    menu.querySelector("button")?.focus();
  };
  const copyText = async (text, said) => {
    try { await navigator.clipboard.writeText(text); app.actions.notice(app.t(said, { path: text })); } catch (_e) { app.actions.notice(app.t("tree.copyBy", { path: text })); }
  };
  menu.addEventListener("click", async (e) => {
    const b = e.target.closest("button[data-menu]");
    if (!b) return;
    const key = menuKey, act = b.dataset.menu, path = pathOfKey(key);
    if (act === "where") {
      const { label } = app.actions.rootOf(path);
      menu.innerHTML = `<label class="tmwhere"><span>${esc(app.t("tree.where.ask", { name: label }))}</span><input type="text" value="${esc(app.actions.diskLocation(label))}" placeholder="D:\\공유\\${esc(label)}"></label><div class="tmacts"><button type="button" data-where-save>${esc(app.t("tree.where.save"))}</button></div>`;
      const inp = menu.querySelector("input");
      inp.focus();
      const save = () => { app.actions.setDiskLocation(label, inp.value); closeMenu(); app.actions.notice(app.t("tree.where.saved", { name: label, at: app.actions.diskLocation(label) || "—" })); };
      menu.querySelector("[data-where-save]").addEventListener("click", save);
      inp.addEventListener("keydown", (ev) => { if (ev.key === "Enter") save(); if (ev.key === "Escape") closeMenu(); });
      return;
    }
    closeMenu();
    const full = app.actions.diskPath(path), known = !!app.actions.diskLocation(app.actions.rootOf(path).label);
    if (act === "explorer") await copyText(full, known ? "tree.copied.explorer" : "tree.copied.explorerNoWhere");
    else if (act === "copy") await copyText(full, "tree.copied");
    else if (act === "open") { app.select(Number(key.slice(1))); }
    else if (act === "only") pick(key);
    else if (act === "fold" || act === "unfold") toggle(key, act === "unfold");
  });
  document.addEventListener("mousedown", (e) => { if (!menu.hidden && !menu.contains(e.target)) closeMenu(); });
  document.addEventListener("keydown", (e) => { if (!menu.hidden && e.key === "Escape") closeMenu(); });
  /* it floats where its row was: a scroll of the list (or the page, or a resize) leaves it nowhere, so it closes */
  scroll.addEventListener("scroll", () => { if (!menu.hidden) closeMenu(); }, { passive: true });
  window.addEventListener("resize", () => { if (!menu.hidden) closeMenu(); });
  document.addEventListener("wheel", (e) => { if (!menu.hidden && !menu.contains(e.target)) closeMenu(); }, { passive: true });
  scroll.addEventListener("contextmenu", (e) => {
    const li = e.target.closest("li[role=treeitem]");
    if (!li || !app.corpus) return;
    e.preventDefault();
    openMenu(li.dataset.path, e.clientX, e.clientY);
  });

  scroll.addEventListener("click", (e) => {
    const li = e.target.closest("li[role=treeitem]");
    if (!li) return;
    if (e.target.closest(".tmore")) { const r = e.target.getBoundingClientRect(); openMenu(li.dataset.path, r.left, r.bottom + 2); return; }
    /* a click counts on the name (or its dot, or the fold mark), not on the empty rest of the row */
    if (!e.target.closest(".tname, .tchev, .dot")) return;
    const key = li.dataset.path;
    if (e.target.closest(".tchev")) { toggle(key); focus(key); return; }
    pick(key);
    scroll.querySelector(`li[data-path="${CSS.escape(key)}"]`)?.focus();
  });
  scroll.addEventListener("dblclick", (e) => {
    const li = e.target.closest("li[role=treeitem]");
    if (li && !li.dataset.doc) toggle(li.dataset.path);
  });
  scroll.addEventListener("keydown", (e) => {
    const li = e.target.closest("li[role=treeitem]");
    if (!li) return;
    const key = li.dataset.path, list = rows(), at = list.findIndex((r) => r.key === key), r = list[at];
    const go = (m) => { if (m) { e.preventDefault(); focus(m.key); } };
    const n = r && r.node;
    if (e.key === "ArrowDown") go(list[at + 1]);
    else if (e.key === "ArrowUp") go(list[at - 1]);
    else if (e.key === "Home") go(list[0]);
    else if (e.key === "End") go(list[list.length - 1]);
    else if (e.key === "ArrowRight") {
      e.preventDefault();
      if (n && n !== root && !open.has(n.path) && (n.children.size || n.files.length)) { toggle(n.path, true); focus(n.path); } else if (n) go(list[at + 1] && list[at + 1].depth > n.depth ? list[at + 1] : null);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      if (n && n !== root && open.has(n.path)) { toggle(n.path, false); focus(n.path); } else {
        for (let k = at - 1; k >= 0; k--) if (list[k].node && list[k].depth < r.depth) { focus(list[k].key); break; }
      }
    } else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(key); focus(key); } else if (e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey)) {
      e.preventDefault();
      const rr = li.querySelector(".trow").getBoundingClientRect();
      openMenu(key, rr.left + 40, rr.bottom);
    }
  });
  /* a document selected elsewhere is shown here: its folders opened, its row in view */
  app.on("select", (i) => {
    if (i >= 0 && root) {
      const parts = app.corpus.docs[i].path.split("/").slice(0, -1);
      let changed = false;
      parts.forEach((_p, k) => { const path = parts.slice(0, k + 1).join("/"); if (!open.has(path)) { open.add(path); changed = true; } });
      if (changed) keep();
    }
    render();
    if (i >= 0) scroll.querySelector(`li[data-doc="${i}"] > .trow`)?.scrollIntoView({ block: "center" });
  });
  app.on("corpus", () => {
    root = app.corpus ? folderTree(app.corpus.docs, app.state.folderName) : null;
    focused = "";
    render();
  });
  for (const ev of ["edges", "filter"]) app.on(ev, render);
  app.on("lang", () => { label(); render(); });
  app.on("privacy", () => render());
  label();
  return { tree: () => root };
}
