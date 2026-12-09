// SPDX-License-Identifier: Apache-2.0
// The page's entry: the settings remembered, the language, the views, and the actions the views call, which reach
// the file system and the workers. Opening a folder lists its files, reads them in the workers (a few at a time each,
// so the page can say how far it is), then builds the index and the edges a slice at a time. Opening another folder
// while one is being read drops the first: its late answers are ignored.

import { allRecords, placeFolder, rootLabels } from "../application/folders/index.js";
import { sensitiveOf } from "../application/glossary/index.js";
import { Corpus, correctOcr, passagesJsonl } from "../application/indexing/index.js";
import { traceFor, traceInstall, traceSet } from "../application/ports/index.js";
import { applySchema } from "../application/schema/index.js";
import { emptyDoc, kindOf } from "../domain/document/index.js";
import { ownNames, termNames } from "../domain/glossary/index.js";
import { pickLanguage } from "../domain/messages/index.js";
import { deriveMeta, learnWords, metaIndex } from "../domain/meta/index.js";
import { formMasker, maskByRule, masker, readSensitive, sensitiveIndex } from "../domain/privacy/index.js";
import { lsaTopics } from "../domain/relevance/index.js";
import { readSchema, schemaIndex } from "../domain/schema/index.js";
import { termsOf } from "../domain/text/index.js";
import { Unreadable } from "../domain/vocabulary/index.js";
import { aiGate, anthropicProvider, openaiProvider } from "../infrastructure/ai/index.js";
import { canPickFolder, FILES_MAX, folderFromDrop, folderFromHandle, folderFromInput, pickFolder } from "../infrastructure/files/index.js";
import { modelRunner } from "../infrastructure/model/index.js";
import { sqlAnalyzer } from "../infrastructure/sql/index.js";
import { dictionaryStore, folderStore, registryStore, repositoryStores } from "../infrastructure/store/index.js";
import { consoleSink } from "../infrastructure/trace/index.js";
import { startPool } from "../infrastructure/workers/index.js";
import { xmlOutline } from "../infrastructure/xml/index.js";
import { zipOpen, zipText } from "../infrastructure/zip/index.js";
import { applyMessages, createApp } from "../interface/app/index.js";
import { askerOf } from "../interface/ask/index.js";
import { mountGraph } from "../interface/graph/index.js";
import { mountHome } from "../interface/home/index.js";
import { mountReader } from "../interface/reader/index.js";
import { mountSettings } from "../interface/settings/index.js";
import { mountHistory, mountShell, remember, remembered } from "../interface/shell/index.js";
import { dictionaryDocs, mountTerms } from "../interface/terms/index.js";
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
  /* how far OCR's misreads are corrected toward known words: 0 off, 0.5 cautious, 1 usual, 1.5 bold */
  ocrfix: Number(remembered("ocrfix", "1")),
  /* the graph's shape and what it groups by, as left */
  shape: remembered("shape", "network"),
  groups: remembered("groups", "topics"),
  /* the network in 2D or 3D, as left */
  dims: remembered("dims", "2d"),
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
const graph = mountGraph(app, settings);
mountReader(app);
mountSettings(app, settings);
mountWrite(app);
/* the dictionaries and registry files: kept by fuzzydocs's server when it serves the page (its PostgreSQL repository),
   else in this browser; a dictionary written elsewhere since it was read is shown as it now is */
const stores = repositoryStores({ dictionaries: dictionaryStore({ remembered, remember }), registry: registryStore() }, {
  askToken: () => globalThis.prompt(app.t("repo.token")),
  onConflict: (d) => { if (app.actions.error) app.actions.error(app.t("repo.conflict", { name: d.name })); terms.reload(); },
});
const terms = mountTerms(app, { remembered, remember }, stores.dictionaries);
/* Back and Forward within the page: where it is, kept in the address after # */
mountHistory(app, terms);
const ask = askerOf(app);
/* the dictionary leads the space of meaning: a dictionary opened, changed or cleared folds its terms in again */
/* what the dictionary marks sensitive, in the folder read: made again when either changes; views draw again */
/* personal data as the IT meta says, through the business terms: a term whose standard column is personal data (the
   terms view gives it the standard's mask) makes every one of its own names sensitive, by the standard's type and rule */
const bridgeSensitive = () => {
  const g = app.state.glossary;
  sensitiveFrom.bridge = g ? g.terms.filter((t) => t.standardMask).flatMap((t) => termNames({ ...t, standard: [] }).map((column) => ({ server: "", catalog: "", schema: "", table: "", column, encType: t.standardMask.encType || "", rule: t.standardMask.rule || "", from: "bridge" }))) : [];
  reindexSensitive();
};
const refreshPrivacy = () => {
  const s = sensitiveOf(app.corpus ? app.corpus.docs : [], app.privacy.registry);
  /* the kinds the sensitive file lists, found by their form in running text too */
  const kinds = new Set();
  const r = app.privacy.registry;
  if (r.index) for (const list of [...r.index.byName.values(), ...r.index.anyOf.values()]) for (const e of list) if (e.encType) kinds.add(e.encType);
  Object.assign(app.privacy, { masker: masker(s.values, maskByRule), forms: formMasker(kinds), columns: s.columns, matches: s.matches, suspects: s.suspects });
  app.emit("privacy");
};
/*
 * The company's registry files (after metchurial): sensitive and schema, with the IT meta, read as JSON or CSV, kept in this
 * browser; how strictly to match, remembered. A file that is not what its kind should be is
 * refused by name.
 */
