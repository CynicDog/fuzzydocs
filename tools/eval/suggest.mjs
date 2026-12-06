#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// The evaluation of the help for putting a term in (용어 입력): its groups, its synonyms and the columns no term names,
// against the built-in dictionary as gold, on the insurer corpus (fixtures/insurer) with the built-in registry.
// docs/07-term-suggestions.md says what is measured and why; this writes the numbers.
//
//   node tools/eval/suggest.mjs                 the report, to docs/07-term-suggestions-report.md
//   node tools/eval/suggest.mjs --out file.md   elsewhere
//   node tools/eval/suggest.mjs --fresh         the signals measured again, not read from build/eval
//
// Groups: each term held out of the dictionary and its group predicted among all the dictionary's subjects, from its name
// only (cold) and from its name, Korean name, definition and synonyms (warm). The folds are the dictionary's three parts,
// groups of subject areas (business; finance and risk; insurance): weights, calibration and thresholds are fitted on the
// terms of two parts and tested on the third's, all three ways; the held-out numbers are the headline.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { columnIndex, confidenceOf, GROUP_CALIBRATION, GROUP_OPTIONS, GROUP_SHOW, GROUP_WEIGHTS, isNoiseHeader, placeChips, rankSynonyms, SYNONYM_WEIGHTS, suggestUnknownColumns, UNKNOWN_WEIGHTS, unknownColumns, withoutUnit } from "../../src/page/application/glossary/index.js";
import { dictionaryTerms, termNames } from "../../src/page/domain/glossary/index.js";
import { deriveMeta, learnWords, metaIndex } from "../../src/page/domain/meta/index.js";
import { keyOfName, readSensitive } from "../../src/page/domain/privacy/index.js";
import { readSchema } from "../../src/page/domain/schema/index.js";
import { ENTERPRISE_PARTS, enterpriseDictionary } from "../../src/page/interface/terms/enterprise.js";
import { KESTRELMOOR_SCHEMA, KESTRELMOOR_SENSITIVE } from "../../src/page/interface/terms/kestrelmoor.js";
import { corpusOf, ROOT, readInsurer } from "./corpus.mjs";
import { FOLDS, LEXICAL_VARIANTS, MEANING_VARIANTS, signalsOf } from "./signals.mjs";

const args = process.argv.slice(2);
const OUT = args.includes("--out") ? args[args.indexOf("--out") + 1] : join(ROOT, "docs/07-term-suggestions-report.md");
const FRESH = args.includes("--fresh");
const log = (s) => process.stderr.write(s + "\n");

/* the one dictionary, and its folds: its parts, each a group of subject areas, held out in turn */
const TERMS = dictionaryTerms(enterpriseDictionary("E", 0));
const partOf = new Map(ENTERPRISE_PARTS.flatMap(([part, areas]) => areas.map(([area]) => [area, part])));
const foldOf = (t) => partOf.get(t.path[0]);
const DICTS = ENTERPRISE_PARTS.map(([part]) => ({ key: part, label: part, terms: TERMS.filter((t) => foldOf(t) === part) }));
const CONDS = ["cold", "warm"];
const LEVELS = ["subject", "area"];
/* the selective accuracy the shown suggestion is held to, by level */
const TARGET = { subject: 0.8, area: 0.9 };

const fmt = (x, d = 3) => (x === null || x === undefined || Number.isNaN(x) ? "–" : Number(x).toFixed(d));
const pct = (x) => (x === null || x === undefined || Number.isNaN(x) ? "–" : (100 * x).toFixed(1) + "%");
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const table = (head, rows) => [`| ${head.join(" | ")} |`, `| ${head.map((_h, i) => (i ? "---:" : "---")).join(" | ")} |`, ...rows.map((r) => `| ${r.join(" | ")} |`)].join("\n");

/* the shipped values (weights, calibration, thresholds) change no signal: the cache holds across their changes */
const CONSTANTS = /^export const [A-Z_]+ = .*$/gm;

/* the signals, measured or read from the cache */
async function measure() {
  const read = await readInsurer({ log });
  const files = ["src/page/application/glossary/suggestions.js", "tools/eval/signals.mjs", "src/page/interface/terms/enterprise.js", ...readdirSync(join(ROOT, "src/page/interface/terms/enterprise")).sort().map((f) => "src/page/interface/terms/enterprise/" + f), "src/page/application/indexing/corpus.js"];
  const key = createHash("sha1").update(read.length + ":" + read.map((r) => r.doc.path + r.doc.size).join("|")).update(files.map((f) => readFileSync(join(ROOT, f), "utf8").replace(CONSTANTS, "")).join("\u0000")).digest("hex");
  const cache = join(ROOT, "build/eval/suggest-signals.json");
  const corpus = await corpusOf(read, []);
  const index = columnIndex(corpus.docs);
  const schema = readSchema(KESTRELMOOR_SCHEMA);
  const cols = deriveMeta(schema.tables, readSensitive(KESTRELMOOR_SENSITIVE).entries), meta = metaIndex(cols, learnWords(cols));
  let records = null;
  if (!FRESH && existsSync(cache)) { const got = JSON.parse(readFileSync(cache, "utf8")); if (got.key === key) { records = got.records; log("signals: from the cache"); } }
  if (!records) {
    records = [];
    log("signals: the dictionary");
    records.push(...signalsOf({ key: "enterprise", terms: TERMS, foldOf }, { corpus, index, meta, schema, log }));
    mkdirSync(dirname(cache), { recursive: true });
    writeFileSync(cache, JSON.stringify({ key, records }));
  }
  return { records, corpus, index, schema, meta, docs: read.length };
}

