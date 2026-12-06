// SPDX-License-Identifier: Apache-2.0
// Terms put into a dictionary, by hand, helped by the folder:
// - **The form:** the term's place at each layer (each with the groups already there to pick from, and the group's own
//   attributes once it is named), its name, and its fields, each by its type: text, a number, a date, yes or no, a
//   list (typed and added one by one, or comma-separated), an object (JSON).
// - **Help, from the folder:**
//   - column names the data uses that no term names, to take as the next term;
//   - for the name being typed:
//     - synonyms: words near it in the folder's space of meaning (LSA, the dictionary folded in), and column names a
//       few letters from it;
//     - the data type its columns hold;
//     - the groups whose terms it sits nearest in the space of meaning;
//     - values from its columns.
// - **The terms:** a table (../table) with a column for each layer, newest first, paged, sorted and filtered, kept on
//   its page while a term is edited or removed; and rows pasted from a sheet (the first row naming the columns).
// Saving keeps the place, so a group's terms are put in one after another.

import { columnsOf, nearColumnsOf, unknownColumns } from "../../application/glossary/index.js";
import { groupValues, putGroup, putRecord, recordsFromPaste, removeRecord, termLevels } from "../../domain/glossary/index.js";
import { esc } from "../app/index.js";
import { tableHtml } from "../table/index.js";


/**
 * @param {HTMLElement} host
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {{ dict: any, terms: any[], index: Map<string, any[]> | null, state: { draft: any, editing: number, pasted: string, said: string },
 *   onSave: (dict: any) => void }} o
 */
