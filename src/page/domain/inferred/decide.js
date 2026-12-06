// SPDX-License-Identifier: Apache-2.0
// Whether a form found (./forms.js) is the term where it is written: its context, and a calibrated confidence of form
// and context together. A form needs a context to be put forward at all; the confidence then says how often a form
// put forward so was the term, as measured (tools/eval/inferred.mjs, docs/07-term-suggestions.md).
//
// The context of one place a form is written in:
// - meaning: the cosine of the passage around it (its words, the form's own left out) with the term's names, in the
//   folder's space of meaning (LSA);
// - near: one of the term's own names in the same passage (1), or in the same section, 3,000 characters either side (0.5);
// - subject: names of other terms of the term's subject in the same passage (0.5 for one, 1 for two or more);
// - column: a column header's siblings named by terms of the term's subject (or, half, its subject area), and its
//   values of the kind the term declares.

/** How the place's signals make its context, from 0 to 1: the passage's meaning counted from MEANING_FROM. */
const MEANING_FROM = 0.2, MEANING_SPAN = 0.5;
/** The context a place needs to be shown as one, and a form to be put forward. */
export const CONTEXT_MIN = 0.25;

/** The kinds of form, each with a weight of its own in the confidence. */
export const FORM_KINDS = Object.freeze(["initialism", "abbreviation", "truncation", "standard", "typo"]);

/**
 * The weights of the confidence, a logistic of the form's kind and its best place's context, fitted on the insurer
 * corpus (tools/eval/inferred.mjs).
 */
export const INFERRED_WEIGHTS = Object.freeze({ initialism: -1.74, abbreviation: -0.54, truncation: -2.56, standard: 1.28, typo: 1.34, short: -2.74, meaning: 1.09, near: 1.87, subject: 1.16, column: 1.24, places: 0.68 });
/** The confidence from which a form is shown on a term's page: the lowest whose held-out shown precision was 0.9 or
    more (docs/07-term-suggestions.md). */
export const INFERRED_SHOW = 0.35;

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

/**
 * A place's context, from 0 to 1: its signals as independent evidence (1 − Π(1 − s)).
 * @param {{ meaning?: number, near?: number, subject?: number, column?: number }} s
 */
export function placeContext(s) {
  const m = clamp01(((s.meaning || 0) - MEANING_FROM) / MEANING_SPAN);
  return 1 - (1 - m) * (1 - clamp01(s.near || 0)) * (1 - clamp01(s.subject || 0)) * (1 - clamp01(s.column || 0));
}

/**
 * The features the confidence weighs, by name: the kind (one of FORM_KINDS, 1 or 0), whether the form is of two letters
 * or fewer (AR, PR: many things are), the best place's signals, and the places with a context (its logarithm).
 * @param {string} kind
 * @param {{ meaning: number, near: number, subject: number, column: number }} best
 * @param {number} places
 * @param {string} [key] the form as compared (normalName)
 */
export function inferredFeatures(kind, best, places, key = "") {
  const f = {};
  for (const k of FORM_KINDS) f[k] = k === kind ? 1 : 0;
  f.short = [...key].length <= 2 ? 1 : 0;
  f.meaning = Math.max(0, best.meaning || 0);
  f.near = best.near || 0;
  f.subject = best.subject || 0;
  f.column = best.column || 0;
  f.places = Math.log1p(places);
  return f;
}

/**
 * How likely a form is the term, from its features (`inferredFeatures`): σ(Σ w × f).
 * @param {Record<string, number>} features
 * @param {Record<string, number>} [weights]
 */
export function inferredConfidence(features, weights = INFERRED_WEIGHTS) {
  let x = 0;
  for (const [k, v] of Object.entries(features)) x += (weights[k] || 0) * v;
  return 1 / (1 + Math.exp(-x));
}