/* groups */

/** A record's subjects and subject areas ranked by a scorer, with the best's score and the second's. */
function rankWith(rec, cond, scorer, areaBy = "sum") {
  const scores = scorer(rec[cond]);
  const subjects = Object.entries(scores).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const byArea = new Map();
  for (const [k, s] of subjects) { const a = k.split("\u0000")[0]; byArea.set(a, areaBy === "max" ? Math.max(byArea.get(a) || 0, s) : (byArea.get(a) || 0) + s); }
  const areas = [...byArea].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const of = (list, gold) => { const r = list.findIndex(([k]) => k === gold); return { rank: r < 0 ? Infinity : r + 1, best: list.length ? list[0][1] : 0, second: list.length > 1 ? list[1][1] : 0, list: list.map(([k]) => k), scores: list }; };
  return { subject: of(subjects, rec.gold), area: of(areas, rec.goldArea) };
}

const weightedScorer = (sig, w) => (c) => {
  const out = {};
  for (const [name, x] of Object.entries(w)) { if (!x) continue; for (const [k, s] of Object.entries(c[sig[name]] || {})) out[k] = (out[k] || 0) + x * s; }
  return out;
};
const rrfScorer = (sig, w) => (c) => {
  const out = {};
  for (const [name, x] of Object.entries(w)) {
    if (!x) continue;
    Object.entries(c[sig[name]] || {}).sort((a, b) => b[1] - a[1]).forEach(([k], r) => { out[k] = (out[k] || 0) + x / (60 + r + 1); });
  }
  return out;
};
const frequentScorer = (rec) => () => rec.sizes;

/** top-1, top-3 and MRR over records at a level. */
function quality(ranked, level) {
  const rs = ranked.map((r) => r[level].rank);
  return { n: rs.length, top1: mean(rs.map((r) => (r === 1 ? 1 : 0))), top3: mean(rs.map((r) => (r <= 3 ? 1 : 0))), mrr: mean(rs.map((r) => (r === Infinity ? 0 : 1 / r))) };
}

/* the logistic calibration: confidence = σ(a + b best + c (best − second)), fitted by Newton's method */
function fitCalibration(ranked, level) {
  const xs = ranked.map((r) => [1, r[level].best, r[level].best - r[level].second]), ys = ranked.map((r) => (r[level].rank === 1 ? 1 : 0));
  let w = [0, 0, 0];
  for (let it = 0; it < 50; it++) {
    const g = [0, 0, 0], h = [[1e-6, 0, 0], [0, 1e-6, 0], [0, 0, 1e-6]];
    xs.forEach((x, i) => {
      const p = 1 / (1 + Math.exp(-(w[0] * x[0] + w[1] * x[1] + w[2] * x[2])));
      for (let a = 0; a < 3; a++) { g[a] += (ys[i] - p) * x[a]; for (let b = 0; b < 3; b++) h[a][b] += p * (1 - p) * x[a] * x[b]; }
    });
    /* w += H⁻¹ g, the 3 × 3 solved by Cramer's rule */
    const det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
    const D = det(h);
    if (!D) break;
    const step = [0, 1, 2].map((c) => det(h.map((row, r) => row.map((v, k) => (k === c ? g[r] : v)))) / D);
    w = w.map((v, i) => v + step[i]);
    if (Math.max(...step.map(Math.abs)) < 1e-7) break;
  }
  return w.map((v) => Math.round(v * 100) / 100);
}

const confOf = (r, level, cal) => confidenceOf(cal, r[level].best, r[level].second);

/** Coverage and selective accuracy when a suggestion is shown at confidence τ or more. */
function selective(ranked, level, conf, tau) {
  const shown = ranked.filter((r) => conf(r) >= tau);
  return { coverage: shown.length / ranked.length, accuracy: shown.length ? mean(shown.map((r) => (r[level].rank === 1 ? 1 : 0))) : NaN, shown: shown.length };
}

const GRID = Array.from({ length: 19 }, (_v, i) => Math.round((0.05 + i * 0.05) * 100) / 100);
/** The lowest threshold whose selective accuracy reaches the target, on the records given: the widest coverage. */
function chooseThreshold(ranked, level, conf, target) {
  for (const tau of GRID) { const s = selective(ranked, level, conf, tau); if (s.shown >= 10 && s.accuracy >= target) return tau; }
  return 1;
}

/* the fusion fitted on some records: each signal's variant chosen alone, then the weights by a grid, the subject
   areas by sum or best, the calibration and the thresholds */
