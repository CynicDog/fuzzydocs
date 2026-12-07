#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// The evaluation of inferred mentions (application/glossary/inferred.js): the forms of a term its dictionary does not
// list, found in the folder with a context. On the insurer corpus (fixtures/insurer, English and Korean) with the
// built-in dictionary and the Kestrelmoor IT meta's standard words. docs/07-term-suggestions.md says what is measured and
// why; this writes the numbers.
//
//   node tools/eval/inferred.mjs                   the report, to docs/07-term-suggestions-inferred-report.md
//   node tools/eval/inferred.mjs --out file.md     the report alone, elsewhere
//   node tools/eval/inferred.mjs --dump file.tsv   also every candidate with a context, for labelling by hand
//   node tools/eval/inferred.mjs --books folder    also the candidates shown on another folder (a noise check)
//
// Two runs, each a folder and a dictionary:
// - **held out:** each term's synonyms written like an abbreviation (one token, shorter than the name, or with "_")
//   or like a typo (two edits or fewer from another of its names) are taken out of the dictionary, all at once, and the
//   space of meaning made without them; a held-out synonym the folder writes is to come back as the term's candidate;
// - **typos:** a seeded sample of terms whose name the folder writes; in one or two of its documents one place of the
//   name is given a one-edit typo of its longest word (a random letter put in, left out, changed, or two swapped, at a
//   random place; never a word the folder already has), the documents cut into words again and the corpus made again;
//   the typo is to come back as the term's candidate.
// Every candidate with a context is labelled: true when it is a held-out synonym or an injected typo of its term; false
// when it is another term's held-out synonym; else by tools/eval/inferred-labels.json, written by hand from the
// candidates' places (each entry says why). The confidence's weights are fitted on the labelled candidates of two parts
// of the dictionary and tested on the third, all three ways round; the threshold is the lowest whose held-out shown
// precision reaches 0.9.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { columnIndex, inferredMentions } from "../../src/page/application/glossary/index.js";
import { dictionaryTerms, editDistance, normalName, termNames } from "../../src/page/domain/glossary/index.js";
import { FORM_KINDS, INFERRED_SHOW, INFERRED_WEIGHTS, inferredConfidence } from "../../src/page/domain/inferred/index.js";
import { deriveMeta, learnWords } from "../../src/page/domain/meta/index.js";
import { readSensitive } from "../../src/page/domain/privacy/index.js";
import { readSchema } from "../../src/page/domain/schema/index.js";
import { jamoDistance, jamoOf } from "../../src/page/domain/search/index.js";
import { termsOf } from "../../src/page/domain/text/index.js";
import { readOne } from "../../src/page/infrastructure/workers/read-one.js";
import { ENTERPRISE_PARTS, enterpriseDictionary } from "../../src/page/interface/terms/enterprise.js";
import { KESTRELMOOR_SCHEMA, KESTRELMOOR_SENSITIVE } from "../../src/page/interface/terms/kestrelmoor.js";
import { corpusOf, ROOT, readInsurer } from "./corpus.mjs";

const args = process.argv.slice(2);
const opt = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
const OUT = opt("--out") || join(ROOT, "docs/07-term-suggestions-inferred-report.md");
const DUMP = opt("--dump");
const BOOKS = opt("--books");
const LABELS = join(ROOT, "tools/eval/inferred-labels.json");
const log = (s) => process.stderr.write(s + "\n");

/** The precision the shown candidates are held to; how many typos are put in. */
const TARGET = 0.9, TYPO_TERMS = 160;
const FEATURES = [...FORM_KINDS, "short", "meaning", "near", "subject", "column", "places"];
const GRID = Array.from({ length: 19 }, (_v, i) => Math.round((0.05 + i * 0.05) * 100) / 100);

const fmt = (x, d = 2) => (x === null || x === undefined || Number.isNaN(x) ? "–" : Number(x).toFixed(d));
const pct = (x) => (x === null || x === undefined || Number.isNaN(x) ? "–" : (100 * x).toFixed(1) + "%");
const table = (head, rows) => [`| ${head.join(" | ")} |`, `| ${head.map((_h, i) => (i ? "---:" : "---")).join(" | ")} |`, ...rows.map((r) => `| ${r.join(" | ")} |`)].join("\n");

