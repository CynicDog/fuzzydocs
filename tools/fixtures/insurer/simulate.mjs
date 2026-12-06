#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Keeps the books of Kestrelmoor Insurance DAC, the fictional insurer of fixtures/insurer/WORLD.md, and writes what its
// documents may quote: fixtures/insurer/world/facts.json and the tables under fixtures/insurer/world/tables/.
//
//   node tools/fixtures/insurer/simulate.mjs [dir]      default fixtures/insurer/world
//
// The books are kept claim by claim, so that every figure is the consequence of the same events:
// - premiums written month by month for five years (2021–2025), earned over each 12-month policy;
// - claims by accident year from the exposure earned, each with its occurrence, reporting, payments, case reserves and
//   closing (nil for some), drawn so that the expected loss ratio is the portfolio's; Storm Fennick (3–4 February 2025)
//   and the Rotterdam container fire (19 August 2025) as events of their own;
// - reinsurance by the 2025 programme: per-risk and per-claim excess of loss, the catastrophe layers with their
//   reinstatement premium, the marine quota share;
// - reserving by chain ladder on the incurred triangles, as the actuarial function would book it;
// - IFRS 17 under the premium allocation approach (LRC, LIC with discounting and a risk adjustment), the general ledger
//   and the statements; Solvency II technical provisions, own funds and an SCR by the standard formula's structure.
// The run checks its own books (the balance sheet balances, the trial balance nets to zero, the triangles' latest
// diagonal is the claims register at the year end, the storm's recovery is the layers' arithmetic) and refuses to write
// if they do not. The same run writes the same bytes.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadMart, martRelations, RELATIONS, schemaJson, sensitiveRows, serverList, syscatRows } from "./databases.mjs";
import { iban, ibanPrint, lei, rng } from "./ids.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(process.argv[2] || path.join(here, "..", "..", "..", "fixtures", "insurer", "world"));
const R = rng(20250203);

const YEARS = [2021, 2022, 2023, 2024, 2025];
const DAY = 86400000;
const d = (iso) => Date.parse(iso + "T00:00:00Z");
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const yearEnd = (y) => d(`${y}-12-31`) + DAY - 1;
const round = (x, k = 0) => { const f = 10 ** k; return Math.round(x * f) / f; };
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const m = (x) => round(x / 1e6, 1);

/* the portfolios: 2025 premium written, policies in force, claim frequency, and the expected loss ratio by accident
   year (attritional, the storm apart); the rest shapes the claims (fixtures/insurer/WORLD.md, "What it sells") */
const P = {
  motor: { name: "Private motor", lob: "4, 5", gwp: 133.0e6, policies: 206500, freq: 0.088, lr: [0.7, 0.67, 0.66, 0.68, 0.715], lag: 18, nil: 0.1, broker: 0.35, comm: 0.09, kinds: [["damage", 0.86, 1, 1.1, 55, 0.8, 1.05], ["injury", 0.14, 9.5, 2.0, 820, 0.6, 0.82]], large: null, duration: 1.9, ra: 0.075 },
  household: { name: "Household", lob: "7", gwp: 64.1e6, policies: 171200, freq: 0.058, lr: [0.55, 0.57, 0.59, 0.56, 0.58], lag: 9, nil: 0.12, broker: 0.3, comm: 0.125, kinds: [["damage", 1, 1, 1.3, 45, 0.9, 1.05]], large: null, duration: 0.4, ra: 0.045 },
  commercial: { name: "Commercial property", lob: "7", gwp: 58.3e6, policies: 9480, freq: 0.11, lr: [0.52, 0.55, 0.58, 0.54, 0.56], lag: 22, nil: 0.1, broker: 1, comm: 0.15, kinds: [["damage", 1, 1, 1.4, 150, 1.0, 1.05]], large: { p: 0.012, from: 250000, alpha: 1.5, cap: 12e6, settle: 420 }, duration: 0.9, ra: 0.065, nl: 0.29 },
  liability: { name: "SME liability", lob: "8", gwp: 33.6e6, policies: 11040, freq: 0.041, lr: [0.61, 0.58, 0.63, 0.6, 0.62], lag: 160, nil: 0.3, broker: 1, comm: 0.15, kinds: [["injury", 1, 1, 2.0, 650, 0.8, 0.9]], large: { p: 0.006, from: 250000, alpha: 1.9, cap: 5e6, settle: 1000 }, duration: 3.1, ra: 0.1 },
  marine: { name: "Marine cargo", lob: "6", gwp: 17.8e6, policies: 1385, freq: 0.24, lr: [0.56, 0.6, 0.55, 0.57, 0.55], lag: 28, nil: 0.08, broker: 1, comm: 0.175, kinds: [["cargo", 1, 1, 1.8, 120, 0.9, 1.05]], large: { p: 0.01, from: 250000, alpha: 1.6, cap: 5e6, settle: 300 }, duration: 0.6, ra: 0.06, nl: 1 },
};
const LINES = Object.keys(P);
/* premium written in a year, against 2025's; the months' weights; the motor rate increase from 1 July 2025 */
const GROWTH = { 2021: 0.8, 2022: 0.85, 2023: 0.91, 2024: 0.955, 2025: 1 };
const MONTHS = [1.12, 0.95, 1.05, 1.0, 0.98, 0.97, 1.04, 0.96, 0.97, 1.0, 0.98, 0.98];
const MOTOR_RATE_2025H2 = 1.045;

/* premium written by line, year and month */
const written = {};
for (const k of LINES) {
  written[k] = {};
  for (const y of YEARS) {
    const w = MONTHS.map((x, i) => x * (k === "motor" && y === 2025 && i >= 6 ? MOTOR_RATE_2025H2 : 1));
    const scale = (P[k].gwp * GROWTH[y]) / sum(MONTHS);
    written[k][y] = w.map((x) => round(x * scale));
  }
}
/* earned in a year: a month's writing earns (12 - m + 0.5)/12 in its own year, the rest in the next */
const earned = (k, y) => sum(written[k][y].map((w, i) => (w * (11.5 - i)) / 12)) + (written[k][y - 1] ? sum(written[k][y - 1].map((w, i) => (w * (i + 0.5)) / 12)) : P[k].gwp * GROWTH[y] * 0.47);
const upr = (k, y) => sum(written[k][y].map((w, i) => (w * (i + 0.5)) / 12));
const policiesIn = (k, y) => Math.round(P[k].policies * GROWTH[y] * (k === "motor" ? 0.995 : 1) ** (2025 - y));

/* the claims register */
const claims = [];
const COUNTIES = [["Galway", 0.2], ["Mayo", 0.14], ["Clare", 0.16], ["Kerry", 0.17], ["Cork", 0.18], ["Limerick", 0.09], ["Sligo", 0.06]];
const CAUSES = {
  motor: { damage: ["Collision with third-party vehicle", "Single-vehicle collision", "Theft of vehicle", "Windscreen damage", "Fire damage to vehicle", "Malicious damage"], injury: ["Third-party bodily injury", "Passenger injury", "Pedestrian injury"] },
  household: { damage: ["Escape of water", "Burst pipe", "Accidental damage", "Theft", "Fire", "Storm damage", "Subsidence"] },
  commercial: { damage: ["Fire", "Escape of water", "Storm damage", "Theft and burglary", "Business interruption following fire", "Machinery breakdown", "Malicious damage"] },
  liability: { injury: ["Public liability: slip or trip", "Employers' liability: workplace injury", "Products liability: defective product", "Public liability: property damage"] },
  marine: { cargo: ["Water ingress in container", "Theft in transit", "Handling damage at terminal", "Temperature deviation (reefer)", "General average contribution", "Fire on board"] },
};

/** A claim with its life: report, payments, case reserve estimates; its state on any date is valued by `at`. */
function makeClaim(k, kind, occ, ult, o = {}) {
  const p = P[k], kd = p.kinds.find((x) => x[0] === kind) || p.kinds[0];
  const report = occ + Math.round(R.exponential(o.lag ?? p.lag)) * DAY;
  const nil = o.nil ?? R.next() < p.nil;
  const amount = nil ? 0 : round(ult, 2);
  const span = Math.max(5, Math.round(R.lognormal(o.settle ?? kd[4], kd[5]))) * DAY;
  const close = report + span;
  const pays = [];
  if (amount > 0) {
    if (span < 120 * DAY) pays.push([close, amount]);
    else {
      const a = round(amount * 0.15, 2), b = round(amount * 0.25, 2);
      pays.push([report + Math.round(span / 3), a], [report + Math.round((2 * span) / 3), b], [close, round(amount - a - b, 2)]);
    }
  }
  /* the handler's estimates: first on report (biased by kind), revised at mid-life */
  const bias = kd[6];
  const typical = (p.kinds[0][2] * expectedSeverity(k, new Date(occ).getUTCFullYear())) || 1000;
  const est0 = round((nil ? typical * 0.6 : amount) * bias * R.lognormal(1, 0.35), 2);
  const est1 = round((nil ? typical * 0.2 : amount) * R.lognormal(1, 0.15), 2);
  const c = { id: "", line: k, kind, cause: o.cause || R.pick(CAUSES[k][kind] || CAUSES[k][p.kinds[0][0]]), occurred: occ, reported: report, closed: close, ultimate: amount, pays, est: [[report, est0], [report + Math.round(span / 2), est1]], event: o.event || "", county: o.county || "", nl: o.nl ?? (p.nl ? R.next() < p.nl : false) };
  claims.push(c);
  return c;
}
/** A claim on a date: reported or not, paid to date, its case reserve, incurred, open or closed. */
function at(c, t) {
  if (c.reported > t) return { reported: false, paid: 0, reserve: 0, incurred: 0, open: false };
  const paid = round(sum(c.pays.filter(([when]) => when <= t).map(([, a]) => a)), 2);
  if (c.closed <= t) return { reported: true, paid, reserve: 0, incurred: paid, open: false };
  const est = [...c.est].reverse().find(([when]) => when <= t)[1];
  const reserve = round(Math.max(est - paid, 0), 2);
  return { reported: true, paid, reserve, incurred: round(paid + reserve, 2), open: true };
}

/* the expected severity, so that frequency times severity is the loss ratio on earned premium */
function expectedSeverity(k, y) {
  const p = P[k], i = YEARS.indexOf(y), ep = earned(k, y), expo = policiesIn(k, y);
  return (p.lr[i] * ep) / expo / p.freq;
}

for (const k of LINES) {
  const p = P[k];
  for (const y of YEARS) {
    const expo = policiesIn(k, y), n = R.poisson(p.freq * expo), mean = expectedSeverity(k, y);
    /* attritional and large: the large share's expected cost taken off the attritional mean */
    const largeMean = p.large ? (p.large.from * p.large.alpha) / (p.large.alpha - 1) : 0;
    const attrMean = p.large ? (mean - p.large.p * largeMean) / (1 - p.large.p) : mean;
    const weights = p.kinds.map((x) => x[1]);
    const unit = attrMean / sum(p.kinds.map((x) => x[1] * x[2]));
    for (let j = 0; j < n; j++) {
      const occ = d(`${y}-01-01`) + Math.floor(R.next() * 365) * DAY;
      if (p.large && R.next() < p.large.p) { makeClaim(k, p.kinds[0][0], occ, Math.min(R.pareto(p.large.from, p.large.alpha), p.large.cap) / (1 - p.nil), { settle: p.large.settle, nil: false }); continue; }
      const kd = p.kinds[R.weighted(weights)];
      makeClaim(k, kd[0], occ, R.lognormal(unit * kd[2], kd[3]) / (1 - p.nil));
    }
  }
}