const registry = stores.registry;
/* the sensitive columns from every source: the sensitive file, the IT meta's personal data, those marked in the page */
const sensitiveFrom = { file: [], meta: [], ui: [], bridge: [] };
const reindexSensitive = () => {
  /* the IT meta's standard columns are columns in their own right: never a near name of a sensitive one */
  const known = app.metaColumns ? app.metaColumns.flatMap((c) => [c.physical, c.logical].filter(Boolean)) : [];
  app.privacy.registry.index = sensitiveIndex([...sensitiveFrom.file, ...sensitiveFrom.meta, ...sensitiveFrom.bridge, ...sensitiveFrom.ui], { known });
  app.privacy.registry.uiEntries = sensitiveFrom.ui;
};
/* the IT meta, made from the schema and the sensitive file (domain/meta's deriveMeta); the words its names are made of
   learned from its names and descriptions, for matching the business terms to it (not shown, not edited) */
const rebuildMeta = () => {
  const columns = app.schema ? deriveMeta(app.schema.tables, sensitiveFrom.file) : [];
  app.metaColumns = columns;
  app.metaWords = learnWords(columns);
  app.meta = columns.length ? metaIndex(columns, app.metaWords) : null;
  sensitiveFrom.meta = app.meta ? app.meta.sensitiveEntries() : [];
  bridgeSensitive();
  app.emit("meta");
};
const applyRegistry = (kind, rec) => {
  const r = app.privacy.registry;
  if (kind === "sensitive") { const got = rec ? readSensitive(rec.text) : { entries: [], skipped: 0 }; sensitiveFrom.file = got.entries.map((e) => ({ ...e, from: "file" })); reindexSensitive(); r.files.sensitive = rec ? { name: rec.name, at: rec.at, entries: got.entries.length, skipped: rec.skipped ?? got.skipped } : null; rebuildMeta(); }
  else if (kind === "ui-sensitive") { sensitiveFrom.ui = rec ? JSON.parse(rec.text) : []; reindexSensitive(); }
  else if (kind === "schema") {
    const got = rec ? readSchema(rec.text) : { tables: [] };
    if (rec && !got.tables.length) throw new Error(app.t("schema.err.empty"));
    app.schema = got.tables.length ? schemaIndex(got.tables) : null;
    r.files.schema = rec ? { name: rec.name, at: rec.at, entries: got.tables.length } : null;
    layOutSchema();
    rebuildMeta();
  }
};
/* the schema laid over the folder: its sheets tied to the tables they are extracts of, its queries' columns resolved */
function layOutSchema() {
  if (!app.corpus) return;
  const r = applySchema(app.corpus.docs, app.schema);
  indexTrace.on && indexTrace.info("schema:", r.extracts, "extracts of database tables,", r.resolved, "query columns resolved");
  app.emit("schema");
}
/*
 * The schema and the sensitive file as rows, to be edited in IT 메타 › 관리, and written back as CSV: a row a column of
 * a table (SYSCAT's), or an entry of the sensitive file.
 */
const REGISTRY_COLUMNS = {
  schema: [["server", "SERVER"], ["schema", "SCHEMA"], ["table", "TABLE"], ["column", "COLNAME"], ["type", "TYPENAME"], ["length", "LENGTH"], ["scale", "SCALE"], ["remarks", "REMARKS"], ["key", "KEYSEQ"]],
  sensitive: [["server", "server"], ["catalog", "catalog"], ["schema", "schema"], ["table", "table"], ["column", "column"], ["encType", "enc_type"], ["rule", "rule"]],
};
app.actions.registryColumns = (kind) => REGISTRY_COLUMNS[kind] || [];
app.actions.registryRows = (kind) => {
  const cell = (v) => (v === null || v === undefined ? "" : String(v));
  if (kind === "schema") return app.schema ? app.schema.tables.flatMap((t) => t.columns.map((c) => ({ server: cell(t.server), schema: cell(t.schema), table: cell(t.table), column: cell(c.name), type: cell(c.type), length: cell(c.length), scale: cell(c.scale), remarks: cell(c.remarks), key: cell(c.key) }))) : [];
  if (kind === "sensitive") return sensitiveFrom.file.map((e) => ({ server: cell(e.server), catalog: cell(e.catalog), schema: cell(e.schema), table: cell(e.table), column: cell(e.column), encType: cell(e.encType), rule: cell(e.rule) }));
  return [];
};
const registryCsv = (kind, rows) => {
  const cols = REGISTRY_COLUMNS[kind], q = (v) => (/[",\n]/.test(v) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v));
  return cols.map(([, h]) => h).join(",") + "\n" + rows.map((r) => cols.map(([k]) => q(r[k] ?? "")).join(",")).join("\n") + "\n";
};
app.actions.registryCsv = registryCsv;
/* the same rows as JSON, in a shape the page reads again: the schema as tables with their columns, the sensitive file as
   its entries; empty cells left out */
app.actions.registryJson = (kind, rows) => {
  const some = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== "" && v !== undefined));
  const n = (v) => (v === "" || v === undefined ? undefined : Number(v));
  if (kind === "sensitive") return JSON.stringify(rows.map((r) => some({ server: r.server, catalog: r.catalog, schema: r.schema, table: r.table, column: r.column, enc_type: r.encType, rule: r.rule })), null, 2) + "\n";
  const tables = new Map();
  for (const r of rows) {
    const k = [r.server, r.schema, r.table].join("\u0000");
    if (!tables.has(k)) tables.set(k, { ...some({ server: r.server, schema: r.schema, table: r.table }), columns: [] });
    tables.get(k).columns.push(some({ name: r.column, type: r.type, length: n(r.length), scale: n(r.scale), remarks: r.remarks, keyseq: n(r.key) }));
  }
  return JSON.stringify([...tables.values()], null, 2) + "\n";
};
/** Rows edited in the page, written back as the file kept in this browser (its name kept, as CSV). */
app.actions.saveRegistryRows = async (kind, rows) => {
  const was = app.privacy.registry.files[kind], name = was ? was.name.replace(/\.(json|tsv|txt)$/i, ".csv") : kind + ".csv";
  if (!rows.length) { await app.actions.clearRegistry(kind); return ""; }
  return app.actions.loadRegistry(kind, name, registryCsv(kind, rows));
};
app.actions.loadRegistry = async (kind, name, text) => {
  try { applyRegistry(kind, { name, text, at: Date.now() }); } catch (e) { return app.t("registry.err", { name, why: String((e && e.message) || e) }); }
  await registry.put(kind, name, text);
  refreshPrivacy();
  return "";
};
/**
 * A column marked as personal data in the page (or unmarked): kept in this browser beside the registry files, as an
 * entry of the sensitive file's kind, matched as they are.
 */