/* a seeded generator (mulberry32), so a run injects the same typos */
let seed = 7;
const rnd = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = (xs) => xs[Math.floor(rnd() * xs.length)];

const TERMS = dictionaryTerms(enterpriseDictionary("E", 0));
const partOf = new Map(ENTERPRISE_PARTS.flatMap(([part, areas]) => areas.map(([area]) => [area, part])));
const PARTS = ENTERPRISE_PARTS.map(([part]) => part);
const foldOf = (name) => partOf.get((TERMS.find((t) => t.name === name) || { path: [""] }).path[0]);

/* the IT meta's standard words, from the built-in schema */
const schema = readSchema(KESTRELMOOR_SCHEMA);
const WORDS = learnWords(deriveMeta(schema.tables, readSensitive(KESTRELMOOR_SENSITIVE).entries));

/** A synonym written like an abbreviation or a typo of the term's other names: what the held-out run takes out. The
 * test is broader than the rules that find forms, so the recall says what they miss:
 * - like a typo: five letters or more, one or two edits from another name of five letters or more, neither a code;
 * - like an abbreviation: one token, a code (with "_" or "-"), or its letters, in order, those of another name, from its
 *   first letter, two or more fewer, and not a word of it (cust of customer, dob of date of birth; not client of
 *   customer, nor role of role code). */
function heldKind(syn, term) {
  const k = normalName(syn), others = termNames({ ...term, synonyms: term.synonyms.filter((s) => s !== syn) });
  /* a synonym another name already writes (customer_name of Customer Name) is found exactly without it */
  if (!k || others.some((o) => normalName(o) === k)) return "";
  if (/[가-힣]/.test(k)) return others.some((o) => /^[가-힣]{3,}$/.test(normalName(o)) && normalName(o).length === k.length && jamoDistance(jamoOf(k), jamoOf(normalName(o)), 1) <= 1) ? "typo" : "";
  const word = (o) => !/[_\d가-힣]/.test(o) && normalName(o).length >= 5;
  if (word(syn) && others.some((o) => word(o) && editDistance(k, normalName(o), 2) <= 2)) return "typo";
  if (/\s/.test(syn.trim()) || !/^[a-z0-9_\-./&]+$/i.test(syn)) return "";
  if (/[_-]/.test(syn)) return "abbreviation";
  /* a word of the other name written alone (role of role_cd, email of email address) is a shorter name, no abbreviation */
  const within = (o) => { const x = normalName(o); if (/[가-힣]/.test(x) || x[0] !== k[0] || x.length - k.length < 2 || String(o).toLowerCase().split(/[^a-z0-9]+/).includes(k)) return false; let j = 0; for (const ch of k) { j = x.indexOf(ch, j); if (j < 0) return false; j++; } return true; };
  return others.some(within) ? "abbreviation" : "";
}

/* the logistic fitted by Newton's method, a little L2 so a feature seen rarely stays near 0 */
function fitLogistic(rows, lambda = 0.5) {
  const n = FEATURES.length;
  let w = new Array(n).fill(0);
  for (let it = 0; it < 60; it++) {
    const g = new Array(n).fill(0), h = Array.from({ length: n }, (_v, i) => Array.from({ length: n }, (_u, j) => (i === j ? lambda : 0)));
    for (let a = 0; a < n; a++) g[a] -= lambda * w[a];
    for (const r of rows) {
      const x = FEATURES.map((f) => r.features[f] || 0);
      const p = 1 / (1 + Math.exp(-x.reduce((s, v, i) => s + v * w[i], 0)));
      for (let a = 0; a < n; a++) { g[a] += (r.label - p) * x[a]; for (let b = 0; b < n; b++) h[a][b] += p * (1 - p) * x[a] * x[b]; }
    }
    const step = solve(h, g);
    if (!step) break;
    w = w.map((v, i) => v + step[i]);
    if (Math.max(...step.map(Math.abs)) < 1e-7) break;
  }
  return Object.fromEntries(FEATURES.map((f, i) => [f, Math.round(w[i] * 100) / 100]));
}
/* a linear system by Gaussian elimination with partial pivoting */
function solve(a, b) {
  const n = b.length, m = a.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    if (Math.abs(m[p][c]) < 1e-12) return null;
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = m[r][c] / m[c][c]; for (let k = c; k <= n; k++) m[r][k] -= f * m[c][k]; }
  }
  return m.map((row, i) => row[n] / row[i]);
}

