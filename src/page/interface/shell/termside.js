// SPDX-License-Identifier: Apache-2.0
// The business terms in the side panel, beside the folders: the dictionary in use by its groups (its levels, folding),
// each term with how many documents hold one of its names. A term picked lights its documents on the graph; a group
// picked lights its terms' documents together; picked again, the light goes out.

import { termNames } from "../../domain/glossary/index.js";
import { FAMILIES } from "../../domain/vocabulary/index.js";
import { esc } from "../app/index.js";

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
  /* the documents each term's names are found in, made again for another folder or dictionary */
  const docsOf = () => {
    const g = app.state.glossary, c = app.corpus;
    if (!g || !c) return null;
    if (made && made.g === g && made.c === c) return made.by;
    const by = new Map();
    for (const t of g.terms) {
      const set = new Set();
      for (const n of termNames(t)) for (const r of c.search(n, 1000)) set.add(r.doc);
      by.set(t.id, set);
    }
    made = { g, c, by };
    return by;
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
    for (const [key, terms] of [...groups].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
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
        rows.push(`<div class="tsrow tsterm${n ? "" : " none"}${lit === "t:" + t.id ? " lit" : ""}" role="treeitem" tabindex="0" aria-level="${path.length + 1}" data-tsterm="${t.id}" style="padding-left:${SIDE_PAD + path.length * SIDE_INDENT + 12}px"><span class="tsname">${esc(t.name)}</span>${t.standard && t.standard[0] ? `<span class="tsstd">${esc(t.standard[0])}</span>` : ""}${famBar(by.get(t.id))}<span class="tsn">${n}</span></div>`);
      }
    }
    host.innerHTML = `<div class="tsscroll" role="tree" aria-label="${esc(app.t("side.terms"))}">${rows.join("")}</div>`;
  };
  host.addEventListener("click", (e) => {
    const fold = e.target.closest("[data-tsfold]");
    if (fold) { touched = true; const p = fold.dataset.tsfold; if (open.has(p)) open.delete(p); else open.add(p); render(); return; }
    const by = docsOf(), g = app.state.glossary;
    if (!by || !g) return;
    const tr = e.target.closest("[data-tsterm]");
    if (tr) {
      const t = g.terms.find((x) => x.id === Number(tr.dataset.tsterm));
      if (lit === "t:" + t.id) { lit = ""; app.setQuery("", null); } else { lit = "t:" + t.id; app.setQuery(t.name, new Set(by.get(t.id)), { reveal: true }); }
      render();
      return;
    }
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
  });
  app.on("query", (q) => { if (!q && lit) { lit = ""; if (!host.hidden) render(); } });
  return {
    render,
    forget() { made = null; },
    /** Every group opened, or every one folded. */
    all(openAll) { touched = true; open.clear(); if (openAll) for (const p of allGroups()) open.add(p); render(); },
  };
}