app.actions.markSensitive = async (entry, on = true) => {
  const same = (e) => e.column === entry.column && (e.table || "") === (entry.table || "") && (e.schema || "") === (entry.schema || "");
  sensitiveFrom.ui = sensitiveFrom.ui.filter((e) => !same(e));
  if (on) sensitiveFrom.ui.push({ server: "", catalog: "", schema: entry.schema || "", table: entry.table || "", column: entry.column, encType: entry.encType || "", rule: entry.rule || "", from: "ui" });
  reindexSensitive();
  await registry.put("ui-sensitive", "page", JSON.stringify(sensitiveFrom.ui));
  refreshPrivacy();
};
app.actions.clearRegistry = async (kind) => { applyRegistry(kind, null); await registry.remove(kind); refreshPrivacy(); };
app.actions.setPrivacy = (o) => {
  const r = app.privacy.registry;
  if (o.strict !== undefined) { r.strict = !!o.strict; remember("privacy-strict", r.strict ? "1" : "0"); }
  refreshPrivacy();
};
app.privacy.registry.strict = remembered("privacy-strict", "0") === "1";
(async () => {
  for (const kind of ["sensitive", "schema", "ui-sensitive"]) { try { applyRegistry(kind, await registry.get(kind)); } catch (_e) { /* a kept file no longer read */ } }
  refreshPrivacy();
})();
/* the images' text corrected again toward a dictionary's own names (or as the setting says), and whether that changed
   their words; the same names and setting are not corrected for again */
let ocrKey = "";
const ocrKeyOf = (terms) => settings.ocrfix + "\u0003" + terms.map((t) => ownNames(t).join("\u0002")).join("\u0001");
const correctAgain = (c, terms) => {
  if (!c.docs.some((d) => d.family === "image" && d.ocr)) return false;
  const key = ocrKeyOf(terms);
  if (key === ocrKey) return false;
  ocrKey = key;
  const before = c.docs.map((d, i) => (d.family === "image" ? c.terms[i].join(" ") : ""));
  correctOcr(c, terms, settings.ocrfix);
  return c.docs.some((d, i) => d.family === "image" && c.terms[i].join(" ") !== before[i]);
};
/**
 * A dictionary's terms made the folder's: the images' text corrected toward them and, when that changed their words,
 * the folder indexed again (its space of meaning made with it); else only the space made again, when their names
 * changed. Done when the folder is ready for them; `o.emit` false leaves telling the views ("corpus") to the caller.
 */
app.actions.useTerms = async (terms, o = {}) => {
  const c = app.corpus;
  if (!c) return false;
  const changed = c.setDictionary(terms, { space: false });
  if (correctAgain(c, terms)) {
    await c.build({ k: settings.k, min: settings.min, pause });
    if (o.emit !== false && app.corpus === c) app.emit("corpus", c);
    return true;
  }
  if (changed) c.buildSemantic();
  return false;
};
app.on("glossary", (g) => { app.actions.useTerms(g ? g.terms : []); bridgeSensitive(); refreshPrivacy(); });
app.on("corpus", () => { layOutSchema(); refreshPrivacy(); });
/* the screen's masking, off until turned on, for this session only; text sent to an AI is masked either way */
app.actions.setMasking = (on) => { app.privacy.on = !!on; app.emit("privacy"); };

let pool = null;
const getPool = () => {
  if (!pool) pool = startPool(document.getElementById("fdworker").textContent);
  return pool;
};
/** The files of the folder read last, by path: the reader reads a part of one again when asked. */
let filesByPath = new Map();
let generation = 0;
const pause = () => new Promise((resolve) => setTimeout(resolve, 0));

/* the folders open, each with its files as listed (paths under it), and what the workers read, by folder, path, size
   and time: a file read once is not read again when folders are added, merged or read again */
let opened = [];
const readCache = new Map();
/* the folder kept in this browser (infrastructure/store/folder.js): how the folders were opened, and the picker's
   directory handles by folder name, so a refresh can ask to read them again */
const keptStore = folderStore();
let openedHow = "input", handles = {};
const cacheKey = (rootName, rec) => rootName + "\u0000" + rec.path + "\u0000" + rec.size + "\u0000" + rec.modified;

