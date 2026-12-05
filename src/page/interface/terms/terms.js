// SPDX-License-Identifier: Apache-2.0
// 용어 (Terms): the company's dictionary and how its terms are used in the folder read.
// - Left: the dictionary as its tree, 대분류 › 중분류 › 소분류 › 용어, found by a box; each term with how many columns
//   it names, a term no column names faded.
// - Right, with no term picked: an overview: how many terms, how many name a column, how many columns hold a kind of
//   value other than the term declares, the terms used most, how much of each 대분류 is used, and the column names in
//   the data that no term names.
// - Right, a term picked: its definition (names, 한글명, 데이터타입, 계산식, 설명) and its use: the columns it names, by
//   which of its names, with the kind of values each holds against the declared type; the documents mentioning it; and
//   the spread over folders, kinds of file and its names. A file opens in the graph's reader.
// The dictionary is opened from a JSON file (or dropped on the view), kept in this browser, and can be cleared.

import { columnIndex, ossieModel, toYaml, unknownColumns, usageOf } from "../../application/glossary/index.js";
import { normalName, parseGlossary, typeKind } from "../../domain/glossary/index.js";
import { esc, familyClass, folderOf } from "../app/index.js";
import { SAMPLE_GLOSSARY } from "./sample.js";

const KEY = "glossary";

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {{ remembered: (k: string, f: string) => string, remember: (k: string, v: string) => void }} store
 */