/* Storm Fennick, 3–4 February 2025: household and commercial property, the west and south */
const STORM = { name: "Storm Fennick", start: "2025-02-03", end: "2025-02-04" };
for (const [k, n, mean, cv] of [["household", 4620, 5400, 1.6], ["commercial", 610, 26000, 1.9]]) {
  for (let j = 0; j < n; j++) {
    const county = COUNTIES[R.weighted(COUNTIES.map((x) => x[1]))][0];
    makeClaim(k, "damage", d(STORM.start) + (R.next() < 0.7 ? 0 : DAY), R.lognormal(mean, cv), { event: "STORM-FENNICK", county, cause: "Storm damage", lag: 8, settle: 75, nil: R.next() < 0.05, nl: false });
  }
}
for (let j = 0; j < 9; j++) makeClaim("commercial", "damage", d(STORM.start), Math.min(R.pareto(250000, 1.4), 4.2e6), { event: "STORM-FENNICK", county: COUNTIES[R.weighted(COUNTIES.map((x) => x[1]))][0], cause: "Storm damage: roof and building", lag: 4, settle: 300, nil: false, nl: false });
/* the Rotterdam container fire, 19 August 2025: one large marine cargo loss */
const FIRE = makeClaim("marine", "cargo", d("2025-08-19"), 3412500, { event: "RTM-CONTAINER-FIRE", cause: "Fire in container stack at terminal", lag: 2, settle: 260, nil: false, nl: true });

/* numbers, by line and accident year, in order of occurrence */
claims.sort((a, b) => a.occurred - b.occurred || a.reported - b.reported);
const seq = {};
const PREFIX = { motor: "MOT", household: "HHD", commercial: "COM", liability: "LIA", marine: "MAR" };
for (const c of claims) { const y = new Date(c.occurred).getUTCFullYear(), key = c.line + y; seq[key] = (seq[key] || 0) + 1; c.id = `KM-${PREFIX[c.line]}-${y}-${String(seq[key]).padStart(6, "0")}`; }

/* the 2025 reinsurance programme */
const PROGRAMME = {
  cat: { lines: ["household", "commercial"], retention: 12.5e6, layers: [{ name: "Layer 1", limit: 17.5e6, attach: 12.5e6, rol: 0.18 }, { name: "Layer 2", limit: 30e6, attach: 30e6, rol: 0.075 }, { name: "Layer 3", limit: 40e6, attach: 60e6, rol: 0.032 }], reinstatements: "one at 100% additional premium", retention2024: 10e6, hours: 72 },
  perRisk: { lines: ["commercial"], limit: 4e6, attach: 1e6, premium: 1.1e6 },
  motor: { lines: ["motor"], layers: [{ limit: 1.5e6, attach: 1e6, premium: 2.2e6 }, { limit: 7.5e6, attach: 2.5e6, premium: 0.9e6 }, { limit: Infinity, attach: 10e6, premium: 0.35e6 }] },
  liability: { lines: ["liability"], limit: 4e6, attach: 1e6, premium: 0.85e6 },
  marineQs: { lines: ["marine"], share: 0.4, cedingCommission: 0.275 },
  reinsurers: [["Halvard Re SE", 0.35, 1], ["Northcote Reinsurance Ltd", 0.25, 1], ["Cairnmore Re AG", 0.25, 2], ["Vantaa Mutual Re", 0.15, 2]],
};
for (const l of PROGRAMME.cat.layers) l.premium = round(l.limit * l.rol);
/* per claim recoveries (2025 programme, applied to accident year 2025; earlier years by the same structure) */
const layered = (x, attach, limit) => Math.max(0, Math.min(x - attach, limit));
for (const c of claims) {
  let rec = 0;
  if (c.line === "commercial") rec = layered(c.ultimate, PROGRAMME.perRisk.attach, PROGRAMME.perRisk.limit);
  if (c.line === "motor") rec = sum(PROGRAMME.motor.layers.map((l) => layered(c.ultimate, l.attach, l.limit)));
  if (c.line === "liability") rec = layered(c.ultimate, PROGRAMME.liability.attach, PROGRAMME.liability.limit);
  if (c.line === "marine") rec = c.ultimate * PROGRAMME.marineQs.share;
  c.recovery = round(rec, 2);
}
const stormClaims = claims.filter((c) => c.event === "STORM-FENNICK");
const stormGross = sum(stormClaims.map((c) => c.ultimate)), stormPerRisk = sum(stormClaims.map((c) => c.recovery));
/* the storm as booked at the year end: incurred and 2% for claims still to be reported or reopened; the catastrophe
   programme responds to the booked loss net of the per-risk recoveries that inure to its benefit */
const STORM_IBNR = 0.02;
const stormBooked = round(sum(stormClaims.map((c) => at(c, yearEnd(2025)).incurred)) * (1 + STORM_IBNR));
const stormSubject = stormBooked - stormPerRisk;
const stormLayers = PROGRAMME.cat.layers.map((l) => { const rec = layered(stormSubject, l.attach, l.limit); return { name: l.name, limit: l.limit, attach: l.attach, premium: l.premium, recovery: round(rec), reinstatement: round((l.premium * rec) / l.limit) }; });
const stormCat = sum(stormLayers.map((l) => l.recovery)), stormRip = sum(stormLayers.map((l) => l.reinstatement));
/* the cat recovery spread over the storm claims, in proportion to their net of per-risk */
for (const c of stormClaims) c.recovery = round(c.recovery + (stormCat * (c.ultimate - c.recovery)) / (stormGross - stormPerRisk), 2);

/* valuation: by line and accident year, at a date */
function valuation(t, filter = () => true) {
  const out = {};
  for (const k of LINES) {
    out[k] = {};
    for (const y of YEARS) {
      const cs = claims.filter((c) => c.line === k && new Date(c.occurred).getUTCFullYear() === y && c.occurred <= t && filter(c));
      const v = cs.map((c) => at(c, t));
      out[k][y] = { reported: v.filter((x) => x.reported).length, open: v.filter((x) => x.open).length, paid: sum(v.map((x) => x.paid)), reserve: sum(v.map((x) => x.reserve)), incurred: sum(v.map((x) => x.incurred)), ultimate: sum(cs.map((c) => c.ultimate)), recovery: sum(cs.map((c) => c.recovery)), recPaid: sum(cs.map((c, i) => (c.ultimate ? (c.recovery * v[i].paid) / c.ultimate : 0))) };
    }
  }
  return out;
}

/* triangles: cumulative paid and incurred by accident year and development year, at each year end; the storm apart */
const exStorm = (c) => c.event !== "STORM-FENNICK";
const triangles = {};
for (const k of LINES) {
  triangles[k] = { paid: {}, incurred: {}, counts: {} };
  for (const y of YEARS) {
    triangles[k].paid[y] = []; triangles[k].incurred[y] = []; triangles[k].counts[y] = [];
    for (let dev = 0; y + dev <= 2025; dev++) {
      const t = yearEnd(y + dev), cs = claims.filter((c) => c.line === k && new Date(c.occurred).getUTCFullYear() === y && exStorm(c)), v = cs.map((c) => at(c, t));
      triangles[k].paid[y].push(round(sum(v.map((x) => x.paid))));
      triangles[k].incurred[y].push(round(sum(v.map((x) => x.incurred))));
      triangles[k].counts[y].push(v.filter((x) => x.reported).length);
    }
  }
}
/* chain ladder on a triangle cut at a year end: volume-weighted factors, a tail where the line is long */
const TAIL = { motor: 1.035, household: 1.0, commercial: 1.005, liability: 1.06, marine: 1.0 };
function chainLadder(tri, last, k) {
  const ays = YEARS.filter((y) => y <= last);
  const cell = (y, dev) => (y + dev <= last ? tri[y][dev] : undefined);
  const factors = [];
  for (let dev = 0; dev < ays.length - 1; dev++) {
    const pairs = ays.filter((y) => cell(y, dev + 1) !== undefined);
    const num = sum(pairs.map((y) => cell(y, dev + 1))), den = sum(pairs.map((y) => cell(y, dev)));
    factors.push(den ? num / den : 1);
  }
  const ult = {};
  for (const y of ays) {
    const dev = last - y;
    let f = TAIL[k];
    for (let j = dev; j < factors.length; j++) f *= factors[j];
    ult[y] = cell(y, dev) * f;
  }
  return { factors: factors.map((x) => round(x, 4)), tail: TAIL[k], ult };
}

/* the storm's estimates as the year went on: incurred and a falling margin for claims not yet reported or reopened */
const stormAt = (t) => { const v = stormClaims.map((c) => at(c, t)); return { reported: v.filter((x) => x.reported).length, open: v.filter((x) => x.open).length, paid: sum(v.map((x) => x.paid)), incurred: sum(v.map((x) => x.incurred)) }; };

/* each estimate is what was known that day: incurred, the claims still expected (the count not yet reported at the
   average reported so far) and a margin on open reserves that falls as claims close */
const stormEstimates = [["2025-02-14", 0.06], ["2025-03-31", 0.04], ["2025-06-30", 0.03], ["2025-09-30", 0.02], ["2025-12-31", 0]].map(([when, margin]) => {
  const s = stormAt(d(when) + DAY - 1), expected = Math.round(stormClaims.length * (when === "2025-02-14" ? 1.04 : 1));
  const unreported = Math.max(0, expected - s.reported) * (s.incurred / Math.max(1, s.reported));
  const estimate = when === "2025-12-31" ? stormBooked : s.incurred + unreported + margin * (s.incurred - s.paid);
  /* what the estimate meant net, as the reinsurance and finance teams would have worked it out that day */
  const gross = round(estimate, -4), perRisk = stormPerRisk * (gross / stormBooked), subject = gross - perRisk;
  const layers = PROGRAMME.cat.layers.map((l) => { const rec = layered(subject, l.attach, l.limit); return { recovery: rec, rip: (l.premium * rec) / l.limit }; });
  const net = gross - perRisk - sum(layers.map((x) => x.recovery)) + sum(layers.map((x) => x.rip));
  return { date: when, grossEstimate: gross, reported: s.reported, open: s.open, paid: round(s.paid), incurred: round(s.incurred), catastropheRecoveryEstimate: round(sum(layers.map((x) => x.recovery)), -4), reinstatementPremiumEstimate: round(sum(layers.map((x) => x.rip)), -4), netEstimate: round(net, -4), netAfterTaxEstimate: round(net * (1 - 0.125), -4) };
});
const STORM_MODEL = { date: "2025-02-05", low: 34e6, central: 41e6, high: 52e6, source: "catastrophe model run on the in-force exposure, the storm's footprint as observed" };

/* reserves booked at a year end, by line: case reserves, and IBNR by chain ladder on incurred for the older accident
   years; for the latest accident year of the lines that develop over years, by Bornhuetter-Ferguson with the plan's
   loss ratio as the a priori, so that one year's early large claims are not multiplied by the development factors; the
   storm by its own estimate */
const BF_LINES = ["motor", "liability", "commercial"];
function reserves(last) {
  const out = {}, t = yearEnd(last), val = valuation(t), valEx = valuation(t, exStorm);
  for (const k of LINES) {
    const cl = chainLadder(triangles[k].incurred, last, k);
    const rows = {};
    for (const y of YEARS.filter((x) => x <= last)) {
      const v = val[k][y], ve = valEx[k][y], stormInc = v.incurred - ve.incurred;
      let ibnrEx = Math.max(0, cl.ult[y] - ve.incurred);
      if (y === last && BF_LINES.includes(k)) { const cdf = cl.ult[y] / (ve.incurred || 1); ibnrEx = Math.max(0, (1 - 1 / cdf) * P[k].lr[YEARS.indexOf(y)] * earned(k, y)); }
      const ibnrStorm = stormInc ? stormInc * STORM_IBNR : 0;
      const ultimate = ve.incurred + ibnrEx + stormInc + ibnrStorm;
      const recShare = v.ultimate ? v.recovery / v.ultimate : 0;
      rows[y] = { reported: v.reported, open: v.open, paid: round(v.paid), caseReserve: round(v.reserve), ibnr: round(ibnrEx + ibnrStorm), incurred: round(v.incurred), ultimate: round(ultimate), outstanding: round(v.reserve + ibnrEx + ibnrStorm), riOutstanding: round(recShare * (v.reserve + ibnrEx + ibnrStorm)), riPaid: round(v.recPaid) };
    }
    out[k] = { factors: cl.factors, tail: cl.tail, method: BF_LINES.includes(k) ? `chain ladder on incurred; Bornhuetter-Ferguson for accident year ${last}` : "chain ladder on incurred", aPrioriLossRatio: P[k].lr[YEARS.indexOf(last)], byYear: rows };
  }
  return out;
}
const RES = { 2023: reserves(2023), 2024: reserves(2024), 2025: reserves(2025) };