/**
 * Opens a folder, given by `list`, a function that lists it, beside those open (application/folders): the same folder
 * again is read again for what changed; a folder inside one open is already there; a folder holding one open takes it
 * in. `list` is called at once, so a drop's items are taken while the drop event lasts.
 * @param {() => Promise<import("../infrastructure/files/files.js").Folder | null>} list
 */
async function load(list, how = "input") {
  const gen = ++generation;
  openedHow = how;
  const listing = list();
  app.emit("busy", { phase: "listing", text: app.t("load.listing"), done: 0, total: 1, first: !app.corpus });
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
  filesTrace.on && filesTrace.info("listed", folder.records.length, "skipped", folder.skipped, "cut", folder.cut, "refused", folder.refused);
  /* files the browser would not give (a Windows path too long, a OneDrive file not on the computer): left out, named */
  const refused = folder.refused || [];
  if (!folder.records.length) {
    app.emit("busy", null);
    app.actions.error(refused.length ? app.t("load.refused", { folder: folder.root || "", why: refused[0].why }) : app.t("load.none", { folder: folder.root || "" }));
    return;
  }
  const next = { name: folder.root || "", records: folder.records };
  const place = placeFolder(opened, next);
  let roots = opened.slice();
  if (place.kind === "inside") {
    app.emit("busy", null);
    app.actions.notice(app.t("load.inside", { folder: next.name, root: rootLabels(opened)[place.root], at: place.at }));
    return;
  }
  if (place.kind === "same") roots[place.root] = next;
  else if (place.kind === "contains") {
    /* the folders taken in keep what was read: their files' reads move under the new folder */
    for (const w of place.within) {
      const r = roots[w.root];
      for (const rec of r.records) { const v = readCache.get(cacheKey(r.name, rec)); if (v) readCache.set(cacheKey(next.name, { ...rec, path: w.at + "/" + rec.path }), v); }
    }
    roots = roots.filter((_r, i) => !place.within.some((w) => w.root === i));
    roots.push(next);
  } else roots.push(next);
  await readRoots(roots, gen, folder.cut);
  if (place.kind === "contains") app.actions.notice(app.t("load.contains", { folder: next.name, n: place.within.length }));
  if (refused.length) app.actions.notice(app.t("load.refusedSome", { n: refused.length, path: refused[0].path, why: refused[0].why }));
}

/* metchurial-js, inlined as text and started only when a SQL file is read */
const sqlText = (document.getElementById("fdsql") || {}).textContent || "";
const sql = sqlText.length > 1000 ? sqlAnalyzer(sqlText) : null;
const SQL_MAX = 2 * 1024 * 1024;
/**
 * A SQL file's exact reading, by metchurial-js: what it reads and writes, its columns (searched as its words, and
 * counted as columns by the dictionary's usage), its joins, aggregates and lineage. A script too large, or one the
 * reader gives up on, stays a document of text.
 */
async function readSql(got) {
  const d = got.doc;
  if (!sql || d.sqlSource.length > SQL_MAX) { delete d.sqlSource; return; }
  try {
    const s = await sql.analyze(d.sqlSource, d.sqlScript && d.sqlScript.dialect);
    d.sql = s;
    /* each table it uses, as a table of the columns it names: the dictionary counts these as columns */
    const byTable = new Map();
    for (const t of [...s.reads.map((r) => r.full), ...s.writes]) byTable.set(t, new Set());
    for (const c of s.columns) { if (!byTable.has(c.table)) byTable.set(c.table, new Set()); byTable.get(c.table).add(c.column); }
    d.tables = [...byTable].filter(([, cols]) => cols.size).map(([t, cols]) => ({ title: t, sheet: "", range: "", columns: [...cols].map((name) => ({ name, type: "" })), rows: [], sql: true }));
    got.terms = [...got.terms, ...termsOf([...byTable.keys(), ...s.columns.map((c) => c.column), ...s.aggregates.map((a) => a.as)].join(" ").replace(/[._]/g, " "))];
  } catch (e) {
    d.problems.push({ why: Unreadable.DAMAGED, detail: "sql: " + String((e && e.message) || e) });
  }
  delete d.sqlSource;
}

/**
 * Reads the open folders into a new corpus: what was read before comes from the cache, the rest from the workers.
 * @param {{ name: string, records: import("../infrastructure/files/files.js").FileRecord[] }[]} roots
 */
