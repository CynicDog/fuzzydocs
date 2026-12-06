// SPDX-License-Identifier: Apache-2.0
// Identifiers for the fictional insurer, valid under their standards and owned by nobody (fixtures/insurer/WORLD.md):
// - LEI (ISO 17442): 18 characters and two check digits by ISO 7064 MOD 97-10, under the issuer prefix KM00, which no
//   LEI issuer uses;
// - IBAN (ISO 13616): country, check digits by MOD 97-10, and a BBAN under bank codes no bank uses;
// - a seeded generator, so that a run writes the same world each time.

/** The remainder of a long digit string modulo 97, a few digits at a time. */
function mod97(digits) {
  let r = 0;
  for (let i = 0; i < digits.length; i += 7) r = Number(String(r) + digits.slice(i, i + 7)) % 97;
  return r;
}
/** Letters as ISO 7064 and ISO 13616 count them: A = 10 ... Z = 35. */
const numeric = (s) => s.toUpperCase().replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));

/** An LEI from its 18 leading characters. */
export function lei(base18) {
  if (!/^[A-Z0-9]{18}$/.test(base18)) throw new Error("an LEI's base is 18 characters: " + base18);
  const check = 98 - mod97(numeric(base18 + "00"));
  return base18 + String(check).padStart(2, "0");
}
export const leiValid = (code) => /^[A-Z0-9]{18}\d{2}$/.test(code) && mod97(numeric(code)) === 1;

/** An IBAN from its country and BBAN. */
export function iban(country, bban) {
  const check = 98 - mod97(numeric(bban + country + "00"));
  return country + String(check).padStart(2, "0") + bban;
}
export const ibanValid = (code) => mod97(numeric(code.slice(4) + code.slice(0, 4))) === 1;
/** An IBAN as it is printed: groups of four. */
export const ibanPrint = (code) => code.replace(/(.{4})/g, "$1 ").trim();

/** A seeded random generator (mulberry32), and the draws the simulation makes from it. */
export function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const normal = () => { let u = 0, v = 0; while (!u) u = next(); while (!v) v = next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  return {
    next,
    normal,
    /** a lognormal draw with this mean and coefficient of variation */
    lognormal(mean, cv) { const s2 = Math.log(1 + cv * cv); return mean * Math.exp(Math.sqrt(s2) * normal() - s2 / 2); },
    exponential(mean) { return -mean * Math.log(1 - next()); },
    /** a Pareto draw above a threshold, with shape alpha */
    pareto(threshold, alpha) { return threshold / Math.pow(1 - next(), 1 / alpha); },
    poisson(mean) {
      if (mean > 50) return Math.max(0, Math.round(mean + Math.sqrt(mean) * normal()));
      let k = 0, p = 1; const l = Math.exp(-mean);
      do { k++; p *= next(); } while (p > l);
      return k - 1;
    },
    pick(list) { return list[Math.floor(next() * list.length)]; },
    /** an index drawn by weights */
    weighted(weights) { const total = weights.reduce((a, b) => a + b, 0); let x = next() * total; for (let i = 0; i < weights.length; i++) { x -= weights[i]; if (x < 0) return i; } return weights.length - 1; },
  };
}
