// SPDX-License-Identifier: Apache-2.0
// Terms put into a dictionary, by hand, helped by the folder:
// - **The form:** the term's place at each layer (each with the groups already there to pick from), its name, and its
//   fields; or, a group picked (in the tree, or its page), the group's place and its level's own fields alone; each by its type: text, a number, a date, yes or no, a
//   list (typed and added one by one, or comma-separated), an object (JSON).
// - **Help, from the folder:**
//   - column names the data uses that no term names, to take as the next term: one dragged onto the form (or pressed)
//     fills it in, each field so filled marked 추천 until the person changes it (application/glossary's suggestTerm:
//     POL_NO as Policy Number, its other spellings as synonyms, its place, definition and Korean name where found);
//     nothing is kept until 추가. A name taken (in the form, or added as a term's name or synonym) stays in the list,
//     greyed, saying the term it is; the list is not shown while a term is edited;
//     (months, unnamed columns and notes left out, the schema's first);
//   - for the name being typed (and its Korean name and definition, once given):
//     - synonyms: words near it in the folder's space of meaning (LSA, the dictionary folded in), and column names that
//       abbreviate it or are a few letters from it;
//     - the data type its columns hold;
//     - the groups it most likely goes in, by the dictionary's words, meaning and tables, each with how likely;
//     - values from its columns.
//   What is suggested, and how it was measured, is application/glossary's suggestions (docs/07-term-suggestions.md).
// - **The terms:** a table (../table) with a column for each layer, newest first, paged, sorted and filtered, kept on
//   its page while a term is edited or removed; and rows pasted from a sheet (the first row naming the columns).
// Saving keeps the place, so a group's terms are put in one after another.

import { columnsOf, groupModelOf, suggestGroups, suggestSynonyms, suggestTerm, suggestUnknownColumns } from "../../application/glossary/index.js";
import { entryFields, entryKind, groupValues, normalName, putGroup, putRecord, recordsFromPaste, removeRecord, termLevels } from "../../domain/glossary/index.js";
import { esc } from "../app/index.js";
import { tableHtml } from "../table/index.js";

/* what a column name dragged from the list is carried as */
const ENTRY_DRAG = "application/x-fuzzydocs-column";

/**
 * @param {HTMLElement} host
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {{ dict: any, terms: any[], index: Map<string, any[]> | null, state: { draft: any, editing: number, pasted: string, said: string },
 *   onSave: (dict: any) => void }} o
 */