/** The candidates of one run: every form with a context, for every term, with its features. */
function candidatesOf(corpus, terms) {
  const columns = columnIndex(corpus.docs), out = [];
  const t0 = performance.now();
  let slowest = 0;
  for (const t of terms) {
    const a = performance.now();
    const found = inferredMentions(t, corpus, { terms, columns, words: WORDS, all: true });
    slowest = Math.max(slowest, performance.now() - a);
    for (const m of found) if (m.context) out.push({ term: t.name, fold: foldOf(t.name), key: m.key, form: m.form, kind: m.kind, why: m.why, features: m.features, place: m.places[0] });
  }
  return { out, ms: performance.now() - t0, slowest, columns };
}

/* another folder read with the page's readers, kept in build/eval by its files' paths, sizes and times */
async function readFolder(dir) {
  const walk = (d, out = []) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) walk(p, out); else out.push(p); } return out; };
  const files = walk(dir).filter((p) => !/\.(png|jpe?g)$/i.test(p)).sort();
  const key = createHash("sha1").update(files.map((p) => { const st = statSync(p); return `${relative(dir, p)}\u0001${st.size}\u0001${Math.round(st.mtimeMs)}`; }).join("\n")).digest("hex");
  const cache = join(ROOT, "build/eval", `folder-${key.slice(0, 12)}.json`);
  if (existsSync(cache)) return JSON.parse(readFileSync(cache, "utf8"));
  const read = [];
  for (const p of files) {
    const st = statSync(p);
    try { const got = await readOne({ path: relative(dir, p), name: p.slice(p.lastIndexOf("/") + 1), size: st.size, modified: st.mtimeMs, bytes: readFileSync(p) }); if (got) { delete got.doc.sqlSource; read.push(got); } } catch (_e) { /* unreadable, as the page lists it */ }
  }
  log(`${dir}: ${read.length} documents read`);
  mkdirSync(dirname(cache), { recursive: true });
  writeFileSync(cache, JSON.stringify(read, (_k, v) => (v instanceof Map ? Object.fromEntries(v) : ArrayBuffer.isView(v) ? Array.from(v) : v)));
  return JSON.parse(readFileSync(cache, "utf8"));
}

const placeText = (c, corpus) => (c.place.snippet ? c.place.snippet.text : `column ${c.place.header} (${corpus.docs[c.place.doc].name})`).replace(/\s+/g, " ").slice(0, 220);

