// SPDX-License-Identifier: Apache-2.0
// The page's words in each language it speaks, and the message a key names, with its `{name}` places filled in. A key
// missing from a language falls back to English; a key missing from English is shown as itself, so it is seen and
// fixed, never silently blank.

import { EN } from "./en.js";
import { KO } from "./ko.js";

/** The languages the page speaks, by their BCP 47 code. */
export const LANGUAGES = Object.freeze({ en: EN, ko: KO });

/**
 * The language to speak: `chosen` when it is one the page speaks, else the first of the browser's that is, else
 * English.
 * @param {string} chosen "" for the browser's
 * @param {readonly string[]} browser
 */
export function pickLanguage(chosen, browser) {
  if (LANGUAGES[chosen]) return chosen;
  for (const tag of browser || []) {
    const base = String(tag).toLowerCase().split("-")[0];
    if (LANGUAGES[base]) return base;
  }
  return "en";
}

/**
 * A message in a language.
 * @param {string} lang
 * @param {string} key
 * @param {Record<string, string | number>} [params]
 */
export function messageOf(lang, key, params) {
  const text = (LANGUAGES[lang] && LANGUAGES[lang][key]) ?? EN[key] ?? key;
  return params ? text.replace(/\{(\w+)\}/g, (m, k) => (params[k] !== undefined ? String(params[k]) : m)) : text;
}
