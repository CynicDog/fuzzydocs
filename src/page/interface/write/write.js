// SPDX-License-Identifier: Apache-2.0
// Write: a note in Markdown, beside its preview, saved into the folder opened. Reading the folder's files is Read;
// this is Write. The bar names the note and the folder it goes in; a toolbar writes a heading, bold, italic, a list,
// a checklist, a table, a link or code where the cursor is; the preview is drawn as the reader draws a document.
// Typing [[ lists the folder's documents by a forgiving match; choosing one writes a Markdown link to it, which the
// page then counts as a link between the note and that document. Ctrl/Cmd+S saves.
//
// Saving writes the file in place where the browser allows it (the folder opened with the folder picker), asking
// before it replaces a file that is there; elsewhere it saves a download and says why. Either way the note is read
// again at once and takes its place in the tree, the list, the search and the graph.

import { markdownBlocks } from "../../domain/document/index.js";
import { fuzzyEntry, fuzzySearch } from "../../domain/search/index.js";
import { esc, familyClass, folderOf } from "../app/index.js";
import { blockRenderer } from "../reader/index.js";

/** What each toolbar button writes: before and after the selection, or a line of its own. */
const TOOLS = [
  ["h1", "# ", "", true], ["h2", "## ", "", true], ["bold", "**", "**"], ["italic", "_", "_"],
  ["list", "- ", "", true], ["check", "- [ ] ", "", true], ["table", "|   |   |\n|---|---|\n|   |   |\n", "", true],
  ["link", "[", "](https://)"], ["code", "```\n", "\n```", true],
];

