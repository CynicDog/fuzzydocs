// SPDX-License-Identifier: Apache-2.0
// 단어 / 용어 (Voca): the dictionaries, and how their terms are used in the folder read. The dictionary is the page's lead:
// the one picked here is the one search, Ask, the space of meaning and the pivot go by.
// Three columns: the menus, the picked dictionary's index, and the page. The first two are sized by their grips and
// folded to a rail, each remembered (./blades.js).
// - Left: two menus, each with its items under it:
//   - **스키마** (./governance.js): the IT meta, the catalog, personal data, and their files; the semantic model (Ossie)
//     is read from them;
//   - **용어 사전**: the person's dictionaries, each kept in this browser, and **+ 사전 추가**: a new dictionary, from a
//     shape drawn by drag and drop (interface/terms/shape.js), the usual shape, a JSON file, or the example.
// - Next, a dictionary picked: its index, a tall panel of its own (its name, how many terms, a box to find by, and its
//   levels as folding rows with its terms under them), so a dictionary of hundreds of terms is read at full height.
// - Right, a dictionary picked, on toggles:
//   - **README:** where the dictionary came from and how it is written, Markdown kept with it (and in its JSON), drawn
//     here and edited in place. The built-in one's is written for it (./enterprise.js).
//   - **Map of meaning:** the folder's space of meaning in 3D, the dictionary's terms and the folder's strongest words,
//     a word clicked made the centre (./meaningmap.js).
//   - **Overview:** how many terms; how many name a column; columns holding another kind than declared; the terms
//     used most; the use of each first-level group; column names no term names. A term picked shows its definition
//     and its use, and its inferred mentions (application/glossary/inferred.js): forms the dictionary does not list, found after the page
//     is drawn, each confirmed as a synonym or dismissed, with an undo.
//   - **Shape:** its levels and fields, redrawn; the records keep their places.
//   Its actions: export as JSON, rename, delete (asked twice).
// A file opens in the graph's reader.

import { columnIndex, formulaRuns, inferredOf, placeOfTable, termUses, unknownColumns, usageOf, viewNeedsFolder, viewPlaces } from "../../application/glossary/index.js";
import { comparePaths, defaultShape, dictionaryFromJson, dictionaryFromTerms, dictionaryJson, dictionaryTerms, entryFields, entryKind, groupValues, newDictionary, normalName, PAGE_SECTIONS, parseGlossary, putRecord, ROLE_TYPE, reshape, termLevels, typeKind, upgrade } from "../../domain/glossary/index.js";
import { keyOfName } from "../../domain/privacy/index.js";
import { tableName } from "../../domain/schema/index.js";
import { esc, familyClass, folderOf, sourceText, termDocs } from "../app/index.js";
import { moreHtml, tableHtml } from "../table/index.js";
import { mountBlades } from "./blades.js";
import { codeBlock } from "./code.js";
import { ENTERPRISE_COUNT, ENTERPRISE_TERMS, enterpriseDictionary, enterpriseReadme, isEnterprise, upgradeEnterprise } from "./enterprise.js";
import { faceHtml, makeUpHtml } from "./face.js";
import { besideOf, isHidden, pageValueHtml, roleHidden, shownFields } from "./fields.js";
import { governanceView } from "./governance.js";
import { KESTRELMOOR_SCHEMA, KESTRELMOOR_SENSITIVE } from "./kestrelmoor.js";
import { languageDictionary, upgradeLanguage, WORD_LANGUAGES } from "./languages.js";
import { mapDetailHtml } from "./mapdetail.js";
import { markdownHtml } from "./markdown.js";
import { mountMeaningMap } from "./meaningmap.js";
import { mountPivot } from "./pivot.js";
import { mountRandom } from "./random.js";
import { mountRecords } from "./records.js";
import { createSemantic } from "./semantic.js";
import { mountShapeEditor } from "./shape.js";
import { space3dInner, spaceFacing, spaceHtml, spaceLayout, spaceSize } from "./space.js";
import { termPickerResults, termSensitiveRow, termStandardHtml } from "./standard.js";

const OLD_KEY = "glossary", ACTIVE_KEY = "dictionary-active";
/* the roles the term's page draws in rows of their own (its name, its type, its definitions, its sources...): every
   other field, a role's (the owner) or the dictionary's own, is shown under its name in the shape's order */
const OWN_ROW_ROLES = new Set(["synonyms", "korean", "formula", "type", "about", "note", "aboutKo", "noteKo", "sources", "sourcesKo", "commonStd", "sensitive"]);

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {{ remembered: (k: string, f: string) => string, remember: (k: string, v: string) => void }} store
 * @param {{ list: () => Promise<any[]>, put: (d: any) => Promise<void>, remove: (id: string) => Promise<void>, where: () => string }} dicts
 */
