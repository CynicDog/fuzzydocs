// SPDX-License-Identifier: Apache-2.0
// The folder tree in the side panel, with the files in it and the relations between them (after D3's indented tree
// and its arc diagram): every folder of the folder opened, at every level, with how many documents it holds and a thin
// bar of their families' colours; an open folder's files under its subfolders, each with its heaviest words; and in a
// gutter on the left, an arc between every two related rows, bulging the farther apart they are. A file in a closed
// folder is drawn at its folder's row. The selected document's arcs, or a search's, are lit.
//
// It opens fitted: its rows as tall as lets them all be seen, their names hidden when too small to read. − and + make
// the rows smaller or larger (the tree then scrolls), Fit fits it again; it is never dragged about.
//
// Picking a folder shows only what is under it, in the graph and the search; picking a file selects it. It follows the
// ARIA tree pattern: ↑ and ↓ move, → opens a folder or goes to its first child, ← closes it or goes to its parent, Home
// and End go to the first and last, Enter and Space pick. Which folders are open is remembered, by their paths.

import { FAMILIES } from "../../domain/vocabulary/index.js";
import { esc, familyClass } from "../app/index.js";

const ROW = 24, ROW_MIN = 4, ROW_MAX = 44, READABLE = 13, GUTTER = 46, INDENT = 13;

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
 * Mounts the tree in `host`, its zoom buttons in `tools`.
 * @param {HTMLElement} host
 * @param {HTMLElement} tools
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {{ remembered: (k: string, f: string) => string, remember: (k: string, v: string) => void }} store
 */