/* discounting and the risk adjustment (IFRS 17), by line: the outstanding's mean term at the year's flat-equivalent rate */
const RATE = { 2023: 0.0295, 2024: 0.027, 2025: 0.0245 };
const pv = (k, y) => (1 + RATE[y]) ** -P[k].duration;
const lic = (k, y) => { const o = sum(Object.values(RES[y][k].byYear).map((r) => r.outstanding)), ri = sum(Object.values(RES[y][k].byYear).map((r) => r.riOutstanding)); return { undiscounted: o, pv: o * pv(k, y), ra: o * pv(k, y) * P[k].ra, riPv: ri * pv(k, y), riRa: ri * pv(k, y) * P[k].ra * 0.9 }; };

/* expenses (EUR): staff from the headcount; acquisition is commission plus the share of costs that win business */
const HEADCOUNT = [
  // function, Dublin, Cork, Rotterdam, average cost per FTE (salary and employer's costs), hires, leavers
  ["Underwriting", 58, 6, 10, 96000, 9, 7],
  ["Claims", 22, 176, 30, 64000, 41, 37],
  ["Distribution and customer service", 88, 18, 6, 56000, 26, 24],
  ["Finance", 37, 0, 4, 92000, 5, 4],
  ["Actuarial", 18, 0, 0, 118000, 3, 2],
  ["Risk, compliance and internal audit", 20, 0, 2, 104000, 4, 3],
  ["Information technology", 86, 6, 4, 101000, 14, 11],
  ["People", 12, 2, 0, 79000, 2, 2],
  ["Executive office", 11, 0, 1, 168000, 1, 1],
];
const staffCost = sum(HEADCOUNT.map((h) => (h[1] + h[2] + h[3]) * h[4]));
const OTHER_EXPENSES = { "IT and software": 10.1e6, Premises: 3.6e6, "Professional fees": 2.6e6, "Regulatory levies and fees": 1.7e6, Marketing: 3.6e6, "Print, post and communications": 1.3e6, Other: 1.1e6 };
const writtenYear = (k, y) => sum(written[k][y]);
const commission = (k, y) => writtenYear(k, y) * P[k].broker * (k === "commercial" ? P[k].comm * (1 - P[k].nl) + 0.175 * P[k].nl : P[k].comm);
const totalExpenses = staffCost + sum(Object.values(OTHER_EXPENSES));
const ALLOC = { acquisition: 0.34, claimsHandling: 0.31, attributableAdmin: 0.27, nonAttributable: 0.08 };

/* the year's IFRS 17 figures, by line and in total */
function ifrs17(y) {
  const by = {};
  for (const k of LINES) {
    const rev = earned(k, y), acqCash = commission(k, y) + totalExpenses * ALLOC.acquisition * (writtenYear(k, y) / sum(LINES.map((x) => writtenYear(x, y))));
    const acqAmort = acqCash * (rev / writtenYear(k, y));
    const share = rev / sum(LINES.map((x) => earned(x, y)));
    const paid = sum(Object.values(RES[y][k].byYear).map((r) => r.paid)) - (RES[y - 1] ? sum(Object.values(RES[y - 1][k].byYear).map((r) => r.paid)) : 0);
    const L1 = lic(k, y), L0 = lic(k, y - 1), lic1 = L1.pv + L1.ra, lic0 = L0.pv + L0.ra;
    const unwind = lic0 * RATE[y - 1], rateEffect = L1.undiscounted * (pv(k, y) - (1 + RATE[y - 1]) ** -P[k].duration) * (1 + P[k].ra);
    const ifie = unwind + rateEffect;
    const claimsIncurred = paid + (lic1 - lic0) - ifie;
    /* prior years: the change in ultimates of accident years before y, between the two year ends */
    const prior = sum(YEARS.filter((a) => a < y).map((a) => RES[y][k].byYear[a].ultimate - RES[y - 1][k].byYear[a].ultimate));
    const handling = totalExpenses * ALLOC.claimsHandling * share, admin = totalExpenses * ALLOC.attributableAdmin * share;
    /* reinsurance held: the premiums allocated (XoL earned evenly; the marine quota share on earned premium less its
       ceding commission; the reinstatement premium in the storm's year) and the amounts recovered */
    let riPremium = 0;
    if (k === "commercial") riPremium = PROGRAMME.perRisk.premium + sum(PROGRAMME.cat.layers.map((l) => l.premium)) * 0.48 + (y === 2025 ? stormRip * 0.42 : 0);
    if (k === "household") riPremium = sum(PROGRAMME.cat.layers.map((l) => l.premium)) * 0.52 + (y === 2025 ? stormRip * 0.58 : 0);
    if (k === "motor") riPremium = sum(PROGRAMME.motor.layers.map((l) => l.premium));
    if (k === "liability") riPremium = PROGRAMME.liability.premium;
    if (k === "marine") riPremium = rev * PROGRAMME.marineQs.share * (1 - PROGRAMME.marineQs.cedingCommission);
    riPremium *= y === 2025 ? 1 : 0.94;
    const riPaid = RES[y][k] ? sum(Object.values(RES[y][k].byYear).map((r) => r.riPaid)) - (RES[y - 1] ? sum(Object.values(RES[y - 1][k].byYear).map((r) => r.riPaid)) : 0) : 0;
    const riLic1 = L1.riPv + L1.riRa, riLic0 = L0.riPv + L0.riRa;
    const riRecovered = riPaid + (riLic1 - riLic0) - riLic0 * RATE[y - 1];
    const ise = claimsIncurred + handling + admin + acqAmort;
    by[k] = { revenue: rev, claimsIncurred, priorYear: prior, handling, admin, acqAmort, acqCash, ise, riPremium, riRecovered, riNet: riPremium - riRecovered, result: rev - ise - (riPremium - riRecovered), ifie, riFinance: riLic0 * RATE[y - 1], paid, lic0, lic1, riLic0, riLic1, written: writtenYear(k, y), uprEnd: upr(k, y), uprStart: upr(k, y - 1) || 0 };
  }
  const tot = (f) => sum(LINES.map((k) => by[k][f]));
  return { by, tot };
}
const F = { 2024: ifrs17(2024), 2025: ifrs17(2025) };

/* investments, the rest of the profit and loss account, the balance sheet by the year's changes */
const INVEST = { 2023: { bonds: 432e6, funds: 31e6 }, yieldBonds: { 2024: 0.0268, 2025: 0.0291 }, yieldFunds: { 2024: 0.041, 2025: 0.037 }, ociMove: { 2024: 6.4e6, 2025: 3.1e6 } };
const TAX = 0.125;
function pnl(y) {
  const f = F[y], isr = f.tot("revenue") - f.tot("ise") - f.tot("riNet");
  const invIncome = 0; /* the balance sheet loop sets it from the opening investments */
  return { revenue: f.tot("revenue"), ise: f.tot("ise"), riNet: f.tot("riNet"), isr, invIncome, ifie: f.tot("ifie"), riFinance: f.tot("riFinance"), other: totalExpenses * ALLOC.nonAttributable };
}
const BS = { 2023: null };
const DIVIDEND = { 2024: 9e6, 2025: 0 };
const opening2023 = { cash: 41e6, bonds: INVEST[2023].bonds, funds: INVEST[2023].funds, ociReserve: -4.2e6, shareCapital: 120e6, sharePremium: 35e6, retained: 0 };
const PL = {};
const state = { ...opening2023 };
/* the balances at the end of 2023 that the PAA keeps: LRC (UPR less deferred acquisition and premiums receivable), LIC */
const receivable = (y) => sum(LINES.map((k) => writtenYear(k, y))) * 0.085;
const lrc = (y) => sum(LINES.map((k) => upr(k, y))) * (1 - 0.19) - receivable(y);
const licTotal = (y) => sum(LINES.map((k) => lic(k, y).pv + lic(k, y).ra));
const riAsset = (y) => sum(LINES.map((k) => lic(k, y).riPv + lic(k, y).riRa)) + upr("marine", y) * PROGRAMME.marineQs.share * (1 - PROGRAMME.marineQs.cedingCommission);
const OTHER = { 2023: { intangibles: 21.4e6, ppe: 18.2e6, otherAssets: 14.6e6, otherLiabilities: 31.8e6, lease: 16.9e6 }, 2024: { intangibles: 29.7e6, ppe: 17.1e6, otherAssets: 15.3e6, otherLiabilities: 33.4e6, lease: 15.6e6 }, 2025: { intangibles: 41.9e6, ppe: 16.4e6, otherAssets: 16.8e6, otherLiabilities: 35.9e6, lease: 14.2e6 } };
/* the end of 2023: retained earnings as the balance */
{
  const y = 2023, o = OTHER[y];
  const assets = state.cash + state.bonds + state.funds + riAsset(y) + o.intangibles + o.ppe + o.otherAssets + receivable(y) * 0;
  const liabilities = lrc(y) + licTotal(y) + o.otherLiabilities + o.lease;
  state.retained = assets - liabilities - state.shareCapital - state.sharePremium - state.ociReserve;
  BS[y] = { cash: state.cash, bonds: state.bonds, funds: state.funds, riAsset: riAsset(y), intangibles: o.intangibles, ppe: o.ppe, otherAssets: o.otherAssets, lrc: lrc(y), lic: licTotal(y), otherLiabilities: o.otherLiabilities, lease: o.lease, shareCapital: state.shareCapital, sharePremium: state.sharePremium, retained: state.retained, ociReserve: state.ociReserve };
}
for (const y of [2024, 2025]) {
  const prev = BS[y - 1], p = pnl(y), o = OTHER[y];
  p.invIncome = prev.bonds * INVEST.yieldBonds[y] + prev.funds * INVEST.yieldFunds[y];
  p.netFinance = p.invIncome - p.ifie + p.riFinance;
  p.pbt = p.isr + p.netFinance - p.other;
  /* a loss gives a tax credit: the trading loss is carried forward against future profits (a deferred tax asset) */
  p.tax = p.pbt * TAX;
  p.profit = p.pbt - p.tax;
  PL[y] = p;
  const retained = prev.retained + p.profit - DIVIDEND[y], oci = prev.ociReserve + INVEST.ociMove[y] * (1 - TAX);
  /* the investments grow by their income reinvested and the OCI movement; the cash is what the books leave */
  const bonds = prev.bonds * (1 + INVEST.yieldBonds[y] * 0.6) + INVEST.ociMove[y], funds = prev.funds * (1 + INVEST.yieldFunds[y] * 0.5);
  const liabilities = lrc(y) + licTotal(y) + o.otherLiabilities + o.lease;
  const equity = prev.shareCapital + prev.sharePremium + retained + oci;
  const cash = liabilities + equity - (bonds + funds + riAsset(y) + o.intangibles + o.ppe + o.otherAssets);
  BS[y] = { cash, bonds, funds, riAsset: riAsset(y), intangibles: o.intangibles, ppe: o.ppe, otherAssets: o.otherAssets, lrc: lrc(y), lic: licTotal(y), otherLiabilities: o.otherLiabilities, lease: o.lease, shareCapital: prev.shareCapital, sharePremium: prev.sharePremium, retained, ociReserve: oci };
}