export function mountRecords(host, app, o) {
  const d = o.dict, st = o.state, allLayers = termLevels(o.dict);
  if (!st.draft) st.draft = { path: allLayers.map(() => ""), name: "", values: {}, groups: {} };
  const draft = st.draft;
  /* the kind the entry is of: the one being edited's, else the one chosen, else the first; its layers and fields */
  let kind, layers, kindFields;
  const fitKind = () => {
    const was = st.editing >= 0 ? d.records.find((r) => r.id === st.editing) : null;
    kind = entryKind(d, was ? was.kind : draft.kind);
    draft.kind = kind ? kind.key : undefined;
    layers = kind ? termLevels(d, kind) : [];
    kindFields = kind ? kind.fields : [];
    while (draft.path.length < layers.length) draft.path.push("");
  };
  fitKind();
  if (!st.taken) st.taken = [];
  /* the column names offered last, to mark those a term added takes */
  let pool = [];
  const sugBadge = (k) => (draft.suggested && draft.suggested[k] ? ` <small class="ensug" title="${esc(app.t("entry.suggested.why"))}">${esc(app.t("entry.suggested"))}</small>` : "");
  const roleField = (role) => kindFields.find((f) => f.role === role);
  const groupsAt = (depth) => [...new Set(d.records.filter((r) => r.path.slice(0, depth).join("\u0000") === draft.path.slice(0, depth).join("\u0000")).map((r) => r.path[depth]).filter(Boolean))].sort();

  const input = (f, value, attr) => {
    const a = `${attr}="${esc(f.key)}" aria-label="${esc(f.name)}"${attr === "data-f" && draft.suggested && draft.suggested[f.key] ? ' class="sug"' : ""}`;
    if (f.type === "boolean") return `<div class="tseg" role="group" ${a}>${[true, false].map((v) => `<button type="button" ${attr}="${esc(f.key)}" data-bool="${v}" aria-pressed="${value === v}">${esc(app.t(v ? "entry.yes" : "entry.no"))}</button>`).join("")}</div>`;
    if (f.type === "array") {
      const list = Array.isArray(value) ? value : [];
      return `<div class="enchips" ${attr}-chips="${esc(f.key)}">${list.map((v, i) => `<span class="tchip">${esc(v)}<button type="button" ${attr}="${esc(f.key)}" data-drop="${i}" aria-label="${esc(app.t("shape.remove"))}">×</button></span>`).join("")}<input type="text" ${a} data-list placeholder="${esc(app.t("entry.listHint"))}"></div>`;
    }
    if (f.type === "object") return `<textarea ${a} rows="3" spellcheck="false">${esc(value && typeof value === "object" ? JSON.stringify(value, null, 2) : "")}</textarea>`;
    const kind = f.type === "number" ? "number" : f.type === "date" ? "date" : "text";
    return `<input type="${kind}" ${a} value="${esc(value ?? "")}">`;
  };

  const help = () => {
    const out = [];
    const terms = o.terms, ix = o.index;
    pool = [];
    if (ix && st.editing < 0) {
      const unknown = suggestUnknownColumns(terms, ix, { corpus: app.corpus, meta: app.meta, schema: app.schema }, 14);
      pool = unknown;
      /* greyed: a name the form is taking (its name, a synonym, a name dropped), or one a term added took */
      const synF = roleField("synonyms");
      const drafting = new Set([draft.name, ...(synF && Array.isArray(draft.values[synF.key]) ? draft.values[synF.key] : []), ...(draft.from || [])].map(normalName).filter(Boolean));
      const named = new Set(terms.map((t) => t.name));
      const taken = st.taken.filter((x) => named.has(x.term) && !unknown.some((u) => normalName(u.header) === normalName(x.header)));
      const chips = [...unknown.map((u) => ({ header: u.header, columns: u.columns, how: drafting.has(normalName(u.header)) ? "taking" : "", term: draft.name.trim() || u.header })), ...taken.map((x) => ({ ...x, how: "taken" }))]
        .sort((a, b) => b.columns - a.columns || (a.header < b.header ? -1 : 1));
      if (chips.length) out.push(`<section class="enpool"><h4>${esc(app.t("entry.help.unknown"))}</h4><p class="thint">${esc(app.t("entry.help.drag"))}</p><div class="tchips">${chips.map((c) => (c.how
        ? `<button type="button" class="tchip off" aria-disabled="true" data-taken="${esc(c.header)}" title="${esc(app.t(c.how === "taken" ? "entry.taken" : "entry.taking", { name: c.term }))}">${esc(c.header)}<span class="n">${c.columns}</span></button>`
        : `<button type="button" class="tchip" draggable="true" data-take="${esc(c.header)}" title="${esc(app.t("entry.help.drag"))}">${esc(c.header)}<span class="n">${c.columns}</span></button>`)).join("")}</div></section>`);
    }
    const name = draft.name.trim();
    if (name && app.corpus) {
      const t = { name, korean: "", synonyms: Array.isArray(draft.values[(roleField("synonyms") || {}).key]) ? draft.values[roleField("synonyms").key] : [] };
      const said = (role) => { const f = roleField(role); return f && typeof draft.values[f.key] === "string" ? draft.values[f.key] : ""; };
      const typed = { ...t, korean: said("korean"), about: said("about") };
      /* synonyms (application/glossary's suggestions): near in meaning; and columns abbreviating it or spelled near it */
      const syn = suggestSynonyms(typed, { corpus: app.corpus, index: ix, meta: app.meta, schema: app.schema, terms }, 12);
      const written = (s) => s.why.some((w) => w === "abbreviation" || w === "spelled" || w === "standard");
      const near = syn.filter((s) => !written(s)).map((s) => [s.word, s.score]);
      const spelled = syn.filter(written).map((s) => s.word);
      if (roleField("synonyms") && (near.length || spelled.length)) {
        out.push(`<section><h4>${esc(app.t("entry.help.synonyms", { name }))}</h4>` +
          (near.length ? `<p class="thint">${esc(app.t("entry.help.near"))}</p><div class="tchips">${near.map(([w, s]) => `<button type="button" class="tchip" data-syn="${esc(w)}" title="${s.toFixed(2)}">+ ${esc(w)}</button>`).join("")}</div>` : "") +
          (spelled.length ? `<p class="thint">${esc(app.t("entry.help.spelled"))}</p><div class="tchips">${spelled.map((w) => `<button type="button" class="tchip" data-syn="${esc(w)}">+ ${esc(w)}</button>`).join("")}</div>` : "") + "</section>");
      }
      /* the type its columns hold, and values */
      const cols = ix ? columnsOf(t, ix) : [];
      if (cols.length) {
        const samples = [...new Set(cols.flatMap((c) => c.samples))].slice(0, 10);
        out.push(`<section><h4>${esc(app.t("entry.help.columns", { n: cols.length }))}</h4>` +
          (samples.length ? `<div class="tsamples">${samples.map((v) => `<span>${esc(v.length > 24 ? v.slice(0, 23) + "…" : v)}</span>`).join("")}</div>` : "") + "</section>");
      }
      /* the groups it sits nearest, by meaning */
      if (layers.length) {
        /* by the dictionary's words, the Korean names, the meaning and the tables (application/glossary's suggestions),
           each chip with how likely it is, a filled dot when sure */
        const chips = suggestGroups(groupModelOf(terms, { corpus: app.corpus, schema: app.schema, docs: app.corpus.docs }, st.editing), typed);
        const why = (c) => app.t(c.level === "area" ? "entry.help.areaOnly" : c.sure ? "entry.help.sure" : "entry.help.confidence", { p: Math.round(c.confidence * 100) });
        if (chips.length) out.push(`<section><h4>${esc(app.t("entry.help.groups"))}</h4><div class="tchips">${chips.map((c) => `<button type="button" class="tchip" data-place="${esc(JSON.stringify(c.path))}" title="${esc(why(c))}"><span class="tdot${c.sure ? " sure" : ""}" aria-hidden="true"></span>${esc(c.path.filter(Boolean).join(" › "))}</button>`).join("")}</div></section>`);
      }
    }
    return out.join("") || `<p class="thint">${esc(app.t(app.corpus ? "entry.help.type" : "terms.openFolder"))}</p>`;
  };

  /* one layer's input, with the groups already there to pick from (a group's own fields are its own form's) */
  const levelBlock = (i) => {
    const l = layers[i], groups = groupsAt(i);
    return `<label class="enrow"><span>${esc(l.name)}${sugBadge("path")}</span><input type="text" data-level="${i}"${draft.suggested && draft.suggested.path ? ' class="sug"' : ""} value="${esc(draft.path[i])}" list="enl${i}" autocomplete="off"><datalist id="enl${i}">${groups.map((g) => `<option value="${esc(g)}"></option>`).join("")}</datalist></label>`;
  };
  const render = () => {
    const levels = layers.map((_l, i) => `<div class="enlevel" data-at="${i}">${levelBlock(i)}</div>`).join("");
    /* the data type and personal data are the IT meta's to define: not entered here */
    const fields = kindFields.filter((f) => f.role !== "type" && f.role !== "sensitive").map((f) => `<label class="enrow"><span>${esc(f.name)}${f.role && app.t("shape.kind." + f.role) !== f.name ? ` <small>${esc(app.t("shape.kind." + f.role))}</small>` : ""}${sugBadge(f.key)}</span>${input(f, draft.values[f.key], "data-f")}</label>`).join("");
    /* the terms: a column for each layer, the term, its values; the one being edited marked, and on the page shown */
    const valuesOf = (r) => entryFields(d, r).filter((f) => r.values[f.key] !== undefined && r.values[f.key] !== "").slice(0, 3).map((f) => f.name + ": " + (Array.isArray(r.values[f.key]) ? r.values[f.key].join(", ") : typeof r.values[f.key] === "object" ? JSON.stringify(r.values[f.key]) : String(r.values[f.key]))).join(" · ");
    const list = d.records.length ? tableHtml(app, { id: "entry.list", key: d.id, rows: d.records.slice().reverse(), attrs: (r) => (r.id === st.editing ? ' class="on"' : ""),
      reveal: st.editing >= 0 ? { key: "edit " + st.editing, test: (r) => r.id === st.editing } : undefined, cols: [
        ...allLayers.map((l, i) => ({ key: "level" + i, label: l.name, text: (r) => r.path[i] || "" })),
        ...(d.kinds.length > 1 ? [{ key: "kind", label: app.t("entry.kind"), text: (r) => (entryKind(d, r) || { name: "" }).name }] : []),
        { key: "name", label: d.kinds.length > 1 ? app.t("entry.name") : kind ? kind.name : "", text: (r) => r.name, html: (r) => `<b>${esc(r.name)}</b>` },
        { key: "values", label: app.t("entry.values"), text: valuesOf, filter: false },
        { key: "", label: "", sort: false, filter: false, cls: "enacts", html: (r) => `<button type="button" data-edit="${r.id}">${esc(app.t("entry.edit"))}</button><button type="button" data-remove-rec="${r.id}">${esc(app.t("shape.remove"))}</button>` },
      ] }) : "";
    const listSection = `<section class="enlist"><h3>${esc(app.t("entry.list", { n: d.records.length }))}</h3>${list}` +
      `<details class="enpaste"${st.pasted ? " open" : ""}><summary>${esc(app.t("entry.paste"))}</summary><p class="thint">${esc(app.t("entry.paste.why", { head: [...layers.map((l) => l.name), kind ? kind.name : "", ...kindFields.map((f) => f.name)].join("\t") }))}</p><textarea data-paste rows="5" spellcheck="false">${esc(st.pasted)}</textarea><div class="shacts"><button type="button" data-paste-add>${esc(app.t("entry.paste.add"))}</button></div></details></section>`;
    /* a group picked: its place, and its level's own fields, nothing of the levels above it nor of its terms */
    if (st.group) {
      const g = st.group, l = allLayers[g.level], gk = l.key + "\u0001" + g.at.join("\u0000");
      const place = g.at.map((x, i) => `<label class="enrow"><span>${esc(allLayers[i].name)}</span><input type="text" value="${esc(x)}" disabled></label>`).join("");
      const own = l.fields.map((f) => `<label class="enrow"><span>${esc(f.name)}</span>${input(f, (draft.groups[gk] || groupValues(d, l.key, g.at))[f.key], "data-g")}</label>`).join("");
      host.innerHTML = `<div class="entry"><div class="enform enGroup"><h3>${esc(app.t("entry.groupEditing", { level: l.name }))}</h3>${place}${own}` +
        `<div class="shacts enbtns"><span class="ensaid" aria-live="polite">${esc(st.said)}</span><button type="button" data-reset-rec>${esc(app.t("entry.reset"))}</button><button type="button" class="primary" data-save-group>${esc(app.t("entry.saveEdit"))}</button></div></div>` +
        `<aside class="enhelp"><h3>${esc(app.t("entry.help"))}</h3><div class="enhelpbody"><p class="thint">${esc(app.t("entry.groupWhy", { level: l.name }))}</p></div></aside></div>` + listSection;
      return;
    }
    /* with more than one kind of entry, which this one is: chosen for a new one, kept for one being edited */
    const kinds = d.kinds.length > 1 ? `<div class="tseg enkinds" role="group" aria-label="${esc(app.t("entry.kind"))}">${d.kinds.map((k) => `<button type="button" data-kind="${esc(k.key)}" aria-pressed="${!!kind && k.key === kind.key}"${st.editing >= 0 && (!kind || k.key !== kind.key) ? " disabled" : ""}>${esc(k.name)}</button>`).join("")}</div>` : "";
    host.innerHTML = `<div class="entry"><div class="enform" data-drop-label="${esc(app.t("entry.drop"))}"><h3>${esc(app.t(st.editing >= 0 ? "entry.editing" : "entry.new"))}</h3>${kinds}${levels}` +
      `<label class="enrow enname"><span>${esc(kind ? kind.name : "")}${sugBadge("name")}</span><input type="text" data-name${draft.suggested && draft.suggested.name ? ' class="sug"' : ""} value="${esc(draft.name)}" autocomplete="off"></label>${fields}` +
      `<div class="shacts enbtns"><span class="ensaid" aria-live="polite">${esc(st.said)}</span>${st.editing >= 0 ? `<button type="button" data-cancel-rec>${esc(app.t("shape.cancel"))}</button>` : ""}<button type="button" data-reset-rec>${esc(app.t("entry.reset"))}</button><button type="button" class="primary" data-save-rec>${esc(app.t(st.editing >= 0 ? "entry.saveEdit" : "entry.add"))}</button></div></div>` +
      `<aside class="enhelp"><h3>${esc(app.t("entry.help"))}</h3><div class="enhelpbody">${help()}</div></aside></div>` + listSection;
  };
  const refreshHelp = () => { const h = host.querySelector(".enhelpbody"); if (h) h.innerHTML = help(); };
  const fieldOf = (key) => kindFields.find((f) => f.key === key);
  const levelField = (key) => { for (const l of allLayers) { const f = l.fields.find((x) => x.key === key); if (f) return [l, f]; } return [null, null]; };
  const groupKey = (l) => { const i = allLayers.indexOf(l); return l.key + "\u0001" + draft.path.slice(0, i + 1).join("\u0000"); };
  const setGroupValue = (key, v) => { const [l] = levelField(key); const gk = groupKey(l); draft.groups[gk] = { ...groupValues(d, l.key, draft.path.slice(0, allLayers.indexOf(l) + 1)), ...(draft.groups[gk] || {}), [key]: v }; };
  const addToList = (key, word, group) => {
    const w = String(word || "").trim();
    if (!w) return;
    const words = w.split(/[,;]/).map((x) => x.trim()).filter(Boolean);
    if (group) { const [l] = levelField(key), gk = groupKey(l), cur = (draft.groups[gk] || groupValues(d, l.key, draft.path.slice(0, allLayers.indexOf(l) + 1)))[key] || []; setGroupValue(key, [...new Set([...cur, ...words])]); }
    else draft.values[key] = [...new Set([...(draft.values[key] || []), ...words])];
  };
  let helpTimer = 0;
  /* a field changed by the person is theirs: no longer marked 추천 */
  const unsuggest = (t) => {
    const k = t.dataset.level !== undefined ? "path" : t.hasAttribute("data-name") ? "name" : t.dataset.f || "";
    if (!k || !draft.suggested || !draft.suggested[k]) return;
    delete draft.suggested[k];
    const rows = k === "path" ? [...host.querySelectorAll(".enlevel .enrow")] : [t.closest(".enrow")];
    for (const row of rows) if (row) { row.querySelector(".ensug")?.remove(); for (const x of row.querySelectorAll(".sug")) x.classList.remove("sug"); }
  };
  host.addEventListener("input", (e) => {
    const t = e.target;
    unsuggest(t);
    if (t.dataset.level !== undefined) { draft.path[Number(t.dataset.level)] = t.value; return; }
    if (t.hasAttribute("data-name")) { draft.name = t.value; clearTimeout(helpTimer); helpTimer = setTimeout(refreshHelp, 220); return; }
    if (t.hasAttribute("data-paste")) { st.pasted = t.value; return; }
    if (t.hasAttribute("data-list")) return;
    const key = t.dataset.f || t.dataset.g;
    if (!key) return;
    const f = t.dataset.f ? fieldOf(key) : levelField(key)[1];
    let v = t.value;
    if (f.type === "object") { try { v = JSON.parse(v || "{}"); t.classList.remove("bad"); } catch (_e) { t.classList.add("bad"); return; } }
    if (t.dataset.f) draft.values[key] = v;
    else setGroupValue(key, v);
  });
  /* a layer's value changed: the layers are drawn again (their groups to pick from, the named group's attributes),
     but never the one being typed in, nor anything else: a click into another field must keep its place */
  host.addEventListener("change", (e) => {
    if (e.target.dataset.level === undefined) return;
    for (const block of host.querySelectorAll(".enlevel")) if (!block.contains(document.activeElement)) block.innerHTML = levelBlock(Number(block.dataset.at));
  });
  host.addEventListener("keydown", (e) => {
    const t = e.target;
    if (t.hasAttribute("data-list") && (e.key === "Enter" || e.key === ",") && !e.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      addToList(t.dataset.f || t.dataset.g, t.value, !!t.dataset.g);
      const key = t.dataset.f || t.dataset.g;
      render();
      host.querySelector(`[data-list][data-f="${key}"], [data-list][data-g="${key}"]`)?.focus();
    } else if (t.hasAttribute("data-name") && e.key === "Enter" && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); host.querySelector("[data-save-rec]").click(); }
  });
  /* the form filled from a column name: what is empty, or was suggested before, takes what is found; dropped on the
     synonyms of a term being written, the name and its spellings are added to them */
  const suggestionFor = (header) => {
    const pairs = [];
    if (app.schema) for (const t of app.schema.tables) for (const c of t.columns) if (c.remarks) pairs.push([c.name, c.remarks]);
    if (app.meta) for (const c of app.meta.columns) if (c.logical) pairs.push([c.physical, c.logical]);
    return suggestTerm(header, {
      terms: o.terms, pairs, words: app.meta ? app.meta.words : [],
      headers: o.index ? [...o.index.values()].map((uses) => uses[0].header) : [],
      about: (h) => { const c = app.meta && app.meta.physical(h); return c ? c.about : ""; },
      tables: app.schema ? app.schema.tables : [], schema: app.schema, corpus: app.corpus, docs: app.corpus ? app.corpus.docs : null,
    });
  };
  const fillFrom = (header, toSynonyms) => {
    const s = suggestionFor(header), sug = draft.suggested || {}, synF = roleField("synonyms");
    const empty = (v) => v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length);
    if (toSynonyms && synF && draft.name.trim()) {
      draft.values[synF.key] = [...new Set([...(draft.values[synF.key] || []), ...s.synonyms])];
      sug[synF.key] = true;
      draft.from = [...(draft.from || []), header];
    } else {
      const renamed = !draft.name.trim() || sug.name;
      if (renamed) { draft.name = s.name; sug.name = true; }
      draft.from = renamed ? [header] : [...(draft.from || []), header];
      if (s.path && (draft.path.every((x) => !x) || sug.path)) { draft.path = layers.map((_l, i) => s.path[i] || ""); sug.path = true; }
      for (const [role, v] of [["about", s.about], ["korean", s.korean]]) {
        const f = roleField(role);
        if (f && v && (empty(draft.values[f.key]) || sug[f.key])) { draft.values[f.key] = v; sug[f.key] = true; }
      }
      if (synF && s.synonyms.length) { draft.values[synF.key] = [...new Set([...(renamed && sug[synF.key] ? [] : draft.values[synF.key] || []), ...s.synonyms])]; sug[synF.key] = true; }
    }
    draft.suggested = sug;
    st.said = app.t("entry.filled", { name: header });
    render();
    host.querySelector("[data-name]")?.focus();
  };
  host.addEventListener("dragstart", (e) => {
    const c = e.target.closest && e.target.closest("[data-take]");
    if (!c) return;
    e.dataTransfer.setData(ENTRY_DRAG, c.dataset.take);
    e.dataTransfer.setData("text/plain", c.dataset.take);
    e.dataTransfer.effectAllowed = "copy";
  });
  const dropForm = (e) => (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes(ENTRY_DRAG) && e.target.closest ? e.target.closest(".enform") : null);
  const unlit = () => { for (const x of host.querySelectorAll(".dropping")) x.classList.remove("dropping"); };
  host.addEventListener("dragover", (e) => {
    const f = dropForm(e);
    if (!f) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    f.classList.add("dropping");
    const syn = e.target.closest("[data-f-chips]");
    for (const x of host.querySelectorAll("[data-f-chips].dropping")) if (x !== syn) x.classList.remove("dropping");
    if (syn && draft.name.trim()) syn.classList.add("dropping");
  });
  host.addEventListener("dragleave", (e) => { const f = dropForm(e); if (f && !f.contains(e.relatedTarget)) unlit(); });
  host.addEventListener("dragend", unlit);
  host.addEventListener("drop", (e) => {
    const f = dropForm(e);
    if (!f) return;
    const header = e.dataTransfer.getData(ENTRY_DRAG);
    e.preventDefault();
    unlit();
    if (!header) return;
    const syn = e.target.closest("[data-f-chips]"), synF = roleField("synonyms");
    fillFrom(header, !!(syn && synF && syn.dataset.fChips === synF.key));
  });
  host.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || b.getAttribute("aria-disabled") === "true") return;
    const key = b.dataset.f || b.dataset.g;
    if (b.dataset.bool !== undefined && key) { const v = b.dataset.bool === "true"; if (b.dataset.f) draft.values[key] = v; else setGroupValue(key, v); render(); return; }
    if (b.dataset.drop !== undefined && key) {
      if (b.dataset.f) draft.values[key] = (draft.values[key] || []).filter((_x, i) => i !== Number(b.dataset.drop));
      else { const [l] = levelField(key), gk = groupKey(l), cur = (draft.groups[gk] || {})[key] || []; setGroupValue(key, cur.filter((_x, i) => i !== Number(b.dataset.drop))); }
      render();
      return;
    }
    if (b.dataset.take) { fillFrom(b.dataset.take, false); return; }
    if (b.dataset.kind) { draft.kind = b.dataset.kind; fitKind(); render(); return; }
    if (b.dataset.syn) { const f = roleField("synonyms"); if (f) addToList(f.key, b.dataset.syn, false); render(); return; }
    if (b.dataset.place) { const p = JSON.parse(b.dataset.place); draft.path = layers.map((_l, i) => p[i] || ""); render(); return; }
    if (b.dataset.edit) {
      const r = d.records.find((x) => x.id === Number(b.dataset.edit));
      st.editing = r.id;
      st.draft = { kind: r.kind, path: [...r.path], name: r.name, values: JSON.parse(JSON.stringify(r.values)), groups: {} };
      st.said = "";
      mountRecords(host, app, o);
      return;
    }
    if (b.dataset.removeRec) { o.onSave(removeRecord(d, Number(b.dataset.removeRec))); return; }
    /* 신규 입력: a new term, in the place the form was at (a group's, when one was picked) */
    if (b.hasAttribute("data-reset-rec")) { st.editing = -1; st.group = null; st.draft = { kind: draft.kind, path: [...draft.path], name: "", values: {}, groups: {} }; st.said = ""; mountRecords(host, app, o); host.querySelector("[data-name]")?.focus(); return; }
    if (b.hasAttribute("data-cancel-rec")) { st.editing = -1; st.group = null; st.draft = null; st.said = ""; mountRecords(host, app, o); return; }
    /* a group's own fields saved: its page next */
    if (b.hasAttribute("data-save-group")) {
      for (const p of host.querySelectorAll("[data-list]")) if (p.value.trim()) addToList(p.dataset.g, p.value, true);
      let next = d;
      for (const [gk, values] of Object.entries(draft.groups)) { const [lk, at] = gk.split("\u0001"); next = putGroup(next, lk, at.split("\u0000"), values); }
      const g = st.group;
      st.group = null;
      st.said = "";
      st.draft = { path: [...draft.path], name: "", values: {}, groups: {} };
      o.onSave(next, { group: g });
      return;
    }
    if (b.hasAttribute("data-paste-add")) {
      const r = recordsFromPaste(d, st.pasted, Date.now(), kind && kind.key);
      st.said = app.t("entry.paste.done", { n: r.added }) + (r.unknown.length ? " " + app.t("entry.paste.unknown", { cols: r.unknown.join(", ") }) : "");
      if (r.added) { st.pasted = ""; o.onSave(r.dict); } else render();
      return;
    }
    if (b.hasAttribute("data-save-rec")) {
      const pending = host.querySelectorAll("[data-list]");
      for (const p of pending) if (p.value.trim()) addToList(p.dataset.f || p.dataset.g, p.value, !!p.dataset.g);
      if (!draft.name.trim()) { st.said = app.t("entry.err.name"); render(); host.querySelector("[data-name]").focus(); return; }
      let next = putRecord(d, { id: st.editing, kind: draft.kind, path: draft.path, name: draft.name, values: draft.values });
      for (const [gk, values] of Object.entries(draft.groups)) { const [lk, at] = gk.split("\u0001"); next = putGroup(next, lk, at.split("\u0000"), values); }
      st.said = app.t(st.editing >= 0 ? "entry.saved" : "entry.added", { name: draft.name.trim() });
      /* the column names the term takes, by its name, a synonym or as dropped: greyed in the list from now on */
      const synF = roleField("synonyms");
      const takes = new Set([draft.name, ...(synF && Array.isArray(draft.values[synF.key]) ? draft.values[synF.key] : []), ...(draft.from || [])].map(normalName).filter(Boolean));
      for (const u of pool) if (takes.has(normalName(u.header)) && !st.taken.some((x) => x.header === u.header)) st.taken.push({ header: u.header, columns: u.columns, term: draft.name.trim() });
      /* the place and the kind are kept, so a group's terms go in one after another */
      st.draft = { kind: draft.kind, path: [...draft.path], name: "", values: {}, groups: {} };
      st.editing = -1;
      /* the term saved is shown next, on its own page */
      o.onSave(next, { saved: { name: draft.name.trim(), path: [...draft.path] } });
    }
  });
  render();
}