/** A path from one folder to a file, with ".." for each folder left, each part encoded for a Markdown link. */
export function relativePath(fromFolder, toPath) {
  const from = fromFolder ? fromFolder.split("/") : [], to = toPath.split("/");
  let k = 0;
  while (k < from.length && k < to.length - 1 && from[k] === to[k]) k++;
  return [...from.slice(k).map(() => ".."), ...to.slice(k)].map((p) => (p === ".." ? p : encodeURIComponent(p))).join("/");
}

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 */
export function mountWrite(app) {
  const host = document.getElementById("writeview");
  host.innerHTML =
    '<div class="wbar"><select id="wfolder"></select><span class="wsep">/</span><input id="wname" type="text" spellcheck="false" autocomplete="off"><span class="wext">.md</span>' +
    '<span class="grow"></span><span class="wstatus" id="wstatus" aria-live="polite"></span><button type="button" id="wnew"></button><button type="button" class="primary" id="wsave"></button></div>' +
    '<div class="wask" id="wask" hidden></div>' +
    '<div class="wtools" id="wtools" role="toolbar"></div>' +
    '<div class="wmain"><div class="weditor"><textarea id="wtext" spellcheck="false"></textarea><div class="wpop" id="wpop" role="listbox" hidden></div></div><div class="wpreview doc" id="wpreview"></div></div>';
  const folderSel = host.querySelector("#wfolder"), nameIn = host.querySelector("#wname"), text = host.querySelector("#wtext");
  const preview = host.querySelector("#wpreview"), status = host.querySelector("#wstatus"), ask = host.querySelector("#wask");
  const tools = host.querySelector("#wtools"), pop = host.querySelector("#wpop");
  const { blocksHtml } = blockRenderer(app);
  /** The note being written: where it was opened from (its path, or "" when new), and its text then. */
  let note = { original: "", saved: "" };
  let picks = [], pickAt = 0, typed = null;

  const folders = () => {
    const set = new Set([""]);
    for (const d of app.corpus ? app.corpus.docs : []) {
      const parts = d.path.split("/").slice(0, -1);
      for (let k = 1; k <= parts.length; k++) set.add(parts.slice(0, k).join("/"));
    }
    return [...set].sort();
  };
  const renderFolders = (chosen) => {
    folderSel.innerHTML = folders().map((f) => `<option value="${esc(f)}"${f === chosen ? " selected" : ""}>${esc(f ? f : app.state.folderName || "/")}</option>`).join("");
    folderSel.value = chosen;
  };
  const labels = () => {
    host.querySelector("#wnew").textContent = app.t("write.new");
    host.querySelector("#wsave").textContent = app.t("write.save");
    nameIn.setAttribute("aria-label", app.t("write.name"));
    folderSel.setAttribute("aria-label", app.t("write.folder"));
    text.setAttribute("aria-label", app.t("write.text"));
    text.placeholder = app.t("write.placeholder");
    tools.setAttribute("aria-label", app.t("write.tools"));
    tools.innerHTML = TOOLS.map(([k]) => `<button type="button" data-tool="${k}" title="${esc(app.t("write.tool." + k))}">${esc(app.t("write.tool." + k))}</button>`).join("") +
      `<button type="button" data-tool="doc">[[ ${esc(app.t("write.tool.doc"))}</button>`;
  };
  const pathOf = () => {
    const name = (nameIn.value.trim() || app.t("write.untitled")).replace(/[\\/:*?"<>|]+/g, "-").replace(/\.md$/i, "") + ".md";
    return folderSel.value ? folderSel.value + "/" + name : name;
  };
  const draw = () => { preview.innerHTML = blocksHtml(markdownBlocks(text.value).blocks, [], 1) || `<p class="rempty">${esc(app.t("write.empty"))}</p>`; };
  let timer = 0;
  const later = () => { clearTimeout(timer); timer = setTimeout(draw, 120); };

  /** Opens a note: an existing one by its path and text, or a new one in a folder. */
  const open = ({ path = "", text: body = "", folder = null } = {}) => {
    const f = path ? folderOf(path) : folder ?? app.state.folder ?? "";
    renderFolders(f);
    nameIn.value = path ? path.split("/").pop().replace(/\.md$/i, "") : "";
    text.value = body;
    note = { original: path, saved: body };
    ask.hidden = true;
    status.textContent = path ? app.t("write.editing", { name: path.split("/").pop() }) : "";
    draw();
    app.setView("write");
    (path ? text : nameIn).focus();
  };

  const save = async (replace = false) => {
    const path = pathOf();
    status.textContent = app.t("write.saving");
    try {
      const r = await app.actions.saveNote(path, text.value, { replace: replace || path === note.original });
      if (r.done === "exists") {
        status.textContent = "";
        ask.innerHTML = `<span>${esc(app.t("write.exists", { name: path.split("/").pop() }))}</span><button type="button" data-ask="replace">${esc(app.t("write.replace"))}</button><button type="button" data-ask="cancel">${esc(app.t("write.cancel"))}</button>`;
        ask.hidden = false;
        return;
      }
      ask.hidden = true;
      note = { original: path, saved: text.value };
      status.textContent = app.t(r.done === "written" ? "write.saved" : r.done === "denied" ? "write.denied" : "write.downloaded", { name: path.split("/").pop() });
    } catch (e) {
      status.textContent = app.t("write.failed", { why: String((e && e.message) || e) });
    }
  };
  ask.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-ask]");
    if (!b) return;
    ask.hidden = true;
    if (b.dataset.ask === "replace") save(true);
  });

  /* the toolbar: around the selection, or at the start of its line */
  const apply = (key) => {
    if (key === "doc") {
      text.setRangeText("[[", text.selectionStart, text.selectionEnd, "end");
      text.focus();
      suggest();
      later();
      return;
    }
    const [, before, after, line] = TOOLS.find(([k]) => k === key);
    const a = text.selectionStart, b = text.selectionEnd;
    if (line) {
      const start = text.value.lastIndexOf("\n", a - 1) + 1;
      text.setRangeText(before, start, start, "end");
      if (after) text.setRangeText(after, b + before.length, b + before.length, "preserve");
    } else {
      const sel = text.value.slice(a, b);
      text.setRangeText(before + sel + after, a, b, "end");
      if (!sel) text.setSelectionRange(a + before.length, a + before.length);
    }
    text.focus();
    later();
  };
  tools.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-tool]");
    if (b) apply(b.dataset.tool);
  });

  /* [[ : the folder's documents by a forgiving match, chosen with the keys or a click */
  const suggest = () => {
    const at = text.selectionStart, before = text.value.slice(0, at);
    const open2 = before.lastIndexOf("[[");
    const q = open2 >= 0 ? before.slice(open2 + 2) : null;
    if (q === null || /[\]\n]/.test(q) || !app.corpus) { pop.hidden = true; typed = null; return; }
    typed = { from: open2, to: at };
    const entries = app.corpus.docs.map((d, i) => fuzzyEntry(i, [d.name, d.path]));
    picks = (q.trim() ? fuzzySearch(q, entries, { limit: 8 }).map((r) => r.item) : app.corpus.docs.map((_d, i) => i).slice(0, 8));
    pickAt = 0;
    if (!picks.length) { pop.innerHTML = `<div class="srchnone">${esc(app.t("search.none", { q }))}</div>`; pop.hidden = false; return; }
    pop.innerHTML = picks.map((d, k) => {
      const doc = app.corpus.docs[d];
      return `<div class="wpick" role="option" data-k="${k}" aria-selected="${k === 0}"><span class="dot ${familyClass(doc.family)}"></span><span>${esc(doc.name)}</span><span class="wp">${esc(folderOf(doc.path))}</span></div>`;
    }).join("");
    pop.hidden = false;
  };
  const choose = (k) => {
    const d = picks[k];
    if (d === undefined || !typed) return;
    const doc = app.corpus.docs[d];
    const link = `[${doc.name}](${relativePath(folderSel.value, doc.path)})`;
    text.setRangeText(link, typed.from, typed.to, "end");
    pop.hidden = true;
    typed = null;
    text.focus();
    later();
  };
  pop.addEventListener("mousedown", (e) => e.preventDefault());
  pop.addEventListener("click", (e) => {
    const el = e.target.closest(".wpick");
    if (el) choose(Number(el.dataset.k));
  });

  text.addEventListener("input", () => { later(); suggest(); });
  text.addEventListener("keydown", (e) => {
    if ((e.key === "s" || e.key === "S") && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(); return; }
    if (!pop.hidden && picks.length) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        pickAt = (pickAt + (e.key === "ArrowDown" ? 1 : picks.length - 1)) % picks.length;
        for (const el of pop.querySelectorAll(".wpick")) el.setAttribute("aria-selected", String(Number(el.dataset.k) === pickAt));
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); choose(pickAt); return; }
      if (e.key === "Escape") { e.preventDefault(); pop.hidden = true; return; }
    }
    if (e.key === "Tab" && !e.shiftKey) { e.preventDefault(); text.setRangeText("  ", text.selectionStart, text.selectionEnd, "end"); }
  });
  text.addEventListener("blur", () => setTimeout(() => { pop.hidden = true; }, 150));
  host.addEventListener("keydown", (e) => {
    if ((e.key === "s" || e.key === "S") && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(); }
  });
  host.querySelector("#wsave").addEventListener("click", () => save());
  host.querySelector("#wnew").addEventListener("click", () => open({ folder: folderSel.value }));

  app.actions.openWrite = open;
  app.on("corpus", () => renderFolders(folderSel.value || ""));
  app.on("lang", () => { labels(); draw(); });
  labels();
  renderFolders("");
  draw();
  return { open, save, relativePath };
}
