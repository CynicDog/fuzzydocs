// SPDX-License-Identifier: Apache-2.0
// The page's entry: the settings remembered, the language, the views, and the actions the views call, which reach
// the file system and the workers. Opening a folder lists its files, reads them in the workers (a few at a time each,
// so the page can say how far it is), then builds the index and the edges a slice at a time. Opening another folder
// while one is being read drops the first: its late answers are ignored.

import { Corpus } from "../application/indexing/index.js";
import { traceFor, traceInstall, traceSet } from "../application/ports/index.js";
import { catalogOf, lazyNamed } from "../application/tables/index.js";
import { emptyDoc, kindOf } from "../domain/document/index.js";
import { pickLanguage } from "../domain/messages/index.js";
import { Unreadable } from "../domain/vocabulary/index.js";
import { askToWrite, canPickFolder, canWriteIn, downloadText, FILES_MAX, fileExists, folderFromDrop, folderFromHandle, folderFromInput, pickFolder, writeFileAt } from "../infrastructure/files/index.js";
import { xmlElementRows } from "../infrastructure/ooxml/index.js";
import { sqlRelation, sqlSession } from "../infrastructure/sql/index.js";
import { consoleSink } from "../infrastructure/trace/index.js";
import { readOne, startPool } from "../infrastructure/workers/index.js";
import { xmlOutline } from "../infrastructure/xml/index.js";
import { zipOpen, zipText } from "../infrastructure/zip/index.js";
import { applyMessages, createApp } from "../interface/app/index.js";
import { mountGraph } from "../interface/graph/index.js";
import { mountHome } from "../interface/home/index.js";
import { mountList } from "../interface/list/index.js";
import { mountReader } from "../interface/reader/index.js";
import { mountSettings } from "../interface/settings/index.js";
import { mountShell, remember, remembered } from "../interface/shell/index.js";
import { mountTables } from "../interface/tables/index.js";
import { mountWrite } from "../interface/write/index.js";

traceInstall(consoleSink);
const pageTrace = traceFor("page"), filesTrace = traceFor("files"), indexTrace = traceFor("index");
window.addEventListener("error", (e) => pageTrace.error("uncaught", String(e.message)));
window.addEventListener("unhandledrejection", (e) => pageTrace.error("unhandled rejection", String((e.reason && e.reason.message) || e.reason)));

const settings = {
  lang: remembered("lang", ""),
  theme: remembered("theme", ""),
  palette: remembered("palette", ""),
  min: Number(remembered("min", "0.15")) || 0.15,
  /* links each document keeps: 0 is no limit, the threshold alone deciding */
  k: Number.isFinite(Number(remembered("k", "0"))) ? Number(remembered("k", "0")) : 0,
  trace: remembered("trace", "0") === "1",
};
const root = document.documentElement;
const applyLook = () => {
  if (settings.theme) root.dataset.theme = settings.theme;
  else delete root.dataset.theme;
  if (settings.palette) root.dataset.palette = settings.palette;
  else delete root.dataset.palette;
};
applyLook();
traceSet(settings.trace ? "on" : "off");

const app = createApp();
app.lang = pickLanguage(settings.lang, navigator.languages || [navigator.language]);
root.lang = app.lang;
applyMessages(document, app.t);

mountShell(app);
mountHome(app);
mountList(app);
const graph = mountGraph(app);
mountReader(app);
const tables = mountTables(app);
const write = mountWrite(app);
mountSettings(app, settings);

let pool = null;
const getPool = () => {
  if (!pool) pool = startPool(document.getElementById("fdworker").textContent);
  return pool;
};
/** The files of the folder read last, by path: the reader reads a part of one again when asked. */
let filesByPath = new Map();
/** The folder opened with the folder picker, which the page may write into once the browser allows it; else null. */
let rootHandle = null;
let generation = 0;
const pause = () => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * Reads a folder, given by `list`, a function that lists it. It is called at once, so a drop's items are taken while
 * the drop event lasts.
 * @param {() => Promise<import("../infrastructure/files/files.js").Folder | null>} list
 */
