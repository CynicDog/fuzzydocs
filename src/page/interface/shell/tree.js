// SPDX-License-Identifier: Apache-2.0
// The folder tree in the side panel: every folder of the folder opened, at every level, each with how many documents
// it holds (its subfolders' too) and a thin bar of its documents' families in their colours. Picking a folder shows
// only what is under it, in the graph, the list and the search. It follows the ARIA tree pattern: ↑ and ↓ move, → opens
// a folder or goes to its first child, ← closes it or goes to its parent, Home and End go to the first and last,
// Enter and Space pick. Which folders are open is remembered, by their paths.

import { FAMILIES } from "../../domain/vocabulary/index.js";
import { esc } from "../app/index.js";

/**
 * @typedef {{ name: string, path: string, depth: number, count: number, families: Map<string, number>, children: Map<string, TreeNode> }} TreeNode
 */

/**
 * The folders of a set of documents' paths, as a tree under a root of path "".
 * @param {{ path: string, family: string }[]} docs
 * @param {string} rootName
 * @returns {TreeNode}
 */
export function folderTree(docs, rootName) {
  const node = (name, path, depth) => ({ name, path, depth, count: 0, families: new Map(), children: new Map() });
  const root = node(rootName, "", 0);
  for (const d of docs) {
    const parts = d.path.split("/").slice(0, -1);
    let at = root;
    const touch = (n) => { n.count++; n.families.set(d.family, (n.families.get(d.family) || 0) + 1); };
    touch(at);
    parts.forEach((p, i) => {
      if (!at.children.has(p)) at.children.set(p, node(p, parts.slice(0, i + 1).join("/"), i + 1));
      at = at.children.get(p);
      touch(at);
    });
  }
  return root;
}

/**
 * Mounts the tree in `host`.
 * @param {HTMLElement} host
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {{ remembered: (k: string, f: string) => string, remember: (k: string, v: string) => void }} store
 */
export function mountTree(host, app, store) {
  let root = null, focused = "";
  let open = new Set();
  try { open = new Set(JSON.parse(store.remembered("tree-open", "[]"))); } catch (_e) { open = new Set(); }
  const keep = () => store.remember("tree-open", JSON.stringify([...open].slice(-500)));

  /** The folders shown, in order: the root, then each open folder's children, by name. */
  const shown = () => {
    const out = [];
    const walk = (n) => {
      out.push(n);
      if (n === root || open.has(n.path)) for (const c of sorted(n)) walk(c);
    };
    if (root) walk(root);
    return out;
  };
  const sorted = (n) => [...n.children.values()].sort((a, b) => a.name.localeCompare(b.name, app.lang));
  const bar = (n) => {
    const parts = FAMILIES.filter((f) => n.families.get(f)).map((f) => `<i class="f-${f}" style="flex:${n.families.get(f)}"></i>`).join("");
    return `<span class="tbar" aria-hidden="true">${parts}</span>`;
  };

  const render = () => {
    if (!root) { host.innerHTML = ""; return; }
    const sel = app.state.folder;
    const html = [];
    const item = (n) => {
      const kids = n.children.size > 0;
      const expanded = n === root || open.has(n.path);
      const label = n === root ? n.name || app.t("side.all") : n.name;
      html.push(`<li role="treeitem" data-path="${esc(n.path)}" aria-level="${n.depth + 1}" aria-selected="${n.path === sel}"${kids && n !== root ? ` aria-expanded="${expanded}"` : ""} tabindex="${n.path === focused ? 0 : -1}">` +
        `<div class="trow" style="padding-left:${8 + n.depth * 14}px"><span class="tchev" aria-hidden="true">${kids && n !== root ? (expanded ? "▾" : "▸") : ""}</span>` +
        `<span class="tname" title="${esc(n.path || label)}">${esc(label)}</span>${bar(n)}<span class="n">${n.count.toLocaleString(app.lang)}</span>` +
        `<button type="button" class="tnew" data-new="${esc(n.path)}" tabindex="-1" title="${esc(app.t("write.newIn", { folder: label }))}" aria-label="${esc(app.t("write.newIn", { folder: label }))}">+</button></div>`);
      if (kids && expanded) {
        html.push('<ul role="group">');
        for (const c of sorted(n)) item(c);
        html.push("</ul>");
      }
      html.push("</li>");
    };
    item(root);
    host.innerHTML = `<ul class="ftree" role="tree" aria-label="${esc(app.t("side.folders"))}">${html.join("")}</ul>`;
  };
  const nodeAt = (path) => {
    if (!root) return null;
    if (!path) return root;
    let n = root;
    for (const p of path.split("/")) { n = n.children.get(p); if (!n) return null; }
    return n;
  };
  const focus = (path) => {
    focused = path;
    render();
    const el = host.querySelector(`li[data-path="${CSS.escape(path)}"]`);
    if (el) el.focus();
  };
  const pick = (path) => {
    app.state.folder = path;
    focused = path;
    app.emit("filter");
    render();
  };
  const toggle = (path, to) => {
    const n = nodeAt(path);
    if (!n || n === root || !n.children.size) return;
    const want = to ?? !open.has(path);
    if (want) open.add(path); else open.delete(path);
    keep();
    render();
  };

  host.addEventListener("click", (e) => {
    const plus = e.target.closest("button[data-new]");
    if (plus && app.actions.openWrite) { app.actions.openWrite({ folder: plus.dataset.new }); return; }
    const li = e.target.closest("li[role=treeitem]");
    if (!li) return;
    const path = li.dataset.path;
    if (e.target.closest(".tchev")) { toggle(path); focus(path); return; }
    pick(path);
    host.querySelector(`li[data-path="${CSS.escape(path)}"]`)?.focus();
  });
  host.addEventListener("dblclick", (e) => {
    const li = e.target.closest("li[role=treeitem]");
    if (li) toggle(li.dataset.path);
  });
  host.addEventListener("keydown", (e) => {
    const li = e.target.closest("li[role=treeitem]");
    if (!li) return;
    const path = li.dataset.path, list = shown(), at = list.findIndex((n) => n.path === path), n = list[at];
    const go = (m) => { if (m) { e.preventDefault(); focus(m.path); } };
    if (e.key === "ArrowDown") go(list[at + 1]);
    else if (e.key === "ArrowUp") go(list[at - 1]);
    else if (e.key === "Home") go(list[0]);
    else if (e.key === "End") go(list[list.length - 1]);
    else if (e.key === "ArrowRight") {
      e.preventDefault();
      if (n.children.size && n !== root && !open.has(n.path)) { toggle(n.path, true); focus(n.path); } else go(list[at + 1] && list[at + 1].depth > n.depth ? list[at + 1] : null);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      if (n !== root && open.has(n.path)) { toggle(n.path, false); focus(n.path); } else if (n.depth > 0) focus(n.path.includes("/") ? n.path.slice(0, n.path.lastIndexOf("/")) : "");
    } else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(path); focus(path); }
  });

  app.on("corpus", () => {
    root = app.corpus ? folderTree(app.corpus.docs, app.state.folderName) : null;
    focused = "";
    render();
  });
  app.on("lang", render);
  return { tree: () => root };
}
