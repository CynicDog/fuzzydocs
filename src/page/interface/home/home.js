// SPDX-License-Identifier: Apache-2.0
// Home: the page's name and what it does, and the search. Until a folder is open, a place to drop one; after a
// refresh, the copy kept in this browser and how to read it again. Folders are opened from the bar (or dropped anywhere).

import { esc } from "../app/index.js";

/* when a kept copy was read: the date and the time */
const whenText = (ms, lang) => { try { return new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeStyle: "short" }).format(new Date(ms)); } catch (_e) { return new Date(ms).toISOString(); } };

import { mountSearch } from "../search/index.js";

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 */
export function mountHome(app) {
  const search = mountSearch(document.getElementById("homesearch"), app, {
    /* while something is searched or asked, Home shows only that: its card steps aside */
    onActive(on) { document.getElementById("home").classList.toggle("quiet", on); },
    onPick(d) {
      app.setView("graph");
      app.select(d);
    },
  });
  const cards = document.getElementById("homecards");
  const renderCards = () => {
    const c = app.corpus;
    /* no folder of one's own yet (a language dictionary's words may be read): a place to drop one, which works where the
       folder window is blocked */
    if (!c || !c.docs.length || !app.state.ownFolders) {
      cards.innerHTML = `<div class="card dropzone"><h3>${esc(app.t("open.dropTitle"))}</h3>` +
        `<div style="display:flex;gap:8px"><button type="button" data-write>${esc(app.t("write.button"))}</button><button type="button" class="primary" data-open>${esc(app.t("open.big"))}</button></div></div>`;
      return;
    }
    /* a copy kept in this browser, shown after a refresh: when it was read, and how to read it again; else nothing but the search */
    const k = app.state.kept;
    cards.innerHTML = k ? `<div class="card kept" role="status"><h3>${esc(app.t("kept.title"))}</h3><p>${esc(app.t("kept.line", { when: whenText(k.readAt, app.lang) }))} ${esc(app.t(k.how === "picker" && k.handles ? "kept.picker" : "kept.input"))}</p>` +
      `<div style="display:flex;gap:8px"><button type="button" class="primary" data-kept="again">${esc(app.t("kept.again"))}</button><button type="button" data-kept="forget">${esc(app.t("kept.forget"))}</button></div></div>` : "";
  };
  cards.addEventListener("click", (e) => {
    const kb = e.target.closest("button[data-kept]");
    if (kb) { if (kb.dataset.kept === "again") app.actions.readAgain(); else app.actions.forgetFolder(); return; }
    if (e.target.closest("button[data-open]")) app.actions.openFolder();
    else if (e.target.closest("button[data-write]")) app.actions.writeOpen();
  });
  app.on("corpus", renderCards);
  app.on("kept", renderCards);
  app.on("lang", renderCards);
  renderCards();
  return { search };
}