export function mountTerms(app, store, dicts) {
  const host = document.getElementById("termsview");
  /* each left panel: a rail it folds to, its fold button in its head, and a grip at its right edge that sizes it */
  const rail = (k) => `<button type="button" class="trail" data-fold="${k}"><span aria-hidden="true">»</span><span class="trail-name"></span></button>`;
  const fold = (k) => `<button type="button" class="tfold" data-fold="${k}">«</button>`;
  const grip = '<div class="grip tgrip" role="separator" aria-orientation="vertical" tabindex="0"></div>';
  host.innerHTML = `<aside class="tside">${rail("side")}<div class="thead"><h2></h2><span class="grow"></span>${fold("side")}</div><div class="tdicts" role="list"></div><input type="file" accept=".json,application/json" hidden></aside>${grip}` +
    `<nav class="tindex" hidden>${rail("index")}<div class="thead"><b class="tiname"></b><span class="tcount"></span>${fold("index")}</div><input class="tfind" type="search"><div class="ttools"><label class="tviewsel" hidden><span></span><select></select></label><button type="button" data-tree="open"></button><button type="button" data-tree="shut"></button></div><div class="ttree" role="tree"></div></nav>${grip}<section class="tmain" tabindex="-1"></section>`;
  const blades = mountBlades(host, store, (k) => app.t(k));
  const side = host.querySelector(".tside"), indexEl = host.querySelector(".tindex"), main = host.querySelector(".tmain"), tree = host.querySelector(".ttree"), find = host.querySelector(".tfind"), file = host.querySelector("input[type=file]"), listEl = host.querySelector(".tdicts");
  /* the dictionary's bar, held at the top, marks itself off from the page under it once the page scrolls */
  main.addEventListener("scroll", () => main.classList.toggle("tstuck", main.scrollTop > 4), { passive: true });
  /* the tools above the tree cast a shadow once the tree is scrolled, so its rows pass under them, not cut off */
  tree.addEventListener("scroll", () => indexEl.querySelector(".ttools").classList.toggle("scrolled", tree.scrollTop > 0), { passive: true });
  /** @type {any[]} */
  let list = [];
  /* what is shown: "governance" (스키마), "new", or a dictionary's id; the dictionary in use is the last one picked */
  /* a dictionary's views: the switch's, 랜덤 and 설정 */
  const TABS = ["readme", "overview", "map", "entry", "json", "random", "shape"];
  /* a group picked in the tree (one whose level has fields of its own): its level and its path, outermost first */
  let pickedGroup = null;
  let current = "governance", tab = "overview", readmeEdit = false, glossary = null, picked = -1, filter = "", index = null, problem = "", confirmDelete = false;
  const sem = createSemantic(app, { glossary: () => glossary, dictionary: () => inUse() });
  const governancePage = governanceView(app, { glossary: () => glossary, semantic: sem });
  const open = new Set();
  /* a dictionary's views (its `views`): the one the tree shows, by dictionary ("" its places); each view's groups open,
     and its entries' places, made again when the dictionary, the view or the folder's uses change */
  const viewChosen = new Map(), viewOpen = new Map();
  let viewCache = null;
  const viewNow = () => {
    const d = dictOf(current), k = d ? viewChosen.get(d.id) : "";
    return (k && d && (d.views || []).find((v) => v.key === k)) || null;
  };
  const viewPlacesNow = (v) => {
    const d = dictOf(current);
    let uses = null;
    if (viewNeedsFolder(v) && app.corpus && app.state.ownFolders && cols()) {
      if (!usesCache || usesCache.corpus !== app.corpus || usesCache.glossary !== glossary) usesCache = { corpus: app.corpus, glossary, uses: termUses(glossary.terms, app.corpus, cols()) };
      uses = usesCache.uses;
    }
    if (viewCache && viewCache.view === v && viewCache.glossary === glossary && viewCache.uses === uses && viewCache.dict === d) return viewCache.places;
    const places = viewPlaces(v, d, glossary.terms, { uses, docs: uses ? app.corpus.docs : undefined, none: app.t("view.none"), root: app.state.folderName || "/", yesNo: [app.t("entry.yes"), app.t("entry.no")] });
    viewCache = { view: v, glossary, uses, dict: d, places };
    return places;
  };
  /* an entry's places in the tree: its own, or the view's */
  const placesOf = (t) => { const v = viewNow(); return v ? viewPlacesNow(v).get(t.id) || [] : [t.path]; };
  /* the groups open in the tree as it is shown: a view's first opened as a dictionary's are (whole, or its first level) */
  const openNow = () => {
    const v = viewNow();
    if (!v) return open;
    const k = dictOf(current).id + "\u0001" + v.key;
    if (!viewOpen.has(k)) {
      const s = new Set(), whole = glossary.terms.length <= 300;
      for (const t of glossary.terms) for (const p of placesOf(t)) for (let i = 1; i <= (whole ? p.length : 1); i++) s.add(p.slice(0, i).join("\u0000"));
      viewOpen.set(k, s);
    }
    return viewOpen.get(k);
  };
  /* the pivot's state, by dictionary, and the terms' uses, made again when the folder or the dictionary changes */
  const pivotStates = new Map(), entryStates = new Map(), decks = new Map();
  /* the word whose cosine with the term is worked out on the term's page */
  let spacePick = "", spaceLast = null;
  const spaceRot = { yaw: 0.6, pitch: -0.35 };
  let spaceTurn = 0;
  /* the code shown (the dictionary's JSON, or the semantic model's YAML), for Copy and Save */
  let codeNow = null;
  let usesCache = null;
  /* the inferred mentions' last confirm or dismiss, to undo: the dictionary before it, and what was done */
  let inferredUndo = null, inferredJob = 0;
  const dictOf = (id) => list.find((d) => d.id === id) || null;

  /** Makes a dictionary the one in use: its terms are the page's terms. */
  /* each term given the names of the standard columns it is (IT meta): a column headed CUST_NO, in a sheet, a query
     or a server's table, is then the term 고객번호 everywhere the page names columns by terms */
  const giveStandards = () => {
    if (!glossary) return;
    for (const t of glossary.terms) delete t.standard;
    for (const t of glossary.terms) { delete t.standardMask; delete t.standardType; }
    /* the IT meta is the source of truth: each standard's term answers to the standard's names, and is personal data
       as the standard is (the masking of its names follows it) */
    if (app.meta) for (const r of sem.standards()) {
      if (!r.term) continue;
      r.term.standard = [...(r.term.standard || []), r.column.physical, r.column.logical].filter(Boolean);
      if (r.column.sensitive && !r.term.standardMask) r.term.standardMask = { physical: r.column.physical, encType: r.column.encType, rule: r.column.rule };
    }
    /* the data type is the IT meta's too: a term's is its key standard's (else a value's, else its label's); the
       dictionary's own is not used */
    const ROLE_RANK = { key: 0, value: 1, label: 2 };
    for (const t of glossary.terms) {
      const rs = app.meta ? sem.standards().filter((r) => r.term === t).sort((a, b) => ROLE_RANK[a.role] - ROLE_RANK[b.role]) : [];
      const c = rs[0] && rs[0].column;
      t.type = c && c.type ? c.type + (c.length !== null && c.length !== undefined ? `(${c.length}${c.scale !== null && c.scale !== undefined ? "," + c.scale : ""})` : "") : "";
      if (c) t.standardType = c.physical;
    }
  };
  /* a dictionary put in use, in three steps: its terms; the folder made ready for their own names (the images' text
     corrected, the space of meaning made), so the standards are found once, in the space they will be used in; then
     the standards given, and the dictionary told to the page */
  const adopt = (d, terms) => {
    /* with which dictionary it is: a language dictionary's words are also read as documents (bootstrap) */
    glossary = d ? { terms: terms || dictionaryTerms(d), categories: new Set(d.records.map((r) => r.path.filter(Boolean).join("\u0000")).filter(Boolean)).size, id: d.id, name: d.name, language: d.language || "", changed: d.changed || 0, dict: d } : null;
  };
  const use = (d) => {
    adopt(d);
    if (glossary && app.actions.useTerms) app.actions.useTerms(glossary.terms);
    publish(d);
  };
  const publish = (d) => {
    giveStandards();
    app.state.glossary = glossary;
    app.emit("glossary", glossary);
    store.remember(ACTIVE_KEY, d ? d.id : "");
    open.clear();
    viewOpen.clear();
    if (glossary) {
      /* a dictionary of a few hundred terms opens whole; a larger one, at its first level */
      const whole = glossary.terms.length <= 300;
      for (const t of glossary.terms) for (let k = 1; k <= (whole ? t.path.length : 1); k++) open.add(t.path.slice(0, k).join("\u0000"));
    }
  };
  /* another dictionary picked: a few seconds' work on a large folder, so the progress card is put up and painted first,
     and the work is done a step at a time, the card saying which; a dictionary picked meanwhile takes over */
  let switchJob = 0, switching = false;
  const painted = () => new Promise((r) => { if (document.hidden) setTimeout(r, 0); else requestAnimationFrame(() => setTimeout(r, 0)); });
  const switchTo = async (d) => {
    const job = ++switchJob;
    switching = true;
    const step = async (k, i) => { app.emit("busy", { phase: "dictionary", text: app.t(k), done: i, total: 5 }); await painted(); return job === switchJob; };
    renderList();
    try {
      if (!(await step("dict.step.space", 0))) return;
      const terms = dictionaryTerms(d);
      const rebuilt = app.actions.useTerms ? await app.actions.useTerms(terms, { emit: false }) : false;
      if (!(await step("dict.step.bridge", 1))) return;
      adopt(d, terms);
      sem.standards();
      if (!(await step("dict.step.standards", 2))) return;
      publish(d);
      if (!(await step("dict.step.docs", 3))) return;
      termDocs(app);
      if (!(await step("dict.step.render", 4))) return;
      switching = false;
      if (rebuilt) app.emit("corpus", app.corpus);
      else render();
    } finally {
      if (job === switchJob) { switching = false; app.emit("busy", null); }
    }
  };
  const inUseNow = (d) => !!glossary && store.remembered(ACTIVE_KEY, "") === d.id;
  /* the list changes at once; the browser's storage is written after, so the page never waits on it */
  let writing = Promise.resolve();
  const write = (job) => { writing = writing.then(job).catch((e) => app.actions.error && app.actions.error(String(e && e.message ? e.message : e))); return writing; };
  const save = (d) => {
    const at = list.findIndex((x) => x.id === d.id);
    if (at >= 0) list[at] = d;
    else list.push(d);
    return write(() => dicts.put(d));
  };
  /** Adds a dictionary, shows it and puts it in use. */
  const add = (d) => {
    const kept = save(d);
    current = d.id;
    tab = "overview";
    picked = -1;
    problem = "";
    use(d);
    render();
    return kept;
  };
  /** A dictionary from a file's text: one written by this page, or any shape parseGlossary reads. */
  const fromText = (text, name) => {
    const json = JSON.parse(text);
    return dictionaryFromJson(json) || dictionaryFromTerms(name, parseGlossary(json).terms);
  };
  const importText = async (text, name) => {
    try {
      await add(fromText(text, name));
    } catch (e) {
      problem = app.t(String(e.message) === "no-terms" ? "terms.err.empty" : String(e.message).startsWith("shape:") ? "terms.err." + String(e.message).slice(6) : "terms.err.json");
      current = "new";
      render();
    }
  };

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
    const view = viewNow(), open = openNow();
    const groups = new Map();
    for (const t of glossary.terms) {
      if (!matches(t)) continue;
      for (const p of placesOf(t)) {
        const key = p.join("\u0000");
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(t);
      }
    }
    const html = [];
    /* a view by use with no folder open: every entry under "none" there, and why */
    if (view && viewNeedsFolder(view) && !(app.corpus && app.state.ownFolders)) html.push(`<p class="thint tviewhint">${esc(app.t("view.needsFolder"))}</p>`);
    /* each term's standard column, where the IT meta is open: its physical name beside it, ? where one is to be chosen */
    const stdOf = new Map();
    if (app.meta && sem.ready()) for (const r of sem.standards()) if (r.term) { if (!stdOf.has(r.term.id)) stdOf.set(r.term.id, []); stdOf.get(r.term.id).push(r); }
    const tag = (t) => { const rs = (stdOf.get(t.id) || []).sort((a, b) => (a.role === "key" ? 0 : a.role === "label" ? 1 : 2) - (b.role === "key" ? 0 : b.role === "label" ? 1 : 2)); return rs.length ? `<span class="tstdtag" title="${esc(rs.map((r) => r.column.physical).join(", "))}"><span>${esc(rs[0].column.physical)}${rs.length > 1 ? " +" + (rs.length - 1) : ""}</span></span>` : ""; };
    /* the levels, for which groups have fields of their own (and so a page); a view's groups have none */
    const layers = dictOf(current) && !view ? termLevels(dictOf(current)) : [];
    /* with more than one kind of entry, each row says its kind */
    const kinds = dictOf(current) ? dictOf(current).kinds : [], kindTag = (t) => {
      if (kinds.length < 2) return "";
      const k = kinds.find((x) => x.key === t.kind);
      return k ? `<span class="tkindtag">${esc(k.name)}</span>` : "";
    };
    let last = [];
    /* in a view, the entries with nothing to group by last at their depth */
    const none = app.t("view.none"), sortable = (k) => k.split("\u0000").map((x) => (view && x === none ? "\uffff" : x));
    for (const [key, terms] of [...groups].sort((a, b) => comparePaths(sortable(a[0]), sortable(b[0])))) {
      const path = key ? key.split("\u0000") : [];
      for (let d = 0; d < path.length; d++) {
        if (last[d] === path[d] && last.slice(0, d).join() === path.slice(0, d).join()) continue;
        const p = path.slice(0, d + 1).join("\u0000"), shown = filter || d === 0 || path.slice(0, d).every((_x, k) => open.has(path.slice(0, k + 1).join("\u0000")));
        const own = !!(layers[d] && layers[d].fields.length), on = own && !!pickedGroup && picked < 0 && pickedGroup.at.join("\u0000") === p;
        /* on hover, the group's level; a level with no fields of its own says where to give it some */
        const lv = layers[d] || (dictOf(current) && !view ? dictOf(current).levels[d] : null);
        const tip = lv ? (own ? lv.name : app.t("terms.groupNoFields", { level: lv.name })) : "";
        if (shown) html.push(`<div class="tcat${own ? " pickable" : ""}"${tip ? ` title="${esc(tip)}"` : ""} role="treeitem" tabindex="0" aria-level="${d + 1}" aria-expanded="${filter || open.has(p)}"${own ? ` aria-selected="${on}"` : ""} data-cat="${esc(p)}" style="padding-left:${10 + d * 14}px"><span class="tchev">${filter || open.has(p) ? "▾" : "▸"}</span><span class="tcname">${esc(path[d])}</span></div>`);
      }
      last = path;
      if (!filter && !path.every((_x, k) => open.has(path.slice(0, k + 1).join("\u0000")))) continue;
      for (const t of terms) {
        const n = colCount(t);
        html.push(`<div class="tterm${n || !app.corpus ? "" : " unused"}" role="treeitem" tabindex="0" aria-level="${path.length + 1}" aria-selected="${t.id === picked}" data-term="${t.id}" style="padding-left:${24 + path.length * 14}px"><span class="tlabel"><span class="tname">${esc(t.name)}</span>${besideOf(t) && besideOf(t) !== t.name ? `<span class="tko">${esc(besideOf(t))}</span>` : ""}${kindTag(t)}</span>${tag(t)}${app.corpus ? `<span class="n">${n}</span>` : ""}</div>`);
      }
    }
    tree.innerHTML = html.join("") || `<p class="tnone">${esc(app.t("terms.noneFound"))}</p>`;
    if (revealing >= 0) {
      const row = tree.querySelector(`.tterm[data-term="${revealing}"]`);
      revealing = -1;
      if (row) {
        /* out of the index's view (or at its edge): to its middle */
        const a = row.getBoundingClientRect(), b = tree.getBoundingClientRect();
        if (a.top < b.top + 8 || a.bottom > b.bottom - 8) tree.scrollTop += a.top - b.top - (tree.clientHeight - a.height) / 2;
        row.classList.add("flash");
      }
    }
  };
  /* a term opened from elsewhere (the reader, a chip on a page, the map, search): its groups opened in the index, a
     search that hides it cleared, and its row brought into view and lit for a moment once the tree is drawn */
  let revealing = -1;
  const reveal = (id) => {
    const t = glossary && glossary.terms.find((x) => x.id === id);
    if (!t) return;
    for (let k = 1; k <= t.path.length; k++) open.add(t.path.slice(0, k).join("\u0000"));
    if (viewNow()) { const o = openNow(); for (const p of placesOf(t)) for (let k = 1; k <= p.length; k++) o.add(p.slice(0, k).join("\u0000")); }
    if (filter && !matches(t)) { filter = ""; find.value = ""; }
    revealing = id;
  };

  /* bars, a long list of them (one a folder) shown a part at a time under the id given */
  const bars = (rows, total, label = (k) => k, ids = null, more = null) => {
    if (!rows.length) return `<p class="tnone">${esc(app.t("terms.none"))}</p>`;
    const items = rows.map(([k, n], r) => `<div class="tbar"${ids ? ` data-term="${ids[r]}" role="button" tabindex="0"` : ""}><span class="k">${esc(label(k))}</span><span class="b"><i style="width:${Math.max(3, Math.round((n / Math.max(1, total)) * 100))}%"></i></span><span class="v">${n.toLocaleString(app.lang)}</span></div>`);
    return more ? moreHtml(app, { ...more, items, cls: "tbars" }) : `<div class="tbars">${items.join("")}</div>`;
  };
  const docLink = (d, extra = "") => { const doc = app.corpus.docs[d]; return `<button type="button" class="tdoc" data-doc="${d}" title="${esc(doc.path)}"><span class="dot ${familyClass(doc.family)}"></span>${esc(doc.name)}${extra}</button>`; };
  const kindName = (k) => (k ? app.t("terms.kind." + k) : app.t("terms.kind.unknown"));

  /* a role's field of a term's kind, for how its shape shows it (fields.js); one the kind has not, as its role shows it */
  const roleFieldOf = (d, role, t) => (d && d.kinds ? entryFields(d, t).find((f) => f.role === role) : null) || { role, type: ROLE_TYPE[role] };
  /* 출처: the international (and other countries') sources first, then the Korean; each set named when both are there;
     each as its field's look shows it (a list, unless the shape says otherwise) */
  const sourcesRow = (t, d) => {
    const sets = [["intl", t.sources || [], "sources"], ["ko", t.sourcesKo || [], "sourcesKo"]].filter(([, xs, role]) => xs.length && !roleHidden(d, t, role));
    if (!sets.length) return "";
    const list = (xs, role) => pageValueHtml(roleFieldOf(d, role, t), xs);
    return `<dt>${esc(app.t("terms.f.sources"))}</dt><dd>${sets.length > 1 ? sets.map(([k, xs, role]) => `<div class="tsrcset"><span class="tsrcof">${esc(app.t("terms.src." + k))}</span>${list(xs, role)}</div>`).join("") : list(sets[0][1], sets[0][2])}</dd>`;
  };
  const renderOverview = () => {
    const terms = glossary.terms, ix = cols(), d = dictOf(current);
    /* the dictionary's own face while no folder is open */
    const own = !!ix && !!app.state.ownFolders;
    const face = d ? faceHtml(app, d, terms, { full: !own, bars, levels: termLevels(d) }) : "";
    if (!own) {
      main.innerHTML = face + `<p class="thint">${esc(app.t("terms.openFolder"))}</p>`;
      return;
    }
    let html = face;
    const counts = terms.map((t) => [t, colCount(t)]);
    const used = counts.filter(([, n]) => n > 0);
    const top = used.sort((a, b) => b[1] - a[1]).slice(0, 12);
    /* the most used terms, then the use by subject: one card, a row each */
    html += `<div class="tuse"><section><h3>${esc(app.t("terms.most"))}</h3>${bars(top.map(([t, n]) => [t.name, n]), top.length ? top[0][1] : 1, (k) => k, top.map(([t]) => t.id))}</section>`;
    const byMajor = new Map();
    for (const [t, n] of counts) { const m = t.path[0] || "—", v = byMajor.get(m) || [0, 0]; v[0]++; if (n) v[1]++; byMajor.set(m, v); }
    html += `<section><h3>${esc(app.t("terms.coverage"))}</h3><div class="tbars">${[...byMajor].map(([m, [total, u]]) => `<div class="tbar"><span class="k">${esc(m)}</span><span class="b"><i style="width:${Math.max(3, Math.round((u / total) * 100))}%"></i></span><span class="v">${u}/${total}</span></div>`).join("")}</div></section></div>`;
    const unknown = unknownColumns(terms, ix, 200);
    html += `<section class="tbox"><h3>${esc(app.t("terms.unknown"))}</h3><p class="thint">${esc(app.t("terms.unknown.why"))}</p>${unknown.length ? moreHtml(app, { id: "terms.unknown", key: current, first: 25, step: 50, chips: true, cls: "tchips", items: unknown.map((u) => (u.nearest ? `<button type="button" class="tchip near" data-term="${u.nearest.term.id}" title="${esc(app.t("terms.nearTip", { name: u.nearest.name, d: u.nearest.distance }))}">${esc(u.header)}<span class="n">${u.columns}</span><span class="tto">→ ${esc(u.nearest.term.name)}</span></button>` : `<button type="button" class="tchip" data-register="${esc(u.header)}" title="${esc(app.t("terms.register", { name: u.header }))}">${esc(u.header)}<span class="n">${u.columns}</span></button>`)) }) : `<p class="tnone">${esc(app.t("terms.none"))}</p>`}</section>`;
    const unusedList = counts.filter(([, n]) => !n);
    if (unusedList.length) html += `<section class="tbox"><h3>${esc(app.t("terms.unused"))} <small class="tsub">${unusedList.length}</small></h3>${moreHtml(app, { id: "terms.unused", key: current, first: 30, step: 60, chips: true, cls: "tchips", items: unusedList.map(([t]) => `<button type="button" class="tchip" data-term="${t.id}">${esc(t.name)}</button>`) })}</section>`;
    main.innerHTML = html;
    /* the pivot: the corpus counted by the dictionary's layers and terms, opened and folded on both axes */
    if (d) {
      if (!pivotStates.has(d.id)) pivotStates.set(d.id, { measure: "mentions", dim: "folder", rowsOpen: new Set(), colsOpen: new Set(), cell: null });
      main.insertAdjacentHTML("beforeend", '<div class="tpivot-host"></div>');
      const host = main.querySelector(".tpivot-host");
      const mount = () => mountPivot(host, app, { levels: termLevels(d), terms, uses: usesCache.uses, state: pivotStates.get(d.id) });
      if (usesCache && usesCache.corpus === app.corpus && usesCache.glossary === glossary) mount();
      else {
        /* the folder counted by every term takes a moment: a spinner while it is, the page drawn first */
        host.innerHTML = `<section class="tpivot"><h3>${esc(app.t("pivot.title"))}</h3><div class="tspin" role="status"><span class="spinner" aria-hidden="true"></span>${esc(app.t("pivot.counting", { n: terms.length.toLocaleString(app.lang), docs: app.corpus.docs.length.toLocaleString(app.lang) }))}</div></section>`;
        const corpus = app.corpus, g = glossary;
        requestAnimationFrame(() => setTimeout(() => {
          if (app.corpus !== corpus || glossary !== g) return;
          usesCache = { corpus, glossary: g, uses: termUses(terms, corpus, ix) };
          if (host.isConnected) mount();
        }, 0));
      }
    }
  };

  /* the term's 계산식 run on the folder's tables: each table's result, or why it could not run */
  const problemText = (p) => app.t(p.code, p.params);
  const markAt = (text, at) => (at >= 0 && at < text.length ? `${esc(text.slice(0, at))}<mark>${esc(text[at])}</mark>${esc(text.slice(at + 1))}` : esc(text) + (at >= text.length ? "<mark> </mark>" : ""));
  const shown = (v) => (v === null ? "—" : typeof v === "number" ? (Number.isInteger(v) ? v : Math.round(v * 100) / 100).toLocaleString(app.lang) : String(v));
  const formulaHtml = (t) => {
    const r = formulaRuns(t, app.corpus.docs, glossary ? glossary.terms : []), docs = app.corpus.docs;
    let body;
    if (r.problem) body = `<p class="tfproblem"><code class="tformula">${markAt(t.formula, r.problem.at)}</code></p><p class="thint">${esc(app.t(r.problem.code === "formula.err.words" ? "formula.words" : "formula.cannot", { why: problemText(r.problem) }))}</p>`;
    else if (!r.runs.length) body = `<p class="tnone">${esc(r.nearest ? app.t("formula.nearest", { file: docs[r.nearest.doc].name, missing: r.nearest.missing.join(", ") }) : app.t("formula.noTable", { names: r.names.join(", ") }))}</p>`;
    else {
      const resultText = (x) => (x.problem ? problemText(x.problem) : x.result.kind === "value" ? shown(x.result.value) : app.t("formula.rows", { n: x.result.values.length, blank: x.result.blank }));
      body = tableHtml(app, { id: "term.formula", key: String(t.id), rows: r.runs, attrs: (x) => (x.problem ? ' class="off"' : ""), cols: [
        { key: "file", label: app.t("terms.c.file"), text: (x) => docs[x.doc].name, html: (x) => `${docLink(x.doc)}${docs[x.doc].tables.length > 1 ? `<div class="tsub">#${x.table + 1}</div>` : ""}` },
        { key: "columns", label: app.t("formula.columns"), text: (x) => x.columns.join(", "), html: (x) => x.columns.map((c, i) => `<div><b>${esc(r.names[i])}</b>${normalName(c) !== normalName(r.names[i]) ? ` <span class="tsub">= ${esc(c)}</span>` : ""}</div>`).join("") },
        { key: "result", label: app.t("formula.result"), text: resultText, num: (x) => (!x.problem && x.result.kind === "value" && typeof x.result.value === "number" ? x.result.value : Number.NEGATIVE_INFINITY), filter: false,
          html: (x) => (x.problem ? `<span class="tkind bad">⚠ ${esc(problemText(x.problem))}</span>`
            : x.result.kind === "value" ? `<b class="tfvalue">${esc(shown(x.result.value))}</b>`
            : `<div class="tsamples">${x.result.values.slice(0, 8).map((v) => `<span>${esc(shown(v))}</span>`).join("")}</div><div class="tsub">${esc(app.t("formula.rows", { n: x.result.values.length, blank: x.result.blank }))}</div>`) },
      ] });
    }
    return `<section class="tformulas"><h3>${esc(app.t("formula.title"))}</h3><p class="thint">${esc(app.t("formula.why"))}</p>${body}</section>`;
  };
  /* the definition and its note in the page's language first, the other language's beneath: in Korean the Korean
     definition and note, then the English; otherwise the English, then the Korean. Each as its field's look shows it
     (a note set to be a quote, as a quote) */
  const definitionRows = (t, d) => {
    const row = (label, role, v) => (v && !roleHidden(d, t, role) ? `<dt>${esc(app.t(label))}</dt><dd>${pageValueHtml(roleFieldOf(d, role, t), v)}</dd>` : "");
    const ko = app.lang === "ko", both = !!(t.aboutKo || t.noteKo);
    const english = row(ko && both ? "terms.f.aboutEn" : "terms.f.about", "about", t.about) + row(ko && both ? "terms.f.noteEn" : "terms.f.note", "note", t.note);
    const korean = row("terms.f.aboutKo", "aboutKo", t.aboutKo) + row("terms.f.noteKo", "noteKo", t.noteKo);
    return ko ? korean + english : english + korean;
  };
  /** 입력 put to what is picked: a term, to edit; a group, its own fields to fill; else as it was left. */
  const entryFrom = (d) => {
    if (!d) return;
    const t = picked >= 0 && glossary ? glossary.terms[picked] : null, r = t ? d.records.find((x) => x.id === t.record) : null;
    /* the column names terms took, kept: they stay greyed in the list */
    const taken = (entryStates.get(d.id) || {}).taken || [];
    if (r) entryStates.set(d.id, { draft: { path: [...r.path], name: r.name, values: JSON.parse(JSON.stringify(r.values)), groups: {} }, editing: r.id, group: null, pasted: "", said: "", taken });
    else if (pickedGroup) entryStates.set(d.id, { draft: { path: termLevels(d).map((_l, i) => pickedGroup.at[i] || ""), name: "", values: {}, groups: {} }, editing: -1, group: pickedGroup, pasted: "", said: "", taken });
  };
  /* a group's page: its own fields, how the terms under it fall (worked out from the shape), and those terms */
  const renderGroup = (d, g) => {
    const layers = termLevels(d), l = layers[g.level];
    const vals = groupValues(d, l.key, g.at);
    const under = glossary.terms.filter((t) => g.at.every((x, i) => t.path[i] === x));
    const has = (v) => !(v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length));
    main.innerHTML = `<div class="tpath">${g.at.slice(0, -1).map(esc).join(' <span aria-hidden="true">›</span> ')}</div><h2 class="tname1">${esc(g.at[g.at.length - 1])} <span class="tko">${esc(l.name)}</span></h2>` +
      `<dl class="tdef">${l.fields.filter((f) => !isHidden(f)).map((f) => `<dt>${esc(f.name)}</dt><dd>${has(vals[f.key]) ? pageValueHtml(f, vals[f.key]) : "—"}</dd>`).join("")}</dl>` +
      makeUpHtml(app, d, under, { bars, levels: layers, from: g.level + 1, key: d.id + "\u0001" + g.at.join("\u0000") }) +
      `<section class="tbox"><h3>${esc(app.t("group.terms"))} <small class="tsub">${under.length.toLocaleString(app.lang)}</small></h3>` +
      moreHtml(app, { id: "group.terms", key: d.id + "\u0001" + g.at.join("\u0000"), first: 40, step: 80, chips: true, cls: "tchips", items: under.map((t) => `<button type="button" class="tchip" data-term="${t.id}">${esc(t.name)}</button>`) }) + "</section>";
  };
  const renderTerm = (t, d) => {
    const roleField = (role) => roleFieldOf(d, role, t);
    const kind = typeKind(t.type);
    /* a language's word is no column of the company's: no data type, formula, personal-data row or standard column
       saying it lacks them */
    const it = !d.language;
    const typeRow = t.type || it;
    /* a role's row, empty, only when the entry's kind has the field: a code value with no synonyms has no row saying so */
    const hasRole = (role) => entryFields(d, t).some((f) => f.role === role);
    const head = `<div class="tpath">${t.path.map(esc).join(' <span aria-hidden="true">›</span> ')}</div><h2 class="tname1">${esc(t.name)}${besideOf(t) && besideOf(t) !== t.name ? ` <span class="tko">${esc(besideOf(t))}</span>` : ""}${d.kinds.length > 1 ? `<span class="tkindtag">${esc(entryKind(d, t).name)}</span>` : ""}</h2>`;
    /* the page's sections, by name, shown in the order its kind's layout says (PAGE_SECTIONS when it says none) */
    const parts = {};
    const order = (entryKind(d, t) && entryKind(d, t).layout && entryKind(d, t).layout.page) || PAGE_SECTIONS;
    const pageOf = () => head + order.map((k) => parts[k] || "").join("");
    parts.fields = `<dl class="tdef">${typeRow ? `<dt>${esc(app.t("terms.f.type"))}</dt><dd>${t.type ? `<code>${esc(t.type)}</code> <span class="tkind">${esc(kindName(kind))}</span> <span class="tsub">${esc(app.t("std.byStandardNo", { col: t.standardType }))}</span>` : `<span class="tsub">${esc(app.t(app.meta ? "std.typeNone" : "std.sensitiveNoMeta"))}</span>`}</dd>` : ""}` +
      (!roleHidden(d, t, "synonyms") && (t.synonyms.length || hasRole("synonyms")) ? `<dt>${esc(app.t("terms.f.synonyms"))}</dt><dd>${t.synonyms.length ? pageValueHtml(roleField("synonyms"), t.synonyms) : "—"}</dd>` : "") +
      (!roleHidden(d, t, "formula") && (t.formula || (it && hasRole("formula"))) ? `<dt>${esc(app.t("terms.f.formula"))}</dt><dd>${t.formula ? pageValueHtml(roleField("formula"), t.formula) : "—"}</dd>` : "") +
      definitionRows(t, d) +
      /* the dictionary's own fields (a reference, an owner's note...) and those of the roles with no row of their own
         (the owner), under their names, as its shape shows them */
      shownFields(d, t).filter((x) => !OWN_ROW_ROLES.has(x.f.role) && !isHidden(x.f)).map(({ f, v }) => `<dt>${esc(f.name)}</dt><dd>${pageValueHtml(f, v)}</dd>`).join("") +
      sourcesRow(t, d) +
      (t.commonStd ? `<dt>${esc(app.t("terms.f.commonStd"))}</dt><dd class="tcommonstd">${t.commonStd.abbr ? `<code>${esc(t.commonStd.abbr)}</code> ` : ""}${esc(t.commonStd.term)}${t.commonStd.domain ? ` · ${esc(t.commonStd.domain)}` : ""}${t.commonStd.basis ? ` <span class="tsub">${esc(app.t("terms.f.commonStd." + t.commonStd.basis))}</span>` : ""}</dd>` : "") +
      (it ? termSensitiveRow(app, sem, t) : "") + "</dl>";
    if (it) parts.standard = termStandardHtml(app, sem, t);
    const ix = cols();
    if (!ix) { main.innerHTML = pageOf() + `<p class="thint">${esc(app.t("terms.openFolder"))}</p>`; return; }
    if (t.formula) parts.formula = formulaHtml(t);
    /* the term in the company's database: the columns its names head, with their types, against the type declared */
    if (app.schema && app.schema.size && !(app.meta && sem.standardsOf(t).length)) {
      const names = new Set([t.name, t.korean, ...t.synonyms].filter(Boolean).map(keyOfName)), declared = typeKind(t.type);
      const inDb = app.schema.tables.flatMap((x) => x.columns.filter((c) => names.has(keyOfName(c.name))).map((c) => ({ x, c })));
      const agrees = ({ c }) => !declared || !c.type || typeKind(c.type) === declared;
      parts.database = `<section><h3>${esc(app.t("schema.inDb"))}</h3>` + (inDb.length ? tableHtml(app, { id: "term.indb", key: String(t.id), rows: inDb, attrs: (y) => (agrees(y) ? "" : ' class="off"'), cols: [
        { key: "table", label: app.t("schema.table"), text: ({ x }) => tableName(x) },
        { key: "column", label: app.t("schema.column"), text: ({ c }) => c.name, html: ({ c }) => `<b>${esc(c.name)}</b>` },
        { key: "type", label: app.t("schema.type"), text: ({ c }) => c.type || "—", html: (y) => `<span class="tkind${agrees(y) ? "" : " bad"}">${agrees(y) ? "" : "⚠ "}${esc(y.c.type || "—")}</span>` },
      ] }) : `<p class="tnone">${esc(app.t("schema.notInDb"))}</p>`) + "</section>";
    }
    const u = usageOf(t, app.corpus, ix);
    /* its uses in one card, a row each: by name, by folder, by kind of file, by the values its columns hold */
    parts.use = `<div class="tuse"><section><h3>${esc(app.t("terms.byName"))}</h3><div class="tbars">${u.byName.map((b) => `<div class="tbar"><span class="k">${esc(b.name)}</span><span class="b"><i style="width:${Math.max(3, Math.round(((b.columns + b.docs) / Math.max(1, ...u.byName.map((x) => x.columns + x.docs))) * 100))}%"></i></span><span class="v">${esc(app.t("terms.colsDocs", { c: b.columns, d: b.docs }))}</span></div>`).join("")}</div></section>` +
      `<section><h3>${esc(app.t("terms.byFolder"))}</h3>${bars(u.byFolder, u.documents, (k) => k || app.state.folderName, null, { id: "term.byFolder", key: String(t.id) })}</section>` +
      `<section><h3>${esc(app.t("terms.byFamily"))}</h3>${bars(u.byFamily, u.documents, (k) => app.t("family." + k))}</section>` +
      `<section><h3>${esc(app.t("terms.kinds"))}</h3>${bars(u.kinds, u.columns.length, kindName)}</section></div>`;
    if (u.near.length) {
      /* a column named alike in many of a file's tables (a query's statements, a book's sheets) is one row, its count beside */
      const near = new Map();
      for (const c of u.near) {
        const k = [c.doc, c.header, c.by, c.kind].join("\u0000");
        if (near.has(k)) near.get(k).n++;
        else near.set(k, { ...c, n: 1 });
      }
      parts.near = `<section><h3>${esc(app.t("terms.near"))} <small class="tsub">${near.size}</small></h3><p class="thint">${esc(app.t("terms.near.why"))}</p>` + tableHtml(app, { id: "term.near", key: String(t.id), rows: [...near.values()], cols: [
        { key: "file", label: app.t("terms.c.file"), text: (c) => app.corpus.docs[c.doc].name, html: (c) => `${docLink(c.doc)}${c.n > 1 ? ` <span class="tsub">${esc(app.t("terms.c.times", { n: c.n }))}</span>` : ""}` },
        { key: "header", label: app.t("terms.c.header"), text: (c) => c.header, html: (c) => `<b>${esc(c.header)}</b>` },
        { key: "by", label: app.t("terms.c.nearTo"), text: (c) => c.by },
        { key: "edits", label: app.t("terms.c.edits"), text: (c) => String(c.distance), num: (c) => c.distance },
        { key: "kind", label: app.t("terms.c.kind"), text: (c) => kindName(c.kind), html: (c) => `<span class="tkind">${esc(kindName(c.kind))}</span>` },
      ] }) + "</section>";
    }
    parts.mentions = `<section><h3>${esc(app.t("terms.mentions"))}${u.mentions.length ? ` <small class="tsub">${u.mentions.length.toLocaleString(app.lang)}</small>` : ""}</h3>` + (u.mentions.length ? moreHtml(app, { id: "term.mentions", key: String(t.id), first: 20, step: 40, chips: true, cls: "tmentions dt-card", items: u.mentions.map((m) => docLink(m.doc, `<span class="n">${m.count}</span>${m.ocr ? `<span class="tocr" title="${esc(app.t("terms.viaOcr.why"))}">${esc(app.t("terms.viaOcr"))}</span>` : ""}`)) }) : `<p class="tnone">${esc(app.t("terms.none"))}</p>`) + "</section>";
    /* the inferred mentions, apart from the exact ones: found once the page is drawn */
    parts.inferred = `<section class="tinferred" data-inferred-term="${t.id}"><h3>${esc(app.t("inferred.title"))}</h3><p class="thint">${esc(app.t("inferred.finding"))}</p></section>`;
    const placeText = (c) => [folderOf(app.corpus.docs[c.doc].path) || app.state.folderName, sourceText(app, app.corpus.docs[c.doc])].filter(Boolean).join(" · ");
    parts.columns = `<section><h3>${esc(app.t("terms.columns"))}</h3>` + (u.columns.length ? tableHtml(app, { id: "term.cols", key: String(t.id), rows: u.columns, cls: "tcolsof", attrs: (c) => (c.agrees ? "" : ' class="off"'), cols: [
      { key: "file", label: app.t("terms.c.file"), text: (c) => app.corpus.docs[c.doc].name + " " + placeText(c), html: (c) => `${docLink(c.doc)}<div class="tsub">${esc(placeText(c))}</div>` },
      { key: "where", label: app.t("terms.c.where"), text: (c) => c.where || "—" },
      { key: "header", label: app.t("terms.c.header"), text: (c) => c.header, html: (c) => `<b>${esc(c.header)}</b>${normalName(c.by) !== normalName(t.name) ? `<div class="tsub">${esc(app.t("terms.as", { name: c.by }))}</div>` : ""}` },
      { key: "kind", label: app.t("terms.c.kind"), text: (c) => kindName(c.kind), html: (c) => `<span class="tkind${c.agrees ? "" : " bad"}">${c.agrees ? "✓" : "⚠"} ${esc(kindName(c.kind))}</span>` },
      { key: "filled", label: app.t("terms.c.filled"), text: (c) => `${c.filled}/${c.rows}`, num: (c) => c.filled, filter: false, html: (c) => `${c.filled}/${c.rows} · ${esc(app.t("terms.distinct", { n: c.distinct }))}` },
      { key: "samples", label: app.t("terms.c.samples"), sort: false, filter: false, html: (c) => `<div class="tsamples">${c.samples.map((raw) => { const v = app.maskCell(c.header, raw, placeOfTable(app.corpus.docs[c.doc], app.corpus.docs[c.doc].tables[c.table])); return `<span>${esc(v.length > 24 ? v.slice(0, 23) + "…" : v)}</span>`; }).join("")}</div>` },
    ] }) : `<p class="tnone">${esc(app.t("terms.noColumns"))}</p>`) + "</section>";
    /* the folder's own candidates for synonyms: the words near the term in the space of meaning (LSA), shown with
       their numbers: on a plane, their cosines, and one worked out */
    const names = new Set([t.name, t.korean, ...t.synonyms].filter(Boolean).map(normalName));
    const ex = app.corpus.explainNear ? app.corpus.explainNear(t.name, 30) : null;
    if (ex) ex.near = ex.near.filter((x) => x.cos > 0.3 && !names.has(normalName(x.name))).slice(0, 14);
    spaceLast = ex && ex.near.length ? { ex, layout: spaceLayout(ex) } : null;
    if (spaceLast) parts.related = `<section class="tspace"><h3>${esc(app.t("terms.related"))}</h3><p class="thint">${esc(app.t("terms.related.why"))}</p><div class="spbody">${spaceHtml(app, ex, spacePick, { rot: spaceRot })}</div></section>`;
    main.innerHTML = pageOf();
    fillInferred(t);
  };

  /* the dictionary in view's forms dismissed for a term, by its record */
  const dismissedOf = (t) => { const d = dictOf(current); return new Set(((d && d.dismissed) || {})[t.record] || []); };
  /* a term's inferred mentions drawn into their section, a moment after the page: found once, kept */
  const fillInferred = (t) => {
    const job = ++inferredJob;
    setTimeout(() => {
      const host = job === inferredJob && main.querySelector(`.tinferred[data-inferred-term="${t.id}"]`);
      if (!host || !glossary || !app.corpus) return;
      const items = inferredOf(t, app.corpus, { terms: glossary.terms, columns: cols(), words: app.meta ? app.meta.words : [], dismissed: dismissedOf(t) });
      host.innerHTML = inferredHtml(t, items);
    }, 0);
  };
  const markedHtml = (snip) => { let out = "", at = 0; for (const [a, b] of snip.marks) { out += esc(snip.text.slice(at, a)) + `<mark>${esc(snip.text.slice(a, b))}</mark>`; at = b; } return out + esc(snip.text.slice(at)); };
  /* why a place is the term: the passage's meaning, the term's name near, its subject's terms, a column's table */
  const evidenceHtml = (p) => [
    p.meaning >= 0.25 ? app.t("inferred.ev.meaning", { c: p.meaning.toFixed(2) }) : "",
    p.near === 1 ? app.t("inferred.ev.near") : p.near ? app.t("inferred.ev.section") : "",
    p.subject ? app.t(p.subject >= 1 ? "inferred.ev.subjects" : "inferred.ev.subject") : "",
    p.header && p.column ? app.t("inferred.ev.column", { p: Math.round(p.column * 100) }) : "",
    p.header && p.agrees === false ? app.t("inferred.ev.kindOff") : "",
  ].filter(Boolean).map((x) => `<span class="tinf-chip">${esc(x)}</span>`).join("");
  /* the form as the folder writes it: at its first place, else as found */
  const writtenOf = (m) => (m.places.find((p) => p.written) || {}).written || (m.places.find((p) => p.header) || {}).header || m.form;
  const inferredHtml = (t, items) => {
    const n = items.reduce((k, m) => k + m.places.length, 0), d = dictOf(current), canAdd = !!(d && entryFields(d, t).some((f) => f.role === "synonyms"));
    const undo = inferredUndo && inferredUndo.term === t.id ? `<div class="tinf-undo" role="status"><span>${esc(inferredUndo.text)}</span><button type="button" data-inf-undo>${esc(app.t("inferred.undo"))}</button></div>` : "";
    const forms = items.map((m) => {
      const w = writtenOf(m), p = Math.round(m.confidence * 100);
      const places = m.places.map((x) => `<li>${docLink(x.doc)}<span class="tinf-snip">${x.snippet ? markedHtml(x.snippet) : esc(app.t("inferred.column", { header: x.header })) + (x.where ? ` <span class="tsub">${esc(x.where)}</span>` : "")}</span><span class="tinf-ev">${evidenceHtml(x)}</span></li>`).join("");
      return `<div class="tinf" data-inf-key="${esc(m.key)}"><div class="tinf-head"><code class="tinf-form">${esc(w)}</code><span class="tkind">${esc(app.t("inferred.kind." + m.kind))}</span>` +
        `<span class="tinf-conf" title="${esc(app.t("inferred.confidence.why"))}"><i><b style="width:${p}%"></b></i>${esc(app.t("inferred.confidence", { p }))}</span><span class="tsub tinf-why">${esc(app.t("inferred.from", { name: m.from, why: m.why }))}</span><span class="grow"></span>` +
        `<button type="button" class="primary" data-inf-confirm="${esc(w)}"${canAdd ? "" : " disabled"} title="${esc(app.t(canAdd ? "inferred.confirm.why" : "inferred.noSynonyms", { form: w, term: t.name }))}">${esc(app.t("inferred.confirm"))}</button>` +
        `<button type="button" data-inf-dismiss="${esc(m.key)}" data-inf-form="${esc(w)}" title="${esc(app.t("inferred.dismiss.why", { form: w }))}">${esc(app.t("inferred.dismiss"))}</button></div>` +
        `<ul class="tinf-places">${places}</ul>${m.docs > m.places.length ? `<p class="tsub">${esc(app.t("inferred.more", { n: m.docs }))}</p>` : ""}</div>`;
    }).join("");
    return `<h3>${esc(app.t("inferred.title"))} <small class="tsub">${n.toLocaleString(app.lang)}</small></h3><p class="thint">${esc(app.t("inferred.why"))}</p>${undo}` + (forms || `<p class="tnone">${esc(app.t("inferred.none"))}</p>`);
  };
  /* a form confirmed: added to the term's synonyms in the dictionary in view, which is put in use again, so the form
     is an exact name from then on; a form dismissed: kept with the dictionary, never put forward for the term again */
  const confirmInferred = (t, form) => {
    const d = dictOf(current), f = d && entryFields(d, t).find((x) => x.role === "synonyms"), r = d && d.records.find((x) => x.id === t.record);
    if (!f || !r) return;
    const was = Array.isArray(r.values[f.key]) ? r.values[f.key] : [];
    const next = putRecord(d, { ...r, values: { ...r.values, [f.key]: [...was, form] } });
    inferredUndo = { term: t.id, prev: d, names: true, text: app.t("inferred.confirmed", { form, term: t.name }) };
    save(next);
    use(next);
  };
  const dismissInferred = (t, key, form) => {
    const d = dictOf(current);
    if (!d) return;
    const dismissed = { ...(d.dismissed || {}) };
    dismissed[t.record] = [...new Set([...(dismissed[t.record] || []), key])];
    inferredUndo = { term: t.id, prev: d, names: false, text: app.t("inferred.dismissed", { form, term: t.name }) };
    save({ ...d, dismissed, changed: Date.now() });
  };
  const undoInferred = () => {
    const u = inferredUndo;
    if (!u) return;
    inferredUndo = null;
    save(u.prev);
    if (u.names) use(u.prev);
  };


  const inUse = () => dictOf(store.remembered(ACTIVE_KEY, ""));
  app.actions.download = (text, type, name) => download(text, type, name);
  const download = (text, type, name) => {
    const url = URL.createObjectURL(new Blob([text], { type })), link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  /* + 사전 추가: a name, then where to start; the usual or an empty shape opens the shape editor */
  let start = "default", draftName = "";
  /* the shape editor of a dictionary being made, whose definition shows its name as typed */
  let newShape = null;
  const renderNew = () => {
    tree.innerHTML = "";
    /* 만들기 and 취소 at the top, beside the title, for a shape being drawn */
    const acts = start === "default" || start === "empty" ? `<span class="grow"></span><button type="button" class="primary" data-act="new-create">${esc(app.t("dict.create"))}</button><button type="button" data-act="new-cancel">${esc(app.t("shape.cancel"))}</button>` : "";
    main.innerHTML = `<div class="tnew"><div class="tbar1"><h2>${esc(app.t("dict.new"))}</h2>${acts}</div><label class="tfield"><span>${esc(app.t("dict.name"))}</span><input type="text" class="tname-in" value="${esc(draftName)}" placeholder="${esc(app.t("dict.namePlaceholder"))}"></label>` +
      `<div class="tstarts" role="group" aria-label="${esc(app.t("dict.start"))}">${["default", "empty", "file", "standard", "es", "de"].map((k) => `<button type="button" data-start="${k}" aria-pressed="${start === k}">${esc(app.t("dict.start." + k))}</button>`).join("")}</div>` +
      `<p class="thint">${esc(app.t("dict.start." + start + ".why", { n: WORD_LANGUAGES[start] ? WORD_LANGUAGES[start].words.length.toLocaleString(app.lang) : ENTERPRISE_COUNT, areas: ENTERPRISE_TERMS.length }))}</p>${problem ? `<p class="problem">${esc(problem)}</p>` : ""}<div class="tshape-host"></div></div>`;
    const shapeHost = main.querySelector(".tshape-host");
    if (start === "default" || start === "empty") {
      const shape = start === "default" ? defaultShape() : { levels: [], top: [], kinds: [] };
      newShape = mountShapeEditor(shapeHost, app, shape, { hideSave: true, name: () => main.querySelector(".tname-in")?.value || app.t("dict.untitled"), saveLabel: app.t("dict.create"), onSave: (s) => add(newDictionary(main.querySelector(".tname-in").value || app.t("dict.untitled"), s)), onCancel: list.length ? () => { current = list[list.length - 1].id; render(); } : undefined });
    } else if (start === "file") {
      shapeHost.innerHTML = `<button type="button" class="primary" data-act="open">${esc(app.t("terms.open"))}</button><p class="thint">${esc(app.t("terms.empty.shapes"))}</p>`;
    } else if (WORD_LANGUAGES[start]) {
      /* a built-in language dictionary: a language's core vocabulary */
      shapeHost.innerHTML = `<button type="button" class="primary" data-act="language" data-lang="${start}">${esc(app.t("dict.language.add", { name: app.t("dict.start." + start) }))}</button>`;
    } else {
      /* the built-in dictionary: the Enterprise Business Dictionary */
      shapeHost.innerHTML = `<button type="button" class="primary" data-act="standard">${esc(app.t("dict.standard.add"))}</button>`;
    }
  };

  /* a dictionary picked: its name, the toggles, its actions, then the overview or the shape */
  /* a dictionary's README: its own, or for the built-in one added before dictionaries kept one, the one written for it */
  const readmeOf = (d) => (typeof d.readme === "string" ? d.readme : isEnterprise(d) ? enterpriseReadme() : "");
  const renderDict = (d) => {
    renderTree();
    /* the views: the overview (with the pivot), putting terms in, and the dictionary as JSON; the
       shape is the dictionary's settings, beside renaming and deleting */
    /* the dictionary's name leads back to its front page from any of its terms or views */
    const bar = `<div class="tbar1"><h2><button type="button" class="tdhome" data-home title="${esc(app.t("dict.home"))}">${esc(d.name)}</button></h2><div class="tseg" role="group" aria-label="${esc(app.t("dict.view"))}">${["readme", "overview", "entry", "json"].map((k) => `<button type="button" data-tab="${k}" aria-pressed="${tab === k}">${esc(app.t("dict.tab." + k))}</button>`).join("")}</div>` +
      /* to learn and to see the terms: one at a time, shuffled (랜덤), or on the map of meaning; a switch of their own */
      `<div class="tseg tswitch" role="group" aria-label="${esc(app.t("dict.learn"))}">${["random", "map"].map((k) => `<button type="button" class="trandbtn" data-tab="${k}" aria-pressed="${tab === k}">${esc(app.t("dict.tab." + k))}</button>`).join("")}</div><span class="grow"></span>` +
      `<button type="button" data-tab="shape" aria-pressed="${tab === "shape"}">${esc(app.t("dict.settings"))}</button><button type="button" data-act="rename">${esc(app.t("dict.rename"))}</button><button type="button" data-act="delete" class="${confirmDelete ? "danger" : ""}">${esc(app.t(confirmDelete ? "dict.deleteSure" : "dict.delete"))}</button>${tab === "shape" ? `<button type="button" class="primary" data-act="shape-save">${esc(app.t("dict.save"))}</button>` : ""}</div>`;
    if (tab === "readme") {
      const md = readmeOf(d);
      main.innerHTML = bar + (readmeEdit
        ? `<div class="treadme-edit"><div class="tbar2"><span class="thint">${esc(app.t("readme.markdown"))}</span><span class="grow"></span><button type="button" data-act="readme-cancel">${esc(app.t("shape.cancel"))}</button><button type="button" class="primary" data-act="readme-save">${esc(app.t("dict.save"))}</button></div><textarea class="treadme-in" spellcheck="false" aria-label="README">${esc(md)}</textarea></div>`
        : md ? `<article class="treadme"><button type="button" class="treadme-editbtn" data-act="readme-edit">${esc(app.t("readme.edit"))}</button>${markdownHtml(md)}</article>`
        : `<div class="treadme-none"><p class="thint">${esc(app.t("readme.none"))}</p><button type="button" class="primary" data-act="readme-edit">${esc(app.t("readme.write"))}</button></div>`);
      return;
    }
    if (tab === "map") {
      main.innerHTML = bar + '<div class="tmap-host"></div>';
      mountMeaningMap(main.querySelector(".tmap-host"), app, {
        terms: glossary ? glossary.terms : [],
        open: (id) => { tab = "overview"; picked = id; reveal(id); render(); main.scrollTop = 0; },
        detail: (el, w) => { el.innerHTML = mapDetailHtml(app, sem, w, { docLink, ix: cols(), kindName }); el.dataset.mmTerm = w.term ? String(w.term.id) : ""; },
      });
      return;
    }
    if (tab === "random") {
      main.innerHTML = bar + '<div class="trand-host"></div>';
      if (!decks.has(d.id)) decks.set(d.id, { order: [], at: 0 });
      mountRandom(main.querySelector(".trand-host"), app, {
        dict: d,
        terms: glossary ? glossary.terms : dictionaryTerms(d),
        deck: decks.get(d.id),
        lang: d.language || "",
        open: (id) => { tab = "overview"; picked = id; reveal(id); render(); main.scrollTop = 0; },
      });
      return;
    }
    if (tab === "entry") {
      main.innerHTML = bar + '<div class="tentry-host"></div>';
      if (!entryStates.has(d.id)) entryStates.set(d.id, { draft: null, editing: -1, pasted: "", said: "" });
      mountRecords(main.querySelector(".tentry-host"), app, { dict: d, terms: glossary ? glossary.terms : [], index: cols(), state: entryStates.get(d.id), onSave: (next, info) => {
        save(next);
        use(next);
        /* a term added or saved: its page, not the form again */
        const saved = info && info.saved, t = saved && glossary ? glossary.terms.filter((x) => x.name === saved.name.trim()).sort((a, b) => Number(b.path.join("\u0000") === saved.path.filter(Boolean).join("\u0000")) - Number(a.path.join("\u0000") === saved.path.filter(Boolean).join("\u0000")) || b.record - a.record)[0] : null;
        if (t) { tab = "overview"; picked = t.id; reveal(t.id); main.scrollTop = 0; }
        /* a group's fields saved: its page */
        if (info && info.group) { tab = "overview"; picked = -1; pickedGroup = info.group; main.scrollTop = 0; }
        render();
      } });
      return;
    }
    if (tab === "json") {
      if (tab === "json") codeNow = { text: JSON.stringify(dictionaryJson(d), null, 2), lang: "json", file: d.name + ".dictionary.json", type: "application/json" };
      main.innerHTML = bar + `<p class="thint">${esc(app.t("dict.json.why"))}</p>` + (codeNow ? codeBlock(app, codeNow) : `<p class="thint">${esc(app.t("terms.openFolder"))}</p>`);
      return;
    }
    if (tab === "shape") {
      main.innerHTML = bar + `<p class="thint">${esc(app.t("dict.shape.why", { n: d.records.length }))}</p><div class="tshape-host"></div>`;
      /* each level's groups as the dictionary has them, so a level shows which of its groups it is */
      const examples = Object.fromEntries(d.levels.map((l, i) => [l.key, [...new Set(d.records.map((r) => (r.path || [])[i]).filter(Boolean))]]));
      mountShapeEditor(main.querySelector(".tshape-host"), app, d, { examples, hideSave: true, onSave: (s) => { const next = reshape(d, s); save(next); use(next); tab = "overview"; render(); } });
      return;
    }
    const t = glossary && glossary.terms[picked];
    const groupThere = !t && pickedGroup && glossary && termLevels(d)[pickedGroup.level] && glossary.terms.some((x) => pickedGroup.at.every((y, i) => x.path[i] === y));
    if (t) renderTerm(t, d);
    else if (groupThere) renderGroup(d, pickedGroup);
    else if (glossary && glossary.terms.length) renderOverview();
    else main.innerHTML = `<p class="thint">${esc(app.t("dict.noRecords"))}</p>`;
    main.insertAdjacentHTML("afterbegin", bar);
  };

  /* each of the two menus' sections folded or open by the arrow at the end of its card, remembered: the dictionaries
     open and the IT meta's sections folded until changed */
  const FOLD_DEFAULT = { dicts: "open", gov: "shut" };
  const folded = (k) => store.remembered("dict-fold-" + k, FOLD_DEFAULT[k]) === "shut";
  const foldBtn = (k, name) => `<button type="button" class="tdfold" data-menufold="${k}" aria-expanded="${!folded(k)}" aria-label="${esc(app.t(folded(k) ? "dict.unfold" : "dict.fold", { name }))}">${folded(k) ? "▸" : "▾"}</button>`;
  const renderList = () => {
    /* the business dictionaries first, under 용어 사전 */
    listEl.innerHTML = `<div class="tdroot" role="listitem"><button type="button" class="tdict${dictOf(current) || current === "new" ? " on" : ""}" data-dictroot><b>${esc(app.t("dict.root"))}</b><small>${esc(app.t("dict.rootSub", { n: list.length }))}</small></button>${foldBtn("dicts", app.t("dict.root"))}</div>` +
      `<div class="tdsubs" role="group" aria-label="${esc(app.t("dict.root"))}"${folded("dicts") ? " hidden" : ""}>${list.map((d) => `<button type="button" class="tdsub${current === d.id ? " on" : ""}" data-dict="${esc(d.id)}" aria-pressed="${current === d.id}" title="${esc(d.name)}"><span class="tdname">${esc(d.name)}</span><small>${esc(app.t("terms.count", { n: d.records.length.toLocaleString(app.lang) }))}${glossary && store.remembered(ACTIVE_KEY, "") === d.id ? " · " + esc(app.t("dict.inUse")) : ""}</small></button>`).join("")}` +
      `<button type="button" class="tdsub add${current === "new" ? " on" : ""}" data-act="new">+ ${esc(app.t("dict.add"))}</button></div>` +
      /* the IT metadata (IT 메타) below, its sections indented under it */
      `<div class="tdroot" role="listitem"><button type="button" class="tdict${current === "governance" ? " on" : ""}" data-dict="governance"><b>${esc(app.t("gov.title"))}</b><small>${esc(app.t("gov.sub", { n: (app.privacy.matches || []).length }))}</small></button>${foldBtn("gov", app.t("gov.title"))}</div>` +
      `<div class="tdsubs" role="group" aria-label="${esc(app.t("gov.title"))}"${folded("gov") ? " hidden" : ""}>${governancePage.sections.map((k) => `<button type="button" class="tdsub${current === "governance" && governancePage.tab() === k ? " on" : ""}" data-govsub="${k}" aria-pressed="${current === "governance" && governancePage.tab() === k}">${esc(app.t("gov.tab." + k))}</button>`).join("")}</div>`;
    /* where they are kept (this browser, or the server's repository), for the page's checks; not said in the menu */
    listEl.dataset.where = dicts.where();
  };

  const render = () => {
    side.querySelector("h2").textContent = app.t("dict.title");
    const d = dictOf(current);
    indexEl.querySelector(".tcount").textContent = d ? app.t("terms.count", { n: d.records.length.toLocaleString(app.lang) }) : "";
    indexEl.querySelector(".tiname").textContent = d ? d.name : "";
    blades.label("side", app.t("dict.title"));
    if (d) blades.label("index", d.name);
    if (current === "schema") current = "governance";
    find.placeholder = app.t("terms.find");
    find.setAttribute("aria-label", find.placeholder);
    for (const b of indexEl.querySelectorAll("[data-tree]")) b.textContent = app.t(b.dataset.tree === "open" ? "terms.expandAll" : "terms.collapseAll");
    /* the tree's grouping: the entries' own places, or one of the dictionary's views */
    const vs = indexEl.querySelector(".tviewsel"), views = d ? d.views || [] : [];
    vs.hidden = !views.length;
    vs.querySelector("span").textContent = app.t("view.groupBy");
    const nowV = viewNow();
    vs.querySelector("select").innerHTML = [`<option value="">${esc(app.t("view.places"))}</option>`, ...views.map((v) => `<option value="${esc(v.key)}"${nowV && nowV.key === v.key ? " selected" : ""}>${esc(v.name)}</option>`)].join("");
    indexEl.hidden = current === "new" || current === "governance" || !d;
    indexEl.setAttribute("aria-label", d ? app.t("terms.index", { name: d.name }) : "");
    tree.setAttribute("aria-label", app.t("terms.title"));
    renderList();
    if (current === "governance") { governancePage.before(main); tree.innerHTML = ""; main.innerHTML = governancePage.main(); governancePage.after(main); codeNow = governancePage.code(); }
    else if (current === "new" || !d) renderNew();
    else renderDict(d);
    fitSpace();
    /* where the view now is, for the browser's history (shell/history.js) */
    app.emit("place");
  };
  /* the map drawn again at the width its column has, when that is not the width it was drawn at; and so on every resize */
  function fitSpace() {
    const body = main.querySelector(".tspace .spbody"), svg = body && body.querySelector("svg.spmap");
    if (!svg || !spaceLast || !svg.clientWidth) return;
    if (spaceSize(svg.clientWidth)) body.innerHTML = spaceHtml(app, spaceLast.ex, spacePick, { rot: spaceRot });
  }
  let fitting = 0;
  if (typeof ResizeObserver === "function") new ResizeObserver(() => { cancelAnimationFrame(fitting); fitting = requestAnimationFrame(fitSpace); }).observe(main);

  /* the menus and the index, one handler: a menu's buttons are only in the one, the tree's rows only in the other */
  const onNav = (e) => {
    if (blades.click(e)) return;
    const a = e.target.closest("button[data-act]");
    if (a && a.dataset.act === "new") { current = "new"; problem = ""; render(); return; }
    const fb = e.target.closest("button[data-menufold]");
    if (fb) { const k = fb.dataset.menufold; store.remember("dict-fold-" + k, folded(k) ? "open" : "shut"); renderList(); listEl.querySelector(`button[data-menufold="${k}"]`)?.focus(); return; }
    if (e.target.closest("button[data-dictroot]")) { const d = dictOf(store.remembered(ACTIVE_KEY, "")) || list[0]; current = d ? d.id : "new"; picked = -1; tab = "overview"; if (d && !inUseNow(d)) { switchTo(d); return; } render(); return; }
    const sub = e.target.closest("button[data-govsub]");
    if (sub) { current = "governance"; governancePage.setTab(sub.dataset.govsub); render(); return; }
    const dd = e.target.closest("[data-dict]");
    if (dd) {
      current = dd.dataset.dict;
      picked = -1;
      pickedGroup = null;
      readmeEdit = false;
      tab = "overview";
      confirmDelete = false;
      const d = dictOf(current);
      if (d && !inUseNow(d)) { switchTo(d); return; }
      render();
      return;
    }
    /* every group opened, or every one closed to the first level; a search shows every group open, so it is cleared */
    const all = e.target.closest("button[data-tree]");
    if (all) {
      const o = glossary ? openNow() : open;
      o.clear();
      if (all.dataset.tree === "open" && glossary) for (const t of glossary.terms) for (const p of placesOf(t)) for (let k = 1; k <= p.length; k++) o.add(p.slice(0, k).join("\u0000"));
      if (filter) { filter = ""; find.value = ""; }
      renderTree();
      return;
    }
    /* a group folds and unfolds by its arrow only (and Enter or Space on it), not by its name */
    const cat = e.target.closest("[data-cat]");
    if (cat) {
      /* (an attribute cannot hold NUL, the separator of a group's path: the parser makes it U+FFFD) */
      const p = cat.dataset.cat.replace(/\uFFFD/g, "\u0000");
      if (e.target.closest(".tchev") || e.detail === 0 || !cat.classList.contains("pickable")) { if (e.target.closest(".tchev") || e.detail === 0) { const o = openNow(); if (o.has(p)) o.delete(p); else o.add(p); renderTree(); } return; }
      /* a group with fields of its own, picked by its name: its page, or in 입력 its fields to fill */
      const at = p.split("\u0000");
      pickedGroup = { level: at.length - 1, at };
      picked = -1;
      confirmDelete = false;
      if (tab === "entry") entryFrom(dictOf(current));
      else tab = "overview";
      render();
      main.scrollTop = 0;
      return;
    }
    const term = e.target.closest("[data-term]");
    if (!term) return;
    picked = Number(term.dataset.term);
    pickedGroup = null;
    /* in 용어 입력, a term picked is the one being edited: put in the form, marked in the list */
    const d = dictOf(current), t = glossary && glossary.terms[picked], r = d && t ? d.records.find((x) => x.id === t.record) : null;
    if (tab === "entry" && r) {
      entryStates.set(d.id, { draft: { path: [...r.path], name: r.name, values: JSON.parse(JSON.stringify(r.values)), groups: {} }, editing: r.id, pasted: "", said: "" });
      render();
      main.querySelector(".enlist tr.on")?.scrollIntoView({ block: "nearest" });
      main.querySelector(".enform [data-name]")?.focus();
      return;
    }
    tab = "overview";
    render();
    main.scrollTop = 0;
  };
  const onNavKey = (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target.closest("[data-cat], [data-term], [data-field]")) { e.preventDefault(); e.target.click(); }
  };
  for (const el of [side, indexEl]) { el.addEventListener("click", onNav); el.addEventListener("keydown", onNavKey); }
  main.addEventListener("click", async (e) => {
    /* an inferred form confirmed, dismissed, or the last of these undone: the page drawn again where it was */
    const inf = e.target.closest("button[data-inf-confirm], button[data-inf-dismiss], button[data-inf-undo]");
    if (inf) {
      const t = glossary && glossary.terms[picked];
      if (!t) return;
      const y = main.scrollTop;
      if (inf.dataset.infConfirm !== undefined) confirmInferred(t, inf.dataset.infConfirm);
      else if (inf.dataset.infDismiss !== undefined) dismissInferred(t, inf.dataset.infDismiss, inf.dataset.infForm);
      else undoInferred();
      render();
      main.scrollTop = y;
      return;
    }
    /* a name the dictionary lacks, registered: 용어 입력 opens with it in the form */
    const reg = e.target.closest("[data-register]");
    if (reg) {
      const d = dictOf(current);
      if (!d) return;
      entryStates.set(d.id, { draft: { path: termLevels(d).map(() => ""), name: reg.dataset.register, values: {}, groups: {} }, editing: -1, pasted: "", said: "" });
      tab = "entry";
      picked = -1;
      render();
      main.querySelector(".enform [data-level=\"0\"]")?.focus();
      return;
    }
    const code = e.target.closest("[data-code]");
    if (code && codeNow) {
      if (code.dataset.code === "save") download(codeNow.text, codeNow.type, codeNow.file);
      else { try { await navigator.clipboard.writeText(codeNow.text); code.textContent = app.t("code.copied"); } catch (_e) { code.textContent = app.t("code.copyFailed"); } }
      return;
    }
    const st = e.target.closest("[data-start]");
    if (st) { draftName = main.querySelector(".tname-in")?.value || draftName; start = st.dataset.start; problem = ""; render(); return; }
    if (e.target.closest("[data-home]")) { picked = -1; pickedGroup = null; tab = "overview"; confirmDelete = false; render(); main.scrollTop = 0; return; }
    const tb = e.target.closest("[data-tab]");
    if (tb) {
      /* the 랜덤 button: a new shuffle each time it is pressed */
      if (tb.dataset.tab === "random") decks.delete(current);
      /* 입력: the term or the group picked, put in the form */
      if (tb.dataset.tab === "entry" && tab !== "entry") entryFrom(dictOf(current));
      tab = tb.dataset.tab; confirmDelete = false; readmeEdit = false; render(); return;
    }
    const a = e.target.closest("button[data-act]");
    if (a) {
      const d = dictOf(current);
      if (a.dataset.act === "readme-edit" || a.dataset.act === "readme-cancel") { readmeEdit = a.dataset.act === "readme-edit"; render(); if (readmeEdit) main.querySelector(".treadme-in")?.focus(); return; }
      if (a.dataset.act === "readme-save" && d) { const v = main.querySelector(".treadme-in").value; readmeEdit = false; save({ ...d, readme: v, changed: Date.now() }); render(); return; }
      if (a.dataset.act === "shape-save" || a.dataset.act === "new-create") { main.querySelector(".tshape-host [data-save]")?.click(); return; }
      if (a.dataset.act === "new-cancel") { main.querySelector(".tshape-host [data-cancel]")?.click(); return; }
      if (a.dataset.act === "open") file.click();
      else if (a.dataset.act === "standard") await add(enterpriseDictionary(main.querySelector(".tname-in")?.value.trim() || app.t("dict.standardName")));
      else if (a.dataset.act === "language" && WORD_LANGUAGES[a.dataset.lang]) await add(languageDictionary(a.dataset.lang, main.querySelector(".tname-in")?.value.trim() || app.t("dict.start." + a.dataset.lang)));
      else if (a.dataset.act === "json" && d) download(JSON.stringify(dictionaryJson(d), null, 2), "application/json", d.name + ".dictionary.json");
      else if (a.dataset.act === "rename" && d) {
        const h = main.querySelector(".tbar1 h2");
        h.innerHTML = `<input type="text" class="tname-in" value="${esc(d.name)}" aria-label="${esc(app.t("dict.name"))}">`;
        const inp = h.querySelector("input");
        inp.select();
        const done = () => { const name = inp.value.trim(); if (name && name !== d.name) save({ ...d, name, changed: Date.now() }); render(); };
        inp.addEventListener("keydown", (ev) => { if (ev.key === "Enter") done(); if (ev.key === "Escape") render(); });
        inp.addEventListener("blur", done, { once: true });
      } else if (a.dataset.act === "delete" && d) {
        if (!confirmDelete) { confirmDelete = true; render(); return; }
        confirmDelete = false;
        list = list.filter((x) => x.id !== d.id);
        write(() => dicts.remove(d.id));
        const next = list[list.length - 1] || null;
        current = next ? next.id : "governance";
        use(next);
        render();
      }
      return;
    }
    const doc = e.target.closest("[data-doc]");
    /* a document that mentions the term: read at the mention */
    if (doc) {
      /* named under the map of meaning: read at the focal term's mention */
      const mm = doc.closest(".mmd-docs") && doc.closest("[data-mm-term]"), mmTerm = mm ? mm.dataset.mmTerm : "";
      app.state.termAt = doc.closest(".tmentions") && picked >= 0 ? { doc: Number(doc.dataset.doc), term: picked } : mmTerm ? { doc: Number(doc.dataset.doc), term: Number(mmTerm) } : null;
      app.setView("graph");
      app.select(Number(doc.dataset.doc));
      return;
    }
    const mo = e.target.closest("button[data-mm-open]");
    if (mo) { tab = "overview"; picked = Number(mo.dataset.mmOpen); reveal(picked); render(); main.scrollTop = 0; return; }
    const term = e.target.closest("[data-term]");
    /* a term named from the schema view opens in the dictionary in use */
    if (term && current === "governance") { app.actions.openTerm(Number(term.dataset.term)); return; }
    if (term) { picked = Number(term.dataset.term); reveal(picked); render(); }
  });
  /* a new dictionary's name, typed, is in its definition at once */
  /* the 3D view turned by a drag: yaw across, pitch up and down, only its inside drawn again */
  main.addEventListener("pointerdown", (e) => {
    const svg = e.target.closest && e.target.closest("svg[data-space-3d]");
    if (!svg || !spaceLast || e.target.closest("[data-space-pick]")) return;
    spaceTurn++;
    e.preventDefault();
    svg.setPointerCapture(e.pointerId);
    let x0 = e.clientX, y0 = e.clientY;
    const pick = spaceLast.ex.near.find((x) => x.name === spacePick) || spaceLast.ex.near[0];
    const move = (m) => {
      spaceRot.yaw += (m.clientX - x0) * 0.01;
      spaceRot.pitch = Math.max(-1.45, Math.min(1.45, spaceRot.pitch + (m.clientY - y0) * 0.01));
      x0 = m.clientX;
      y0 = m.clientY;
      svg.innerHTML = space3dInner(spaceLast.ex, pick, spaceRot, spaceLast.layout);
    };
    const up = () => { svg.removeEventListener("pointermove", move); svg.removeEventListener("pointerup", up); };
    svg.addEventListener("pointermove", move);
    svg.addEventListener("pointerup", up);
  });
  main.addEventListener("input", (e) => { if (e.target.classList.contains("tname-in") && current === "new") { draftName = e.target.value; if (newShape) newShape.refresh(); } });
  file.addEventListener("change", async () => {
    const f = file.files && file.files[0];
    if (f) await importText(await f.text(), f.name.replace(/\.json$/i, "").replace(/\.dictionary$/i, ""));
    file.value = "";
  });
  /* a dictionary dropped on the view: a new one */
  host.addEventListener("dragover", (e) => { if ([...(e.dataTransfer?.items || [])].some((i) => i.kind === "file")) { e.preventDefault(); e.stopPropagation(); } });
  host.addEventListener("drop", async (e) => {
    const f = [...(e.dataTransfer?.files || [])].find((x) => /\.json$/i.test(x.name));
    if (!f) return;
    e.preventDefault();
    e.stopPropagation();
    await importText(await f.text(), f.name.replace(/\.json$/i, ""));
  });
  find.addEventListener("input", () => { filter = find.value.trim(); renderTree(); });
  indexEl.querySelector(".tviewsel select").addEventListener("change", (e) => {
    const d = dictOf(current);
    if (!d) return;
    viewChosen.set(d.id, e.target.value);
    renderTree();
    if (picked >= 0) { reveal(picked); renderTree(); }
  });
  app.on("schema", () => render());
  app.on("meta", () => { if (glossary) { giveStandards(); app.emit("glossary", glossary); } else sem.forget(); render(); });
  main.addEventListener("click", (e) => {
    /* a standard's business term chosen (a term's key, "" for none, "?" to choose again), on a term's page or in IT 메타 › 표준 컬럼 */
    const sp = e.target.closest("[data-space-pick]");
    if (sp) {
      e.stopPropagation();
      spacePick = sp.dataset.spacePick;
      const y = main.scrollTop;
      render();
      main.scrollTop = y;
      /* in 3D, the view turned (eased, half a second; at once under reduced motion) until the word picked faces the viewer */
      const to = spaceLast ? spaceFacing(spaceLast.ex, spaceLast.layout, spacePick) : null;
      const svg = to && main.querySelector("svg[data-space-3d]");
      if (svg) {
        const pick = spaceLast.ex.near.find((x) => x.name === spacePick), from = { ...spaceRot };
        let dy = (to.yaw - from.yaw) % (Math.PI * 2);
        if (dy > Math.PI) dy -= Math.PI * 2;
        if (dy < -Math.PI) dy += Math.PI * 2;
        const quick = matchMedia("(prefers-reduced-motion: reduce)").matches, t0 = performance.now(), turnId = ++spaceTurn;
        const step = (now) => {
          if (turnId !== spaceTurn) return;
          const k = quick ? 1 : Math.min(1, (now - t0) / 500), ease = 1 - (1 - k) ** 3;
          spaceRot.yaw = from.yaw + dy * ease;
          spaceRot.pitch = from.pitch + (to.pitch - from.pitch) * ease;
          svg.innerHTML = space3dInner(spaceLast.ex, pick, spaceRot, spaceLast.layout);
          if (k < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }
      return;
    }
    const go = e.target.closest("button[data-goto-std]");
    if (go) { e.stopPropagation(); current = "governance"; governancePage.setTab("meta"); governancePage.setFilter("all"); governancePage.pickStandard(go.dataset.gotoStd); render(); main.scrollTop = 0; main.querySelector(".gitem.on")?.scrollIntoView({ block: "nearest" }); return; }
    /* a table named under the map of meaning: to 카탈로그, that table picked */
    const mt = e.target.closest("button[data-mm-table]");
    if (mt) { e.stopPropagation(); current = "governance"; governancePage.setTab("catalog"); governancePage.pickTable(mt.dataset.mmTable); render(); main.scrollTop = 0; main.querySelector(".gitem.on")?.scrollIntoView({ block: "nearest" }); return; }
    const as = e.target.closest("button[data-assign]");
    if (as) { e.stopPropagation(); app.actions.assignStandard(as.dataset.assign, as.dataset.assignTerm); return; }
    if (current !== "governance") return;
    /* 관리: the schema and the sensitive file edited as rows */
    const rb = e.target.closest("button");
    if (governancePage.tab() === "files" && rb && Object.keys(rb.dataset).some((k) => k.startsWith("reg"))) {
      const y = main.scrollTop;
      e.stopPropagation();
      governancePage.reg.click(e, () => { render(); main.scrollTop = y; });
      return;
    }
    /* a standard with no term: its logical name registered as a new term, in the dictionary in use */
    const rs = e.target.closest("button[data-register-std]");
    if (rs) {
      e.stopPropagation();
      const d = inUse();
      if (!d) return;
      current = d.id;
      entryStates.set(d.id, { draft: { path: termLevels(d).map(() => ""), name: rs.dataset.registerStd, values: {}, groups: {} }, editing: -1, pasted: "", said: "" });
      tab = "entry";
      picked = -1;
      render();
      return;
    }
    /* the semantic model read from 스키마's pages, and back */
    const sub = e.target.closest("button[data-govsub]");
    if (sub) { e.stopPropagation(); governancePage.setTab(sub.dataset.govsub); render(); main.scrollTop = 0; return; }
    const mf = e.target.closest("button[data-metafilter]");
    if (mf) { governancePage.setFilter(mf.dataset.metafilter); render(); return; }
    const gs = e.target.closest("button[data-gstd]");
    if (gs && !e.target.closest("[data-term]")) { e.stopPropagation(); const y = main.scrollTop; governancePage.pickStandard(gs.dataset.gstd); render(); main.scrollTop = y; return; }
    const cf = e.target.closest("button[data-colfilter]");
    if (cf) { e.stopPropagation(); const y = main.scrollTop; governancePage.setColumns({ filter: cf.dataset.colfilter }); render(); main.scrollTop = y; return; }
    /* a table named in 표준 컬럼's pane: to 카탈로그, that table picked */
    const tg = e.target.closest("button[data-gtable-go]");
    if (tg) { e.stopPropagation(); governancePage.setTab("catalog"); governancePage.pickTable(tg.dataset.gtableGo); render(); main.scrollTop = 0; main.querySelector(".gitem.on")?.scrollIntoView({ block: "nearest" }); return; }
    const gtb = e.target.closest("button[data-gtable]");
    if (gtb) { e.stopPropagation(); const y = main.scrollTop; governancePage.pickTable(gtb.dataset.gtable); render(); main.scrollTop = y; }
  }, true);
  /* the governance view's files opened here, and its suspects saved as entries */
  let govKind = "";
  main.addEventListener("click", (e) => {
    const o = e.target.closest("button[data-gov-open]");
    if (o) { govKind = o.dataset.govOpen; main.querySelector("input[data-gov-file]").click(); return; }
    const b = e.target.closest("button[data-gov-builtin]");
    if (b) { const kind = b.dataset.govBuiltin; app.actions.loadRegistry(kind, `kestrelmoor-${kind}.json`, kind === "schema" ? KESTRELMOOR_SCHEMA : KESTRELMOOR_SENSITIVE).then((why) => why && app.actions.error(why)); return; }
    const mk = e.target.closest("button[data-gov-mark]");
    if (mk) governancePage.markSuspect(Number(mk.dataset.govMark));
  });
  /* a term for a standard found as the name is typed; the box keeps its focus and caret */
  main.addEventListener("input", (e) => {
    /* 관리: a cell typed into is kept as it is */
    if (current === "governance" && governancePage.tab() === "files" && governancePage.reg.input(e)) return;
    /* a term's picker: only its results drawn again, the box left as it is, composing Hangul or not */
    if (!(e.target.matches && e.target.matches("input[data-termfind]"))) return;
    sem.find = e.target.value;
    const box = e.target.closest(".gpicker"), r = box && sem.ofStandard(box.dataset.picker);
    if (r) box.querySelector(".gpick-results").innerHTML = termPickerResults(app, sem, r, r.term, { terms: sem.terms() }, r.column);
  });
  main.addEventListener("change", async (e) => {
    if (!e.target.matches("input[data-gov-file]")) return;
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    const why = await app.actions.loadRegistry(govKind, f.name, await f.text());
    if (why) app.actions.error(why);
  });
  app.on("corpus", () => { index = null; render(); });
  app.on("lang", render);
  app.on("privacy", () => { if (!switching) render(); });
  app.on("view", (v) => { if (v === "terms") render(); });

  /* the dictionaries kept: the one in use last time is put in use again; a dictionary kept by an older page (one JSON
     text) becomes a dictionary of the list */
  const load = async () => {
    list = (await dicts.list()).map(upgrade).map(upgradeEnterprise).map(upgradeLanguage);
    const old = store.remembered(OLD_KEY, "");
    if (old) {
      try { list.push(fromText(old, app.t("dict.sampleName"))); await dicts.put(list[list.length - 1]); } catch (_e) { /* not a dictionary */ }
      store.remember(OLD_KEY, "");
    }
    const kept = dictOf(store.remembered(ACTIVE_KEY, "")) || list[list.length - 1] || null;
    if (kept) { current = kept.id; use(kept); }
    render();
  };
  const ready = load();
  render();
  /** A standard column's business term chosen (a term's key, "" for none), kept with the dictionary in use by the
      standard's physical name; "?" shows the choice, inside the standard's card. */
  app.actions.assignStandard = (physical, key) => {
    const d = inUse();
    if (!d) return;
    const y = main.scrollTop;
    if (key === "?") { sem.asking = sem.asking === physical ? null : physical; sem.find = ""; render(); main.scrollTop = y; main.querySelector("input[data-termfind]")?.focus(); return; }
    sem.asking = null;
    sem.find = "";
    const next = { ...d, standards: { ...sem.choices(), [physical]: key }, changed: Date.now() };
    delete next.bridge;
    save(next);
    use(next);
    sem.forget();
    render();
    main.scrollTop = y;
  };
  app.actions.openTerm = (id) => { const d = dictOf(store.remembered(ACTIVE_KEY, "")); if (d) current = d.id; tab = "overview"; picked = id; reveal(id); render(); };
  /* the dictionaries read again from where they are kept: another's save since this page read them (the server's
     repository), shown as it now is */
  const reload = () => { const was = current; return load().then(() => { if (dictOf(was)) current = was; render(); }); };
  /* where the view is, for the browser's history: the dictionary (or the IT meta and its section), its view, its term */
  const place = () => ({ at: current, tab, term: picked, group: picked < 0 && pickedGroup ? pickedGroup.at : null, gov: current === "governance" ? governancePage.tab() : "" });
  /** Goes to a place the history kept: the dictionary put in use if it is not, its view and term shown. */
  const go = async (p) => {
    await ready;
    readmeEdit = false;
    confirmDelete = false;
    if (p.at === "governance") {
      current = "governance";
      if (p.gov && governancePage.sections.includes(p.gov)) governancePage.setTab(p.gov);
      render();
      return;
    }
    if (p.at === "new") { current = "new"; problem = ""; render(); return; }
    const d = dictOf(p.at) || dictOf(store.remembered(ACTIVE_KEY, ""));
    if (!d) { render(); return; }
    current = d.id;
    tab = TABS.includes(p.tab) ? p.tab : "overview";
    if (tab === "overview") picked = p.term >= 0 ? p.term : -1;
    pickedGroup = tab === "overview" && p.group && p.group.length ? { level: p.group.length - 1, at: p.group } : null;
    if (!inUseNow(d)) await switchTo(d);
    if (picked >= 0 && !(glossary && glossary.terms[picked])) picked = -1;
    if (picked >= 0) reveal(picked);
    render();
    main.scrollTop = 0;
  };
  return { glossary: () => glossary, pick: (id) => { picked = id; reveal(id); render(); }, ready, reload, list: () => list, saved: () => writing, place, go };
}