/* Solvency II: best estimate (claims provision as the IFRS 17 PV without RA, premium provision on the unexpired risk
   less future premiums), risk margin by cost of capital on a projected SCR; own funds; SCR by the standard formula's
   modules. The premium and reserve risk standard deviations are those of Annex II to Delegated Regulation 2015/35 for
   the segments named; the correlations between segments are taken at 0.25 throughout, a simplification of Annex IV. */
const SIGMA = { motor: [0.1, 0.09], household: [0.08, 0.1], commercial: [0.08, 0.1], liability: [0.14, 0.11], marine: [0.15, 0.11] };
function solvency(y) {
  const be = {}, f = F[y] || null;
  for (const k of LINES) {
    const L = lic(k, y), claimsProv = L.pv, riClaims = L.riPv;
    const lr = P[k].lr[YEARS.indexOf(y)] + (k === "household" ? 0.04 : 0);
    const premProv = upr(k, y) * (lr + 0.12) - writtenYear(k, y) * 0.085 * (writtenYear(k, y) / sum(LINES.map((x) => writtenYear(x, y)))) * 0;
    const vPrem = f ? f.by[k].written * 1.02 : writtenYear(k, y), vRes = L.pv - L.riPv;
    be[k] = { claims: claimsProv, premium: premProv, riClaims, riPremium: k === "marine" ? premProv * PROGRAMME.marineQs.share : 0, vPrem, vRes };
  }
  let s2 = 0; const segs = LINES.map((k) => { const v = be[k].vPrem + be[k].vRes, sg = Math.sqrt((SIGMA[k][0] * be[k].vPrem) ** 2 + (SIGMA[k][1] * be[k].vRes) ** 2 + SIGMA[k][0] * be[k].vPrem * SIGMA[k][1] * be[k].vRes) / v; return [v, sg]; });
  for (let i = 0; i < segs.length; i++) for (let j = 0; j < segs.length; j++) s2 += (i === j ? 1 : 0.25) * segs[i][0] * segs[i][1] * segs[j][0] * segs[j][1];
  const premRes = 3 * Math.sqrt(s2);
  /* catastrophe: the 1-in-200 windstorm net of the catastrophe programme (retention and reinstatement), and man-made */
  const pml200 = y === 2025 ? 92e6 : 88e6, retention = y === 2025 ? PROGRAMME.cat.retention : PROGRAMME.cat.retention2024;
  const natCat = retention + sum(PROGRAMME.cat.layers.map((l) => (l.premium * layered(pml200, l.attach, l.limit)) / l.limit)) + Math.max(0, pml200 - 100e6);
  const manMade = 6.8e6;
  const cat = Math.sqrt(natCat ** 2 + manMade ** 2);
  const nonLife = Math.sqrt(premRes ** 2 + cat ** 2 + 2 * 0.25 * premRes * cat);
  const b = BS[y];
  const market = Math.sqrt((b.bonds * 0.031) ** 2 + (b.bonds * 0.012) ** 2 + (b.funds * 0.42) ** 2 + 2 * 0.5 * b.bonds * 0.031 * b.funds * 0.42);
  const recoverables = sum(LINES.map((k) => be[k].riClaims + be[k].riPremium));
  const counterparty = Math.sqrt((0.035 * (recoverables + b.cash)) ** 2 + (0.15 * receivable(y)) ** 2);
  const C = [[1, 0.25, 0.25], [0.25, 1, 0.5], [0.25, 0.5, 1]], v = [market, counterparty, nonLife];
  let bscr2 = 0; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) bscr2 += C[i][j] * v[i] * v[j];
  const bscr = Math.sqrt(bscr2);
  const op = Math.min(0.3 * bscr, 0.03 * sum(LINES.map((k) => earned(k, y))));
  const lacDt = -0.5 * TAX * (bscr + op);
  const scr = bscr + op + lacDt;
  const beNet = sum(LINES.map((k) => be[k].claims + be[k].premium - be[k].riClaims - be[k].riPremium));
  const riskMargin = 0.06 * (scr - market) * 2.1;
  const tp = sum(LINES.map((k) => be[k].claims + be[k].premium)) + riskMargin;
  /* own funds: IFRS equity less intangibles, with technical provisions and recoverables at Solvency II value, and the
     deferred tax on the difference; less any foreseeable dividend */
  const ifrsEquity = b.shareCapital + b.sharePremium + b.retained + b.ociReserve;
  const tpDiff = b.lrc + b.lic - tp, riDiff = recoverables - b.riAsset;
  const ownFunds = ifrsEquity - b.intangibles + (tpDiff + riDiff) * (1 - TAX) - (DIVIDEND[y + 1] || 0);
  /* MCR: the corridor of 25% to 45% of the SCR on a linear charge on net best estimates and net written premium */
  const linear = sum(LINES.map((k) => 0.09 * Math.max(0, be[k].claims - be[k].riClaims) + 0.1 * (writtenYear(k, y) * (k === "marine" ? 1 - PROGRAMME.marineQs.share : 1))));
  const mcr = Math.min(Math.max(linear, 0.25 * scr), 0.45 * scr);
  return { be, beNet, riskMargin, tp, recoverables, premRes, natCat, manMade, cat, nonLife, market, counterparty, bscr, op, lacDt, scr, ownFunds, ratio: ownFunds / scr, mcr, mcrRatio: ownFunds / mcr, pml200, linear, tpDiff, riDiff, ifrsEquity };
}
const S = { 2024: solvency(2024), 2025: solvency(2025) };

/* Project Larch, the policy administration system: monthly earned value (PMI), in EUR thousands */
const LARCH = { bac: 18400, start: "2024-04", plannedEnd: "2026-03", months: [] };
{
  const planned = [380, 520, 640, 700, 760, 780, 820, 840, 860, 880, 900, 910, 920, 930, 900, 880, 860, 820, 780, 720, 640, 560, 460, 320];
  const scale = LARCH.bac / sum(planned);
  let pv = 0, ev = 0, ac = 0;
  for (let i = 0; i < 21; i++) {
    const month = new Date(Date.UTC(2024, 3 + i, 1)).toISOString().slice(0, 7);
    pv += planned[i] * scale;
    const perf = i < 6 ? 0.97 : i < 12 ? 0.9 : 0.86;
    ev += planned[i] * scale * perf * (i > 16 ? 1.04 : 1);
    ac += planned[i] * scale * perf * (i < 8 ? 1.04 : 1.12);
    if (month >= "2025-01") LARCH.months.push({ month, pv: round(pv), ev: round(ev), ac: round(ac), cpi: round(ev / ac, 2), spi: round(ev / pv, 2), eac: round(LARCH.bac / (ev / ac)) });
  }
}

/* the general ledger at the year end: a chart of accounts, and the trial balance from the statements */
function trialBalance(y) {
  const b = BS[y], p = PL[y], f = F[y];
  const rows = [
    ["1000", "Cash at bank", b.cash], ["1100", "Debt securities at FVOCI", b.bonds], ["1150", "Investment funds at FVTPL", b.funds], ["1300", "Reinsurance contract assets", b.riAsset], ["1500", "Intangible assets (software)", b.intangibles], ["1600", "Property, equipment and right-of-use assets", b.ppe], ["1800", "Other assets", b.otherAssets],
    ["2100", "Insurance contract liabilities: liability for remaining coverage", -b.lrc], ["2200", "Insurance contract liabilities: liability for incurred claims", -b.lic], ["2600", "Other liabilities", -b.otherLiabilities], ["2700", "Lease liabilities", -b.lease],
    ["3000", "Share capital", -b.shareCapital], ["3100", "Share premium", -b.sharePremium], ["3200", "Retained earnings (opening, after dividends)", -(b.retained - p.profit)], ["3300", "FVOCI reserve", -b.ociReserve],
    ["4000", "Insurance revenue", -p.revenue], ["5000", "Insurance service expenses: claims incurred", f.tot("claimsIncurred")], ["5100", "Insurance service expenses: claims handling", f.tot("handling")], ["5200", "Insurance service expenses: attributable administration", f.tot("admin")], ["5300", "Insurance service expenses: amortisation of acquisition cash flows", f.tot("acqAmort")],
    ["5500", "Allocation of reinsurance premiums", f.tot("riPremium")], ["5600", "Amounts recovered from reinsurance", -f.tot("riRecovered")],
    ["6000", "Net investment income", -p.invIncome], ["6100", "Insurance finance expenses", p.ifie], ["6200", "Reinsurance finance income", -p.riFinance], ["7000", "Other operating expenses (non-attributable)", p.other], ["8000", "Income tax expense", p.tax],
  ];
  return rows.map(([code, name, v]) => [code, name, round(v, 2)]);
}

/* checks: the books must tie before anything is written */
const problems = [];
const check = (ok, what) => { if (!ok) problems.push(what); };
for (const y of [2024, 2025]) {
  const b = BS[y], assets = b.cash + b.bonds + b.funds + b.riAsset + b.intangibles + b.ppe + b.otherAssets, liab = b.lrc + b.lic + b.otherLiabilities + b.lease, eq = b.shareCapital + b.sharePremium + b.retained + b.ociReserve;
  check(Math.abs(assets - liab - eq) < 1, `balance sheet ${y}: assets ${assets} = liabilities ${liab} + equity ${eq}`);
  check(b.cash > 5e6, `cash ${y} positive and plausible: ${b.cash}`);
  check(Math.abs(sum(trialBalance(y).map((r) => r[2]))) < 1, `trial balance ${y} nets to zero: ${sum(trialBalance(y).map((r) => r[2]))}`);
}
for (const k of LINES) for (const y of YEARS) check(triangles[k].incurred[y].at(-1) === round(sum(claims.filter((c) => c.line === k && new Date(c.occurred).getUTCFullYear() === y && exStorm(c)).map((c) => at(c, yearEnd(2025)).incurred))), `triangle ${k} ${y} latest diagonal`);
check(Math.abs(stormCat - sum(stormLayers.map((l) => l.recovery))) < 1, "storm recovery is the layers' sum");
check(S[2025].ratio > 1.3 && S[2025].ratio < S[2024].ratio, `solvency ratio 2025 ${S[2025].ratio} below 2024 ${S[2024].ratio} and above 130%`);
if (problems.length) { console.error("the books do not tie:\n- " + problems.join("\n- ")); process.exit(1); }

/* identifiers */
const COMPANY = {
  name: "Kestrelmoor Insurance DAC", lei: lei("KM0000IE7Q3D5XN2W8"), croNumber: "618427", centralBankRef: "C418772",
  registeredOffice: "4 Gannet Quay, Dublin 2, Ireland", branch: { name: "Kestrelmoor Insurance DAC, Netherlands branch", address: "Maaskade 211, 3071 Rotterdam, Netherlands", kvk: "84471902", locode: "NLRTM" },
  accounts: [
    { purpose: "Premium collection (EUR)", iban: ibanPrint(iban("IE", "KMOR" + "990214" + "40271855")), bic: "KMORIE2D", bank: "Kestrel Mercantile Bank plc (fictional)" },
    { purpose: "Claims payments (EUR)", iban: ibanPrint(iban("IE", "KMOR" + "990214" + "40271863")), bic: "KMORIE2D", bank: "Kestrel Mercantile Bank plc (fictional)" },
    { purpose: "Netherlands branch operating (EUR)", iban: ibanPrint(iban("NL", "KMRB" + "0418822907")), bic: "KMRBNL2R", bank: "Maasbank Rotterdam N.V. (fictional)" },
  ],
  domain: "kestrelmoor.example",
};

