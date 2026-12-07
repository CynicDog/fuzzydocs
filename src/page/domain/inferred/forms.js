// SPDX-License-Identifier: Apache-2.0
// The forms a business term may be written in that its dictionary does not list: what makes a word of the folder
// possibly the term, from its letters alone (the form signal). Whether it is the term where it is written is the
// context's to say (./decide.js, application/glossary/inferred.js).
// - **Initialism:** the first letters of the name's words (AR for Accounts Receivable, IBNR, CSM), stop words aside;
//   in Hangul, the initial consonants (초성) of a name of three syllables or more (ㄱㄱㅂㅎ for 고객번호).
// - **Abbreviation:** each word of the name, in order, cut to a prefix (recv, cust), to its consonants after a prefix
//   (rcvbl, acct, amt, dept), to a convention (no for number, txn for transaction), or to its first letter; the pieces
//   joined or written apart by "_", "-" or a space (cust_no, custno, GWP_AMT); a prefix of four letters at most. A name of one word is cut to three
//   letters at least, three left out (a truncation); two letters only as a piece of a longer form.
// - **Standard:** the IT meta's standard words joined by their abbreviations (고객 + 번호 → CUST_NO), and the term's
//   공통표준 abbreviation.
// - **Typo:** one edit from a word of the name, two from a word of nine letters or more (a letter put in, left out,
//   changed, or two swapped), the first letter kept, of five letters or more, never the word inflected (orders,
//   ordered) nor changed in its last two letters only (complain, treats); in Hangul, three syllables or more, as many,
//   the last kept, one letter (jamo) apart, the letters people mix up (ㅐ/ㅔ) half.
//   Whether the word is rare in the folder, and no other term's name, is the caller's to check.

import { editDistance } from "../glossary/index.js";
import { jamoDistance, jamoOf } from "../search/index.js";

/* words a name's initials and abbreviations leave out */
const FORM_STOP = new Set(["of", "the", "and", "a", "an", "to", "for", "in", "on", "by", "per", "or", "at", "with", "from"]);
/* abbreviations by convention, that the letters' order cannot find */
const FORM_CONVENTIONS = { no: ["number", "identifier"], nbr: ["number"], num: ["number"], id: ["identifier", "identification"], ind: ["indicator"], yr: ["year"], pct: ["percent", "percentage"], ccy: ["currency"], qty: ["quantity"], ref: ["reference"], txn: ["transaction"], tx: ["transaction"], xfer: ["transfer"], xref: ["cross"] };
/* what may follow a word written out in full and leave it the same word: an inflection is not a typo */
const INFLECTIONS = ["s", "es", "ed", "d", "ing", "er", "ers", "ly", "al", "ion", "ions", "ment", "ments"];
const VOWEL = /[aeiou]/;
/* a query's keywords and types, and words a query writes in capitals: never a term's abbreviation (INT is no
   Identifier, SET no Settlement, END no Endorsement) */
const FORM_RESERVED = new Set(("all and any as asc avg between bigint bit bool boolean by case cast char check count create date datetime dec decimal " +
  "default delete desc distinct double else end exists false float from full group having in index inner insert int integer into is join key left " +
  "like limit max min not null num number numeric on or order outer over primary real right row select set smallint string sum table text then " +
  "time timestamp tinyint top true union update use values varchar view when where with").split(" "));

/**
 * The words of a name written in Latin letters, lower case, cut at spaces, punctuation and camelCase, stop words left
 * out; [] for a name holding Hangul.
 * @param {string} name
 * @returns {string[]}
 */
export function nameWords(name) {
  const s = String(name || "");
  if (/[가-힣]/.test(s)) return [];
  return s.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w && !FORM_STOP.has(w));
}

/**
 * The initials of a name of two words or more (ar for Accounts Receivable); "" otherwise. With `all`, the stop words'
 * too (dob for date of birth, roe for return on equity).
 */
export function initialsOf(name, all = false) {
  const s = String(name || "");
  const ws = (all && !/[가-힣]/.test(s) ? s.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean) : nameWords(s)).filter((w) => /^[a-z]/.test(w));
  return ws.length >= 2 && ws.length <= 6 ? ws.map((w) => w[0]).join("") : "";
}

