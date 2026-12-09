// SPDX-License-Identifier: Apache-2.0
// Write a doc (문서 쓰기): a document pasted or typed into the page, for a place where files cannot be opened. It is
// read with the folders open, under a folder of its own (`app.actions.writeDoc`), and, when asked, saved as a file:
// where the browser lets the page ask where (the File System Access API), there; else as a download.

import { esc } from "../app/index.js";

const NAME_MAX = 60;

/**
 * The file name a written document gets: the name given, or its first line, with what a file name cannot hold taken
 * out, ending in .md unless it ends in .md or .txt already.
 * @param {string} given
 * @param {string} text
 */
export function docName(given, text) {
  const first = (text.split("\n").find((l) => l.trim()) || "").replace(/^#+\s*/, "");
  let name = (given.trim() || first.trim()).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, NAME_MAX).trim();
  if (!name) name = "untitled";
  return /\.(md|txt)$/i.test(name) ? name : name + ".md";
}

/**
 * The dialog, opened by the bar's button (and Home's).
 * @param {ReturnType<import("../app/app.js").createApp>} app
 */
export function mountWrite(app) {
  const dlg = document.getElementById("writedlg");
  const draw = () => {
    dlg.innerHTML = `<div class="wrhead"><h2>${esc(app.t("write.title"))}</h2><span class="grow"></span><button type="button" data-wr="close">${esc(app.t("settings.close"))}</button></div>` +
      `<div class="wrbody"><label class="wrname"><span>${esc(app.t("write.name"))}</span><input type="text" data-wr-name spellcheck="false" autocomplete="off" placeholder="${esc(app.t("write.namePh"))}"></label>` +
      `<textarea data-wr-text spellcheck="false" placeholder="${esc(app.t("write.textPh"))}" aria-label="${esc(app.t("write.title"))}"></textarea>` +
      `<p class="wrsaid" role="status"></p></div>` +
      `<div class="wrfoot"><span class="grow"></span><button type="button" data-wr="add">${esc(app.t("write.add"))}</button><button type="button" class="primary" data-wr="save">${esc(app.t("write.save"))}</button></div>`;
  };
  const open = () => {
    if (!dlg.firstChild) draw();
    dlg.querySelector(".wrsaid").textContent = "";
    dlg.showModal();
    dlg.querySelector("[data-wr-text]").focus();
  };
  app.actions.writeOpen = open;
  document.getElementById("writebtn").addEventListener("click", open);
  app.on("lang", () => { if (!dlg.open) dlg.innerHTML = ""; });
  dlg.addEventListener("click", async (e) => {
    if (e.target === dlg) { dlg.close(); return; }
    const b = e.target.closest("button[data-wr]");
    if (!b) return;
    if (b.dataset.wr === "close") { dlg.close(); return; }
    const text = dlg.querySelector("[data-wr-text]").value;
    const said = dlg.querySelector(".wrsaid");
    if (!text.trim()) { said.textContent = app.t("write.empty"); return; }
    const name = docName(dlg.querySelector("[data-wr-name]").value, text);
    /* the file first, while the click still counts as the person's: a browser asks where only then */
    const how = b.dataset.wr === "save" ? await app.actions.saveText(name, text) : "";
    if (how === "cancelled") return;
    const folder = await app.actions.writeDoc(name, text);
    dlg.close();
    dlg.querySelector("[data-wr-text]").value = "";
    dlg.querySelector("[data-wr-name]").value = "";
    app.actions.notice(app.t(how === "saved" ? "write.addedSaved" : how === "downloaded" ? "write.addedDownloaded" : "write.added", { name, folder }));
  });
}