async function readRoots(roots, gen, cut = false, o = {}) {
  roots = withExamples(roots);
  reading = { roots, o };
  /* one's own folders' files by the paths they have without the dictionary's (it is last), its own under its name */
  const own = roots.filter((r) => !r.examples), dict = roots.length > own.length ? roots[roots.length - 1] : null;
  const all = [...allRecords(own), ...(dict ? dict.records.map((rec) => ({ rec, root: roots.length - 1, path: dict.name + "/" + rec.path })) : [])], total = all.length;
  const corpus = new Corpus(), p = getPool(), t0 = performance.now();
  const todo = all.filter((x) => !readCache.has(cacheKey(roots[x.root].name, x.rec)));
  for (const x of all) {
    const got = readCache.get(cacheKey(roots[x.root].name, x.rec));
    if (got && roots[x.root].examples) got.doc.dictionary = true;
    if (got) corpus.add(got.doc.path === x.path ? got.doc : { ...got.doc, path: x.path }, got.terms);
  }
  let next = 0, done = 0;
  /* the kinds of file read so far, for the progress card */
  const kinds = {};
  const say = () => app.emit("busy", { phase: "reading", text: app.t("load.reading", { done: done.toLocaleString(app.lang), total: todo.length.toLocaleString(app.lang) }), done, total: Math.max(1, todo.length), kinds: { ...kinds }, first: !app.corpus });
  say();
  const lane = async () => {
    while (next < todo.length && gen === generation) {
      const x = todo[next++], rec = { ...x.rec, path: x.path };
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
      if (got && got.doc.sqlSource !== undefined) await readSql(got);
      if (got && roots[x.root].examples) got.doc.dictionary = true;
      if (got) { readCache.set(cacheKey(roots[x.root].name, x.rec), got); corpus.add(got.doc, got.terms); kinds[got.doc.family] = (kinds[got.doc.family] || 0) + 1; }
      done++;
      if (done % 8 === 0 || done === todo.length) say();
    }
  };
  await Promise.all(Array.from({ length: p.size * 2 }, lane));
  if (gen !== generation) return;
  indexTrace.on && indexTrace.info("read", corpus.docs.length, "documents (", todo.length, "new) in", Math.round(performance.now() - t0), "ms");
  const fixed = correctOcr(corpus, app.state.glossary ? app.state.glossary.terms : [], settings.ocrfix);
  ocrKey = ocrKeyOf(app.state.glossary ? app.state.glossary.terms : []);
  if (fixed.docs) indexTrace.on && indexTrace.info("OCR corrected:", fixed.fixes, "words in", fixed.docs, "images");
  corpus.setDictionary(app.state.glossary ? app.state.glossary.terms : []);
  await corpus.build({
    k: settings.k,
    min: settings.min,
    pause,
    progress: (d, n) => app.emit("busy", { phase: "relating", text: app.t("load.relating", { done: d.toLocaleString(app.lang), total: n.toLocaleString(app.lang) }), done: d, total: n, kinds: { ...kinds }, first: !app.corpus }),
  });
  if (gen !== generation) return;
  indexTrace.on && indexTrace.info("indexed", corpus.index.df.size, "terms,", corpus.edges.length, "edges, in", Math.round(performance.now() - t0), "ms");
  opened = roots;
  reading = null;
  filesByPath = new Map(all.map((x) => [x.path, x.rec.file]));
  for (const x of all) keyByPath.set(x.path, cacheKey(roots[x.root].name, x.rec));
  app.corpus = corpus;
  const labels = rootLabels(roots);
  Object.assign(app.state, { folderName: roots.length === 1 ? labels[0] : "", roots: labels.map((name, i) => ({ name, files: roots[i].records.length, examples: !!roots[i].examples })), ownFolders: roots.filter((r) => !r.examples).length, selected: -1, folder: "", query: "", matches: null });
  /* how many files were read now, and how many came from what was read (or kept) before */
  app.state.lastRead = { read: todo.length, kept: all.length - todo.length };
  if (!o.restored) { app.state.kept = null; keepNow(roots.filter((r) => !r.examples)); }
  app.emit("busy", null);
  app.emit("corpus", corpus);
  if (cut) app.actions.error(app.t("load.tooMany", { total: FILES_MAX.toLocaleString(app.lang) + "+", n: total.toLocaleString(app.lang) }));
}
/**
 * Keeps the folders read in this browser, in the background: each file's read (new ones written, gone ones deleted)
 * and the folders' state. `FUZZYDOCS.kept.saved()` is the last keeping, for the tests.
 */
let keeping = Promise.resolve();
const keepTrace = traceFor("keep");
function keepNow(roots) {
  const reads = new Map();
  for (const r of roots) for (const rec of r.records) { const k = cacheKey(r.name, rec); const v = readCache.get(k); if (v) reads.set(k, v); }
  const state = {
    roots: roots.map((r) => ({ name: r.name, records: r.records.map(({ path, name, size, modified }) => ({ path, name, size, modified })) })),
    readAt: Date.now(), how: openedHow,
    handles: Object.fromEntries(roots.filter((r) => handles[r.name]).map((r) => [r.name, handles[r.name]])),
  };
  const t0 = performance.now();
  keeping = keeping.then(() => keptStore.keep(state, reads, pause)).then(() => {
    keepTrace.on && keepTrace.info("kept", reads.size, "files in", Math.round(performance.now() - t0), "ms");
  }).catch((e) => keepTrace.error("not kept:", String((e && e.message) || e)));
  return keeping;
}
/** The folder kept in this browser, shown again after a refresh before anything is read; then the view as it was. */
async function restore() {
  const k = await keptStore.load();
  if (!k || app.corpus || generation) return;
  const t0 = performance.now();
  for (const [key, v] of k.reads) readCache.set(key, v);
  handles = k.state.handles || {};
  openedHow = k.state.how || "input";
  /* a file whose read was not kept is left out: there is no file to read it from */
  const roots = k.state.roots.map((r) => ({ name: r.name, records: r.records.filter((rec) => readCache.has(cacheKey(r.name, rec))) })).filter((r) => r.records.length);
  if (!roots.length) return;
  await readRoots(roots, ++generation, false, { restored: true });
  app.state.kept = { readAt: k.state.readAt, how: openedHow, handles: Object.keys(handles).length };
  keepTrace.on && keepTrace.info("restored", k.reads.size, "files in", Math.round(performance.now() - t0), "ms");
  app.emit("kept");
  /* the view and the document picked, as they were */
  try {
    const was = JSON.parse(remembered("place", "{}"));
    if (was.view) app.setView(was.view);
    const d = was.path ? app.corpus.docs.findIndex((x) => x.path === was.path) : -1;
    if (d >= 0) app.select(d);
  } catch (_e) { /* nothing kept */ }
}
const keepPlace = () => {
  const d = app.state.selected;
  remember("place", JSON.stringify({ view: app.state.view, path: d >= 0 && app.corpus ? app.corpus.docs[d].path : "" }));
};
app.on("view", keepPlace);
app.on("select", keepPlace);
/** Reads the kept folder again: a picked folder by its handle (the browser asks first), else by opening it again. */
app.actions.readAgain = async () => {
  const names = Object.keys(handles).filter((n) => opened.some((r) => r.name === n));
  if (openedHow !== "picker" || !names.length) { app.actions.openFolder(); return; }
  for (const n of names) {
    const h = handles[n];
    try {
      const ok = (await h.queryPermission({ mode: "read" })) === "granted" || (await h.requestPermission({ mode: "read" })) === "granted";
      if (!ok) { app.actions.error(app.t("kept.denied", { folder: n })); return; }
    } catch (_e) { app.actions.openFolder(); return; }
    await load(async () => folderFromHandle(h), "picker");
  }
};
app.actions.forgetFolder = async () => {
  await keptStore.forget();
  app.state.kept = null;
  app.emit("kept");
};
app.actions.keptUsage = () => keptStore.usage();