const SIGNALS = ["lexical", "korean", "meaning", "tables"];
function fitFusion(train, without = null) {
  const objective = (scorer, areaBy = "sum") => mean(CONDS.map((c) => quality(train.map((r) => rankWith(r, c, scorer, areaBy)), "subject").mrr));
  const lexVariant = Object.keys(LEXICAL_VARIANTS).map((k) => [k, objective((c) => c["lexical:" + k])]).sort((a, b) => b[1] - a[1])[0][0];
  const meanVariant = Object.keys(MEANING_VARIANTS).map((k) => [k, objective((c) => c["meaning:" + k])]).sort((a, b) => b[1] - a[1])[0][0];
  const sig = { lexical: "lexical:" + lexVariant, korean: "korean", meaning: "meaning:" + meanVariant, tables: "tables" };
  let best = null;
  for (const kind of ["sum", "rrf"]) for (const wl of [0, 1]) for (const wk of [0, 0.25, 0.5, 1]) for (const wm of [0, 0.25, 0.5, 1, 2, 4]) for (const wt of [0, 0.25, 0.5, 1, 2]) {
    const w = { lexical: wl, korean: wk, meaning: wm, tables: wt };
    if ((!wl && !wm && !wt) || (without && w[without])) continue;
    const scorer = (kind === "sum" ? weightedScorer : rrfScorer)(sig, w);
    const s = objective(scorer);
    if (!best || s > best.score + 1e-9) best = { kind, w, score: s, scorer };
  }
  const areaBy = ["sum", "max"].map((a) => [a, mean(CONDS.map((c) => quality(train.map((r) => rankWith(r, c, best.scorer, a)), "area").mrr))]).sort((a, b) => b[1] - a[1])[0][0];
  const rankedTrain = train.flatMap((r) => CONDS.map((c) => rankWith(r, c, best.scorer, areaBy)));
  const cal = { subject: fitCalibration(rankedTrain, "subject"), area: fitCalibration(rankedTrain, "area") };
  const tau = Object.fromEntries(LEVELS.map((l) => [l, chooseThreshold(rankedTrain, l, (r) => confOf(r, l, cal[l]), TARGET[l])]));
  const fit = { sig, lexVariant, meanVariant, kind: best.kind, w: best.w, areaBy, cal, tau, scorer: best.scorer, trainMrr: best.score };
  fit.floor = chooseFloor(train.flatMap((r) => CONDS.map((c) => ({ ...rankWith(r, c, best.scorer, areaBy), gold: r.gold }))), fit);
  return fit;
}

/* the chips the page shows for a ranked record, under a fit's calibration and thresholds */
function chipsOf(r, fit, floor = fit.floor) {
  const subjects = r.subject.scores.map(([key, score]) => ({ key, path: key.split("\u0000"), area: key.split("\u0000")[0], score }));
  const areas = r.area.scores.map(([key, score]) => ({ key, path: [key], area: key, score }));
  const f = { subjects, areas, subjectConfidence: confOf(r, "subject", fit.cal.subject), areaConfidence: confOf(r, "area", fit.cal.area) };
  return placeChips(f, { ...GROUP_SHOW, subject: fit.tau.subject, area: fit.tau.area, floor }, fit.cal);
}
/* what a term's chips do for the owner, its gold path known */
function outcomeOf(chips, gold) {
  const first = chips[0], right = (c) => c.level === "subject" && c.path.join("\u0000") === gold;
  return {
    shown: chips.length > 0, oneClick: !!first && right(first), anyRight: chips.some(right),
    areaFirst: !!first && first.level === "area", areaRight: !!first && first.level === "area" && first.path[0] === gold.split("\u0000")[0],
    sureWrong: !!first && first.sure && !(right(first) || (first.level === "area" && first.path[0] === gold.split("\u0000")[0])),
    sure: !!first && first.sure,
  };
}
/* what the page does now: up to four groups whose cosine is above 0.2, none marked sure */
function nowChips(r) {
  return r.subject.scores.filter(([, s]) => s > 0.2).slice(0, 4).map(([k]) => ({ path: k.split("\u0000"), level: "subject", sure: false }));
}
function utility(outcomes) {
  const n = outcomes.length, share = (f) => outcomes.filter(f).length / n;
  const any = share((o) => o.anyRight), area = share((o) => !o.anyRight && o.areaRight);
  return {
    oneClick: share((o) => o.oneClick), anyChip: any, areaFirst: share((o) => o.areaFirst), areaRight: share((o) => o.areaRight), shown: share((o) => o.shown),
    useful: outcomes.filter((o) => o.shown).length ? outcomes.filter((o) => o.shown && (o.anyRight || o.areaRight)).length / outcomes.filter((o) => o.shown).length : NaN,
    sure: share((o) => o.sure), sureWrong: share((o) => o.sureWrong), firstWrong: share((o) => o.shown && !o.oneClick && !o.areaRight),
    /* two picks (subject area, subject) made one click by a right subject chip; a right subject area chip fills one field */
    clicksSaved: any, fieldsFilled: 2 * any + area,
  };
}
/* the lowest floor at which the chips shown are useful (a right subject among them, or a right subject area first) for
   at least half the terms shown them */
function chooseFloor(rankedTrain, fit) {
  for (const floor of [0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5]) {
    const u = utility(rankedTrain.map((r) => outcomeOf(chipsOf(r, fit, floor), r.gold)));
    if (u.useful >= 0.5) return floor;
  }
  return 0.5;
}

/* synonyms */