async function load(list, handle = null) {
  const gen = ++generation;
  const listing = list();
  app.emit("busy", { text: app.t("load.listing"), done: 0, total: 1 });
  let folder;
  try {
    folder = await listing;
  } catch (e) {
    app.emit("busy", null);
    app.actions.error(app.t("error.open", { why: String((e && e.message) || e) }));
    return;
  }
  if (gen !== generation) return;
  if (!folder) { app.emit("busy", null); return; }
  const records = folder.records, total = records.length;
  filesTrace.on && filesTrace.info("listed", total, "skipped", folder.skipped, "cut", folder.cut);
  if (!total) {
    app.emit("busy", null);
    app.actions.error(app.t("load.none", { folder: folder.root || "" }));
    return;
  }
  const corpus = new Corpus(), p = getPool(), t0 = performance.now();
  let next = 0, done = 0;
  const say = () => app.emit("busy", { text: app.t("load.reading", { done: done.toLocaleString(app.lang), total: total.toLocaleString(app.lang) }), done, total });
  say();
  const lane = async () => {
    while (next < total && gen === generation) {
      const rec = records[next++];
      let got = null;
      try {
        got = await p.read(rec);
      } catch (e) {
        const kind = kindOf(rec.name);
        if (kind) {
          const doc = emptyDoc(rec, kind);
          doc.unreadable = { why: Unreadable.DAMAGED, detail: String((e && e.message) || e) };
          got = { doc, terms: [] };
        }
      }
      if (gen !== generation) return;
      if (got) corpus.add(got.doc, got.terms);
      done++;
      if (done % 8 === 0 || done === total) say();
    }
  };
  await Promise.all(Array.from({ length: p.size * 2 }, lane));
  if (gen !== generation) return;
  indexTrace.on && indexTrace.info("read", corpus.docs.length, "documents in", Math.round(performance.now() - t0), "ms");
  await corpus.build({
    k: settings.k,
    min: settings.min,
    pause,
    progress: (d, n) => app.emit("busy", { text: app.t("load.relating", { done: d.toLocaleString(app.lang), total: n.toLocaleString(app.lang) }), done: d, total: n }),
  });
  if (gen !== generation) return;
  indexTrace.on && indexTrace.info("indexed", corpus.index.df.size, "terms,", corpus.edges.length, "edges, in", Math.round(performance.now() - t0), "ms");
  filesByPath = new Map(records.map((r) => [r.path, r.file]));
  rootHandle = await handle;
  app.corpus = corpus;
  Object.assign(app.state, { folderName: folder.root || "", selected: -1, folder: "", query: "", matches: null });
  app.emit("busy", null);
  app.emit("corpus", corpus);
  if (folder.cut) app.actions.error(app.t("load.tooMany", { total: FILES_MAX.toLocaleString(app.lang) + "+", n: total.toLocaleString(app.lang) }));
  if (app.state.view === "home") app.setView("graph");
}

const picker = document.getElementById("picker");
picker.addEventListener("change", () => {
  const files = Array.from(picker.files || []);
  picker.value = "";
  if (files.length) load(async () => folderFromInput(files));
});
app.actions.openFolder = () => {
  if (!canPickFolder()) { picker.click(); return; }
  let picked = null;
  const handle = new Promise((resolve) => { picked = resolve; });
  load(async () => {
    const h = await pickFolder();
    picked(h);
    return h ? folderFromHandle(h) : null;
  }, handle);
};
app.actions.openDrop = (dt) => load(() => folderFromDrop(dt));
app.actions.fileOf = (path) => filesByPath.get(path) || null;
/**
 * Saves a note: in place where the page may write into the folder (asking before replacing a file, unless `replace`),
 * else as a download; then reads it into the folder's documents and opens it.
 * @returns {Promise<{ done: "written" | "downloaded" | "exists" | "denied" }>}
 */