/** Closes one of the open folders; the others are kept, as read. */
app.actions.removeFolder = async (i) => {
  const roots = opened.filter((_r, k) => k !== i && !_r.examples);
  if (!roots.length && !examples) {
    ++generation;
    keptStore.forget();
    app.state.kept = null;
    opened = [];
    app.corpus = null;
    filesByPath = new Map();
    Object.assign(app.state, { folderName: "", roots: [], ownFolders: 0, selected: -1, folder: "", query: "", matches: null });
    app.emit("corpus", null);
    return;
  }
  await readRoots(roots, ++generation);
};

const picker = document.getElementById("picker");
picker.addEventListener("change", () => {
  const files = Array.from(picker.files || []);
  picker.value = "";
  if (files.length) load(async () => folderFromInput(files), "input");
});
/*
 * A folder window an organisation's settings turn off: the folder picker refused (the File System Access API blocked)
 * is tried once more as the file input, which some settings still allow, and from then on the input is used; a window
 * "closed" sooner than a person could close it was never shown, and the page says to drag the folder in instead.
 */
const NO_WINDOW_MS = 400;
let pickerRefused = false;
const openInput = () => {
  const asked = performance.now();
  picker.addEventListener("cancel", () => { if (performance.now() - asked < NO_WINDOW_MS) app.actions.notice(app.t("open.blocked")); }, { once: true });
  picker.click();
};
app.actions.openFolder = () => {
  if (!canPickFolder() || pickerRefused) { openInput(); return; }
  const asked = performance.now();
  load(async () => {
    let handle;
    try { handle = await pickFolder(); } catch (_e) {
      pickerRefused = true;
      app.actions.notice(app.t("open.blocked"));
      picker.click();
      return null;
    }
    if (!handle && performance.now() - asked < NO_WINDOW_MS) app.actions.notice(app.t("open.blocked"));
    if (handle) handles[handle.name] = handle;
    return handle ? folderFromHandle(handle) : null;
  }, "picker");
};
app.actions.openDrop = (dt) => load(() => folderFromDrop(dt), "drop");
/*
 * A document written on the page (interface/write): a file of the folder "written", beside the folders open, read
 * as theirs are. The folder's files are those it had (kept from an earlier visit, too) with this one put in by its
 * name; a name written again is that file changed. Its name is the folder's.
 */
const WRITTEN_ROOT = "written";
/*
 * The dictionary in use (interface/terms/dictdocs.js): its terms read as a folder of its own named after it, one
 * document a group (a band › part of speech, a subject area › subject), so the graph and the search have them. It goes
 * with every read of the folders open, is never kept as one of them, and changes with the dictionary. Its documents
 * are marked, so a term's use in the folder (its mentions, the documents it lights) is the folder's alone.
 */
let examples = null;
/* the folders being read now, so the dictionary's words joining meanwhile read with them, not in their place */
let reading = null;
function withExamples(roots) {
  const own = roots.filter((r) => !r.examples);
  return examples ? [...own, examples] : own;
}
const syncExamples = async (g) => {
  const key = g && g.dict ? `${g.id}|${g.changed}|${g.terms.length}` : "";
  if (key === (examples ? examples.key : "")) return;
  if (key) {
    const records = dictionaryDocs(g.dict).map(({ path, text }) => {
      const name = path.split("/").pop();
      const file = new File([text], name, { type: "text/markdown", lastModified: g.changed || 1 });
      return { path, name, size: file.size, modified: file.lastModified, file };
    });
    examples = { name: g.name, records, examples: true, key };
  } else examples = null;
  const was = reading || { roots: opened, o: {} };
  const roots = withExamples(was.roots);
  if (roots.length) { await readRoots(roots, ++generation, false, was.o); return; }
  /* no folder open and no dictionary: nothing to read */
  ++generation;
  opened = [];
  app.corpus = null;
  filesByPath = new Map();
  Object.assign(app.state, { folderName: "", roots: [], ownFolders: 0, selected: -1, folder: "", query: "", matches: null });
  app.emit("corpus", null);
};
app.on("glossary", (g) => { syncExamples(g); });
app.actions.writeDoc = async (name, text) => {
  const file = new File([text], name, { type: name.endsWith(".txt") ? "text/plain" : "text/markdown", lastModified: Date.now() });
  const had = (opened.find((r) => r.name === WRITTEN_ROOT) || { records: [] }).records.filter((r) => r.path !== name);
  const records = [...had, { path: name, name, size: file.size, modified: file.lastModified, file }];
  await load(async () => ({ root: WRITTEN_ROOT, records, skipped: 0, cut: false }), "input");
  return WRITTEN_ROOT;
};
/**
 * A text saved as a file: where the person says, where the browser lets the page ask (File System Access); else, or
 * when that is refused, as a download. "saved", "downloaded" or "cancelled".
 */
