// SPDX-License-Identifier: Apache-2.0
// Settings: the language, the theme and colour, how alike two documents must be to be linked and how many links each
// keeps, and the trace. Each choice takes effect at once; bootstrap applies and remembers it (`app.actions.set`).

import { esc } from "../app/index.js";

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {{ lang: string, theme: string, palette: string, min: number, k: number, trace: boolean }} values
 */
export function mountSettings(app, values) {
  const dlg = document.getElementById("setdlg"), body = document.getElementById("setbody");
  const seg = (name, options) => `<div class="seg" role="group" aria-label="${esc(app.t("settings." + name))}">` +
    options.map(([v, key]) => `<button type="button" data-set="${name}" data-v="${v}" aria-pressed="${String(values[name]) === v}">${esc(app.t(key))}</button>`).join("") + "</div>";
  const render = () => {
    body.innerHTML =
      `<fieldset><legend>${esc(app.t("settings.view"))}</legend>` +
      `<div class="dlgrow"><span class="lbl">${esc(app.t("settings.language"))}</span>${seg("lang", [["", "lang.auto"], ["ko", "한국어"], ["en", "English"]].map(([v, k]) => [v, k]))}</div>` +
      `<div class="dlgrow"><span class="lbl">${esc(app.t("settings.theme"))}</span>${seg("theme", [["", "theme.auto"], ["light", "theme.light"], ["dark", "theme.dark"]])}</div>` +
      `<div class="dlgrow"><label class="lbl" for="setpalette">${esc(app.t("settings.palette"))}</label><select id="setpalette" data-set="palette">` +
      ["", "autumn", "crimson", "ocean", "forest"].map((p) => `<option value="${p}"${values.palette === p ? " selected" : ""}>${esc(app.t("palette." + (p || "default")))}</option>`).join("") + "</select></div></fieldset>" +
      `<fieldset><legend>${esc(app.t("settings.related"))}</legend>` +
      `<div class="dlgrow"><label class="lbl" for="setmin">${esc(app.t("settings.min"))}</label><input id="setmin" type="range" min="0.05" max="0.6" step="0.05" value="${values.min}" data-set="min"><output>${values.min.toFixed(2)}</output>` +
      `<span class="dlgwhy">${esc(app.t("settings.min.why"))}</span></div>` +
      `<div class="dlgrow"><label class="lbl" for="setk">${esc(app.t("settings.k"))}</label><input id="setk" type="range" min="1" max="13" step="1" value="${values.k || 13}" data-set="k"><output>${values.k ? values.k : esc(app.t("settings.k.none"))}</output>` +
      `<span class="dlgwhy">${esc(app.t("settings.k.why"))}</span></div></fieldset>` +
      `<fieldset><legend>${esc(app.t("settings.developer"))}</legend><div class="dlgrow"><label class="lbl" for="settrace">${esc(app.t("settings.trace"))}</label>` +
      `<input id="settrace" type="checkbox" data-set="trace"${values.trace ? " checked" : ""}><span class="dlgwhy">${esc(app.t("settings.trace.why"))}</span></div></fieldset>`;
    /* the languages' own names are not translated */
    for (const b of body.querySelectorAll('button[data-set="lang"]')) if (b.dataset.v) b.textContent = b.dataset.v === "ko" ? "한국어" : "English";
  };
  const set = (name, value) => {
    values[name] = value;
    app.actions.set(name, value);
  };
  body.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-set]");
    if (!b) return;
    set(b.dataset.set, b.dataset.v);
    for (const x of body.querySelectorAll(`button[data-set="${b.dataset.set}"]`)) x.setAttribute("aria-pressed", String(x === b));
  });
  body.addEventListener("input", (e) => {
    const el = e.target;
    if (el.type === "range") {
      const v = Number(el.value);
      el.nextElementSibling.textContent = el.dataset.set === "min" ? v.toFixed(2) : v >= 13 ? app.t("settings.k.none") : String(v);
    }
  });
  body.addEventListener("change", (e) => {
    const el = e.target;
    if (!el.dataset.set) return;
    /* the last step of "links each" is no limit, kept as 0 */
    const v = el.type === "checkbox" ? el.checked : el.type === "range" ? Number(el.value) : el.value;
    set(el.dataset.set, el.dataset.set === "k" && v >= 13 ? 0 : v);
  });
  document.getElementById("setbtn").addEventListener("click", () => { render(); dlg.showModal(); });
  document.getElementById("setclose").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  app.on("lang", () => { if (dlg.open) render(); });
}
