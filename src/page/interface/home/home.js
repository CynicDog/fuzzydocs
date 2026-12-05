// SPDX-License-Identifier: Apache-2.0
// Home: the page's name and what it does, the search, and, once a folder is read, what is in it. Folders are opened
// from the bar (or dropped anywhere).

import { FAMILIES } from "../../domain/vocabulary/index.js";
import { esc, familyClass } from "../app/index.js";

/* when a kept copy was read: the date and the time */
const whenText = (ms, lang) => { try { return new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeStyle: "short" }).format(new Date(ms)); } catch (_e) { return new Date(ms).toISOString(); } };

import { mountSearch } from "../search/index.js";

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 */
export function mountHome(app) {
  const search = mountSearch(document.getElementById("homesearch"), app, {
    /* while something is searched or asked, Home shows only that: the folder's cards and its list step aside */
    onActive(on) { document.getElementById("home").classList.toggle("quiet", on); },
    onPick(d) {
      app.setView("graph");
      app.select(d);
    },
  });
  const cards = document.getElementById("homecards");
  const renderCards = () => {
    const c = app.corpus;
    if (!c || !c.docs.length) { cards.innerHTML = ""; return; }
    const n = (v) => Number(v).toLocaleString(app.lang);
    const unread = c.docs.filter((d) => d.unreadable).length;
    const same = c.edges.filter((e) => e.kind === "same").length;
    const byFamily = FAMILIES.map((f) => [f, c.docs.filter((d) => d.family === f).length]).filter(([, k]) => k);
    /* a copy kept in this browser, shown after a refresh: when it was read, and how to read it again */
    const k = app.state.kept;
    const kept = k ? `<div class="card kept" role="status"><h3>${esc(app.t("kept.title"))}</h3><p>${esc(app.t("kept.line", { when: whenText(k.readAt, app.lang) }))} ${esc(app.t(k.how === "picker" && k.handles ? "kept.picker" : "kept.input"))}</p>` +
      `<div style="display:flex;gap:8px"><button type="button" class="primary" data-kept="again">${esc(app.t("kept.again"))}</button><button type="button" data-kept="forget">${esc(app.t("kept.forget"))}</button></div></div>` : "";
    cards.innerHTML = kept +
      `<div class="card"><h3>${esc(app.t("card.folder"))}: ${esc(app.state.folderName)}</h3><div class="nums">` +
      `<span class="n"><b>${n(c.docs.length)}</b>${esc(app.t("card.documents"))}</span><span class="n"><b>${n(c.docs.length - unread)}</b>${esc(app.t("card.read"))}</span>` +
      `<span class="n"><b>${n(unread)}</b>${esc(app.t("card.unread"))}</span></div></div>` +
      `<div class="card"><h3>${esc(app.t("card.types"))}</h3><div class="nums">` +
      byFamily.map(([f, k]) => `<span class="n"><b><span class="dot ${familyClass(f)}"></span> ${n(k)}</b>${esc(app.t("family." + f))}</span>`).join("") + "</div></div>" +
      `<div class="card"><h3>${esc(app.t("settings.related"))}</h3><div class="nums"><span class="n"><b>${n(c.edges.length)}</b>${esc(app.t("card.related"))}</span>` +
      `<span class="n"><b>${n(same)}</b>${esc(app.t("card.same"))}</span></div>` +
      `<div style="display:flex;gap:8px;margin-top:4px"><button type="button" data-go="graph">${esc(app.t("card.graph"))}</button><button type="button" data-go="list">${esc(app.t("card.list"))}</button></div></div>`;
  };
  cards.addEventListener("click", (e) => {
    const kb = e.target.closest("button[data-kept]");
    if (kb) { if (kb.dataset.kept === "again") app.actions.readAgain(); else app.actions.forgetFolder(); return; }
    const b = e.target.closest("button[data-go]");
    if (!b) return;
    /* the list is on Home, below: there is nowhere else to go for it */
    if (b.dataset.go === "list") document.getElementById("listview").scrollIntoView({ behavior: "smooth", block: "start" });
    else app.setView(b.dataset.go);
  });
  /* the page on GitHub Pages carries an example company folder: a button opens it, with its dictionary and registry */
  const tryBox = document.getElementById("hometry");
  const renderTry = () => {
    tryBox.hidden = !app.state.examples;
    if (tryBox.hidden) return;
    tryBox.innerHTML = `<button type="button" class="primary" data-try="1">${esc(app.t("try.button"))}</button><span>${esc(app.t("try.why"))}</span>` +
      (app.state.examplesOpen ? `<details open><summary>${esc(app.t("try.tour"))}</summary><ol>${[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `<li>${esc(app.t("try.step" + n))}</li>`).join("")}</ol></details>` : "");
  };
  tryBox.addEventListener("click", (e) => { if (e.target.closest("button[data-try]")) app.actions.openExamples(); });
  app.on("corpus", renderTry);
  app.on("lang", renderTry);
  renderTry();
  app.on("corpus", renderCards);
  app.on("kept", renderCards);
  app.on("edges", renderCards);
  app.on("lang", renderCards);
  return { search };
}