app.actions.saveText = async (name, text) => {
  if (typeof window.showSaveFilePicker === "function") {
    try {
      const h = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: "Text", accept: { "text/markdown": [".md"], "text/plain": [".txt"] } }] });
      const w = await h.createWritable();
      await w.write(text);
      await w.close();
      return "saved";
    } catch (e) {
      if (e && e.name === "AbortError") return "cancelled";
      /* refused (an organisation's settings): a download instead */
    }
  }
  const url = URL.createObjectURL(new Blob([text], { type: name.endsWith(".txt") ? "text/plain" : "text/markdown" })), a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return "downloaded";
};
app.actions.fileOf = (path) => filesByPath.get(path) || null;
/* a part of an Office file, laid out for the reader's XML tab; the last file's archive is kept for its next part */
let lastZip = { path: "", zip: null };
/* a file of the folder by its path: as read, or, for a folder kept from an earlier visit and opened with the picker,
   through its handle (the browser asks once); null when there is no way to it but reading the folder again */
const fileByPath = async (path) => {
  const had = filesByPath.get(path);
  if (had) return had;
  const [root, ...rest] = path.split("/"), h = handles[root];
  if (!h || !rest.length) return null;
  try {
    if ((await h.queryPermission({ mode: "read" })) !== "granted" && (await h.requestPermission({ mode: "read" })) !== "granted") return null;
    let dir = h;
    for (const seg of rest.slice(0, -1)) dir = await dir.getDirectoryHandle(seg);
    const file = await (await dir.getFileHandle(rest[rest.length - 1])).getFile();
    filesByPath.set(path, file);
    return file;
  } catch (_e) { return null; }
};
app.actions.readPart = async (path, part) => {
  if (lastZip.path !== path) {
    const file = await fileByPath(path);
    if (!file) { const e = new Error(app.t("reader.partGone")); e.gone = true; throw e; }
    lastZip = { path, zip: zipOpen(new Uint8Array(await file.arrayBuffer())) };
  }
  return xmlOutline(await zipText(lastZip.zip, part), { max: 3000 });
};
/*
 * AI (docs/09-ask-and-ai.md): off unless turned on in Settings › AI. Handed off, nothing is sent; this PC's server or an
 * API opens the one gate (infrastructure/ai/http.js) to its address only. The settings are kept in this browser; an
 * API key only when asked to, else for the session.
 */
const gate = aiGate();
let aiKey = "";
app.actions.setAi = (conf, key) => {
  const c = { kind: "off", api: "openai", base: "", model: "", embedModel: "", keepKey: false, ...conf };
  if (key) aiKey = key;
  if (c.kind === "api" && !aiKey) aiKey = c.keepKey ? remembered("ai-key", "") : aiKey;
  const off = () => { gate.close(); app.ai = { kind: "off", label: "", conf: c, provider: null, answers: false, hasKey: !!aiKey }; };
  let why = "";
  if (c.kind === "handoff") { gate.close(); app.ai = { kind: "handoff", label: app.t("ai.where.handoff"), conf: c, provider: null, answers: true, hasKey: !!aiKey }; }
  else if (c.kind === "pc" || c.kind === "api") {
    const base = (c.base || (c.kind === "pc" ? "http://localhost:11434" : c.api === "anthropic" ? "https://api.anthropic.com" : "https://api.openai.com")).replace(/\/+$/, "");
    let host = "";
    try { host = new URL(base).hostname; } catch (_e) { host = ""; }
    if (!host) why = app.t("ai.err.base", { base });
    else if (c.kind === "pc" && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(host)) why = app.t("ai.err.pc", { base });
    else if (c.kind === "api" && !aiKey && c.api === "anthropic") why = app.t("ai.err.key");
    else if (!c.model && !c.embedModel) why = app.t("ai.err.model");
    if (why) off();
    else {
      gate.open(base);
      const provider = c.kind === "api" && c.api === "anthropic" ? anthropicProvider({ gate, base, key: aiKey, model: c.model || undefined })
        : openaiProvider({ gate, base, key: aiKey || undefined, model: c.model || undefined, embedModel: c.embedModel || undefined, where: c.kind === "pc" ? "pc" : "network", prefixes: /e5/i.test(c.embedModel || "") });
      app.ai = { kind: c.kind, label: app.t(c.kind === "pc" ? "ai.where.pc" : "ai.where.api", { base }), conf: c, provider, answers: !!provider.answer, hasKey: !!aiKey };
    }
  } else off();
  remember("ai", JSON.stringify(c));
  remember("ai-key", c.keepKey ? aiKey : "");
  app.emit("ai");
  return why;
};
try { app.actions.setAi(JSON.parse(remembered("ai", "{}"))); } catch (_e) { app.actions.setAi({}); }