async function main() {
  const read = await readInsurer({ log });
  const labels = existsSync(LABELS) ? JSON.parse(readFileSync(LABELS, "utf8")) : [];
  /* by the folder, the term and the form: a form may be the term in one folder and not in another */
  const manual = new Map(labels.map((l) => [(l.corpus || "insurer") + "\u0001" + l.term + "\u0001" + normalName(l.form), l]));

  /* held out */
  const held = new Map(), heldTerms = TERMS.map((t) => {
    const out = [];
    for (const s of t.synonyms) { const k = heldKind(s, t); if (k) { out.push({ syn: s, kind: k }); held.set(normalName(s), [...(held.get(normalName(s)) || []), t.name]); } }
    return { ...t, synonyms: t.synonyms.filter((s) => !out.some((o) => o.syn === s)), heldOut: out };
  });
  log("held out: the corpus without the held-out synonyms");
  const corpusH = await corpusOf(read, heldTerms);
  const runH = candidatesOf(corpusH, heldTerms);
  log(`held out: ${runH.out.length} candidates in ${Math.round(runH.ms)} ms`);
  const index = corpusH.index;
  const writes = (s) => { const tok = s.toLowerCase().replace(/[\s]+/g, "_"); return index.df.has(tok) || index.df.has(s.toLowerCase()) || runH.columns.has(normalName(s)); };
  const heldRows = heldTerms.flatMap((t) => t.heldOut.map((h) => ({ term: t.name, fold: foldOf(t.name), syn: h.syn, kind: h.kind, key: normalName(h.syn), written: writes(h.syn) })));

  /* typos */
  log("typos: the sample and the corpus with them");
  const typoRead = structuredClone(read);
  const texts = typoRead.map((r) => r.doc.text || "");
  const vocab = index.df;
  const injected = [];
  const eligible = TERMS.filter((t) => { const w = (t.name.match(/[A-Za-z]+/g) || []).sort((a, b) => b.length - a.length)[0]; return w && w.length >= 5 && !/[가-힣]/.test(t.name); });
  const order = eligible.map((t) => [rnd(), t]).sort((a, b) => a[0] - b[0]).map(([, t]) => t);
  for (const t of order) {
    if (injected.length >= TYPO_TERMS) break;
    const word = (t.name.match(/[A-Za-z]+/g) || []).sort((a, b) => b.length - a.length)[0];
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${t.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "u");
    const docs = [];
    for (let d = 0; d < texts.length && docs.length < 2; d++) if (!typoRead[d].doc.family?.startsWith("sql") && re.test(texts[d])) docs.push(d);
    if (!docs.length) continue;
    let typo = "";
    for (let tries = 0; tries < 20 && !typo; tries++) {
      const w = word.toLowerCase(), i = Math.floor(rnd() * w.length), op = pick(["insert", "delete", "change", "swap"]), letter = pick([..."abcdefghijklmnopqrstuvwxyz"]);
      const x = op === "insert" ? w.slice(0, i) + letter + w.slice(i) : op === "delete" ? w.slice(0, i) + w.slice(i + 1) : op === "change" ? w.slice(0, i) + letter + w.slice(i + 1) : i < w.length - 1 ? w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2) : "";
      if (x && x !== w && x.length >= 4 && !vocab.has(x)) typo = x;
    }
    if (!typo) continue;
    const typed = word[0] === word[0].toUpperCase() ? typo[0].toUpperCase() + typo.slice(1) : typo;
    const phrase = t.name.replace(word, typed);
    for (const d of docs) { texts[d] = texts[d].replace(re, phrase); typoRead[d].doc.text = texts[d]; typoRead[d].terms = termsOf(texts[d]); }
    const op = [...word.toLowerCase()].length === typo.length ? (editDistance(word.toLowerCase(), typo) === 1 ? "change or swap" : "swap") : typo.length > word.length ? "insert" : "delete";
    const lw = word.toLowerCase();
    let same = 0;
    while (same < typo.length && same < lw.length && typo[same] === lw[same]) same++;
    injected.push({ term: t.name, fold: foldOf(t.name), word: lw, typo, phrase, key: normalName(phrase), op, first: typo[0] !== lw[0], tail: same >= lw.length - 2 });
  }
  const corpusT = await corpusOf(typoRead, TERMS);
  const runT = candidatesOf(corpusT, TERMS);
  log(`typos: ${injected.length} put in; ${runT.out.length} candidates in ${Math.round(runT.ms)} ms`);
  const typoOf = new Map(injected.map((x) => [x.term + "\u0001" + x.key, x]));

  /* another folder (the books): its candidates labelled by hand, as an out-of-domain sample */
  let books = null, runB = null, corpusB = null;
  if (BOOKS) {
    const bread = await readFolder(BOOKS);
    corpusB = await corpusOf(bread, TERMS);
    runB = candidatesOf(corpusB, TERMS);
    log(`books: ${runB.out.length} candidates in ${Math.round(runB.ms)} ms`);
    books = { docs: bread.length, chars: bread.reduce((s, r) => s + (r.doc.text || "").length, 0), ms: runB.ms, slowest: runB.slowest };
  }

  /* labels */
  const label = (c, run) => {
    const k = c.term + "\u0001" + c.key;
    if (run === "held") {
      const terms = held.get(c.key);
      if (terms && terms.includes(c.term)) return { label: 1, by: "held-out synonym" };
      if (terms) return { label: 0, by: "another term's synonym" };
    }
    if (run === "typos" && typoOf.has(k)) return { label: 1, by: "injected typo" };
    const m = manual.get((run === "books" ? "books" : "insurer") + "\u0001" + k);
    return m ? { label: m.ok ? 1 : 0, by: "by hand" } : null;
  };
  const all = [...runH.out.map((c) => ({ ...c, run: "held", ...(label(c, "held") || {}) })), ...runT.out.map((c) => ({ ...c, run: "typos", ...(label(c, "typos") || {}) })), ...(runB ? runB.out.map((c) => ({ ...c, run: "books", ...(label(c, "books") || {}) })) : [])];
  /* a candidate found by both insurer runs is counted once, the held-out run's */
  const seen = new Set(), rows = [];
  for (const c of all) { const k = (c.run === "books" ? "b" : "i") + "\u0001" + c.term + "\u0001" + c.key; if (seen.has(k)) continue; seen.add(k); rows.push(c); }
  const labelled = rows.filter((r) => r.label !== undefined);
  if (DUMP) {
    writeFileSync(DUMP, ["run\tterm\tform\tkind\twhy\tconfidence\tlabel\tby\tplace", ...rows.map((c) => [c.run, c.term, c.form, c.kind, c.why, fmt(inferredConfidence(c.features)), c.label ?? "", c.by ?? "", placeText(c, c.run === "held" ? corpusH : c.run === "books" ? corpusB : corpusT)].join("\t"))].join("\n") + "\n");
    log(`dumped ${rows.length} candidates to ${DUMP}`);
  }

  /* weights: fitted on two parts, tested on the third; then on all */
  for (const r of labelled) r.oof = null;
  for (const part of PARTS) {
    const w = fitLogistic(labelled.filter((r) => r.fold !== part));
    for (const r of labelled) if (r.fold === part) r.oof = inferredConfidence(r.features, w);
  }
  const fitted = fitLogistic(labelled);
  const shippedSame = FEATURES.every((f) => Math.abs((INFERRED_WEIGHTS[f] || 0) - fitted[f]) < 0.011);
  const at = (tau, conf = (r) => r.oof) => { const s = labelled.filter((r) => conf(r) >= tau); return { shown: s.length, right: s.filter((r) => r.label).length, precision: s.length ? s.filter((r) => r.label).length / s.length : NaN }; };
  let tau = 1;
  for (const g of GRID) { const s = at(g); if (s.shown >= 20 && s.precision >= TARGET) { tau = g; break; } }
  const shipped = (r) => inferredConfidence(r.features);

  /* recall */
  const found = (run, term, key) => (run === "held" ? runH : runT).out.find((c) => c.term === term && c.key === key);
  const oofOf = (term, key) => { const r = labelled.find((x) => x.run !== "books" && x.term === term && x.key === key); return r ? r.oof : null; };
  const recallRows = (items, run) => items.map((x) => { const c = found(run, x.term, x.key); const conf = c ? oofOf(x.term, x.key) : null; return { ...x, generated: !!c || generated(run, x), context: !!c, shown: conf !== null && conf >= tau, shownShipped: !!c && inferredConfidence(c.features) >= INFERRED_SHOW }; });
  const generatedSet = { held: new Set(), typos: new Set() };
  for (const [run, corpus, terms] of [["held", corpusH, heldTerms], ["typos", corpusT, TERMS]]) {
    const columns = run === "held" ? runH.columns : runT.columns;
    const wanted = run === "held" ? heldRows.filter((h) => h.written) : injected;
    for (const x of wanted) {
      const t = terms.find((y) => y.name === x.term);
      const any = inferredMentions(t, corpus, { terms, columns, words: WORDS, all: true, show: 2 });
      if (any.some((m) => m.key === x.key)) generatedSet[run].add(x.term + "\u0001" + x.key);
    }
  }
  function generated(run, x) { return generatedSet[run].has(x.term + "\u0001" + x.key); }
  const heldR = recallRows(heldRows.filter((h) => h.written), "held"), typoR = recallRows(injected, "typos");
  const share = (xs, f) => (xs.length ? xs.filter(f).length / xs.length : NaN);

  /* calibration */
  const buckets = [[0, 0.2], [0.2, 0.4], [0.4, 0.6], [0.6, 0.8], [0.8, 1.01]].map(([a, b]) => {
    const xs = labelled.filter((r) => r.oof >= a && r.oof < b);
    return [`${fmt(a, 1)}–${fmt(Math.min(b, 1), 1)}`, xs.length, fmt(xs.reduce((s, r) => s + r.oof, 0) / (xs.length || 1)), xs.length ? pct(xs.filter((r) => r.label).length / xs.length) : "–"];
  });
  const falseShown = labelled.filter((r) => r.oof >= tau && !r.label).sort((a, b) => b.oof - a.oof);
  const unlabelledShown = rows.filter((r) => r.label === undefined && shipped(r) >= INFERRED_SHOW);

  const report = [
    "# Inferred mentions: evaluation report",
    "",
    `Written by \`node tools/eval/inferred.mjs${BOOKS ? " --books <folder>" : ""}\`; [Term suggestions](07-term-suggestions.md#inferred-mentions) says what is measured and why, [Business terms](05-business-terms.md#inferred-mentions) what the page does. Do not edit by hand.`,
    "",
    `Corpus: ${read.length} documents of fixtures/insurer (English and Korean, images not read). Dictionary: the built-in one, ${TERMS.length} terms. IT meta: the Kestrelmoor schema's ${WORDS.length} standard words.`,
    "",
    "### Recall: held-out synonyms",
    "",
    `${heldRows.length} synonyms held out (${heldRows.filter((h) => h.kind === "abbreviation").length} written like an abbreviation, ${heldRows.filter((h) => h.kind === "typo").length} like a typo); ${heldRows.filter((h) => h.written).length} of them are written in the folder (as a word of its index or a column header), and only those can come back.`,
    "",
    table(["held-out synonyms written in the folder", "n", "form found", "with a context", "shown (held-out τ)", "shown (shipped weights)"], [
      ["abbreviation-like", heldR.filter((x) => x.kind === "abbreviation").length, pct(share(heldR.filter((x) => x.kind === "abbreviation"), (x) => x.generated)), pct(share(heldR.filter((x) => x.kind === "abbreviation"), (x) => x.context)), pct(share(heldR.filter((x) => x.kind === "abbreviation"), (x) => x.shown)), pct(share(heldR.filter((x) => x.kind === "abbreviation"), (x) => x.shownShipped))],
      ["typo-like", heldR.filter((x) => x.kind === "typo").length, pct(share(heldR.filter((x) => x.kind === "typo"), (x) => x.generated)), pct(share(heldR.filter((x) => x.kind === "typo"), (x) => x.context)), pct(share(heldR.filter((x) => x.kind === "typo"), (x) => x.shown)), pct(share(heldR.filter((x) => x.kind === "typo"), (x) => x.shownShipped))],
      ["all", heldR.length, pct(share(heldR, (x) => x.generated)), pct(share(heldR, (x) => x.context)), pct(share(heldR, (x) => x.shown)), pct(share(heldR, (x) => x.shownShipped))],
    ]),
    "",
    "Held-out synonyms written in the folder that were not found as a form (the rules do not make them):",
    "",
    heldR.filter((x) => !x.generated).slice(0, 40).map((x) => `\`${x.syn}\` (${x.term})`).join(", ") || "none",
    "",
    "### Recall: injected typos",
    "",
    `${injected.length} terms given a one-edit typo of their longest word in one or two documents (seeded; ${injected.filter((x) => x.first).length} typos change the first letter, ${injected.filter((x) => x.tail).length} touch only the last two letters: both are left out by the rules on purpose).`,
    "",
    table(["injected typos", "n", "form found", "with a context", "shown (held-out τ)", "shown (shipped weights)"], [
      ["all", typoR.length, pct(share(typoR, (x) => x.generated)), pct(share(typoR, (x) => x.context)), pct(share(typoR, (x) => x.shown)), pct(share(typoR, (x) => x.shownShipped))],
      ["first letter and the last two kept", typoR.filter((x) => !x.first && !x.tail).length, pct(share(typoR.filter((x) => !x.first && !x.tail), (x) => x.generated)), pct(share(typoR.filter((x) => !x.first && !x.tail), (x) => x.context)), pct(share(typoR.filter((x) => !x.first && !x.tail), (x) => x.shown)), pct(share(typoR.filter((x) => !x.first && !x.tail), (x) => x.shownShipped))],
    ]),
    "",
    "### Precision and the threshold",
    "",
    `Candidates with a context, the runs together, each (folder, term, form) once: ${rows.length}; labelled ${labelled.length} (${labelled.filter((r) => r.by === "held-out synonym").length} held-out synonyms, ${labelled.filter((r) => r.by === "injected typo").length} injected typos, ${labelled.filter((r) => r.by === "another term's synonym").length} another term's synonym, ${labelled.filter((r) => r.by === "by hand").length} by hand: ${labelled.filter((r) => r.by === "by hand" && r.label).length} true, ${labelled.filter((r) => r.by === "by hand" && !r.label).length} false). Unlabelled candidates are left out of the fit and the precision; ${unlabelledShown.length} of them would be shown with the shipped weights.`,
    "",
    "Out-of-fold (weights fitted on two parts of the dictionary, tested on the third):",
    "",
    table(["threshold τ", "shown", "true", "precision"], GRID.filter((g) => g >= 0.3 && g <= 0.9).map((g) => { const s = at(g); return [fmt(g) + (g === tau ? " ←" : ""), s.shown, s.right, pct(s.precision)]; })),
    "",
    `Of those shown at the chosen threshold: the insurer folder ${labelled.filter((r) => r.run !== "books" && r.oof >= tau && r.label).length} true of ${labelled.filter((r) => r.run !== "books" && r.oof >= tau).length} (${pct(labelled.filter((r) => r.run !== "books" && r.oof >= tau && r.label).length / Math.max(1, labelled.filter((r) => r.run !== "books" && r.oof >= tau).length))})${runB ? `, the books ${labelled.filter((r) => r.run === "books" && r.oof >= tau && r.label).length} of ${labelled.filter((r) => r.run === "books" && r.oof >= tau).length}` : ""}.`,
    "",
    `**Chosen threshold: ${fmt(tau)}**, the lowest whose out-of-fold shown precision is ${pct(TARGET)} or more (20 shown at least). The page ships ${fmt(INFERRED_SHOW)}; with the shipped weights on all labelled candidates, ${at(INFERRED_SHOW, shipped).shown} are shown at it, precision ${pct(at(INFERRED_SHOW, shipped).precision)}.`,
    "",
    "### Calibration (out-of-fold)",
    "",
    table(["confidence", "candidates", "mean confidence", "share true"], buckets),
    "",
    "### Weights",
    "",
    table(["feature", "fitted on all labelled", "shipped"], FEATURES.map((f) => [f, fmt(fitted[f]), fmt(INFERRED_WEIGHTS[f] || 0)])),
    "",
    shippedSame ? "The shipped weights are the ones fitted." : "**The shipped weights differ from the ones fitted on all labelled candidates.**",
    "",
    "### Shown and false (out-of-fold, at τ)",
    "",
    falseShown.slice(0, 30).map((r) => `- ${r.run === "books" ? "(books) " : ""}${r.term}: \`${r.form}\` (${r.kind}, ${fmt(r.oof)}) — ${r.by === "by hand" ? manual.get((r.run === "books" ? "books" : "insurer") + "\u0001" + r.term + "\u0001" + r.key).why : r.by}`).join("\n") || "none",
    "",
    "### Timing",
    "",
    `Every term of the dictionary, one after another, in Node: held-out run ${Math.round(runH.ms)} ms (${fmt(runH.ms / TERMS.length, 1)} ms a term, the slowest ${Math.round(runH.slowest)} ms); typo run ${Math.round(runT.ms)} ms.`,
    ...(books ? ["", `### The books: ${books.docs} PDF books, ${books.chars.toLocaleString("en")} characters`, "", `Every term ${Math.round(books.ms)} ms (${fmt(books.ms / TERMS.length, 1)} ms a term, the slowest ${Math.round(books.slowest)} ms). Candidates with a context: ${rows.filter((r) => r.run === "books").length}, labelled ${labelled.filter((r) => r.run === "books").length}; at τ, out-of-fold: ${labelled.filter((r) => r.run === "books" && r.oof >= tau).length} shown, ${labelled.filter((r) => r.run === "books" && r.oof >= tau && r.label).length} true. Shown with the shipped weights:`, "", rows.filter((r) => r.run === "books" && shipped(r) >= INFERRED_SHOW).map((c) => `- ${c.term}: \`${c.form}\` (${c.kind}, ${fmt(shipped(c))}, ${c.label === undefined ? "unlabelled" : c.label ? "true" : "false"}) — ${placeText(c, corpusB)}`).join("\n") || "none"] : []),
  ].join("\n");
  writeFileSync(OUT, report + "\n");
  log(`τ ${tau}; fitted ${JSON.stringify(fitted)}`);
}

await main();