/* what documents may quote: in EUR, rounded as a report would round them */
const lineRows = (y) => Object.fromEntries(LINES.map((k) => [k, { name: P[k].name, solvencyIILob: P[k].lob, policies: policiesIn(k, y), grossWrittenPremium: round(writtenYear(k, y)), insuranceRevenue: round(F[y].by[k].revenue), claimsIncurred: round(F[y].by[k].claimsIncurred), priorYearDevelopment: round(F[y].by[k].priorYear), lossRatio: round(F[y].by[k].claimsIncurred / F[y].by[k].revenue, 4), expenseRatio: round((F[y].by[k].handling + F[y].by[k].admin + F[y].by[k].acqAmort) / F[y].by[k].revenue, 4), netReinsuranceExpense: round(F[y].by[k].riNet), combinedRatio: round((F[y].by[k].ise + F[y].by[k].riNet) / F[y].by[k].revenue, 4), insuranceServiceResult: round(F[y].by[k].result), commission: round(commission(k, y)) }]));
const statement = (y) => { const p = PL[y]; return { insuranceRevenue: round(p.revenue), insuranceServiceExpenses: round(-p.ise), netExpenseFromReinsurance: round(-p.riNet), insuranceServiceResult: round(p.isr), netInvestmentIncome: round(p.invIncome), insuranceFinanceExpenses: round(-p.ifie), reinsuranceFinanceIncome: round(p.riFinance), netFinancialResult: round(p.netFinance), otherOperatingExpenses: round(-p.other), profitBeforeTax: round(p.pbt), incomeTax: round(-p.tax), profitForTheYear: round(p.profit), combinedRatio: round((p.ise + p.riNet) / p.revenue, 4) }; };
const balance = (y) => Object.fromEntries(Object.entries(BS[y]).map(([k2, v]) => [k2, round(v)]));
/* the Solvency II balance sheet (S.02.01.02): IFRS values with intangibles at nil, technical provisions and
   reinsurance recoverables at Solvency II value, and the deferred tax on the differences; its excess of assets over
   liabilities is the own funds (no foreseeable dividend) */
function siiBalance(y) {
  const s = S[y], b = BS[y], dtl = TAX * (s.tpDiff + s.riDiff);
  const assets = { intangibleAssets: 0, propertyPlantAndEquipmentForOwnUse: b.ppe, governmentBonds: b.bonds * 0.58, corporateBonds: b.bonds * 0.42, collectiveInvestmentUndertakings: b.funds, reinsuranceRecoverables: s.recoverables, cashAndCashEquivalents: b.cash, otherAssets: b.otherAssets };
  const liabilities = { bestEstimate: s.tp - s.riskMargin, riskMargin: s.riskMargin, deferredTaxLiabilities: dtl, financialLiabilities: b.lease, otherLiabilities: b.otherLiabilities };
  const totalAssets = sum(Object.values(assets)), totalLiabilities = sum(Object.values(liabilities));
  return { ...Object.fromEntries(Object.entries(assets).map(([k2, v]) => [k2, round(v)])), totalAssets: round(totalAssets), technicalProvisionsNonLife: round(s.tp), ...Object.fromEntries(Object.entries(liabilities).map(([k2, v]) => [k2, round(v)])), totalLiabilities: round(totalLiabilities), excessOfAssetsOverLiabilities: round(totalAssets - totalLiabilities) };
}
/* S.05.01.02 by Solvency II line of business: private motor split into motor vehicle liability (injury, and damage to
   third parties' vehicles) and other motor (own damage, theft, fire, glass), by the year's claims; household and
   commercial property together as fire and other damage to property */
function byLob(y) {
  const motorClaims = claims.filter((c) => c.line === "motor" && new Date(c.occurred).getUTCFullYear() === y);
  const mvl = (c) => c.kind === "injury" || c.cause === "Collision with third-party vehicle";
  const mvlShare = sum(motorClaims.filter(mvl).map((c) => c.ultimate)) / sum(motorClaims.map((c) => c.ultimate));
  const f = F[y].by, part = (k, field, share = 1) => f[k][field] * share;
  /* premiums and expenses split by the premium share; claims by the claims' own share (parts: [line, premium share, claims share]) */
  const lob = (parts) => { const g = (field) => sum(parts.map(([k, sh, csh]) => part(k, field, /claims|riRecovered/i.test(field) ? csh ?? sh : sh))); return { premiumsWrittenGross: round(g("written")), premiumsWrittenReinsurersShare: round(g("riPremium")), premiumsEarnedGross: round(g("revenue")), premiumsEarnedReinsurersShare: round(g("riPremium")), claimsIncurredGross: round(g("claimsIncurred")), claimsIncurredReinsurersShare: round(g("riRecovered")), expensesIncurred: round(g("handling") + g("admin") + g("acqAmort")) }; };
  return { motorVehicleLiabilityShareOfMotorClaims: round(mvlShare, 4), motorVehicleLiabilityShareOfMotorPremium: 0.55, lines: { "Motor vehicle liability insurance": lob([["motor", 0.55, mvlShare]]), "Other motor insurance": lob([["motor", 0.45, 1 - mvlShare]]), "Marine, aviation and transport insurance": lob([["marine", 1]]), "Fire and other damage to property insurance": lob([["household", 1], ["commercial", 1]]), "General liability insurance": lob([["liability", 1]]) } };
}
const solv = (y) => { const s = S[y]; return { ownFunds: round(s.ownFunds), scr: round(s.scr), mcr: round(s.mcr), solvencyRatio: round(s.ratio, 4), mcrRatio: round(s.mcrRatio, 4), technicalProvisions: round(s.tp), riskMargin: round(s.riskMargin), bestEstimateNet: round(s.beNet), reinsuranceRecoverables: round(s.recoverables), scrModules: { nonLifeUnderwriting: round(s.nonLife), premiumAndReserve: round(s.premRes), catastrophe: round(s.cat), naturalCatastrophe: round(s.natCat), manMadeCatastrophe: round(s.manMade), market: round(s.market), counterpartyDefault: round(s.counterparty), basicScr: round(s.bscr), operational: round(s.op), lossAbsorbingCapacityOfDeferredTaxes: round(s.lacDt) }, windstorm1in200Gross: s.pml200, mcrLinear: round(s.linear), balanceSheet: siiBalance(y), bestEstimateByLine: Object.fromEntries(LINES.map((k) => [k, { claimsProvision: round(s.be[k].claims), premiumProvision: round(s.be[k].premium), reinsuranceRecoverable: round(s.be[k].riClaims + s.be[k].riPremium) }])) }; };