/**
 * How `part` shortens `word`: "word" (it is the word), "convention", "prefix" (recv), "skeleton" (a prefix, then only
 * consonants: rcvbl, acct, amt, dept), "initial" (its first letter), or "" when it does not.
 * @param {string} part lower case
 * @param {string} word lower case
 */
export function shortening(part, word) {
  if (!part || !word) return "";
  if (part === word) return "word";
  if ((FORM_CONVENTIONS[part] || []).includes(word)) return "convention";
  if (part[0] !== word[0] || part.length >= word.length) return "";
  if (part.length === 1) return "initial";
  /* two letters: the first and the last consonant (dt, cd, nm, yr), not any two (co of competitor, rn of reinsurance) */
  if (part.length === 2) return part[1] === lastConsonant(word) ? "skeleton" : "";
  /* a prefix of five letters or more is most often a word of its own (broke of brokerage, claim of claimant) */
  if (word.startsWith(part)) return part.length <= 4 ? "prefix" : "";
  /* the first letter then only consonants, in order, of the rest of the word (acct, amt, rcvbl), or a prefix of three
     letters or more and one consonant (dept); not a prefix of two then a consonant (cut of customer, art of
     arrangement), nor of three then two (court of counterparty): words */
  let p = 1;
  while (p < part.length && part[p] === word[p]) p++;
  for (let k = p; k >= 1; k--) {
    if (k === 2 || (k >= 3 && part.length !== k + 1)) continue;
    const rest = part.slice(k);
    if (VOWEL.test(rest)) continue;
    /* after the first letter alone, half the word's consonants at least (act is no skeleton of acknowledgement) */
    if (k === 1 && rest.length * 2 < word.slice(1).replace(/[aeiou]/g, "").length) continue;
    let j = k;
    let ok = true;
    for (const ch of rest) { j = word.indexOf(ch, j); if (j < 0) { ok = false; break; } j++; }
    if (ok) return "skeleton";
  }
  return "";
}

const lastConsonant = (word) => { for (let i = word.length - 1; i > 0; i--) if (!VOWEL.test(word[i])) return word[i]; return ""; };

/**
 * Whether a written form abbreviates a name: its pieces, in order, each shortening one of the name's words, every word
 * shortened, the form's own separators ("_", "-", " ") between pieces; a dotted form (a query's alias.column) never, nor
 * a query's keyword. A form that is the name's initials is an initialism; a name of one word is cut to three letters
 * at least (a truncation); a piece of two letters that is not an initial or a convention is written apart.
 * @param {string} form as written (CUST_NO, rcvbl, IBNR)
 * @param {string} name
 * @returns {{ kind: "initialism" | "abbreviation" | "truncation", pieces: string[], cover: number } | null} cover: the share of the name's
 *   letters the form keeps
 */