export function mountRecords(host, app, o) {
  const d = o.dict, st = o.state, layers = termLevels(o.dict);
  if (!st.draft) st.draft = { path: layers.map(() => ""), name: "", values: {}, groups: {} };
  const draft = st.draft;
  const roleField = (role) => d.fields.find((f) => f.role === role);
  const groupsAt = (depth) => [...new Set(d.records.filter((r) => r.path.slice(0, depth).join("\u0000") === draft.path.slice(0, depth).join("\u0000")).map((r) => r.path[depth]).filter(Boolean))].sort();

  const input = (f, value, attr) => {
    const a = `${attr}="${esc(f.key)}" aria-label="${esc(f.name)}"`;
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
    if (ix) {
      const unknown = unknownColumns(terms, ix, 14);
      if (unknown.length) out.push(`<section><h4>${esc(app.t("entry.help.unknown"))}</h4><div class="tchips">${unknown.map((u) => `<button type="button" class="tchip" data-take="${esc(u.header)}">${esc(u.header)}<span class="n">${u.columns}</span></button>`).join("")}</div></section>`);
    }
    const name = draft.name.trim();
    if (name && app.corpus) {
      const t = { name, korean: "", synonyms: Array.isArray(draft.values[(roleField("synonyms") || {}).key]) ? draft.values[roleField("synonyms").key] : [] };
      const have = new Set([name, ...t.synonyms].map((s) => s.toLowerCase()));
      /* synonyms: near in meaning, and spelled near */
      const near = (app.corpus.nearWords ? app.corpus.nearWords(name, 20) : []).filter(([w, s]) => s > 0.25 && w.length > 1 && !have.has(w.toLowerCase())).slice(0, 10);
      const spelled = ix ? [...new Set(nearColumnsOf(t, ix).map((c) => c.header))].filter((h) => !have.has(h.toLowerCase())).slice(0, 8) : [];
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
      if (app.corpus.closeness && layers.length) {
        const groups = new Map();
        for (const r of d.records) { const key = r.path.filter(Boolean).join("\u0000"); if (!key) continue; if (!groups.has(key)) groups.set(key, { path: r.path, names: [] }); groups.get(key).names.push(r.name); }
        const ranked = [...groups.values()].map((g) => [g, app.corpus.closeness(name, g.names)]).filter(([, s]) => s > 0.2).sort((a, b) => b[1] - a[1]).slice(0, 4);
        if (ranked.length) out.push(`<section><h4>${esc(app.t("entry.help.groups"))}</h4><div class="tchips">${ranked.map(([g, s]) => `<button type="button" class="tchip" data-place="${esc(JSON.stringify(g.path))}" title="${s.toFixed(2)}">${esc(g.path.filter(Boolean).join(" › "))}</button>`).join("")}</div></section>`);
      }
    }
    return out.join("") || `<p class="thint">${esc(app.t(app.corpus ? "entry.help.type" : "terms.openFolder"))}</p>`;
  };

  /* one layer's input, with the groups already there to pick from and, once named, the group's own attributes */
  const levelBlock = (i) => {
    const l = layers[i], groups = groupsAt(i), at = draft.path.slice(0, i + 1);
    const attrs = l.fields.length && draft.path[i] ? `<div class="enattrs"><span class="shsub">${esc(app.t("shape.attrs", { name: draft.path[i] }))}</span>${l.fields.map((f) => `<label class="enrow"><span>${esc(f.name)}</span>${input(f, (draft.groups[l.key + "\u0001" + at.join("\u0000")] || groupValues(d, l.key, at))[f.key], "data-g")}</label>`).join("")}</div>` : "";
    return `<label class="enrow"><span>${esc(l.name)}</span><input type="text" data-level="${i}" value="${esc(draft.path[i])}" list="enl${i}" autocomplete="off"><datalist id="enl${i}">${groups.map((g) => `<option value="${esc(g)}"></option>`).join("")}</datalist></label>${attrs}`;
  };
  const render = () => {
    const levels = layers.map((_l, i) => `<div class="enlevel" data-at="${i}">${levelBlock(i)}</div>`).join("");
    /* the data type and personal data are the IT meta's to define: not entered here */
    const fields = d.fields.filter((f) => f.role !== "type" && f.role !== "sensitive").map((f) => `<label class="enrow"><span>${esc(f.name)}${f.role && app.t("shape.kind." + f.role) !== f.name ? ` <small>${esc(app.t("shape.kind." + f.role))}</small>` : ""}</span>${input(f, draft.values[f.key], "data-f")}</label>`).join("");
    /* the terms: a column for each layer, the term, its values; the one being edited marked, and on the page shown */
    const valuesOf = (r) => d.fields.filter((f) => r.values[f.key] !== undefined && r.values[f.key] !== "").slice(0, 3).map((f) => f.name + ": " + (Array.isArray(r.values[f.key]) ? r.values[f.key].join(", ") : typeof r.values[f.key] === "object" ? JSON.stringify(r.values[f.key]) : String(r.values[f.key]))).join(" · ");
    const list = d.records.length ? tableHtml(app, { id: "entry.list", key: d.id, rows: d.records.slice().reverse(), attrs: (r) => (r.id === st.editing ? ' class="on"' : ""),
      reveal: st.editing >= 0 ? { key: "edit " + st.editing, test: (r) => r.id === st.editing } : undefined, cols: [
        ...layers.map((l, i) => ({ key: "level" + i, label: l.name, text: (r) => r.path[i] || "" })),
        { key: "name", label: d.termLabel, text: (r) => r.name, html: (r) => `<b>${esc(r.name)}</b>` },
        { key: "values", label: app.t("entry.values"), text: valuesOf, filter: false },
        { key: "", label: "", sort: false, filter: false, cls: "enacts", html: (r) => `<button type="button" data-edit="${r.id}">${esc(app.t("entry.edit"))}</button><button type="button" data-remove-rec="${r.id}">${esc(app.t("shape.remove"))}</button>` },
      ] }) : "";
    host.innerHTML = `<div class="entry"><div class="enform"><h3>${esc(app.t(st.editing >= 0 ? "entry.editing" : "entry.new"))}</h3>${levels}` +
      `<label class="enrow enname"><span>${esc(d.termLabel)}</span><input type="text" data-name value="${esc(draft.name)}" autocomplete="off"></label>${fields}` +
      `<div class="shacts enbtns"><span class="ensaid" aria-live="polite">${esc(st.said)}</span>${st.editing >= 0 ? `<button type="button" data-cancel-rec>${esc(app.t("shape.cancel"))}</button>` : ""}<button type="button" data-reset-rec>${esc(app.t("entry.reset"))}</button><button type="button" class="primary" data-save-rec>${esc(app.t(st.editing >= 0 ? "entry.saveEdit" : "entry.add"))}</button></div></div>` +
      `<aside class="enhelp"><h3>${esc(app.t("entry.help"))}</h3><div class="enhelpbody">${help()}</div></aside></div>` +
      `<section class="enlist"><h3>${esc(app.t("entry.list", { n: d.records.length }))}</h3>${list}` +
      `<details class="enpaste"${st.pasted ? " open" : ""}><summary>${esc(app.t("entry.paste"))}</summary><p class="thint">${esc(app.t("entry.paste.why", { head: [...layers.map((l) => l.name), d.termLabel, ...d.fields.map((f) => f.name)].join("\t") }))}</p><textarea data-paste rows="5" spellcheck="false">${esc(st.pasted)}</textarea><div class="shacts"><button type="button" data-paste-add>${esc(app.t("entry.paste.add"))}</button></div></details></section>`;
  };
  const refreshHelp = () => { const h = host.querySelector(".enhelpbody"); if (h) h.innerHTML = help(); };
  const fieldOf = (key) => d.fields.find((f) => f.key === key);
  const levelField = (key) => { for (const l of layers) { const f = l.fields.find((x) => x.key === key); if (f) return [l, f]; } return [null, null]; };
  const groupKey = (l) => { const i = layers.indexOf(l); return l.key + "\u0001" + draft.path.slice(0, i + 1).join("\u0000"); };
  const setGroupValue = (key, v) => { const [l] = levelField(key); const gk = groupKey(l); draft.groups[gk] = { ...groupValues(d, l.key, draft.path.slice(0, layers.indexOf(l) + 1)), ...(draft.groups[gk] || {}), [key]: v }; };
  const addToList = (key, word, group) => {
    const w = String(word || "").trim();
    if (!w) return;
    const words = w.split(/[,;]/).map((x) => x.trim()).filter(Boolean);
    if (group) { const [l] = levelField(key), gk = groupKey(l), cur = (draft.groups[gk] || groupValues(d, l.key, draft.path.slice(0, layers.indexOf(l) + 1)))[key] || []; setGroupValue(key, [...new Set([...cur, ...words])]); }
    else draft.values[key] = [...new Set([...(draft.values[key] || []), ...words])];
  };
  let helpTimer = 0;
  host.addEventListener("input", (e) => {
    const t = e.target;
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
  host.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const key = b.dataset.f || b.dataset.g;
    if (b.dataset.bool !== undefined && key) { const v = b.dataset.bool === "true"; if (b.dataset.f) draft.values[key] = v; else setGroupValue(key, v); render(); return; }
    if (b.dataset.drop !== undefined && key) {
      if (b.dataset.f) draft.values[key] = (draft.values[key] || []).filter((_x, i) => i !== Number(b.dataset.drop));
      else { const [l] = levelField(key), gk = groupKey(l), cur = (draft.groups[gk] || {})[key] || []; setGroupValue(key, cur.filter((_x, i) => i !== Number(b.dataset.drop))); }
      render();
      return;
    }
    if (b.dataset.take) { draft.name = b.dataset.take; render(); refreshHelp(); host.querySelector("[data-name]").focus(); return; }
    if (b.dataset.syn) { const f = roleField("synonyms"); if (f) addToList(f.key, b.dataset.syn, false); render(); return; }
    if (b.dataset.place) { const p = JSON.parse(b.dataset.place); draft.path = layers.map((_l, i) => p[i] || ""); render(); return; }
    if (b.dataset.edit) {
      const r = d.records.find((x) => x.id === Number(b.dataset.edit));
      st.editing = r.id;
      st.draft = { path: [...r.path], name: r.name, values: JSON.parse(JSON.stringify(r.values)), groups: {} };
      st.said = "";
      mountRecords(host, app, o);
      return;
    }
    if (b.dataset.removeRec) { o.onSave(removeRecord(d, Number(b.dataset.removeRec))); return; }
    /* 초기화: the form emptied, its place too */
    if (b.hasAttribute("data-reset-rec")) { st.editing = -1; st.draft = null; st.said = ""; mountRecords(host, app, o); host.querySelector('[data-level="0"], [data-name]')?.focus(); return; }
    if (b.hasAttribute("data-cancel-rec")) { st.editing = -1; st.draft = null; st.said = ""; mountRecords(host, app, o); return; }
    if (b.hasAttribute("data-paste-add")) {
      const r = recordsFromPaste(d, st.pasted);
      st.said = app.t("entry.paste.done", { n: r.added }) + (r.unknown.length ? " " + app.t("entry.paste.unknown", { cols: r.unknown.join(", ") }) : "");
      if (r.added) { st.pasted = ""; o.onSave(r.dict); } else render();
      return;
    }
    if (b.hasAttribute("data-save-rec")) {
      const pending = host.querySelectorAll("[data-list]");
      for (const p of pending) if (p.value.trim()) addToList(p.dataset.f || p.dataset.g, p.value, !!p.dataset.g);
      if (!draft.name.trim()) { st.said = app.t("entry.err.name"); render(); host.querySelector("[data-name]").focus(); return; }
      let next = putRecord(d, { id: st.editing, path: draft.path, name: draft.name, values: draft.values });
      for (const [gk, values] of Object.entries(draft.groups)) { const [lk, at] = gk.split("\u0001"); next = putGroup(next, lk, at.split("\u0000"), values); }
      st.said = app.t(st.editing >= 0 ? "entry.saved" : "entry.added", { name: draft.name.trim() });
      /* the place is kept, so a group's terms go in one after another */
      st.draft = { path: [...draft.path], name: "", values: {}, groups: {} };
      st.editing = -1;
      /* the term saved is shown next, on its own page */
      o.onSave(next, { saved: { name: draft.name.trim(), path: [...draft.path] } });
    }
  });
  render();
}