app.actions.saveNote = async (path, text, o = {}) => {
  const name = path.split("/").pop();
  let file, done;
  if (canWriteIn(rootHandle)) {
    if (!(await askToWrite(rootHandle))) return { done: "denied" };
    if (!o.replace && (await fileExists(rootHandle, path))) return { done: "exists" };
    file = await writeFileAt(rootHandle, path, text);
    done = "written";
  } else {
    downloadText(name, text);
    file = new File([text], name, { type: "text/markdown", lastModified: Date.now() });
    done = "downloaded";
  }
  const got = await readOne({ path, name, size: file.size, modified: file.lastModified || Date.now(), file });
  if (!app.corpus) app.corpus = new Corpus();
  filesByPath.set(path, file);
  app.corpus.replace(got.doc, got.terms);
  await app.corpus.build({ k: settings.k, min: settings.min, pause });
  app.emit("corpus", app.corpus);
  app.select(app.corpus.docs.findIndex((d) => d.path === path));
  return { done };
};
/** Opens a Markdown document of the folder in Write. */
app.actions.editNote = async (d) => {
  const doc = app.corpus.docs[d], file = filesByPath.get(doc.path);
  app.actions.openWrite({ path: doc.path, text: file ? await file.text() : doc.text });
};
/* a part of an Office file, laid out for the reader's XML tab; the last file's archive is kept for its next part */
let lastZip = { path: "", zip: null };
app.actions.readPart = async (path, part) => {
  if (lastZip.path !== path) {
    const file = filesByPath.get(path);
    if (!file) throw new Error(path);
    lastZip = { path, zip: zipOpen(new Uint8Array(await file.arrayBuffer())) };
  }
  return xmlOutline(await zipText(lastZip.zip, part), { max: 3000 });
};
app.actions.set = async (name, value) => {
  settings[name] = value;
  remember(name, name === "trace" ? (value ? "1" : "0") : value);
  if (name === "lang") {
    app.lang = pickLanguage(value, navigator.languages || [navigator.language]);
    root.lang = app.lang;
    applyMessages(document, app.t);
    app.emit("lang", app.lang);
  } else if (name === "theme" || name === "palette") {
    applyLook();
    app.emit("look");
  } else if (name === "trace") traceSet(value ? "on" : "off");
  else if ((name === "min" || name === "k") && app.corpus) {
    await app.corpus.relate({ k: settings.k, min: settings.min, pause });
    app.emit("edges");
  }
};
/* the SQL front-end: inert text in the page, evaluated the first time SQL runs */
let frontend = null;
const sqlFrontend = () => {
  if (frontend) return frontend;
  const src = document.getElementById("metchurial-src");
  if (!src) throw new Error("this page carries no SQL front-end");
  const t0 = performance.now();
  const s = document.createElement("script");
  s.textContent = src.textContent;
  document.head.appendChild(s);
  frontend = globalThis.Metchurial;
  pageTrace.on && pageTrace.info("SQL front-end ready in", Math.round(performance.now() - t0), "ms");
  return frontend;
};
/* the catalog of the folder read last, as tables, and the SQL session over them, both made when first wanted */
let catalog = null, sql = null;
app.on("corpus", () => { catalog = null; sql = null; });
app.on("edges", () => { catalog = null; sql = null; });
app.actions.catalog = () => {
  if (!catalog && app.corpus) {
    catalog = catalogOf(app.corpus, {
      xmlElements: async (doc, id) => {
        const file = filesByPath.get(doc.path);
        return file ? xmlElementRows(new Uint8Array(await file.arrayBuffer()), id) : [];
      },
    });
  }
  return catalog || [];
};
/** Runs SQL over the folder's tables; a large table a statement names is made first, once. */
app.actions.sql = async (text, o) => {
  const entries = app.actions.catalog();
  if (!sql) sql = sqlSession(sqlFrontend, Object.fromEntries(entries.filter((e) => !e.lazy).map((e) => [e.name, sqlRelation(e.columns, e.rows)])));
  const built = [];
  for (const name of lazyNamed(text, entries)) {
    const e = entries.find((x) => x.name === name);
    if (e.made) continue;
    const t0 = performance.now();
    const rows = await e.build();
    sql.add(e.name, sqlRelation(e.columns, rows));
    e.made = true;
    e.count = rows.length;
    built.push(e.name);
    indexTrace.on && indexTrace.info("made", e.name, rows.length, "rows in", Math.round(performance.now() - t0), "ms");
  }
  const out = await sql.run(text, o);
  return { ...out, built };
};
/* what the browser tests drive the page through */
globalThis.FUZZYDOCS = {
  app,
  graph,
  tables,
  write,
  /** A test hands the page a folder handle as the folder picker would. */
  setRoot(handle) { rootHandle = handle; },
};
pageTrace.on && pageTrace.info("started", app.lang);