export function abbreviationForm(form, name) {
  const words = nameWords(name);
  if (!words.length) return null;
  /* a dotted form is a query's qualified column (c.clsd_dt): its alias is no piece of the name */
  if (/[./]/.test(String(form || ""))) return null;
  const segs = String(form || "").toLowerCase().split(/[\s_-]+/).filter(Boolean);
  if (!segs.length || segs.some((s) => !/^[a-z0-9]+$/.test(s))) return null;
  const flat = segs.join(""), whole = words.join("");
  if (flat === whole || flat.length >= whole.length || FORM_RESERVED.has(flat) || FORM_RESERVED.has(segs.join("_"))) return null;
  /* where a separator falls: a piece ends there */
  const cuts = new Set();
  let at = 0;
  for (const s of segs) { at += s.length; cuts.add(at); }
  if (words.length === 1) {
    /* three letters at least, and three left out: a word cut by one or two letters (custom of customer, poli of
       policy) is most often a word of its own */
    if (segs.length !== 1 || flat.length < 3 || whole.length - flat.length < 3) return null;
    const how = shortening(flat, words[0]);
    return how && how !== "initial" && how !== "word" ? { kind: "truncation", pieces: [flat], cover: flat.length / whole.length } : null;
  }
  /* the pieces covering the words from w on: a search over (place in the form, word), each piece within a segment, and
     a segment either initials only (GWP of GWP_AMT) or none (cust, no of custno): a run of initials ending in a piece
     (arc: a + rc for Accounts Receivable) is how ordinary words are spelled */
  const memo = new Map();
  const solve = (i, w, mode) => {
    if (i === flat.length && w === words.length) return [];
    if (i === flat.length || w === words.length) return null;
    const key = (i * 64 + w) * 3 + mode;
    if (memo.has(key)) return memo.get(key);
    let out = null;
    let end = i + 1;
    while (end < flat.length && !cuts.has(end)) end++;
    for (let j = Math.min(end, i + words[w].length); j > i && !out; j--) {
      const piece = flat.slice(i, j), how = shortening(piece, words[w]);
      if (!how) continue;
      /* a piece of two letters, unless an initial or a convention, is written apart (ord_dt), not run into a word
         (traders: trade + rs) */
      if (piece.length < 3 && (how === "prefix" || how === "skeleton") && !((i === 0 || cuts.has(i)) && j === end)) continue;
      const m = how === "initial" ? 1 : 2;
      if (mode && mode !== m) continue;
      const rest = solve(j, w + 1, j === end ? 0 : m);
      if (rest) out = [piece, ...rest];
    }
    memo.set(key, out);
    return out;
  };
  const pieces = solve(0, 0, 0);
  if (!pieces) return null;
  const hows = pieces.map((p, k) => shortening(p, words[k]));
  if (hows.every((h) => h === "initial")) return { kind: "initialism", pieces, cover: flat.length / whole.length };
  /* pieces run together in one segment hold a skeleton or a convention (custno, clmno), not only prefixes and words:
     holi + day, date + add are words */
  let from = 0, run = [];
  for (let k = 0; k <= pieces.length; k++) {
    if (k === pieces.length || cuts.has(from)) {
      if (run.length >= 2 && run.every((h) => h === "prefix" || h === "word")) return null;
      run = [];
    }
    if (k < pieces.length) { if (hows[k] !== "initial") run.push(hows[k]); from += pieces[k].length; }
  }
  return { kind: "abbreviation", pieces, cover: flat.length / whole.length };
}

/** Whether `form` is `word` inflected (orders, ordered, ordering), or `word` is `form` inflected. */
export function inflects(form, word) {
  const [short, long] = form.length <= word.length ? [form, word] : [word, form];
  if (!long.startsWith(short.replace(/e$/, ""))) return false;
  const rest = long.slice(short.length), restE = long.slice(short.replace(/e$/, "").length);
  return INFLECTIONS.includes(rest) || INFLECTIONS.includes(restE) || (short.endsWith("y") && /^(ies|ied)$/.test(long.slice(short.length - 1)));
}

/**
 * How many edits a word of the folder is from a word of a name, as a typo of it: 1, or 2 for a word of nine letters or
 * more; -1 when it is not a typo (shorter than five letters, another first letter, an inflection, the word itself, too
 * far).
 * @param {string} form lower case
 * @param {string} word lower case
 */
export function typoEdits(form, word) {
  if (form === word || form.length < 5 || word.length < 5 || form[0] !== word[0]) return -1;
  if (!/^[a-z]+$/.test(form) || !/^[a-z]+$/.test(word) || inflects(form, word)) return -1;
  /* a change only in the last two letters makes another form of the word, as often as a slip: complain, complainant
     and complaint; treat, treats and treaty; reinsured and reinsurer. The last two swapped (ordre) are a slip */
  let p = 0;
  while (p < form.length && p < word.length && form[p] === word[p]) p++;
  if (p >= word.length - 2 && !(form.length === word.length && form.slice(-2) === word.slice(-2).split("").reverse().join(""))) return -1;
  const allowed = word.length >= 9 ? 2 : 1;
  const d = editDistance(form, word, allowed);
  return d <= allowed ? d : -1;
}

/**
 * How far a Hangul word is from a Hangul name, as a typo of it, in letters (jamo; the letters people mix up half):
 * as many syllables, three or more, the last the same, and at most one letter; -1 otherwise.
 * @param {string} form
 * @param {string} name without spaces
 */
export function koreanTypo(form, name) {
  if (form === name || !/^[가-힣]{3,}$/.test(form) || !/^[가-힣]{3,}$/.test(name) || form.length !== name.length) return -1;
  /* the last syllable kept: a compound's last is its class (사고일, 사고월: a day, a month), another word when it changes */
  if (form[form.length - 1] !== name[name.length - 1]) return -1;
  const a = jamoOf(form), b = jamoOf(name);
  if (a.length < 5) return -1;
  const d = jamoDistance(a, b, 1);
  return d > 0 && d <= 1 ? d : -1;
}