const facts = {
  about: "Facts of the fictional Kestrelmoor Insurance DAC, written by tools/fixtures/insurer/simulate.mjs. Amounts in EUR unless named otherwise. Documents quote only these.",
  asOf: "2025-12-31",
  company: COMPANY,
  portfolios: { 2024: lineRows(2024), 2025: lineRows(2025) },
  grossWrittenPremium: { 2024: round(sum(LINES.map((k) => writtenYear(k, 2024)))), 2025: round(sum(LINES.map((k) => writtenYear(k, 2025)))), byMonth2025: Object.fromEntries(LINES.map((k) => [k, written[k][2025]])) },
  motorRateIncrease: { effective: "2025-07-01", change: MOTOR_RATE_2025H2 - 1 },
  profitOrLoss: { 2024: statement(2024), 2025: statement(2025) },
  balanceSheet: { 2023: balance(2023), 2024: balance(2024), 2025: balance(2025) },
  dividends: { paidIn2024: DIVIDEND[2024], paidIn2025: DIVIDEND[2025], note: "The 2025 interim dividend was not declared after Storm Fennick." },
  ifrs17: { approach: "Premium allocation approach for all portfolios (IFRS 17 paragraph 53)", discountRateFlatEquivalent: RATE, riskAdjustmentConfidenceLevel: 0.75, riskAdjustmentShareOfPv: Object.fromEntries(LINES.map((k) => [k, P[k].ra])), lic: Object.fromEntries([2024, 2025].map((y) => [y, Object.fromEntries(LINES.map((k) => { const L = lic(k, y); return [k, { undiscounted: round(L.undiscounted), presentValue: round(L.pv), riskAdjustment: round(L.ra), reinsuranceShare: round(L.riPv + L.riRa) }]; }))])), lrcRollForward2025: { opening: round(BS[2024].lrc), premiumsWritten: round(sum(LINES.map((k) => writtenYear(k, 2025)))), insuranceRevenue: round(-PL[2025].revenue), acquisitionCashFlows: round(-F[2025].tot("acqCash")), amortisationOfAcquisitionCashFlows: round(F[2025].tot("acqAmort")), changeInPremiumsReceivable: round(-(receivable(2025) - receivable(2024))), closing: round(BS[2025].lrc) } },
  licRollForward2025: { basis: "Liability for incurred claims (present value and risk adjustment), IFRS 17 paragraph 100(c)", opening: round(BS[2024].lic), incurredClaimsCurrentYear: round(F[2025].tot("claimsIncurred") - F[2025].tot("priorYear")), changesRelatingToPastService: round(F[2025].tot("priorYear")), insuranceFinanceExpenses: round(F[2025].tot("ifie")), claimsPaid: round(-F[2025].tot("paid")), closing: round(BS[2025].lic) },
  commissionRates: { "Private motor (broker channel)": P.motor.comm, "Household (broker channel)": P.household.comm, "Commercial property (Ireland)": P.commercial.comm, "Commercial property (Netherlands)": 0.175, "SME liability": P.liability.comm, "Marine cargo": P.marine.comm },
  brokerShareOfPremium: Object.fromEntries(LINES.map((k) => [k, P[k].broker])),
  reserves: Object.fromEntries([2024, 2025].map((y) => [y, Object.fromEntries(LINES.map((k) => [k, RES[y][k]]))])),
  triangles: Object.fromEntries(LINES.map((k) => [k, { basis: "Cumulative EUR at 31 December of each development year, accident years 2021-2025, excluding Storm Fennick", paid: triangles[k].paid, incurred: triangles[k].incurred, reportedCounts: triangles[k].counts }])),
  expenses: { staffCost: round(staffCost), other: OTHER_EXPENSES, total: round(totalExpenses), allocation: ALLOC },
  headcount: { asOf: "2025-12-31", byFunction: HEADCOUNT.map(([fn, dub, cork, rtm, cost, hires, leavers]) => ({ function: fn, dublin: dub, cork, rotterdam: rtm, total: dub + cork + rtm, averageCostPerFte: cost, hires2025: hires, leavers2025: leavers })), total: sum(HEADCOUNT.map((h) => h[1] + h[2] + h[3])), hires: sum(HEADCOUNT.map((h) => h[5])), leavers: sum(HEADCOUNT.map((h) => h[6])) },
  reinsurance: { programme: { catastrophe: { retention: PROGRAMME.cat.retention, retention2024: PROGRAMME.cat.retention2024, hoursClause: PROGRAMME.cat.hours, reinstatements: PROGRAMME.cat.reinstatements, layers: PROGRAMME.cat.layers.map((l) => ({ name: l.name, limit: l.limit, attachment: l.attach, rateOnLine: l.rol, premium: l.premium })) }, perRisk: PROGRAMME.perRisk, motor: { layers: PROGRAMME.motor.layers.map((l) => ({ limit: Number.isFinite(l.limit) ? l.limit : "unlimited", attachment: l.attach, premium: l.premium })) }, liability: PROGRAMME.liability, marineQuotaShare: PROGRAMME.marineQs, panel: PROGRAMME.reinsurers.map(([name, share, cqs]) => ({ name, share, creditQualityStep: cqs })) } },
  events: {
    stormFennick: { name: STORM.name, dates: [STORM.start, STORM.end], modelledLoss: STORM_MODEL, claims: stormClaims.length, household: stormClaims.filter((c) => c.line === "household").length, commercial: stormClaims.filter((c) => c.line === "commercial").length, grossUltimate: stormBooked, perRiskRecovery: round(stormPerRisk), catastropheLayers: stormLayers, catastropheRecovery: round(stormCat), reinstatementPremium: round(stormRip), netCost: round(stormBooked - stormPerRisk - stormCat + stormRip), byCounty: Object.fromEntries(COUNTIES.map(([c]) => [c, { claims: stormClaims.filter((x) => x.county === c).length, gross: round(sum(stormClaims.filter((x) => x.county === c).map((x) => at(x, yearEnd(2025)).incurred)) * (1 + STORM_IBNR)) }])), estimates: stormEstimates, largest: stormClaims.map((c) => ({ c, incurred: at(c, yearEnd(2025)).incurred })).filter((x) => x.incurred >= 250000).sort((a, b) => b.incurred - a.incurred).map(({ c, incurred }) => ({ claim: c.id, county: c.county, cause: c.cause, grossIncurred: round(incurred) })) },
    rotterdamContainerFire: { date: "2025-08-19", claim: FIRE.id, gross: FIRE.ultimate, quotaShareRecovery: round(FIRE.recovery), net: round(FIRE.ultimate - FIRE.recovery), place: "Port of Rotterdam (UN/LOCODE NLRTM)" },
  },
  projectLarch: LARCH,
  solvency: { 2024: solv(2024), 2025: solv(2025) },
  premiumsClaimsExpensesByLob: { 2025: byLob(2025) },
  /* month by month in 2025, as the monthly packs and committees saw it: premium written and earned, claims notified, paid
     and incurred (paid plus case reserves at the month end, all accident years), large claims notified, by line */
  monthly2025: (() => {
    const out = [];
    for (let mo = 0; mo < 12; mo++) {
      const start = d(`2025-${String(mo + 1).padStart(2, "0")}-01`), end = mo === 11 ? yearEnd(2025) : d(`2025-${String(mo + 2).padStart(2, "0")}-01`) - 1;
      const row = { month: iso(start).slice(0, 7), byLine: {} };
      for (const k of LINES) {
        const inLine = claims.filter((c) => c.line === k);
        const wm = written[k][2025][mo], earnedMonth = sum(written[k][2025].slice(0, mo + 1).map((w, i) => (w * (i === mo ? 0.5 : 1)) / 12)) + sum(written[k][2024].slice(mo + 1).map((w, i) => (w * (i === 0 ? 0.5 : 1)) / 12));
        const notified = inLine.filter((c) => c.reported >= start && c.reported <= end);
        const paid = sum(inLine.flatMap((c) => c.pays.filter(([when]) => when >= start && when <= end).map(([, a]) => a)));
        const incurredEnd = sum(inLine.filter((c) => c.reported <= end).map((c) => at(c, end).incurred)), incurredStart = sum(inLine.filter((c) => c.reported < start).map((c) => at(c, start - 1).incurred));
        row.byLine[k] = { grossWrittenPremium: round(wm), earnedPremium: round(earnedMonth), claimsNotified: notified.length, largeClaimsNotified: notified.filter((c) => c.ultimate >= 250000).length, claimsPaid: round(paid), incurredMovement: round(incurredEnd - incurredStart), openClaimsAtMonthEnd: inLine.filter((c) => c.reported <= end && c.closed > end).length };
      }
      out.push(row);
    }
    return out;
  })(),
  /* what the company decided and recorded, apart from the books: one source, so that every document agrees */
  narrative: {
    boardMeetings2025: ["2025-02-17 (extraordinary: Storm Fennick)", "2025-03-27 (FY2024 accounts)", "2025-06-26", "2025-10-23 (ORSA approved)", "2025-12-11 (2026 plan and budget)"],
    interimDividendProposedBeforeStorm: 6e6,
    stormDesk: { opened: "2025-02-04", closed: "2025-04-30", staff: 38, fromDublin: 14, lossAdjusterFirms: ["Harrow & Keel Loss Adjusters Ltd", "Corrstown Claims Services Ltd", "Ennis Building Surveys Ltd"], lossAdviceToReinsurers: "2025-02-20" },
    siuRing: { identified: "2025-04-09", referredToGarda: "2025-04-23", claims: 14, claimedGross: 612400, declined: 14, policiesCancelled: 9 },
    motorPricing: { reviewedByUnderwritingCommittee: "2025-05-21", rateChange: MOTOR_RATE_2025H2 - 1, effective: "2025-07-01", plan2026RateChange: 0.03 },
    dataBreach: { discovered: "2025-06-11", notifiedToDpc: "2025-06-13", customersAffected: 1186, supplier: "Lettergrove Mailing Services Ltd", cause: "A mail-merge file misaligned after a template change, so that renewal notices went to the address of the next customer in the batch", dataCategories: ["name", "postal address", "policy number", "renewal premium", "vehicle registration (motor)"], customersInformed: "2025-06-17", dpcReference: "BN-2025-0611-KM (fictional)" },
    rotterdamFire: { insured: "Klaverstraat Electronics B.V.", surveyor: "Maasdelta Surveyors B.V.", cause: "Lithium-ion batteries misdeclared as general cargo in a neighbouring container", terminal: "a container terminal in the Waalhaven, Port of Rotterdam", subrogation: "against the shipper of the misdeclared container" },
    corkRestructuring: { announced: "2025-09-08", consultationEnds: "2025-10-08", rolesAffected: 23, voluntaryRedundancies: 9, teams: ["Fast track", "Core claims", "Complex and large loss", "Litigation"] },
    projectLarch: { vendor: "Tessellate Core Systems Ltd", goLivePlanned: "2026-03", goLiveRevised: "2026-06" },
    plan2026: { grossWrittenPremium: 334e6, combinedRatio: 0.965, solvencyTargetRange: [1.6, 2.0], catastropheRetention: 15e6, catastropheRiskAdjustedRateChange: -0.025 },
  },
  checks: "balance sheets balance; trial balances net to zero; triangles' latest diagonals equal the register at 31 December 2025; storm recovery equals the layers' arithmetic",
};