function synonymScores(recs, listOf, vocabulary) {
  const p5 = [], p10 = [], shown5 = [], shown10 = [], r10 = [], noise = [], hit10 = [], lens = [];
  for (const r of recs) {
    const gold = r.synonyms.gold.map(keyOfName), list = listOf(r).slice(0, 10), keys = list.map(keyOfName);
    const hit = keys.map((k) => gold.includes(k));
    const h5 = hit.slice(0, 5).filter(Boolean).length, h10 = hit.filter(Boolean).length;
    p5.push(h5 / 5); p10.push(h10 / 10);
    if (list.length) { shown5.push(h5 / Math.min(5, list.length)); shown10.push(h10 / list.length); }
    r10.push(new Set(keys.filter((k) => gold.includes(k))).size / gold.length);
    hit10.push(h10 ? 1 : 0);
    lens.push(list.length);
    for (const k of keys) noise.push(vocabulary.has(k) ? 0 : 1);
  }
  return { n: recs.length, p5: mean(p5), p10: mean(p10), shown5: mean(shown5), shown10: mean(shown10), r10: mean(r10), hit10: mean(hit10), noise: mean(noise), len: mean(lens) };
}
function fitSynonyms(train) {
  const ndcg = (w) => mean(train.map((r) => {
    const gold = new Set(r.synonyms.gold.map(keyOfName)), list = rankSynonyms(r.synonyms.cands, 10, w).map((x) => keyOfName(x.word));
    let dcg = 0, ideal = 0;
    list.forEach((k, i) => { if (gold.has(k)) dcg += 1 / Math.log2(i + 2); });
    for (let i = 0; i < Math.min(10, gold.size); i++) ideal += 1 / Math.log2(i + 2);
    /* a list kept short is no fault, an empty one with nothing to find no fault either; a wrong word costs a little */
    return dcg / ideal - 0.02 * list.filter((k) => !gold.has(k)).length;
  }));
  let best = { w: { ...SYNONYM_WEIGHTS }, score: ndcg(SYNONYM_WEIGHTS) };
  for (let round = 0; round < 2; round++) {
    for (const [key, values] of Object.entries({ meaning: [0.5, 1, 1.5], abbreviation: [0.5, 1, 1.5, 2], spelled: [0, 0.3, 0.6, 1], column: [0, 0.2, 0.4, 0.8], standard: [0.5, 1, 2], proper: [0, 0.5, 1], rare: [0, 0.5, 1], minScore: [0.4, 0.5, 0.55, 0.6, 0.7, 0.8] })) {
      for (const v of values) { const w = { ...best.w, [key]: v }, s = ndcg(w); if (s > best.score + 1e-9) best = { w, score: s }; }
    }
  }
  return best.w;
}

/* the report */