export function mountTree(host, tools, app, store) {
  let root = null, focused = "", rowH = ROW, fitted = true;
  let open = new Set();
  try { open = new Set(JSON.parse(store.remembered("tree-open", "[]"))); } catch (_e) { open = new Set(); }
  const keep = () => store.remember("tree-open", JSON.stringify([...open].slice(-500)));
  host.innerHTML = '<div class="tscroll"></div><canvas class="tarcs" aria-hidden="true"></canvas>';
  const scroll = host.querySelector(".tscroll"), canvas = host.querySelector("canvas"), ctx = canvas.getContext("2d");
  tools.innerHTML = '<button type="button" data-z="out">−</button><button type="button" data-z="in">+</button><button type="button" data-z="fit"></button>';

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
    if (!root) { scroll.innerHTML = ""; draw(); return; }
    const sel = app.state.folder, doc = app.state.selected, c = app.corpus;
    const near = new Set(doc >= 0 ? c.neighbours(doc).map((x) => x.doc) : []);
    const html = [];
    const item = (n) => {
      const kids = n.children.size > 0 || n.files.length > 0;
      const expanded = isOpen(n);
      const label = n === root ? n.name || app.t("side.all") : n.name;
      html.push(`<li role="treeitem" data-path="${esc(n.path)}" aria-level="${n.depth + 1}" aria-selected="${n.path === sel}"${kids && n !== root ? ` aria-expanded="${expanded}"` : ""} tabindex="${n.path === focused ? 0 : -1}">` +
        `<div class="trow" style="padding-left:${GUTTER + n.depth * INDENT}px"><span class="tchev" aria-hidden="true">${kids && n !== root ? (expanded ? "▾" : "▸") : ""}</span>` +
        `<span class="tname" title="${esc(n.path || label)}">${esc(label)}</span>${bar(n)}<span class="n">${n.count.toLocaleString(app.lang)}</span></div>`);
      if (expanded) {
        html.push('<ul role="group">');
        for (const k of sorted(n)) item(k);
        for (const i of files(n)) {
          const d = c.docs[i], key = "#" + i;
          const words = d.unreadable ? "" : c.keywords(i, 2).map(([t]) => `<span>${esc(t)}</span>`).join("");
          html.push(`<li role="treeitem" class="tfile${near.has(i) ? " near" : ""}" data-doc="${i}" data-path="${key}" aria-level="${n.depth + 2}" aria-selected="${i === doc}" tabindex="${key === focused ? 0 : -1}">` +
            `<div class="trow" style="padding-left:${GUTTER + (n.depth + 1) * INDENT}px"><span class="dot ${familyClass(d.family)}${d.unreadable ? " hollow" : ""}" aria-hidden="true"></span>` +
            `<span class="tname" title="${esc(d.path)}">${esc(d.name)}</span><span class="tkw" aria-hidden="true">${words}</span></div></li>`);
        }
        html.push("</ul>");
      }
      html.push("</li>");
    };
    item(root);
    scroll.innerHTML = `<ul class="ftree" role="tree" aria-label="${esc(app.t("side.folders"))}">${html.join("")}</ul>`;
    size();
  };
  /* the rows' height: fitted to the panel, or as − and + left it */
  const size = () => {
    const n = Math.max(1, rows().length);
    if (fitted) rowH = Math.max(ROW_MIN, Math.min(ROW, Math.floor((scroll.clientHeight - 4) / n)));
    host.style.setProperty("--tr", rowH + "px");
    host.classList.toggle("tiny", rowH < READABLE);
    tools.querySelector('[data-z="fit"]').setAttribute("aria-pressed", String(fitted));
    draw();
  };

  /* the arcs: between the rows the two ends of every relation are shown at */
  const rowOfDoc = () => {
    const at = new Map();
    if (!root) return at;
    app.corpus.docs.forEach((d, i) => {
      if (!app.visible(i)) return;
      const parts = d.path.split("/").slice(0, -1);
      let n = root, key = "#" + i;
      for (const p of parts) {
        n = n.children.get(p);
        if (!n) break;
        if (!open.has(n.path)) { key = n.path; break; }
      }
      at.set(i, key);
    });
    return at;
  };
  function draw() {
    const w = GUTTER, h = scroll.clientHeight, dpr = window.devicePixelRatio || 1;
    canvas.style.height = h + "px";
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!root || !app.corpus) return;
    const cs = getComputedStyle(document.documentElement), colour = (v) => cs.getPropertyValue(v).trim();
    const ink = colour("--dim"), accent = colour("--accent");
    const y = new Map(), top = scroll.scrollTop;
    for (const el of scroll.querySelectorAll("li[role=treeitem] > .trow")) y.set(el.parentElement.dataset.path, el.offsetTop + el.offsetHeight / 2 - top);
    const at = rowOfDoc(), sel = app.state.selected, m = app.state.matches;
    const pairs = new Map();
    for (const e of app.corpus.edges) {
      const ka = at.get(e.a), kb = at.get(e.b);
      if (ka === undefined || kb === undefined || ka === kb) continue;
      const lit = sel >= 0 ? e.a === sel || e.b === sel : m ? m.has(e.a) && m.has(e.b) : false;
      const key = ka < kb ? ka + "\n" + kb : kb + "\n" + ka;
      const p = pairs.get(key) || { ya: y.get(ka), yb: y.get(kb), w: 0, lit: false };
      p.w = Math.max(p.w, e.weight);
      p.lit = p.lit || lit;
      pairs.set(key, p);
    }
    const focus = sel >= 0 || !!m;
    const list = [...pairs.values()].filter((p) => p.ya !== undefined && p.yb !== undefined && !(Math.max(p.ya, p.yb) < 0 || Math.min(p.ya, p.yb) > h));
    list.sort((a, b) => Number(a.lit) - Number(b.lit));
    const rail = w - 3;
    for (const p of list) {
      const bulge = Math.min(rail - 2, Math.abs(p.yb - p.ya) * 0.45 + 4);
      ctx.beginPath();
      ctx.moveTo(rail, p.ya);
      ctx.bezierCurveTo(rail - bulge, p.ya, rail - bulge, p.yb, rail, p.yb);
      ctx.strokeStyle = p.lit ? accent : ink;
      ctx.globalAlpha = p.lit ? 0.9 : focus ? 0.07 : 0.1 + 0.35 * p.w;
      ctx.lineWidth = p.lit ? 1.2 + 1.6 * p.w : 0.6 + 1.2 * p.w;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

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

  scroll.addEventListener("click", (e) => {
    const li = e.target.closest("li[role=treeitem]");
    if (!li) return;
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
    } else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(key); focus(key); }
  });
  scroll.addEventListener("scroll", draw, { passive: true });
  tools.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-z]");
    if (!b) return;
    if (b.dataset.z === "fit") fitted = true;
    else { fitted = false; rowH = Math.max(ROW_MIN, Math.min(ROW_MAX, Math.round(rowH * (b.dataset.z === "in" ? 1.3 : 1 / 1.3)))); }
    size();
  });
  const label = () => {
    const [out, inn, fit] = tools.querySelectorAll("button");
    out.setAttribute("aria-label", app.t("graph.zoomOut"));
    inn.setAttribute("aria-label", app.t("graph.zoomIn"));
    fit.textContent = app.t("graph.fit");
  };
  /* a document selected elsewhere is shown here: its folders opened, its row in view */
  app.on("select", (i) => {
    if (i >= 0 && root) {
      const parts = app.corpus.docs[i].path.split("/").slice(0, -1);
      let changed = false;
      parts.forEach((_p, k) => { const path = parts.slice(0, k + 1).join("/"); if (!open.has(path)) { open.add(path); changed = true; } });
      if (changed) keep();
    }
    render();
    if (i >= 0) scroll.querySelector(`li[data-doc="${i}"] > .trow`)?.scrollIntoView({ block: "nearest" });
  });
  app.on("corpus", () => {
    root = app.corpus ? folderTree(app.corpus.docs, app.state.folderName) : null;
    focused = "";
    fitted = true;
    render();
  });
  for (const ev of ["edges", "filter", "query"]) app.on(ev, render);
  app.on("look", draw);
  app.on("lang", () => { label(); render(); });
  new ResizeObserver(() => size()).observe(scroll);
  label();
  return { tree: () => root };
}