/* tables */
const csv = (rows) => rows.map((r) => r.map((c) => { const s = c === null || c === undefined ? "" : String(c); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(",")).join("\n") + "\n";
const tables = {};
for (const k of LINES) for (const kind of ["paid", "incurred"]) tables[`triangle_${k}_${kind}.csv`] = csv([["accident_year", ...YEARS.map((_y, i) => `dev_${i + 1}`)], ...YEARS.map((y) => [y, ...triangles[k][kind][y].map((v) => round(v))])]);
tables["large_claims_2025.csv"] = csv([["claim_number", "portfolio", "occurrence_date", "reported_date", "cause", "event_code", "county", "branch", "status", "paid_to_date", "case_reserve", "incurred", "reinsurance_recoverable"], ...claims.filter((c) => c.ultimate >= 250000 && (new Date(c.occurred).getUTCFullYear() === 2025 || at(c, yearEnd(2025)).open)).map((c) => { const v = at(c, yearEnd(2025)); return [c.id, P[c.line].name, iso(c.occurred), iso(c.reported), c.cause, c.event, c.county, c.nl ? "NL" : "IE", v.open ? "Open" : "Closed", round(v.paid, 2), round(v.reserve, 2), round(v.incurred, 2), round((c.recovery * v.incurred) / (c.ultimate || 1), 2)]; }).sort((a, b) => b[11] - a[11])]);
tables["claims_notified_by_month_2025.csv"] = csv([["month", ...LINES.map((k) => P[k].name), "of which Storm Fennick"], ...Array.from({ length: 12 }, (_x, i) => { const mo = `2025-${String(i + 1).padStart(2, "0")}`; const inMonth = (c) => iso(c.reported).slice(0, 7) === mo; return [mo, ...LINES.map((k) => claims.filter((c) => c.line === k && inMonth(c)).length), stormClaims.filter(inMonth).length]; })]);
tables["gwp_by_month_2025.csv"] = csv([["month", ...LINES.map((k) => P[k].name), "total"], ...Array.from({ length: 12 }, (_x, i) => [`2025-${String(i + 1).padStart(2, "0")}`, ...LINES.map((k) => written[k][2025][i]), sum(LINES.map((k) => written[k][2025][i]))])]);
tables["trial_balance_2025.csv"] = csv([["account", "account_name", "balance_eur"], ...trialBalance(2025)]);
tables["storm_fennick_by_county.csv"] = csv([["county", "claims", "gross_incurred_ultimate"], ...Object.entries(facts.events.stormFennick.byCounty).map(([c, v]) => [c, v.claims, v.gross])]);
tables["project_larch_evm.csv"] = csv([["month", "planned_value_keur", "earned_value_keur", "actual_cost_keur", "cpi", "spi", "estimate_at_completion_keur"], ...LARCH.months.map((x) => [x.month, x.pv, x.ev, x.ac, x.cpi, x.spi, x.eac])]);
tables["headcount_2025.csv"] = csv([["function", "dublin", "cork", "rotterdam", "total_fte", "average_cost_per_fte_eur", "hires_2025", "leavers_2025"], ...facts.headcount.byFunction.map((h) => [h.function, h.dublin, h.cork, h.rotterdam, h.total, h.averageCostPerFte, h.hires2025, h.leavers2025])]);

/* people for the extracts: invented names, from lists of common Irish and Dutch given and family names */
const GIVEN = ["Aoife", "Ciara", "Niamh", "Siobhan", "Orla", "Sinead", "Emer", "Roisin", "Deirdre", "Maeve", "Conor", "Darragh", "Eoin", "Cian", "Liam", "Seamus", "Padraig", "Donal", "Brendan", "Kevin", "Fiona", "Laura", "Mark", "David", "Sarah", "Paul", "Anne", "John", "Mary", "Patrick"];
const FAMILY = ["Murphy", "Kelly", "O'Sullivan", "Walsh", "O'Brien", "Byrne", "Ryan", "O'Connor", "O'Neill", "Doyle", "McCarthy", "Gallagher", "Lynch", "Murray", "Quinn", "Moore", "McLoughlin", "Carroll", "Connolly", "Daly", "Kennedy", "Brennan", "Burke", "Collins", "Farrell", "Fitzgerald", "Hayes", "Keane", "Nolan", "Power"];
const person = () => `${R.pick(GIVEN)} ${R.pick(FAMILY)}`;
const BROKERS = [["Ardfinnan Insurance Brokers Ltd", "IE"], ["Corrib Risk Partners Ltd", "IE"], ["Slaney Commercial Brokers Ltd", "IE"], ["Bluestack Insurances Ltd", "IE"], ["Lough Derg Brokers Ltd", "IE"], ["Ferrycarrig Insurance Services Ltd", "IE"], ["Dunmore Brokerage DAC", "IE"], ["Ballyhoura Brokers Ltd", "IE"], ["Nieuwe Maas Assuradeuren B.V.", "NL"], ["Waalhaven Cargo Verzekeringen B.V.", "NL"], ["Delfshaven Makelaardij B.V.", "NL"]];
/* the commission statement, fourth quarter 2025: each line's broker commission shared among the brokers */
const q4 = (k) => sum(written[k][2025].slice(9)) / sum(written[k][2025]);
const commissionRows = [], brokerWeights = {};
for (const k of LINES) {
  const pool = BROKERS.filter(([, c]) => (k === "marine" ? c === "NL" : k === "commercial" ? true : c === "IE"));
  const w = pool.map(() => 0.4 + R.next()), tw = sum(w), total = commission(k, 2025) * q4(k);
  brokerWeights[k] = pool.map(([b, c], i) => [b, c, w[i] / tw]);
  pool.forEach(([b], i) => { const comm = round((total * w[i]) / tw, 2), rate = k === "commercial" && pool[i][1] === "NL" ? 0.175 : P[k].comm; commissionRows.push([b, P[k].name, round(comm / rate, 2), rate, comm]); });
}
tables["broker_commission_statement_2025Q4.csv"] = csv([["broker", "portfolio", "gross_written_premium_eur", "commission_rate", "commission_eur"], ...commissionRows.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]))]);
/* the marine cargo bordereau, third quarter 2025: declarations under open covers, by voyage */
const PORTS = [["NLRTM", "Rotterdam"], ["CNSHA", "Shanghai"], ["SGSIN", "Singapore"], ["USNYC", "New York"], ["BRSSZ", "Santos"], ["INNSA", "Nhava Sheva"], ["TRMER", "Mersin"], ["DEHAM", "Hamburg"], ["IEDUB", "Dublin"], ["IEORK", "Cork"], ["ZADUR", "Durban"], ["KRPUS", "Busan"]];
const GOODS = [["8471", "Computers and units thereof"], ["8517", "Telephone sets and network equipment"], ["0803", "Bananas, fresh"], ["0901", "Coffee"], ["3004", "Medicaments in measured doses"], ["8708", "Parts of motor vehicles"], ["6203", "Men's suits and trousers"], ["9403", "Furniture"], ["2204", "Wine of fresh grapes"], ["8418", "Refrigerators and freezers"]];
const INCOTERMS = ["CIF", "CIP", "FOB", "FCA", "DAP", "EXW"];
const bordereau = [];
for (let i = 0; i < 64; i++) {
  const from = R.pick(PORTS.filter((x) => x[0] !== "NLRTM")), to = R.next() < 0.7 ? PORTS[0] : R.pick(PORTS.slice(7, 10)), g = R.pick(GOODS), si = round(R.lognormal(185000, 0.9), -2), rate = round(0.0009 + R.next() * 0.0016, 5);
  bordereau.push([`KM-MAR-CERT-25-${String(3100 + i * 7).padStart(5, "0")}`, R.pick(BROKERS.slice(8))[0], iso(d("2025-07-01") + Math.floor(R.next() * 92) * DAY), from[0], to[0], `HS ${g[0]}`, g[1], R.pick(INCOTERMS), "Institute Cargo Clauses (A)", si, rate, round(si * rate, 2)]);
}
tables["marine_bordereau_2025Q3.csv"] = csv([["certificate", "broker", "sailing_date", "port_of_loading_locode", "port_of_discharge_locode", "hs_code", "goods", "incoterm", "conditions", "sum_insured_eur", "rate", "premium_eur"], ...bordereau.sort((a, b) => a[2].localeCompare(b[2]))]);
/* the complaints register, 2025: each complaint with its category, the Consumer Protection Code's timelines kept */
const COMPLAINT_KINDS = [["Claims: delay in settlement", 0.27], ["Claims: amount offered", 0.21], ["Claims: declined", 0.14], ["Renewal premium increase", 0.13], ["Cancellation and refund", 0.07], ["Customer service", 0.08], ["Data protection: misdirected renewal notice", 0.05], ["Policy terms not explained", 0.05]];
const complaints = [];
for (let i = 0; i < 342; i++) {
  const kind = COMPLAINT_KINDS[R.weighted(COMPLAINT_KINDS.map((x) => x[1]))][0];
  const month = kind.startsWith("Data protection") ? 6 + Math.floor(R.next() * 2) : kind.startsWith("Claims") && R.next() < 0.35 ? 2 + Math.floor(R.next() * 3) : 1 + Math.floor(R.next() * 12);
  const received = d(`2025-${String(month).padStart(2, "0")}-01`) + Math.floor(R.next() * 28) * DAY, days = Math.round(R.lognormal(24, 0.6));
  const outcome = R.weighted([0.38, 0.27, 0.35]);
  complaints.push([`KM-CMP-25-${String(i + 1).padStart(4, "0")}`, iso(received), kind, R.pick(["Private motor", "Household", "Household", "Private motor", "Commercial property", "SME liability"]), R.pick(["Phone", "Email", "Letter", "Web form"]), iso(received + 5 * DAY), iso(received + days * DAY), days, ["Upheld", "Partially upheld", "Not upheld"][outcome], days > 40 ? "Yes" : "No"]);
}
tables["complaints_register_2025.csv"] = csv([["complaint_reference", "received", "category", "portfolio", "channel", "acknowledged", "final_response", "days_to_resolve", "outcome", "referred_to_fspo_eligible"], ...complaints.sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]))]);
/* the claims payment run of 15 December 2025: the payments due that week, by SEPA credit transfer */
const runDate = d("2025-12-15");
const due = claims.filter((c) => c.pays.some(([when]) => when > runDate - 7 * DAY && when <= runDate) && c.line !== "marine").slice(0, 40);
const ieBanks = ["KMBA", "KMCU", "KMPS", "KMFR"];
const paymentRun = due.map((c, i) => { const [, amount] = c.pays.find(([when]) => when > runDate - 7 * DAY && when <= runDate); const bank = ieBanks[i % ieBanks.length]; return { endToEndId: `${c.id}-P${String(c.pays.findIndex(([when]) => when > runDate - 7 * DAY && when <= runDate) + 1)}`, claim: c.id, portfolio: P[c.line].name, payee: c.line === "commercial" || c.line === "liability" ? `${R.pick(FAMILY)} ${R.pick(["Engineering", "Hardware", "Foods", "Joinery", "Logistics", "Pharmacy", "Motors"])} Ltd` : person(), iban: iban("IE", bank + String(900100 + i * 37).slice(0, 6) + String(31000000 + i * 104729).slice(0, 8)), bic: bank + "IE2D", amount: round(amount, 2) }; });
const paymentFile = { messageId: "KM-PAY-20251215-001", created: "2025-12-15T09:30:00", requestedExecution: "2025-12-16", debtor: COMPANY.name, debtorIban: COMPANY.accounts[1].iban.replace(/ /g, ""), debtorBic: COMPANY.accounts[1].bic, payments: paymentRun, count: paymentRun.length, controlSum: round(sum(paymentRun.map((p) => p.amount)), 2) };
mkdirSync(path.join(OUT, "tables"), { recursive: true });
writeFileSync(path.join(OUT, "payment_run_2025-12-15.json"), JSON.stringify(paymentFile, null, 1) + "\n");
facts.extracts = { complaints2025: { total: complaints.length, byCategory: Object.fromEntries(COMPLAINT_KINDS.map(([k2]) => [k2, complaints.filter((c) => c[2] === k2).length])), upheldOrPartly: complaints.filter((c) => c[8] !== "Not upheld").length, over40Days: complaints.filter((c) => c[9] === "Yes").length }, brokers: BROKERS.map(([b, c]) => ({ name: b, country: c })), paymentRun20251215: { payments: paymentFile.count, total: paymentFile.controlSum }, marineBordereau2025Q3: { declarations: bordereau.length, sumInsured: round(sum(bordereau.map((b) => b[9]))), premium: round(sum(bordereau.map((b) => b[11])), 2) } };