/*
 * An embedding model from a folder on the PC (docs/09-ask-and-ai.md, #60): run in a worker of its own; the folder's
 * passages embedded in the background, a batch at a time, their vectors kept with the folder so a reload does not
 * embed them again; Ask's search fuses words, LSA and the model. A model is picked again each session: its weights are
 * not kept in the browser.
 */
let runner = null, embedding = 0;
const keyByPath = new Map();
app.model = { state: "none", name: "", dims: 0, done: 0, total: 0, on: true };
const modelChanged = () => app.emit("model");
app.actions.loadModel = async (list) => {
  const files = Array.from(list || []), find = (re) => files.find((f) => re.test(f.name));
  const weights = find(/\.safetensors$/i), tokenizer = find(/^tokenizer\.json$/i), config = find(/^config\.json$/i);
  if (!weights || !tokenizer) { Object.assign(app.model, { state: "error", error: app.t("model.err.files") }); modelChanged(); return; }
  const folder = (files[0].webkitRelativePath || "").split("/")[0] || weights.name;
  Object.assign(app.model, { state: "loading", name: folder, error: "", done: 0, total: 0 });
  modelChanged();
  try {
    if (runner) runner.stop();
    runner = modelRunner(document.getElementById("fdworker").textContent);
    const cfg = config ? await config.text() : undefined;
    const info = await runner.load({ weights: await weights.arrayBuffer(), tokenizer: await tokenizer.text(), config: cfg });
    let name = folder;
    /* the config's name when it is one (intfloat/multilingual-e5-small), else the folder's */
    try { const n = cfg && JSON.parse(cfg)._name_or_path; if (/^[\w.-]+\/[\w.-]+$/.test(n || "")) name = n; } catch (_e) { /* the folder's name */ }
    Object.assign(app.model, { state: "ready", name, dims: info.dims, fast: info.fast, compact: info.compact });
    modelChanged();
    embedFolder();
  } catch (e) {
    Object.assign(app.model, { state: "error", error: String((e && e.message) || e) });
    modelChanged();
  }
};
app.actions.setModelOn = (on) => { app.model.on = !!on; modelChanged(); };
app.actions.embedQuery = async (q) => (await runner.embed([q], "query"))[0];
app.actions.saveCompactModel = async () => {
  const bytes = await runner.compact(), url = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" })), a = document.createElement("a");
  a.href = url;
  a.download = "model.int8.safetensors";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};
/** Every passage of the folder embedded, those kept taken as they are; a newer folder or model stops it. */
async function embedFolder() {
  const c = app.corpus, m = app.model;
  if (!c || m.state !== "ready") return;
  const run = ++embedding, docs = c.docs.map((_d, i) => i).filter((i) => !c.docs[i].unreadable);
  Object.assign(m, { done: 0, total: docs.length });
  modelChanged();
  for (const i of docs) {
    if (run !== embedding || app.corpus !== c) return;
    const key = m.name + "|" + m.dims + "|" + (keyByPath.get(c.docs[i].path) || c.docs[i].path);
    let list = await keptStore.vectors(key);
    if (!list) {
      const ps = c.passages(i).slice(0, 64), batch = 8;
      list = [];
      for (let k = 0; k < ps.length; k += batch) {
        const part = ps.slice(k, k + batch), vs = await runner.embed(part.map((p) => p.text), "passage");
        for (const [j, p] of part.entries()) list.push({ at: p.at, v: vs[j] });
      }
      if (list.length) keptStore.keepVectors(key, list);
    }
    if (list.length) c.setVectors(i, list);
    m.done++;
    if (m.done % 4 === 0 || m.done === m.total) modelChanged();
  }
}
app.on("corpus", () => embedFolder());

/* every passage of the folder as JSON Lines, saved as a file */
app.actions.exportPassages = () => {
  if (!app.corpus) return;
  const text = passagesJsonl(app.corpus, app.state.glossary ? app.state.glossary.terms : [], (s) => app.mask(s));
  const url = URL.createObjectURL(new Blob([text], { type: "application/jsonl" })), a = document.createElement("a");
  a.href = url;
  a.download = (app.state.folderName || "folder") + ".passages.jsonl";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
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
  else if (name === "ocrfix") await app.actions.useTerms(app.state.glossary ? app.state.glossary.terms : []);
  else if ((name === "min" || name === "k") && app.corpus) {
    await app.corpus.relate({ k: settings.k, min: settings.min, pause });
    app.emit("edges");
  }
};
/* what the browser tests drive the page through */
globalThis.FUZZYDOCS = {
  app, graph, terms, ask,
  /** the folder kept in this browser: the last keeping, for the tests */
  kept: { saved: () => keeping },
  /** The space of meaning, from the console: `FUZZYDOCS.meaning.explain("매출")`, `.near("매출")`, `.topics()`. */
  meaning: {
    explain: (q, n) => (app.corpus ? app.corpus.explain(q, n) : null),
    near: (w, n) => (app.corpus ? app.corpus.nearWords(w, n) : []),
    topics: (n = 8) => (app.corpus && app.corpus.lsa ? lsaTopics(app.corpus.lsa, n, 6).map((d) => ({ sigma: Number(d.sigma.toFixed(3)), plus: d.plus.map((t) => app.corpus.conceptNames.get(t) || t), minus: d.minus.map((t) => app.corpus.conceptNames.get(t) || t) })) : []),
  },
};
pageTrace.on && pageTrace.info("started", app.lang);
restore();