export function mountTerms(app, store) {
  const host = document.getElementById("termsview");
  host.innerHTML = '<aside class="tside"><div class="thead"><h2></h2><span class="tcount"></span></div><div class="tacts"><button type="button" class="primary" data-act="open"></button><button type="button" data-act="sample"></button><button type="button" data-act="clear"></button><button type="button" data-act="ossie"></button><input type="file" accept=".json,application/json" hidden></div><input class="tfind" type="search"><div class="ttree" role="tree"></div></aside><section class="tmain" tabindex="-1"></section>';
  const side = host.querySelector(".tside"), main = host.querySelector(".tmain"), tree = host.querySelector(".ttree"), find = host.querySelector(".tfind"), file = host.querySelector("input[type=file]");
  let glossary = null, picked = -1, filter = "", index = null, problem = "";
  const open = new Set();

  const load = (text, keep) => {
    try {
      glossary = parseGlossary(text);
      app.state.glossary = glossary;
      app.emit("glossary", glossary);
      problem = "";
      picked = -1;
      open.clear();
      /* a dictionary of a few hundred terms opens whole; a larger one, at its 대분류 */
      const whole = glossary.terms.length <= 300;
      for (const t of glossary.terms) for (let d = 1; d <= (whole ? t.path.length : 1); d++) open.add(t.path.slice(0, d).join("\u0000"));
      if (keep) store.remember(KEY, text);
    } catch (e) {
      problem = app.t(String(e.message) === "no-terms" ? "terms.err.empty" : "terms.err.json");
    }
    render();
  };
  try { const kept = store.remembered(KEY, ""); if (kept) load(kept, false); } catch (_e) { /* nothing kept */ }

  const cols = () => {
    if (!app.corpus) return null;
    if (!index) index = columnIndex(app.corpus.docs);
    return index;
  };
  const colCount = (t) => { const ix = cols(); if (!ix) return 0; let n = 0; for (const name of [t.name, t.korean, ...t.synonyms]) if (name) n += (ix.get(normalName(name)) || []).length; return n; };
  const matches = (t) => !filter || [t.name, t.korean, ...t.synonyms, ...t.path].some((s) => s && normalName(s).includes(normalName(filter)));

  /* the tree: 대분류 › 중분류 › 소분류 as folding rows, the terms under them */
  const renderTree = () => {
    if (!glossary) { tree.innerHTML = ""; return; }
    const groups = new Map();
    for (const t of glossary.terms) {
      if (!matches(t)) continue;
      const key = t.path.join("\u0000");
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(t);
    }
    const html = [];
    let last = [];
    for (const [key, terms] of [...groups].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
      const path = key ? key.split("\u0000") : [];
      for (let d = 0; d < path.length; d++) {
        if (last[d] === path[d] && last.slice(0, d).join() === path.slice(0, d).join()) continue;
        const p = path.slice(0, d + 1).join("\u0000"), shown = filter || d === 0 || path.slice(0, d).every((_x, k) => open.has(path.slice(0, k + 1).join("\u0000")));
        if (shown) html.push(`<div class="tcat" role="treeitem" tabindex="0" aria-level="${d + 1}" aria-expanded="${filter || open.has(p)}" data-cat="${esc(p)}" style="padding-left:${10 + d * 14}px"><span class="tchev">${filter || open.has(p) ? "▾" : "▸"}</span>${esc(path[d])}</div>`);
      }
      last = path;
      if (!filter && !path.every((_x, k) => open.has(path.slice(0, k + 1).join("\u0000")))) continue;
      for (const t of terms) {
        const n = colCount(t);
        html.push(`<div class="tterm${n || !app.corpus ? "" : " unused"}" role="treeitem" tabindex="0" aria-level="${path.length + 1}" aria-selected="${t.id === picked}" data-term="${t.id}" style="padding-left:${24 + path.length * 14}px"><span class="tname">${esc(t.name)}</span>${t.korean && t.korean !== t.name ? `<span class="tko">${esc(t.korean)}</span>` : ""}${app.corpus ? `<span class="n">${n}</span>` : ""}</div>`);
      }
    }
    tree.innerHTML = html.join("") || `<p class="tnone">${esc(app.t("terms.noneFound"))}</p>`;
  };

  const bars = (rows, total, label = (k) => k, ids = null) => rows.length ? `<div class="tbars">${rows.map(([k, n], r) => `<div class="tbar"${ids ? ` data-term="${ids[r]}" role="button" tabindex="0"` : ""}><span class="k">${esc(label(k))}</span><span class="b"><i style="width:${Math.max(3, Math.round((n / Math.max(1, total)) * 100))}%"></i></span><span class="v">${n.toLocaleString(app.lang)}</span></div>`).join("")}</div>` : `<p class="tnone">${esc(app.t("terms.none"))}</p>`;
  const docLink = (d, extra = "") => { const doc = app.corpus.docs[d]; return `<button type="button" class="tdoc" data-doc="${d}" title="${esc(doc.path)}"><span class="dot ${familyClass(doc.family)}"></span>${esc(doc.name)}${extra}</button>`; };
  const kindName = (k) => (k ? app.t("terms.kind." + k) : app.t("terms.kind.unknown"));

  const renderOverview = () => {
    const terms = glossary.terms, ix = cols();
    let html = `<div class="tcards"><div class="tcard"><b>${terms.length.toLocaleString(app.lang)}</b><span>${esc(app.t("terms.stat.terms"))}</span></div><div class="tcard"><b>${glossary.categories.toLocaleString(app.lang)}</b><span>${esc(app.t("terms.stat.categories"))}</span></div>`;
    if (!ix) {
      main.innerHTML = html + `</div><p class="thint">${esc(app.t("terms.openFolder"))}</p>`;
      return;
    }
    const counts = terms.map((t) => [t, colCount(t)]);
    const used = counts.filter(([, n]) => n > 0);
    let off = 0, all = 0;
    for (const t of terms) {
      const kind = typeKind(t.type);
      for (const name of new Set([t.name, t.korean, ...t.synonyms].filter(Boolean).map(normalName))) for (const c of ix.get(name) || []) { all++; if (kind && c.kind !== kind) off++; }
    }
    html += `<div class="tcard"><b>${used.length.toLocaleString(app.lang)}</b><span>${esc(app.t("terms.stat.used"))}</span></div><div class="tcard${off ? " warn" : ""}"><b>${off.toLocaleString(app.lang)} / ${all.toLocaleString(app.lang)}</b><span>${esc(app.t("terms.stat.off"))}</span></div></div>`;
    const top = used.sort((a, b) => b[1] - a[1]).slice(0, 12);
    html += `<div class="tgrid"><section><h3>${esc(app.t("terms.most"))}</h3>${bars(top.map(([t, n]) => [t.name, n]), top.length ? top[0][1] : 1, (k) => k, top.map(([t]) => t.id))}</section>`;
    const byMajor = new Map();
    for (const [t, n] of counts) { const m = t.path[0] || "—", v = byMajor.get(m) || [0, 0]; v[0]++; if (n) v[1]++; byMajor.set(m, v); }
    html += `<section><h3>${esc(app.t("terms.coverage"))}</h3><div class="tbars">${[...byMajor].map(([m, [total, u]]) => `<div class="tbar"><span class="k">${esc(m)}</span><span class="b"><i style="width:${Math.max(3, Math.round((u / total) * 100))}%"></i></span><span class="v">${u}/${total}</span></div>`).join("")}</div></section></div>`;
    const unknown = unknownColumns(terms, ix, 25);
    html += `<section><h3>${esc(app.t("terms.unknown"))}</h3><p class="thint">${esc(app.t("terms.unknown.why"))}</p>${unknown.length ? `<div class="tchips">${unknown.map((u) => (u.nearest ? `<button type="button" class="tchip near" data-term="${u.nearest.term.id}" title="${esc(app.t("terms.nearTip", { name: u.nearest.name, d: u.nearest.distance }))}">${esc(u.header)}<span class="n">${u.columns}</span><span class="tto">→ ${esc(u.nearest.term.name)}</span></button>` : `<span class="tchip">${esc(u.header)}<span class="n">${u.columns}</span></span>`)).join("")}</div>` : `<p class="tnone">${esc(app.t("terms.none"))}</p>`}</section>`;
    const unusedList = counts.filter(([, n]) => !n).slice(0, 40);
    if (unusedList.length) html += `<section><h3>${esc(app.t("terms.unused"))}</h3><div class="tchips">${unusedList.map(([t]) => `<button type="button" class="tchip" data-term="${t.id}">${esc(t.name)}</button>`).join("")}</div></section>`;
    main.innerHTML = html;
  };

  const renderTerm = (t) => {
    const kind = typeKind(t.type);
    let html = `<div class="tpath">${t.path.map(esc).join(' <span aria-hidden="true">›</span> ')}</div><h2 class="tname1">${esc(t.name)}${t.korean && t.korean !== t.name ? ` <span class="tko">${esc(t.korean)}</span>` : ""}</h2>` +
      `<dl class="tdef"><dt>${esc(app.t("terms.f.type"))}</dt><dd>${t.type ? `<code>${esc(t.type)}</code> <span class="tkind">${esc(kindName(kind))}</span>` : "—"}</dd>` +
      `<dt>${esc(app.t("terms.f.synonyms"))}</dt><dd>${t.synonyms.length ? `<span class="tchips">${t.synonyms.map((s) => `<span class="tchip">${esc(s)}</span>`).join("")}</span>` : "—"}</dd>` +
      `<dt>${esc(app.t("terms.f.formula"))}</dt><dd>${t.formula ? `<code class="tformula">${esc(t.formula)}</code>` : "—"}</dd>` +
      (t.about ? `<dt>${esc(app.t("terms.f.about"))}</dt><dd>${esc(t.about)}</dd>` : "") + "</dl>";
    const ix = cols();
    if (!ix) { main.innerHTML = html + `<p class="thint">${esc(app.t("terms.openFolder"))}</p>`; return; }
    const u = usageOf(t, app.corpus, ix);
    const files = new Set(u.columns.map((c) => c.doc)).size;
    html += `<div class="tcards"><div class="tcard"><b>${u.columns.length}</b><span>${esc(app.t("terms.stat.columns", { files }))}</span></div><div class="tcard"><b>${u.mentions.length}</b><span>${esc(app.t("terms.stat.mentions"))}</span></div><div class="tcard"><b>${u.documents}</b><span>${esc(app.t("terms.stat.documents"))}</span></div>` +
      (u.declared ? `<div class="tcard${u.agree < u.columns.length ? " warn" : ""}"><b>${u.agree} / ${u.columns.length}</b><span>${esc(app.t("terms.stat.agree", { kind: kindName(u.declared) }))}</span></div>` : "") + "</div>";
    html += `<div class="tgrid"><section><h3>${esc(app.t("terms.byName"))}</h3><div class="tbars">${u.byName.map((b) => `<div class="tbar"><span class="k">${esc(b.name)}</span><span class="b"><i style="width:${Math.max(3, Math.round(((b.columns + b.docs) / Math.max(1, ...u.byName.map((x) => x.columns + x.docs))) * 100))}%"></i></span><span class="v">${esc(app.t("terms.colsDocs", { c: b.columns, d: b.docs }))}</span></div>`).join("")}</div></section>` +
      `<section><h3>${esc(app.t("terms.byFolder"))}</h3>${bars(u.byFolder, u.documents, (k) => k || app.state.folderName)}</section>` +
      `<section><h3>${esc(app.t("terms.byFamily"))}</h3>${bars(u.byFamily, u.documents, (k) => app.t("family." + k))}</section>` +
      `<section><h3>${esc(app.t("terms.kinds"))}</h3>${bars(u.kinds, u.columns.length, kindName)}</section></div>`;
    html += `<section><h3>${esc(app.t("terms.columns"))}</h3>` + (u.columns.length ? `<div class="ttable"><table><thead><tr><th>${esc(app.t("terms.c.file"))}</th><th>${esc(app.t("terms.c.where"))}</th><th>${esc(app.t("terms.c.header"))}</th><th>${esc(app.t("terms.c.kind"))}</th><th>${esc(app.t("terms.c.filled"))}</th><th>${esc(app.t("terms.c.samples"))}</th></tr></thead><tbody>` +
      u.columns.map((c) => `<tr class="${c.agrees ? "" : "off"}"><td>${docLink(c.doc)}<div class="tsub">${esc(folderOf(app.corpus.docs[c.doc].path) || app.state.folderName)}</div></td><td>${esc(c.where || "—")}</td><td><b>${esc(c.header)}</b>${normalName(c.by) !== normalName(t.name) ? `<div class="tsub">${esc(app.t("terms.as", { name: c.by }))}</div>` : ""}</td><td><span class="tkind${c.agrees ? "" : " bad"}">${c.agrees ? "✓" : "⚠"} ${esc(kindName(c.kind))}</span></td><td>${c.filled}/${c.rows} · ${esc(app.t("terms.distinct", { n: c.distinct }))}</td><td><div class="tsamples">${c.samples.map((v) => `<span>${esc(v.length > 24 ? v.slice(0, 23) + "…" : v)}</span>`).join("")}</div></td></tr>`).join("") +
      "</tbody></table></div>" : `<p class="tnone">${esc(app.t("terms.noColumns"))}</p>`) + "</section>";
    if (u.near.length) {
      html += `<section><h3>${esc(app.t("terms.near"))}</h3><p class="thint">${esc(app.t("terms.near.why"))}</p><div class="ttable"><table><thead><tr><th>${esc(app.t("terms.c.file"))}</th><th>${esc(app.t("terms.c.header"))}</th><th>${esc(app.t("terms.c.nearTo"))}</th><th>${esc(app.t("terms.c.edits"))}</th><th>${esc(app.t("terms.c.kind"))}</th></tr></thead><tbody>` +
        u.near.slice(0, 60).map((c) => `<tr><td>${docLink(c.doc)}</td><td><b>${esc(c.header)}</b></td><td>${esc(c.by)}</td><td>${c.distance}</td><td><span class="tkind">${esc(kindName(c.kind))}</span></td></tr>`).join("") + "</tbody></table></div></section>";
    }
    /* the folder's own candidates for synonyms: words near the term in the space of meaning (LSA) */
    const names = new Set([t.name, t.korean, ...t.synonyms].filter(Boolean).map(normalName));
    const near = (app.corpus.nearWords ? app.corpus.nearWords(t.name, 24) : []).filter(([w, s]) => s > 0.3 && !names.has(normalName(w)) && w.length > 1).slice(0, 12);
    if (near.length) html += `<section><h3>${esc(app.t("terms.related"))}</h3><p class="thint">${esc(app.t("terms.related.why"))}</p><div class="tchips">${near.map(([w, s]) => `<span class="tchip" title="${s.toFixed(2)}">${esc(w)}</span>`).join("")}</div></section>`;
    html += `<section><h3>${esc(app.t("terms.mentions"))}</h3>` + (u.mentions.length ? `<div class="tmentions">${u.mentions.slice(0, 60).map((m) => docLink(m.doc, `<span class="n">${m.count}</span>`)).join("")}</div>` : `<p class="tnone">${esc(app.t("terms.none"))}</p>`) + "</section>";
    main.innerHTML = html;
  };

  const render = () => {
    side.querySelector("h2").textContent = app.t("terms.title");
    side.querySelector(".tcount").textContent = glossary ? app.t("terms.count", { n: glossary.terms.length.toLocaleString(app.lang) }) : "";
    const [o, sm, cl, os] = side.querySelectorAll(".tacts button");
    os.textContent = app.t("terms.ossie");
    os.title = app.t("terms.ossie.why");
    os.hidden = !app.corpus;
    o.textContent = app.t(glossary ? "terms.replace" : "terms.open");
    sm.textContent = app.t("terms.sample");
    cl.textContent = app.t("terms.clear");
    cl.hidden = !glossary;
    sm.hidden = !!glossary;
    find.placeholder = app.t("terms.find");
    find.setAttribute("aria-label", app.t("terms.find"));
    find.hidden = !glossary;
    tree.setAttribute("aria-label", app.t("terms.title"));
    renderTree();
    if (!glossary) {
      main.innerHTML = `<div class="tempty"><h2>${esc(app.t("terms.empty.title"))}</h2><p>${esc(app.t("terms.empty.body"))}</p>${problem ? `<p class="problem">${esc(problem)}</p>` : ""}<pre class="tshape">${esc('{\n  "대분류": {\n    "중분류": {\n      "소분류": {\n        "용어": {\n          "유사어": ["…"],\n          "계산식": "…",\n          "한글명": "…",\n          "데이터타입": "NUMBER(18,2)"\n        }\n      }\n    }\n  }\n}')}</pre><p class="thint">${esc(app.t("terms.empty.shapes"))}</p></div>`;
      return;
    }
    const t = glossary.terms[picked];
    if (t) renderTerm(t);
    else renderOverview();
  };

  side.addEventListener("click", (e) => {
    const a = e.target.closest("button[data-act]");
    if (a) {
      if (a.dataset.act === "open") file.click();
      else if (a.dataset.act === "sample") load(JSON.stringify(SAMPLE_GLOSSARY), true);
      else if (a.dataset.act === "ossie") {
        /* the folder's tables and the dictionary as an Ossie semantic model, saved as YAML */
        const yaml = "# Apache Ossie (Open Semantic Interchange) semantic model, core-spec 0.1.1\n" + toYaml(ossieModel(app.corpus.docs, glossary ? glossary.terms : [], app.state.folderName)) + "\n";
        const url = URL.createObjectURL(new Blob([yaml], { type: "application/yaml" })), link = document.createElement("a");
        link.href = url;
        link.download = (app.state.folderName || "folder") + ".ossie.yaml";
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      } else if (a.dataset.act === "clear") { glossary = null; app.state.glossary = null; app.emit("glossary", null); picked = -1; store.remember(KEY, ""); render(); }
      return;
    }
    const cat = e.target.closest("[data-cat]");
    if (cat) { const p = cat.dataset.cat; if (open.has(p)) open.delete(p); else open.add(p); renderTree(); return; }
    const term = e.target.closest("[data-term]");
    if (term) { picked = Number(term.dataset.term); render(); main.scrollTop = 0; }
  });
  side.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target.closest("[data-cat], [data-term]")) { e.preventDefault(); e.target.click(); }
  });
  main.addEventListener("click", (e) => {
    const d = e.target.closest("[data-doc]");
    if (d) { app.setView("graph"); app.select(Number(d.dataset.doc)); return; }
    const term = e.target.closest("[data-term]");
    if (term) { picked = Number(term.dataset.term); render(); }
  });
  file.addEventListener("change", async () => {
    const f = file.files && file.files[0];
    if (f) load(await f.text(), true);
    file.value = "";
  });
  /* a dictionary dropped on the view */
  host.addEventListener("dragover", (e) => { if ([...(e.dataTransfer?.items || [])].some((i) => i.kind === "file")) { e.preventDefault(); e.stopPropagation(); } });
  host.addEventListener("drop", async (e) => {
    const f = [...(e.dataTransfer?.files || [])].find((x) => /\.json$/i.test(x.name));
    if (!f) return;
    e.preventDefault();
    e.stopPropagation();
    load(await f.text(), true);
  });
  find.addEventListener("input", () => { filter = find.value.trim(); renderTree(); });
  app.on("corpus", () => { index = null; render(); });
  app.on("lang", render);
  app.on("view", (v) => { if (v === "terms") render(); });
  render();
  app.actions.openTerm = (id) => { picked = id; render(); };
  return { glossary: () => glossary, pick: (id) => { picked = id; render(); } };
}