/* samples for the per-record documents (claim files, policy schedules, renewal notices, broker statements), drawn from a
   stream of their own so that nothing above moves: claims chosen from the register as their histories are, people and
   places invented, policies made to the portfolios' averages */
{
  const R2 = rng(70421);
  const TOWNS = { Galway: ["Galway", "Oranmore", "Tuam", "Clifden"], Mayo: ["Castlebar", "Westport", "Ballina"], Clare: ["Ennis", "Kilrush", "Shannon"], Kerry: ["Tralee", "Killarney", "Dingle"], Cork: ["Cork", "Mallow", "Bandon", "Youghal"], Limerick: ["Limerick", "Newcastle West"], Sligo: ["Sligo", "Strandhill"], Dublin: ["Dublin 6", "Dublin 9", "Swords", "Dún Laoghaire"], Kildare: ["Naas", "Maynooth"], Wexford: ["Wexford", "Gorey"] };
  const STREETS = ["Bóthar na Trá", "Curlew Road", "Heron Park", "Lios na Mara", "Ashgrove", "Sallow Court", "Castle Meadows", "The Paddocks", "Kingfisher Close", "Ardmore Rise", "Millrace View", "Seapoint Avenue"];
  const ROUTING = { Galway: "H91", Mayo: "F23", Clare: "V95", Kerry: "V92", Cork: "T12", Limerick: "V94", Sligo: "F91", Dublin: "D06", Kildare: "W91", Wexford: "Y35" };
  const pick = (a) => a[Math.floor(R2.next() * a.length)];
  const letter = () => String.fromCharCode(65 + Math.floor(R2.next() * 23));
  const eircode = (county) => `${ROUTING[county]} ${letter()}${Math.floor(R2.next() * 10)}${letter()}${Math.floor(R2.next() * 10)}`;
  const address = (county) => ({ line1: `${1 + Math.floor(R2.next() * 88)} ${pick(STREETS)}`, town: pick(TOWNS[county]), county, eircode: eircode(county) });
  const who = () => `${pick(GIVEN)} ${pick(FAMILY)}`;
  const COUNTY_CODE = { Galway: "G", Mayo: "MO", Clare: "CE", Kerry: "KY", Cork: "C", Limerick: "L", Sligo: "SO", Dublin: "D", Kildare: "KE", Wexford: "WX" };
  const reg = (county, year) => `${String(year).slice(2)}-${COUNTY_CODE[county]}-${1000 + Math.floor(R2.next() * 8999)}`;
  const VEH = [["Toyota", "Corolla"], ["Volkswagen", "Golf"], ["Hyundai", "Tucson"], ["Skoda", "Octavia"], ["Ford", "Focus"], ["Kia", "Sportage"], ["Nissan", "Qashqai"], ["Peugeot", "2008"]];
  const BIZ = [["Coughlan Hardware Ltd", "47.52"], ["Shannon Valley Dairies Ltd", "10.51"], ["Brennan Joinery Ltd", "16.23"], ["Atlantic Seafoods Ltd", "10.20"], ["Moycullen Motors Ltd", "45.11"], ["Liffey Print & Pack Ltd", "18.12"], ["Burren Craft Brewery Ltd", "11.05"], ["Kinsale Marina Services Ltd", "93.29"]];
  const ADJ = ["Harrow & Keel Loss Adjusters Ltd", "Corrstown Claims Services Ltd", "Ennis Building Surveys Ltd"];
  const GARAGES = ["Tullamore Auto Body Ltd", "Ballinasloe Collision Repairs", "Riverside Motor Works", "N17 Panel & Paint"];
  const ROOFERS = ["Atlantic Roofing & Slating", "Western Roof Repairs Ltd", "Kerry Weatherproofing"];
  const t25 = yearEnd(2025), polSeq = { motor: 1200, household: 4400, commercial: 300, liability: 700, marine: 90 };
  const polNo = (k, year) => `KM-${PREFIX[k]}-${String(year).slice(2)}-${String(polSeq[k]++).padStart(5, "0")}`;
  const choose = (filter, n) => { const pool = claims.filter(filter); const out = []; for (let j = 0; j < n && pool.length; j++) out.push(pool.splice(Math.floor(R2.next() * pool.length), 1)[0]); return out; };
  const in2025 = (c) => new Date(c.occurred).getUTCFullYear() === 2025;
  const chosen = [
    ...choose((c) => c.event === "STORM-FENNICK" && c.line === "household" && c.ultimate > 4000, 8), ...choose((c) => c.event === "STORM-FENNICK" && c.line === "commercial" && c.ultimate > 40000, 4),
    ...choose((c) => in2025(c) && c.line === "motor" && c.kind === "damage" && c.ultimate > 1500, 6), ...choose((c) => c.line === "motor" && c.kind === "injury" && c.ultimate > 15000 && c.occurred > d("2023-01-01"), 6),
    ...choose((c) => in2025(c) && c.line === "household" && !c.event && c.ultimate > 2500, 5), ...choose((c) => c.line === "commercial" && !c.event && c.ultimate > 150000 && c.occurred > d("2024-01-01"), 3),
    ...choose((c) => c.line === "liability" && c.ultimate > 20000 && c.occurred > d("2023-06-01"), 4), FIRE, ...choose((c) => in2025(c) && c.line === "marine" && c !== FIRE && c.ultimate > 8000, 2),
  ];
  const claimSamples = chosen.map((c) => {
    const county = c.county || (c.nl ? "Cork" : pick(Object.keys(TOWNS))), v = at(c, t25), year = new Date(c.occurred).getUTCFullYear();
    const company = c.line === "commercial" || c.line === "liability" || c.line === "marine", biz = company ? pick(BIZ) : null;
    return {
      claim: c.id, portfolio: P[c.line].name, line: c.line, kind: c.kind, cause: c.cause, event: c.event, occurred: iso(c.occurred), reported: iso(c.reported), closed: c.closed <= t25 ? iso(c.closed) : null,
      status: v.open ? "Open" : c.ultimate ? "Closed (settled)" : "Closed (nil)", policy: polNo(c.line, Math.max(2021, year - (R2.next() < 0.5 ? 0 : 1))),
      insured: company ? (c === FIRE ? "Klaverstraat Electronics B.V." : biz[0]) : who(), nace: biz ? biz[1] : null,
      address: c.nl ? { line1: "Waalhaven Zuidzijde 21", town: "Rotterdam", county: "Zuid-Holland", eircode: "3089 JH" } : address(county),
      vehicle: c.line === "motor" ? { registration: reg(county, 2014 + Math.floor(R2.next() * 10)), make: pick(VEH).join(" ") } : null, thirdParty: c.kind === "injury" ? who() : null,
      adjuster: c.event === "STORM-FENNICK" || c.ultimate > 25000 ? pick(ADJ) : null, repairer: c.line === "motor" && c.kind === "damage" ? pick(GARAGES) : c.event === "STORM-FENNICK" && c.line === "household" ? pick(ROOFERS) : null,
      handler: who(), payments: c.pays.filter(([when]) => when <= t25).map(([when, a]) => ({ date: iso(when), amount: round(a, 2) })), reserves: c.est.filter(([when]) => when <= t25).map(([when, a]) => ({ date: iso(when), estimate: round(a, 2) })),
      paidToDate: round(v.paid, 2), caseReserve: round(v.reserve, 2), incurred: round(v.incurred, 2), reinsuranceRecovery: round(c.recovery * (v.incurred / (c.ultimate || 1)), 2),
    };
  });
  const avgPrem = (k) => writtenYear(k, 2025) / policiesIn(k, 2025);
  const policySamples = [];
  for (const [k, n] of [["household", 10], ["motor", 10], ["commercial", 8], ["liability", 6], ["marine", 4]]) {
    for (let j = 0; j < n; j++) {
      const county = k === "marine" ? "Cork" : pick(Object.keys(TOWNS)), month = 1 + Math.floor(R2.next() * 12), inception = `2025-${String(month).padStart(2, "0")}-${String(1 + Math.floor(R2.next() * 27)).padStart(2, "0")}`;
      const prem = round(avgPrem(k) * R2.lognormal(1, 0.35), 2), biz = pick(BIZ), broker = R2.next() < P[k].broker ? pick(BROKERS.filter(([, c]) => (k === "marine" ? c === "NL" : c === "IE")))[0] : null;
      const covers = k === "household" ? [{ cover: "Buildings", sumInsured: round(R2.lognormal(320000, 0.3), -3), excess: 250 }, { cover: "Contents", sumInsured: round(R2.lognormal(45000, 0.4), -3), excess: 250 }]
        : k === "motor" ? [{ cover: R2.next() < 0.8 ? "Comprehensive" : "Third party, fire and theft", sumInsured: round(R2.lognormal(17000, 0.4), -2), excess: 300 }]
        : k === "commercial" ? [{ cover: "Buildings", sumInsured: round(R2.lognormal(1400000, 0.7), -4), excess: 1000 }, { cover: "Contents and stock", sumInsured: round(R2.lognormal(380000, 0.6), -3), excess: 1000 }, { cover: "Business interruption (12 months)", sumInsured: round(R2.lognormal(600000, 0.6), -4), excess: 0 }]
        : k === "liability" ? [{ cover: "Public liability", sumInsured: 6500000, excess: 1000 }, { cover: "Employers' liability", sumInsured: 13000000, excess: 0 }, { cover: "Products liability", sumInsured: 6500000, excess: 1000 }]
        : [{ cover: "Open cover: any one conveyance", sumInsured: 2500000, excess: 2500 }, { cover: "Open cover: any one location", sumInsured: 1500000, excess: 2500 }];
      const company = k !== "household" && k !== "motor";
      const levy = k === "marine" ? 0 : round(prem * 0.03, 2), icf = k === "marine" ? 0 : round(prem * 0.02, 2);
      const change = k === "motor" ? 0.03 + R2.normal() * 0.02 : k === "household" && ["Galway", "Mayo", "Clare", "Kerry"].includes(county) ? 0.06 + R2.normal() * 0.02 : 0.02 + R2.normal() * 0.02;
      policySamples.push({ policy: polNo(k, 2025), portfolio: P[k].name, line: k, policyholder: company ? biz[0] : who(), nace: company && k !== "marine" ? biz[1] : null, address: k === "marine" ? { line1: "Maaskade 211", town: "Rotterdam", county: "Zuid-Holland", eircode: "3071 NJ" } : address(county), broker, inception, expiry: iso(d(inception) + 364 * DAY), premium: prem, levy, insuranceCompensationFund: icf, covers, vehicle: k === "motor" ? { registration: reg(county, 2015 + Math.floor(R2.next() * 10)), make: pick(VEH).join(" "), ncdYears: Math.floor(R2.next() * 10), drivers: 1 + Math.floor(R2.next() * 2) } : null, renewalPremium2026: round(prem * (1 + change), 2) });
    }
  }
  const brokerStatements = [];
  for (const [qi, months] of [[1, [0, 1, 2]], [2, [3, 4, 5]], [3, [6, 7, 8]], [4, [9, 10, 11]]]) for (const k of LINES) {
    const qshare = sum(months.map((mo) => written[k][2025][mo])) / sum(written[k][2025]), total = commission(k, 2025) * qshare;
    for (const [b, c, w] of brokerWeights[k]) { const rate = k === "commercial" && c === "NL" ? 0.175 : P[k].comm, comm = round(total * w, 2); brokerStatements.push({ quarter: `2025Q${qi}`, broker: b, portfolio: P[k].name, grossWrittenPremium: round(comm / rate, 2), commissionRate: rate, commission: comm }); }
  }
  const bordereaux = {};
  for (let mo = 0; mo < 12; mo++) {
    const rows = [], n = 14 + Math.floor(R2.next() * 12);
    for (let j = 0; j < n; j++) { const from = pick(PORTS.filter((x) => x[0] !== "NLRTM")), g = pick(GOODS), si = round(R2.lognormal(185000, 0.9), -2), rate = round(0.0009 + R2.next() * 0.0016, 5), day = 1 + Math.floor(R2.next() * 27); rows.push({ certificate: `KM-MAR-CERT-25-${String(1000 + mo * 300 + j * 7).padStart(5, "0")}`, broker: pick(BROKERS.slice(8))[0], sailing: `2025-${String(mo + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`, from: from[0], to: R2.next() < 0.7 ? "NLRTM" : pick(["DEHAM", "IEDUB", "IEORK"]), hs: g[0], goods: g[1], incoterm: pick(INCOTERMS), sumInsured: si, rate, premium: round(si * rate, 2) }); }
    bordereaux[`2025-${String(mo + 1).padStart(2, "0")}`] = rows.sort((a, b) => a.sailing.localeCompare(b.sailing));
  }
  mkdirSync(path.join(OUT, "samples"), { recursive: true });
  for (const [name, v] of Object.entries({ claims: claimSamples, policies: policySamples, "broker-statements": brokerStatements, "marine-bordereaux": bordereaux })) writeFileSync(path.join(OUT, "samples", `${name}.json`), JSON.stringify(v, null, 1) + "\n");
}

mkdirSync(path.join(OUT, "tables"), { recursive: true });
writeFileSync(path.join(OUT, "facts.json"), JSON.stringify(facts, (_k, v) => (typeof v === "number" && !Number.isInteger(v) ? round(v, 4) : v), 1) + "\n");
for (const [name, text] of Object.entries(tables)) writeFileSync(path.join(OUT, "tables", name), text);
/* the data office's registry: the databases' schema and the sensitive columns (tools/fixtures/insurer/databases.mjs) */
loadMart(readFileSync(path.join(here, "..", "..", "..", "fixtures", "insurer", "docs", "09 IT and data", "Claims data model - DDL.md"), "utf8").replace(/^---[\s\S]*?---\n/, ""));
mkdirSync(path.join(OUT, "registry"), { recursive: true });
writeFileSync(path.join(OUT, "registry", "schema-syscat.csv"), csv(syscatRows()));
writeFileSync(path.join(OUT, "registry", "schema.json"), JSON.stringify(schemaJson(), null, 1) + "\n");
writeFileSync(path.join(OUT, "registry", "sensitive.json"), JSON.stringify(sensitiveRows(), null, 1) + "\n");
writeFileSync(path.join(OUT, "registry", "sensitive.csv"), csv([["server", "catalog", "schema", "table", "column", "enc_type", "rule"], ...sensitiveRows().map((r) => [r.server, r.catalog, r.schema, r.table, r.column, r.enc_type, r.rule])]));
writeFileSync(path.join(OUT, "registry", "servers.json"), JSON.stringify(serverList(), null, 1) + "\n");
writeFileSync(path.join(OUT, "registry", "relations.json"), JSON.stringify([...RELATIONS, ...martRelations], null, 1) + "\n");
/* the page's built-in example of a registry, kept in step with the world's (written only by a run that writes the world
   in its own place, not a test's copy elsewhere) */
if (!process.argv[2]) {
  const js = (v) => JSON.stringify(JSON.stringify(v));
  writeFileSync(path.join(here, "..", "..", "..", "src", "page", "interface", "terms", "kestrelmoor.js"), [
    "// SPDX-License-Identifier: Apache-2.0",
    "// The built-in example of a company's registry: the databases (schema) and personal data columns (sensitive) of the",
    "// fictional Kestrelmoor Insurance DAC, the insurer of fixtures/insurer, for a page with no registry of its own to start",
    "// from (Settings › Privacy). Written by tools/fixtures/insurer/simulate.mjs from tools/fixtures/insurer/databases.mjs;",
    "// not edited by hand.",
    "",
    `export const KESTRELMOOR_SCHEMA = ${js(schemaJson())};`,
    `export const KESTRELMOOR_SENSITIVE = ${js(sensitiveRows())};`,
    "",
  ].join("\n"));
}
const p25 = facts.profitOrLoss[2025], s25 = facts.solvency[2025];
console.log(`claims ${claims.length}; GWP 2025 ${m(facts.grossWrittenPremium[2025])}m; revenue ${m(p25.insuranceRevenue)}m; combined ratio ${(p25.combinedRatio * 100).toFixed(1)}%; profit ${m(p25.profitForTheYear)}m; storm gross ${m(stormBooked)}m net ${m(facts.events.stormFennick.netCost)}m; solvency ${(s25.solvencyRatio * 100).toFixed(0)}% (2024 ${(facts.solvency[2024].solvencyRatio * 100).toFixed(0)}%); cash ${m(BS[2025].cash)}m`);