async function main() {
  const { records, corpus, index, schema, meta, docs } = await measure();
  const lines = [];
  const say = (s = "") => lines.push(s);
  const byDict = (k) => records.filter((r) => r.dict === k);
  say("# Term suggestions: evaluation report");
  say();
  say("Written by `node tools/eval/suggest.mjs`; [Term suggestions](07-term-suggestions.md) says what is measured and why. Do not edit by hand.");
  say();
  say(`- **Corpus:** fixtures/insurer (drive and docs), ${docs} documents read by the page's own readers (images not read: no OCR); ${index.size} column names in the folder's tables. The registry: the built-in Kestrelmoor schema, ${schema.tables.length} tables, ${meta.columns.length} standard columns.`);
  say(`- **Gold:** the built-in Enterprise Business Dictionary, ${TERMS.length} terms in ${new Set(TERMS.map((t) => t.path.join("\u0000"))).size} subjects and ${new Set(TERMS.map((t) => t.path[0])).size} subject areas, in three parts: ${DICTS.map((d) => `${d.label} ${d.terms.length} terms in ${new Set(d.terms.map((t) => t.path.join("\u0000"))).size} subjects and ${new Set(d.terms.map((t) => t.path[0])).size} subject areas`).join("; ")}. A term's subject is predicted among all ${new Set(TERMS.map((t) => t.path.join("\u0000"))).size}.`);
  say(`- **Protocol:** each term held out of the dictionary (leave one out); the space of meaning made again without a tenth of the dictionary at a time (${FOLDS} folds), so the held-out term's names are never folded into it. **Cold:** the name only, as the owner types it. **Warm:** name, Korean name, definition and synonyms.`);
  say(`- **Held out:** weights, the calibration and the thresholds fitted on the terms of two parts and tested on the third part's, all three ways; the held-out numbers, pooled over the three, are the headline. The target selective accuracy is ${TARGET.subject} for a subject and ${TARGET.area} for a subject area.`);
  const orphan = records.filter((r) => !r.groupExists).length;
  say(`- ${orphan} of ${records.length} terms are alone in their subject: held out, their subject is gone and cannot be found (counted as misses).`);
  say();

  /* the rotations */
  const rotations = DICTS.map((test) => {
    const train = records.filter((r) => r.dict !== test.key), held = byDict(test.key);
    const fit = fitFusion(train);
    return { test, fit, held };
  });
  /* the held-out records, each ranked by the fusion fitted without its part */
  const heldRanked = (cond) => rotations.flatMap(({ fit, held }) => held.map((r) => ({ ...rankWith(r, cond, fit.scorer, fit.areaBy), fit, gold: r.gold })));
  const nameOnly = (r) => ({ ...r, warm: r.cold });
  const nowUi = (cond) => records.map((r) => ({ ...rankWith(cond === "warm" ? nameOnly(r) : r, cond, (c) => c.now, "max"), gold: r.gold }));

  say("## Groups: before and after (held out)");
  say();
  say("**Before:** the page now, the name's LSA cosine with the mean of each group's terms' names, a chip above 0.2, four at most; it reads the name only, so warm is cold. **After:** the fusion, fitted on the other two parts; the chip shown when its calibrated confidence reaches the threshold fitted on them.");
  say();
  const headRows = [];
  for (const level of LEVELS) for (const cond of CONDS) {
    const before = nowUi(cond), bq = quality(before, level);
    const bs = selective(before, level, (r) => r.subject.best, 0.2001);
    const after = heldRanked(cond), aq = quality(after, level);
    const shown = after.filter((r) => confOf(r, level, r.fit.cal[level]) >= r.fit.tau[level]);
    const cov = shown.length / after.length, acc = mean(shown.map((r) => (r[level].rank === 1 ? 1 : 0)));
    headRows.push([level, cond, "before", fmt(bq.top1), fmt(bq.top3), fmt(bq.mrr), "cos > 0.2", pct(bs.coverage), pct(bs.accuracy)]);
    headRows.push([level, cond, "**after**", `**${fmt(aq.top1)}**`, `**${fmt(aq.top3)}**`, `**${fmt(aq.mrr)}**`, rotations.map((x) => fmt(x.fit.tau[level], 2)).join(" / "), `**${pct(cov)}**`, `**${pct(acc)}**`]);
  }
  say(table(["level", "condition", "method", "top-1", "top-3", "MRR", `threshold (${DICTS.map((d) => d.label).join(" / ")} held out)`, "coverage", "selective accuracy"], headRows));
  say();
  say("A subject's coverage and accuracy are of the subject chip; a subject area's, of the best subject area (which the page shows alone when the subject is not sure enough). Before, a subject area is the first chip's.");
  say();

  say("### Per part, held out");
  say();
  const perRows = [];
  for (const { test, fit, held } of rotations) for (const cond of CONDS) for (const level of LEVELS) {
    const after = held.map((r) => rankWith(r, cond, fit.scorer, fit.areaBy)), aq = quality(after, level);
    const before = records.filter((r) => r.dict === test.key).map((r) => rankWith(cond === "warm" ? nameOnly(r) : r, cond, (c) => c.now, "max")), bq = quality(before, level);
    const freq = quality(held.map((r) => rankWith(r, cond, frequentScorer(r), "sum")), level);
    const groups = new Set(held.map((r) => (level === "subject" ? r.gold : r.goldArea))).size;
    const H = Array.from({ length: groups }, (_v, i) => 1 / (i + 1)).reduce((a, b) => a + b, 0);
    const s = selective(after, level, (r) => confOf(r, level, fit.cal[level]), fit.tau[level]);
    perRows.push([test.label, cond, level, `${fmt(1 / groups)} / ${fmt(H / groups)}`, `${fmt(freq.top1)} / ${fmt(freq.mrr)}`, `${fmt(bq.top1)} / ${fmt(bq.mrr)}`, `${fmt(aq.top1)} / ${fmt(aq.top3)} / ${fmt(aq.mrr)}`, `${pct(s.coverage)} at ${pct(s.accuracy)}`]);
  }
  say(table(["held out", "condition", "level", "random top-1 / MRR", "most frequent top-1 / MRR", "before top-1 / MRR", "after top-1 / top-3 / MRR", "after coverage at selective accuracy"], perRows));
  say();

  say("### The fits");
  say();
  say(table(["held out", "words variant", "meaning variant", "fusion", "weights (words, Korean, meaning, tables)", "subject areas by", "calibration subject [a, b, c]", "calibration area", "thresholds subject / area", "train MRR"],
    rotations.map(({ test, fit }) => [test.label, fit.lexVariant, fit.meanVariant, fit.kind, `${fit.w.lexical}, ${fit.w.korean}, ${fit.w.meaning}, ${fit.w.tables}`, fit.areaBy, `[${fit.cal.subject.join(", ")}]`, `[${fit.cal.area.join(", ")}]`, `${fit.tau.subject} / ${fit.tau.area}`, fmt(fit.trainMrr)])));
  say();

  /* each signal alone, over the whole dictionary */
  say("## Each signal alone (the whole dictionary, no fitting)");
  say();
  say("MRR, and top-1 in brackets, at each level. The words signal's variants: class words (Code, Date, Number, Amount, Rate…) weighed 1 (base), 0.5, 0.2 or 2; definitions left out of the terms' words (noAbout); k nearest terms 1, 3, 7 or 15. The meaning signal's: a group scored by the mean of its terms' vectors (centroid), its nearest term (max) or the mean of its three nearest (top); a term by its name, all its names, or its names and definition.");
  say();
  const aloneRows = [];
  const aloneOf = (label, field, areaBy = "sum") => {
    const row = [label];
    for (const cond of CONDS) for (const level of LEVELS) { const q = quality(records.map((r) => rankWith(r, cond, (c) => c[field] || {}, areaBy)), level); row.push(`${fmt(q.mrr)} (${fmt(q.top1)})`); }
    aloneRows.push(row);
  };
  aloneOf("before: the page now (centroid of names; warm text given)", "now", "max");
  for (const k of Object.keys(LEXICAL_VARIANTS)) aloneOf("words: " + k, "lexical:" + k);
  aloneOf("Korean names", "korean");
  for (const k of Object.keys(MEANING_VARIANTS)) aloneOf("meaning: " + k, "meaning:" + k);
  aloneOf("tables: schema and folder", "tables");
  aloneOf("tables: schema only", "tablesSchema");
  aloneOf("tables: folder only", "tablesFolder");
  say(table(["signal", "cold subject", "cold area", "warm subject", "warm area"], aloneRows));
  say();
  const covered = (field) => CONDS.map((c) => pct(records.filter((r) => Object.keys(r[c][field] || {}).length).length / records.length)).join(" / ");
  say(`How often a signal has anything to say (cold / warm): words ${covered("lexical:classLow")}, Korean ${covered("korean")}, meaning ${covered("meaning:top-name")}, tables ${covered("tables")}.`);
  say();

  /* ablation: the fusion without each signal, fitted the same held-out way */
  say("### Fused, and each signal taken out (held out)");
  say();
  const ablRows = [];
  for (const drop of [null, ...SIGNALS]) {
    const rs = DICTS.flatMap((test) => {
      const fit = drop ? fitFusion(records.filter((r) => r.dict !== test.key), drop) : rotations.find((x) => x.test === test).fit;
      return byDict(test.key).map((r) => ({ r, scorer: fit.scorer, areaBy: fit.areaBy }));
    });
    const row = [drop ? "without " + drop : "all four"];
    for (const cond of CONDS) for (const level of LEVELS) { const q = quality(rs.map(({ r, scorer, areaBy }) => rankWith(r, cond, scorer, areaBy)), level); row.push(`${fmt(q.mrr)} (${fmt(q.top1)})`); }
    ablRows.push(row);
  }
  say(table(["fusion", "cold subject", "cold area", "warm subject", "warm area"], ablRows));
  say();
  say("Each row fitted again without the signal, the same held-out way.");
  say();

  /* the accuracy-coverage curve and the calibration, held out */
  say("## Accuracy and coverage by threshold (held out)");
  say();
  say("Each held-out term's calibrated confidence for its best subject (or subject area), from the fit without its part. Coverage: the share of terms shown a suggestion at that threshold; selective accuracy: the share of those whose suggestion is right.");
  say();
  for (const level of LEVELS) {
    const rows = [];
    for (const tau of [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]) {
      const row = [String(tau)];
      for (const cond of CONDS) { const s = selective(heldRanked(cond), level, (r) => confOf(r, level, r.fit.cal[level]), tau); row.push(pct(s.coverage), pct(s.accuracy)); }
      rows.push(row);
    }
    say(`**${level}**`);
    say();
    say(table(["confidence ≥", "cold coverage", "cold accuracy", "warm coverage", "warm accuracy"], rows));
    say();
  }
  say("The page now, by its cosine (not a probability), for comparison: ");
  say();
  const nowRows = [];
  for (const tau of [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8]) { const s = selective(nowUi("cold"), "subject", (r) => r.subject.best, tau); nowRows.push([String(tau), pct(s.coverage), pct(s.accuracy)]); }
  say(table(["cosine ≥", "coverage", "subject accuracy"], nowRows));
  say();
  say("### Calibration (held out)");
  say();
  for (const level of LEVELS) {
    const rows = [];
    const all = CONDS.flatMap((c) => heldRanked(c));
    for (let b = 0; b < 10; b++) {
      const lo = b / 10, hi = (b + 1) / 10, inb = all.filter((r) => { const p = confOf(r, level, r.fit.cal[level]); return p >= lo && (p < hi || (b === 9 && p <= 1)); });
      if (inb.length) rows.push([`${lo.toFixed(1)}–${hi.toFixed(1)}`, String(inb.length), fmt(mean(inb.map((r) => confOf(r, level, r.fit.cal[level])))), fmt(mean(inb.map((r) => (r[level].rank === 1 ? 1 : 0))))]);
    }
    say(`**${level}** (cold and warm together)`);
    say();
    say(table(["confidence", "terms", "mean confidence", "observed accuracy"], rows));
    say();
  }

  /* utility */
  say("## Utility: placing a term");
  say();
  say("Putting a term in its place by hand is two picks (subject area, subject). A right subject chip makes them one click; a right subject area chip fills one field. **One-click placement:** the first chip is the right subject. Before: the chips above 0.2, four at most, none marked sure. After, held out: the best subject marked sure when its confidence reaches the subject threshold; else, when its subject area's reaches the area threshold, that subject area alone first (sure), then its best subjects; else the best subjects while the first reaches the floor; three chips at most, a further one shown while its own confidence reaches the floor. The floor is the lowest (from 0.1: a chip right less than one time in ten is clutter) at which the chips shown are useful for at least half the terms shown them, on the two parts fitted on.");
  say();
  const uRows = [];
  for (const cond of CONDS) {
    const b = utility(nowUi(cond).map((r) => outcomeOf(nowChips(r), r.gold))), a = utility(heldRanked(cond).map((r) => outcomeOf(chipsOf(r, r.fit), r.gold)));
    for (const [label, u] of [["before", b], ["after", a]]) uRows.push([cond, label, pct(u.shown), pct(u.oneClick), pct(u.anyChip), pct(u.areaFirst) + " (" + pct(u.areaRight) + " right)", pct(u.firstWrong), pct(u.sure) + " (" + pct(u.sureWrong) + " wrong)", fmt(u.clicksSaved, 2), fmt(u.fieldsFilled, 2)]);
  }
  say(table(["condition", "method", "chips shown", "one-click placement", "right subject among the chips", "subject area first", "first chip wrong", "first chip sure", "clicks saved per term", "fields filled per term"], uRows));
  say();
  say(`Floors fitted: ${rotations.map((x) => `${x.test.label} held out ${x.fit.floor}`).join(", ")}.`);
  say();

  /* synonyms */
  say("## Synonyms");
  say();
  const synRecs = records.filter((r) => r.synonyms);
  const vocabulary = new Set();
  for (const d of DICTS) for (const t of d.terms) for (const n of termNames(t)) vocabulary.add(keyOfName(n));
  for (const k of index.keys()) vocabulary.add(keyOfName(k));
  for (const t of schema.tables) for (const c of t.columns) { vocabulary.add(keyOfName(c.name)); if (c.remarks) vocabulary.add(keyOfName(c.remarks)); }
  say(`The ${synRecs.length} terms (of ${records.length}) with a synonym the folder has: a word in two documents or more, a column name of the folder or the schema; not the name written another way (branch_code for Branch Code), not one of its own words, not Korean. The synonyms hidden, the name typed (cold). **Unrecognised** stands in for noise: a suggestion that is no name or synonym of any term of the dictionary and no column name of the folder or the schema. It counts a real but unlisted word (country, clients) as noise too, so it is an upper bound.`);
  say();
  say("P@k counts an empty place as a miss (a short list is penalised); \"shown P@k\" is the precision of what is shown.");
  say();
  const synRows = [];
  const synFits = DICTS.map((test) => ({ test, w: fitSynonyms(synRecs.filter((r) => r.dict !== test.key)) }));
  for (const d of [...DICTS, null]) {
    const recs = d ? synRecs.filter((r) => r.dict === d.key) : synRecs;
    const b = synonymScores(recs, (r) => r.synonyms.now, vocabulary);
    const a = synonymScores(recs, (r) => rankSynonyms(r.synonyms.cands, 10, synFits.find((f) => f.test.key === r.dict).w).map((x) => x.word), vocabulary);
    for (const [label, s] of [["before", b], ["after", a]]) synRows.push([d ? d.label : "**all**", String(s.n), label, fmt(s.p5), fmt(s.p10), fmt(s.shown5), fmt(s.shown10), fmt(s.r10), fmt(s.hit10), pct(s.noise), fmt(s.len, 1)]);
  }
  say(table(["part", "terms", "method", "P@5", "P@10", "shown P@5", "shown P@10", "R@10", "any right in 10", "unrecognised", "words shown"], synRows));
  say();
  say("Weights fitted held out (on the other two parts):");
  say();
  say(table(["held out", ...Object.keys(SYNONYM_WEIGHTS)], synFits.map((f) => [f.test.label, ...Object.keys(SYNONYM_WEIGHTS).map((k) => String(f.w[k]))])));
  say();
  const ex = (name) => synRecs.find((r) => r.name === name);
  for (const name of ["Branch Code", "Policy Number", "Gross Written Premium", "Customer Identifier", "Birth Date"]) {
    const r = ex(name);
    if (!r) continue;
    const w = synFits.find((f) => f.test.key === r.dict).w;
    say(`- **${name}** (hidden: ${r.synonyms.gold.join(", ")}). Before: ${r.synonyms.now.join(", ") || "–"}. After: ${rankSynonyms(r.synonyms.cands, 10, w).map((x) => x.word).join(", ") || "–"}.`);
  }
  say();

  /* columns no term names */
  say("## Columns no term names");
  say();
  say("The 14 chips for each part of the dictionary in use alone (the space folded with it), and for the whole dictionary in use, as the page has it. **Real** (the proxy): the column, with or without a currency or unit after it (`_eur`, `(EUR)`, `(€k)`), is a column (physical name) or a description (REMARKS) of the schema, or a name or synonym of a term of the dictionary. A column that is a term in use with a unit after it is not offered (it is registered). Months, weekdays, ordinals and unnamed columns (column_N) are noise whatever the proxy says. The after method prefers the IT meta's columns, which the proxy also counts as real: the second precision leaves the schema out of the proxy, so that preference earns nothing there.");
  say();
  const standard = new Set();
  for (const t of schema.tables) for (const c of t.columns) { standard.add(keyOfName(c.name)); if (c.remarks) standard.add(keyOfName(c.remarks)); }
  const dictNames = new Set();
  for (const d of DICTS) for (const t of d.terms) for (const n of termNames(t)) dictNames.add(keyOfName(n));
  const real = (h, withSchema = true) => !isNoiseHeader(h) && [h, withoutUnit(h)].some((x) => (withSchema && standard.has(keyOfName(x))) || dictNames.has(keyOfName(x)));
  const variants = [
    ["before: the page now", (d) => unknownColumns(d.terms, index, 14)],
    ["noise left out", (d) => suggestUnknownColumns(d.terms, index, {}, 14, { standard: 0, prose: 0, minMeaning: 0 })],
    ["… and notes columns", (d) => suggestUnknownColumns(d.terms, index, {}, 14, { standard: 0, prose: 1, minMeaning: 0 })],
    ["… and the schema's columns first", (d) => suggestUnknownColumns(d.terms, index, { schema, meta }, 14, { prose: 1, minMeaning: 0 })],
    ...[0.25, 0.35, 0.45, 0.55].map((m) => [`… and no column far in meaning from every term (< ${m})`, (d) => suggestUnknownColumns(d.terms, index, { schema, meta, corpus }, 14, { prose: 1, minMeaning: m })]),
  ];
  const uRows2 = [], lists = [], prec = new Map();
  /* the parts in use one at a time, as the three dictionaries were, and the whole dictionary, as the page has it */
  const WHOLE = { key: "whole", label: "The whole dictionary", terms: TERMS }, inUse = [...DICTS, WHOLE];
  for (const [label, run] of variants) {
    const row = [label];
    for (const d of inUse) {
      corpus.setDictionary(d.terms);
      const got = run(d).map((u) => u.header), p = (s) => (got.length ? got.filter((h) => real(h, s)).length / got.length : NaN);
      prec.set(label + d.key, p(false));
      row.push(`${pct(p(true))} / ${pct(p(false))} / ${got.filter(isNoiseHeader).length}`);
      if (label.startsWith("before")) lists.push(`- **${d.label}, before:** ${got.map((h) => (real(h) ? h : `~~${h}~~`)).join(", ")}.`);
    }
    uRows2.push(row);
  }
  /* the variant held out: the best on two parts by the proxy without the schema, measured on the third */
  const heldRow = ["**after, held out** (the variant best on the other two)"];
  for (const d of DICTS) {
    const choice = variants.slice(1).map(([label]) => [label, mean(DICTS.filter((x) => x !== d).map((x) => prec.get(label + x.key)))]).sort((a, b) => b[1] - a[1])[0][0];
    corpus.setDictionary(d.terms);
    const got = variants.find(([label]) => label === choice)[1](d).map((u) => u.header), p = (s) => (got.length ? got.filter((h) => real(h, s)).length / got.length : NaN);
    heldRow.push(`${pct(p(true))} / ${pct(p(false))} / ${got.filter(isNoiseHeader).length}`);
    lists.push(`- **${d.label}, after** (${choice.replace("… and ", "")}): ${got.map((h) => (real(h) ? h : `~~${h}~~`)).join(", ")}.`);
  }
  heldRow.push("–");
  uRows2.push(heldRow);
  const shippedRow = ["**after: shipped**"];
  for (const d of inUse) {
    corpus.setDictionary(d.terms);
    const got = suggestUnknownColumns(d.terms, index, { schema, meta, corpus }).map((u) => u.header), p = (s) => (got.length ? got.filter((h) => real(h, s)).length / got.length : NaN);
    shippedRow.push(`${pct(p(true))} / ${pct(p(false))} / ${got.filter(isNoiseHeader).length}`);
    lists.push(`- **${d.label}, shipped:** ${got.map((h) => (real(h) ? h : `~~${h}~~`)).join(", ")}.`);
  }
  uRows2.push(shippedRow);
  say(table(["chips", ...inUse.map((d) => `${d.label} in use: precision / no schema in the proxy / sure noise`)], uRows2));
  say();
  say("The chips (struck through: not real by the proxy):");
  say();
  for (const l of lists) say(l);
  say();
  say("## The shipped values");
  say();
  say(`The module (src/page/application/glossary/suggestions.js) ships values fitted by the same steps (on the three dictionaries the dictionary was made from): weights ${JSON.stringify(GROUP_WEIGHTS)}, options ${JSON.stringify(GROUP_OPTIONS)}, calibration ${JSON.stringify(GROUP_CALIBRATION)}, thresholds ${JSON.stringify(GROUP_SHOW)}; synonyms ${JSON.stringify(SYNONYM_WEIGHTS)}; columns ${JSON.stringify(UNKNOWN_WEIGHTS)}.`);
  const all = fitFusion(records), allSyn = fitSynonyms(synRecs);
  say();
  say(`Fitted on the whole dictionary now: words ${all.lexVariant} (${JSON.stringify(LEXICAL_VARIANTS[all.lexVariant])}), meaning ${all.meanVariant}, ${all.kind}, weights ${JSON.stringify(all.w)}, subject areas by ${all.areaBy}, calibration ${JSON.stringify(all.cal)}, thresholds ${JSON.stringify(all.tau)}, floor ${all.floor}; synonyms ${JSON.stringify(allSyn)}.`);
  const same = JSON.stringify(all.w) === JSON.stringify(GROUP_WEIGHTS) && JSON.stringify(all.cal) === JSON.stringify(GROUP_CALIBRATION) && all.tau.subject === GROUP_SHOW.subject && all.tau.area === GROUP_SHOW.area && all.floor === GROUP_SHOW.floor && JSON.stringify(allSyn) === JSON.stringify(SYNONYM_WEIGHTS);
  log(same ? "the shipped values are the fitted ones" : "the shipped values differ from those fitted on the whole dictionary: see the report's last section");
  say();
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, lines.join("\n"));
  log("written: " + OUT);
}

await main();
