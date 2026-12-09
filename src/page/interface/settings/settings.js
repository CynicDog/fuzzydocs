// SPDX-License-Identifier: Apache-2.0
// Settings: the language, the theme and colour, how alike two documents must be to be linked and how many links each
// keeps, and the trace. Each choice takes effect at once; bootstrap applies and remembers it (`app.actions.set`).

import { choiceOf, choicesHtml, esc } from "../app/index.js";
import { KESTRELMOOR_SCHEMA, KESTRELMOOR_SENSITIVE } from "../terms/index.js";

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {{ lang: string, theme: string, palette: string, min: number, k: number, trace: boolean }} values
 */
export function mountSettings(app, values) {
  const dlg = document.getElementById("setdlg"), body = document.getElementById("setbody");
  const PALETTES = [["", "#2a66d0"], ["autumn", "#b04a12"], ["crimson", "#c01f35"], ["ocean", "#0b6d8c"], ["forest", "#2d7a3a"]];
  const row = (name, html, why = "") => `<div class="dlgrow"><span class="lbl">${esc(app.t("settings." + name))}</span>${html}${why ? `<span class="dlgwhy">${esc(app.t(why))}</span>` : ""}</div>`;
  /* Settings › AI: a draft of the provider's settings, turned on by Apply; the key never drawn back into the page */
  const AI_BASES = { pc: "http://localhost:11434", openai: "https://api.openai.com", anthropic: "https://api.anthropic.com" };
  let aiDraft = null;
  const aiNow = () => { if (!aiDraft) aiDraft = { ...(app.ai.conf || { kind: "off", api: "openai", base: "", model: "", embedModel: "", keepKey: false }), key: "" }; return aiDraft; };
  const aiHtml = () => {
    const d = aiNow(), field = (name, label, type = "text", hint = "") => `<label class="dlgrow"><span class="lbl">${esc(app.t(label))}</span><input type="${type}" data-ai-field="${name}" value="${type === "password" ? "" : esc(d[name] || "")}" placeholder="${esc(hint)}" autocomplete="off" spellcheck="false"></label>`;
    let html = row("ai", choicesHtml("aikind", ["off", "handoff", "pc", "api"].map((v) => ({ value: v, label: app.t("ai.kind." + v) })), d.kind, { label: app.t("settings.ai") }), "ai.kind." + d.kind + ".why");
    if (d.kind === "pc" || d.kind === "api") {
      if (d.kind === "api") html += row("ai.api", choicesHtml("aiapi", [{ value: "openai", label: app.t("ai.api.openai") }, { value: "anthropic", label: "Anthropic" }], d.api || "openai", { label: app.t("settings.ai.api") }));
      html += field("base", "settings.ai.base", "text", d.kind === "pc" ? AI_BASES.pc : AI_BASES[d.api || "openai"]);
      html += field("model", "settings.ai.model", "text", d.kind === "api" && d.api === "anthropic" ? "claude-opus-5-5" : "llama3.2");
      if (!(d.kind === "api" && d.api === "anthropic")) html += field("embedModel", "settings.ai.embed", "text", "nomic-embed-text");
      if (d.kind === "api") {
        html += field("key", "settings.ai.key", "password", app.ai.hasKey ? app.t("settings.ai.keySet") : "");
        html += row("ai.keep", choicesHtml("aikeep", [{ value: "0", label: app.t("settings.ai.keep.session") }, { value: "1", label: app.t("settings.ai.keep.browser") }], d.keepKey ? "1" : "0", { label: app.t("settings.ai.keep") }));
      }
    }
    /* a server or an API is turned on by Apply, once its fields are filled; off and hand-off are on as chosen */
    const state = app.ai.kind === "off" ? app.t("ai.state.off") : app.t("ai.state.on", { where: app.ai.label });
    html += d.kind === "pc" || d.kind === "api"
      ? `<div class="dlgrow"><span class="lbl"></span><button type="button" class="primary" data-ai-apply="1">${esc(app.t("settings.ai.apply"))}</button><span class="aistate">${esc(state)}</span></div>`
      : `<div class="dlgrow"><span class="lbl"></span><span class="aistate">${esc(state)}</span></div>`;
    return html;
  };
  /* the company's registry files: IT meta, standard words, schema, sensitive (after metchurial); how strictly columns match */
  let registryProblem = "";
  const registryHtml = () => {
    const r = app.privacy.registry, file = (kind) => {
      const f = r.files[kind];
      return `<div class="dlgrow"><span class="lbl">${esc(app.t("registry." + kind))}</span>${f ? `<span class="regfile"><b>${esc(f.name)}</b> · ${esc(app.t("registry.entries", { n: f.entries.toLocaleString(app.lang) }))}</span><button type="button" data-reg-clear="${kind}">${esc(app.t("registry.clear"))}</button>` : ""}<button type="button" data-reg-open="${kind}">${esc(app.t(f ? "registry.replace" : "registry.open"))}</button>${f ? "" : `<button type="button" data-reg-builtin="${kind}" title="${esc(app.t("registry.builtin.why"))}">${esc(app.t("registry.builtin"))}</button>`}<span class="dlgwhy">${esc(app.t("registry." + kind + ".why"))}</span></div>`;
    };
    return file("schema") + file("sensitive") +
      row("matching", choicesHtml("strict", [{ value: "0", label: app.t("registry.loose") }, { value: "1", label: app.t("registry.strict") }], r.strict ? "1" : "0", { label: app.t("settings.matching") }), r.strict ? "registry.strict.why" : "registry.loose.why") +
      (registryProblem ? `<p class="problem">${esc(registryProblem)}</p>` : "") +
      `<input type="file" data-reg-file accept=".json,.csv,.tsv,.txt,application/json,text/csv" hidden>`;
  };
  let registryKind = "";
  /* Settings › Model: an embedding model's folder on the PC, how far the folder is embedded, on or off */
  const modelHtml = () => {
    const m = app.model, n = (v) => Number(v).toLocaleString(app.lang);
    const state = m.state === "ready" ? app.t("model.ready", { name: m.name, dims: m.dims, done: n(m.done), total: n(m.total) }) : m.state === "loading" ? app.t("model.loading", { name: m.name }) : m.state === "error" ? app.t("model.error", { why: m.error }) : app.t("model.none");
    return `<div class="dlgrow"><span class="lbl">${esc(app.t("model.file"))}</span><span class="modelstate">${esc(state)}</span><button type="button" data-model-open="1">${esc(app.t(m.state === "ready" ? "model.replace" : "model.open"))}</button>${m.state === "ready" && !m.compact ? `<button type="button" data-model-compact="1">${esc(app.t("model.compact"))}</button>` : ""}</div>` +
      (m.state === "ready" ? row("modelOn", choicesHtml("modelon", [{ value: "1", label: app.t("settings.on") }, { value: "0", label: app.t("settings.off") }], m.on ? "1" : "0", { label: app.t("settings.modelOn") }), "model.on.why") : "") +
      `<input type="file" data-model-file webkitdirectory multiple hidden>`;
  };
  const render = () => {
    body.innerHTML =
      `<fieldset><legend>${esc(app.t("settings.view"))}</legend>` +
      row("language", choicesHtml("lang", [{ value: "", label: app.t("lang.auto") }, { value: "ko", label: "한국어" }, { value: "en", label: "English" }], values.lang, { label: app.t("settings.language") })) +
      row("theme", choicesHtml("theme", [{ value: "", label: app.t("theme.auto") }, { value: "light", label: app.t("theme.light") }, { value: "dark", label: app.t("theme.dark") }], values.theme, { label: app.t("settings.theme") })) +
      row("palette", choicesHtml("palette", PALETTES.map(([v, c]) => ({ value: v, label: app.t("palette." + (v || "default")), swatch: c })), values.palette, { label: app.t("settings.palette") })) +
      "</fieldset>" +
      `<fieldset><legend>${esc(app.t("settings.related"))}</legend>` +
      `<div class="dlgrow"><label class="lbl" for="setmin">${esc(app.t("settings.min"))}</label><input id="setmin" type="range" min="0.05" max="0.6" step="0.05" value="${values.min}" data-set="min"><output>${values.min.toFixed(2)}</output>` +
      `<span class="dlgwhy">${esc(app.t("settings.min.why"))}</span></div>` +
      `<div class="dlgrow"><label class="lbl" for="setk">${esc(app.t("settings.k"))}</label><input id="setk" type="range" min="1" max="13" step="1" value="${values.k || 13}" data-set="k"><output>${values.k ? values.k : esc(app.t("settings.k.none"))}</output>` +
      `<span class="dlgwhy">${esc(app.t("settings.k.why"))}</span></div></fieldset>` +
      `<fieldset class="aiset"><legend>AI</legend>${aiHtml()}</fieldset>` +
      `<fieldset class="modelset"><legend>${esc(app.t("model.title"))}</legend>${modelHtml()}</fieldset>` +
      `<fieldset><legend>OCR</legend>` +
      row("ocrfix", choicesHtml("ocrfix", ["0", "0.5", "1", "1.5"].map((v) => ({ value: v, label: app.t("settings.ocrfix." + v) })), String(values.ocrfix ?? 1), { label: app.t("settings.ocrfix") }), "settings.ocrfix.why") +
      "</fieldset>" +
      `<fieldset><legend>${esc(app.t("settings.privacy"))}</legend>` +
      registryHtml() +
      row("masking", choicesHtml("masking", [{ value: "1", label: app.t("settings.on") }, { value: "0", label: app.t("settings.off") }], app.privacy.on ? "1" : "0", { label: app.t("settings.masking") }), app.privacy.registry.index && app.privacy.registry.index.size ? "settings.masking.why" : "settings.masking.none") +
      "</fieldset>" +
      `<fieldset><legend>${esc(app.t("settings.kept"))}</legend>` +
      `<div class="dlgrow"><span class="lbl">${esc(app.t("settings.kept.store"))}</span><span class="setused">…</span><button type="button" data-forget="1">${esc(app.t("settings.kept.forget"))}</button><span class="dlgwhy">${esc(app.t("settings.kept.why"))}</span></div></fieldset>` +
      `<fieldset><legend>${esc(app.t("settings.export"))}</legend>` +
      `<div class="dlgrow"><span class="lbl">${esc(app.t("settings.passages"))}</span><button type="button" data-export="passages"${app.corpus ? "" : " disabled"}>${esc(app.t("settings.passages.save"))}</button><span class="dlgwhy">${esc(app.t("settings.passages.why"))}</span></div></fieldset>` +
      `<fieldset><legend>${esc(app.t("settings.developer"))}</legend>` +
      row("trace", choicesHtml("trace", [{ value: "0", label: app.t("settings.off") }, { value: "1", label: app.t("settings.on") }], values.trace ? "1" : "0", { label: app.t("settings.trace") }), "settings.trace.why") +
      "</fieldset>";
  };
  /* how much this browser keeps for the page, filled in when the settings open */
  const usage = async () => {
    const el = body.querySelector(".setused");
    const u = app.actions.keptUsage ? await app.actions.keptUsage() : null;
    if (!el) return;
    const mb = (b) => (b / 1048576).toLocaleString(app.lang, { maximumFractionDigits: 1 }) + " MB";
    el.textContent = u ? app.t("settings.kept.used", { used: mb(u.used), quota: mb(u.quota) }) + (u.persisted ? " · " + app.t("settings.kept.persisted") : "") : app.t("settings.kept.unknown");
  };
  const set = (name, value) => {
    values[name] = value;
    app.actions.set(name, value);
  };
  /* the AI draft turned on: its fields read, the section drawn again with what came of it */
  const applyAi = () => {
    const d = aiNow();
    for (const el of body.querySelectorAll("[data-ai-field]")) d[el.dataset.aiField] = el.value.trim();
    const why = app.actions.setAi({ kind: d.kind, api: d.api || "openai", base: d.base, model: d.model, embedModel: d.embedModel || "", keepKey: !!d.keepKey }, d.key);
    aiDraft = null;
    body.querySelector(".aiset").innerHTML = `<legend>AI</legend>${aiHtml()}`;
    if (why) body.querySelector(".aistate").textContent = why;
  };
  /* a choice: its value kept, then every button of its group marked by the value kept (the settings may have been
     drawn again meanwhile, in another language) */
  body.addEventListener("click", (e) => {
    if (e.target.closest("button[data-ai-apply]")) { applyAi(); return; }
    const ro = e.target.closest("button[data-reg-open]"), rc = e.target.closest("button[data-reg-clear]");
    if (ro) { registryKind = ro.dataset.regOpen; body.querySelector("input[data-reg-file]").click(); return; }
    if (rc) { app.actions.clearRegistry(rc.dataset.regClear).then(() => { registryProblem = ""; render(); }); return; }
    /* the built-in example: Kestrelmoor Insurance's databases and personal data columns, as if opened from a file */
    const rb = e.target.closest("button[data-reg-builtin]");
    if (rb) { const kind = rb.dataset.regBuiltin; app.actions.loadRegistry(kind, `kestrelmoor-${kind}.json`, kind === "schema" ? KESTRELMOOR_SCHEMA : KESTRELMOOR_SENSITIVE).then((why) => { registryProblem = why; render(); }); return; }
    if (e.target.closest("button[data-model-open]")) { body.querySelector("input[data-model-file]").click(); return; }
    if (e.target.closest("button[data-model-compact]")) { app.actions.saveCompactModel(); return; }
    if (e.target.closest("button[data-forget]")) { app.actions.forgetFolder().then(usage); return; }
    const ex = e.target.closest("button[data-export]");
    if (ex) { app.actions.exportPassages(); return; }
    const b = choiceOf(e);
    if (!b) return;
    const name = b.dataset.group, v = b.dataset.v;
    /* the AI draft: drawn again as its choices change; nothing turned on until Apply */
    if (name === "aikind" || name === "aiapi" || name === "aikeep") {
      const d = aiNow();
      if (name === "aikind") d.kind = v;
      else if (name === "aiapi") { d.api = v; d.base = ""; d.model = ""; }
      else d.keepKey = v === "1";
      if (name === "aikind" && (v === "off" || v === "handoff")) applyAi();
      else body.querySelector(".aiset").innerHTML = `<legend>AI</legend>${aiHtml()}`;
      return;
    }
    if (name === "strict") { app.actions.setPrivacy({ strict: v === "1" }); render(); return; }
    if (name === "modelon") { app.actions.setModelOn(v === "1"); return; }
    /* masking is for this session: not kept */
    if (name === "masking") { app.actions.setMasking(v === "1"); for (const x of body.querySelectorAll('button.choice[data-group="masking"]')) x.setAttribute("aria-checked", String(x.dataset.v === v)); return; }
    set(name, name === "trace" ? v === "1" : name === "ocrfix" ? Number(v) : v);
    const now = name === "trace" ? (values.trace ? "1" : "0") : String(values[name]);
    for (const x of body.querySelectorAll(`button.choice[data-group="${name}"]`)) x.setAttribute("aria-checked", String(x.dataset.v === now));
  });
  body.addEventListener("input", (e) => {
    const el = e.target;
    if (el.type === "range") {
      const v = Number(el.value);
      el.nextElementSibling.textContent = el.dataset.set === "min" ? v.toFixed(2) : v >= 13 ? app.t("settings.k.none") : String(v);
    }
  });
  body.addEventListener("change", async (e) => {
    const el = e.target;
    if (el.matches && el.matches("input[data-model-file]")) { const files = Array.from(el.files || []); el.value = ""; if (files.length) app.actions.loadModel(files); return; }
    if (el.matches && el.matches("input[data-reg-file]")) {
      const f = el.files && el.files[0];
      el.value = "";
      if (!f) return;
      registryProblem = await app.actions.loadRegistry(registryKind, f.name, await f.text());
      render();
      return;
    }
    if (!el.dataset.set) return;
    /* the last step of "links each" is no limit, kept as 0 */
    const v = el.type === "checkbox" ? el.checked : el.type === "range" ? Number(el.value) : el.value;
    set(el.dataset.set, el.dataset.set === "k" && v >= 13 ? 0 : v);
  });
  document.getElementById("setbtn").addEventListener("click", () => { aiDraft = null; render(); dlg.showModal(); usage(); });
  /* the top bar says which AI is on, and where it runs; a click turns it off */
  const badge = document.getElementById("aibadge");
  const showBadge = () => {
    const a = app.ai;
    badge.hidden = !a || a.kind === "off";
    if (badge.hidden) return;
    badge.textContent = app.t("ai.badge." + a.kind);
    badge.title = app.t("ai.badge.why", { where: a.label });
    badge.classList.toggle("net", a.kind === "api");
  };
  badge.addEventListener("click", () => { app.actions.setAi({ ...app.ai.conf, kind: "off" }); });
  app.on("ai", showBadge);
  /* the model's state, in Settings while open, and as a badge while the folder is embedded */
  const modelBadge = document.getElementById("modelbadge");
  app.on("model", () => {
    const set = body.querySelector(".modelset");
    if (dlg.open && set) set.innerHTML = `<legend>${esc(app.t("model.title"))}</legend>${modelHtml()}`;
    const m = app.model;
    modelBadge.hidden = m.state !== "ready" && m.state !== "loading";
    modelBadge.textContent = m.state === "loading" ? app.t("model.badge.loading") : m.done < m.total ? app.t("model.badge.embedding", { done: m.done, total: m.total }) : app.t(m.on ? "model.badge.on" : "model.badge.off");
    modelBadge.title = m.name;
  });
  app.on("lang", showBadge);
  showBadge();
  document.getElementById("setclose").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  app.on("lang", () => { if (dlg.open) render(); });
}
