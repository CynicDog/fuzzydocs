// SPDX-License-Identifier: Apache-2.0
// Home: the page's name and what it does, the search, the way to open a folder (with the kinds of file it reads and
// those it lists but does not read yet), and, once a folder is read, what is in it.

import { LISTED_EXTENSIONS } from "../../domain/document/index.js";
import { FAMILIES, Family } from "../../domain/vocabulary/index.js";
import { esc, familyClass } from "../app/index.js";
import { mountSearch } from "../search/index.js";

const KIND_FAMILY = { ".docx": Family.WORD, ".xlsx": Family.EXCEL, ".pptx": Family.POWERPOINT, ".txt": Family.TEXT, ".md": Family.TEXT, ".csv": Family.DATA, ".tsv": Family.DATA };

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 */
export function mountHome(app) {
  const search = mountSearch(document.getElementById("homesearch"), app, {
    onPick(d) {
      app.setView("graph");
      app.select(d);
    },
  });
  const kinds = document.getElementById("homekinds"), cards = document.getElementById("homecards");
  const renderKinds = () => {
    const shown = Object.keys(KIND_FAMILY).map((ext) => `<span><span class="dot ${familyClass(KIND_FAMILY[ext])}"></span>${esc(ext)}</span>`).join("");
    const more = LISTED_EXTENSIONS.read.filter((e) => !KIND_FAMILY[e]).join(" ");
    kinds.innerHTML = `<span>${esc(app.t("open.reads"))}:</span>${shown}<span title="${esc(more)}">+${LISTED_EXTENSIONS.read.length - Object.keys(KIND_FAMILY).length}</span>` +
      `<span style="flex-basis:100%;justify-content:center">${esc(app.t("open.notYet", { list: LISTED_EXTENSIONS.legacy.join(" ") }))}</span>`;
  };
  const renderCards = () => {
    const c = app.corpus;
    if (!c || !c.docs.length) { cards.innerHTML = ""; return; }
    const n = (v) => Number(v).toLocaleString(app.lang);
    const unread = c.docs.filter((d) => d.unreadable).length;
    const same = c.edges.filter((e) => e.kind === "same").length;
    const byFamily = FAMILIES.map((f) => [f, c.docs.filter((d) => d.family === f).length]).filter(([, k]) => k);
    cards.innerHTML =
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
    const b = e.target.closest("button[data-go]");
    if (!b) return;
    /* the list is on Home, below: there is nowhere else to go for it */
    if (b.dataset.go === "list") document.getElementById("listview").scrollIntoView({ behavior: "smooth", block: "start" });
    else app.setView(b.dataset.go);
  });
  app.on("corpus", renderCards);
  app.on("edges", renderCards);
  app.on("lang", () => { renderKinds(); renderCards(); });
  renderKinds();
  return { search };
}
