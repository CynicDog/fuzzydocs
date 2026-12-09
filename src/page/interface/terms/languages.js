// SPDX-License-Identifier: Apache-2.0
// The built-in language dictionaries: the core vocabulary of Spanish and of German, 3,000 words each, for reading a
// folder of texts in that language with its words on the map of meaning. Each word is a term:
// - under its frequency band (1–500, 501–1000, ... 2501–3000) and its part of speech;
// - named by its lemma, with its inflected forms as synonyms, so the text's "casas", "tiene" or "Häuser" are the word,
//   folded into one concept of the space of meaning (the page's LSA);
// - with its English meaning as the definition, its Korean meaning as the Korean name, its rank, a noun's gender and
//   plural, an example sentence in the language with its English and Korean translations, and a note where a learner
//   needs one (an irregular verb, a false friend).
// The words are each language's data file under languages/: [rank, lemma, pos, gender, plural, forms ("; " between),
// English, Korean, example, example in English, example in Korean, note]. They were chosen, ranked and written for
// this page from general knowledge of how common the words are; no published frequency dictionary's list, order or
// text was copied, and the ranks are approximate.

import { comparePaths, dictionaryTerms, newDictionary, putRecord } from "../../domain/glossary/index.js";
import { lookOf, shownFields } from "./fields.js";
import { DE_WORDS } from "./languages/de.js";
import { ES_WORDS } from "./languages/es.js";

/** The languages, each with its words and its names in English and Korean. */
export const WORD_LANGUAGES = {
  es: { words: ES_WORDS, en: "Spanish", ko: "스페인어", genders: { m: "masculine", f: "feminine", "m/f": "masculine or feminine" } },
  de: { words: DE_WORDS, en: "German", ko: "독일어", genders: { m: "masculine", f: "feminine", n: "neuter", pl: "plural only" } },
};

/** The bands of frequency a language dictionary's words are grouped in. */
export const LANGUAGE_BAND = 500;

/** The parts of speech, in the order a band lists them. */
export const PARTS_OF_SPEECH = ["noun", "verb", "adjective", "adverb", "pronoun", "determiner", "preposition", "conjunction", "numeral", "interjection"];
const POS_NAME = { noun: "Noun", verb: "Verb", adjective: "Adjective", adverb: "Adverb", pronoun: "Pronoun", determiner: "Determiner", preposition: "Preposition", conjunction: "Conjunction", numeral: "Numeral", interjection: "Interjection" };

/** A language dictionary's shape: frequency band › part of speech, the word under it; each field with how a card shows
 * it (the example and its translations as one quote, the forms as chips, the rank left off), all changed in 설정. */
export const LANGUAGE_SHAPE = {
  levels: [{ key: "band", name: "Frequency band", type: "object", fields: [] }, { key: "pos", name: "Part of speech", type: "object", fields: [] }],
  top: [],
  termAt: 1,
  termLabel: "Word",
  fields: [
    { key: "about", name: "English", type: "string", role: "about" },
    { key: "korean", name: "Korean", type: "string", role: "korean" },
    { key: "synonyms", name: "Forms", type: "array", role: "synonyms", look: "chips" },
    { key: "rank", name: "Rank", type: "number", role: "", look: "hidden" },
    { key: "gender", name: "Gender", type: "string", role: "", look: "code", size: "small" },
    { key: "plural", name: "Plural", type: "string", role: "", look: "plain" },
    { key: "example", name: "Example", type: "string", role: "", look: "quote", size: "large" },
    { key: "exampleEn", name: "Example in English", type: "string", role: "", look: "quote" },
    { key: "exampleKo", name: "Example in Korean", type: "string", role: "", look: "quote" },
    { key: "note", name: "Note", type: "string", role: "note", look: "muted", size: "small" },
  ],
};

/** A word's band: "1–500", "501–1000", ... */
export const bandOf = (rank) => { const lo = Math.floor((rank - 1) / LANGUAGE_BAND) * LANGUAGE_BAND + 1; return `${lo}–${lo + LANGUAGE_BAND - 1}`; };

/**
 * A language's core vocabulary as a dictionary, made new (the page's own, to change as one's own).
 * @param {"es" | "de"} lang
 * @param {string} [name]
 */
export function languageDictionary(lang, name, now = Date.now()) {
  const L = WORD_LANGUAGES[lang];
  const dict = { ...newDictionary(name || `${L.en} core ${L.words.length.toLocaleString("en")}`, LANGUAGE_SHAPE, now), readme: languageReadme(lang), language: lang };
  /* the records made at once, each its id in rank order: putting 3,000 one by one would copy the list each time */
  const records = L.words.map(([rank, lemma, pos, gender, plural, forms, en, ko, example, exampleEn, exampleKo, note], id) => {
    const values = { about: en, korean: ko, synonyms: forms ? forms.split("; ") : [], rank };
    if (gender) values.gender = gender;
    if (plural) values.plural = plural;
    if (example) { values.example = example; values.exampleEn = exampleEn; values.exampleKo = exampleKo; }
    if (note) values.note = note;
    return { id, path: [bandOf(rank), POS_NAME[pos]], name: lemma, values };
  });
  /* putRecord cleans each value by its field, as an imported dictionary's are */
  const first = putRecord(dict, records[0], now);
  const cleaned = records.slice(1).map((r) => putRecord({ ...first, records: [] }, r, now).records[0]);
  return { ...first, records: [...first.records, ...cleaned] };
}

/** How many words a language has in each band and part of speech, for the README. */
const countsOf = (words) => {
  const by = new Map();
  for (const w of words) { const b = bandOf(w[0]); if (!by.has(b)) by.set(b, new Map()); by.get(b).set(w[2], (by.get(b).get(w[2]) || 0) + 1); }
  return by;
};

/** A language dictionary's README: what it is, how it is grouped, how its words were chosen, and its limits. */
export function languageReadme(lang) {
  const L = WORD_LANGUAGES[lang], n = L.words.length, by = countsOf(L.words);
  const pos = PARTS_OF_SPEECH.filter((p) => L.words.some((w) => w[2] === p));
  const rows = [...by].map(([band, m]) => `| ${band} | ${pos.map((p) => m.get(p) || 0).join(" | ")} |`).join("\n");
  const total = pos.map((p) => L.words.filter((w) => w[2] === p).length);
  const nouns = L.words.filter((w) => w[2] === "noun");
  const examples = L.words.filter((w) => w[8]).length, notes = L.words.filter((w) => w[11]).length;
  return `# ${L.en} core ${n.toLocaleString("en")}

The ${n.toLocaleString("en")} most common words of ${L.en} (${L.ko} 핵심 어휘), for reading ${L.en} texts with this page: open a folder of them, put this dictionary in use, and each word of the texts that is one of these is found under its own entry and placed on the map of meaning (의미 지도) with the words it keeps company with.

## What each word has

- **The word**, as a dictionary gives it: the infinitive of a verb, the singular of a noun${lang === "de" ? " (capitalised, without its article)" : ""}, the ${lang === "de" ? "uninflected" : "masculine singular"} form of an adjective.
- **Forms** (the synonyms): the inflected forms a text writes, so that ${lang === "de" ? "*Häuser*, *hat* or *ging*" : "*casas*, *tiene* or *fue*"} is the word itself. They are the forms a learner meets first, not every form.
- **English** (the definition) and **Korean** (the Korean name): its common meanings, the commonest first.
- **Rank**, from 1, the most common, and its **frequency band** of ${LANGUAGE_BAND}.
- For a noun, its **gender** (${Object.entries(L.genders).map(([k, v]) => `${k}, ${v}`).join("; ")}) and its **plural**.
- **An example sentence** in ${L.en}, with its English and Korean translations, for ${examples.toLocaleString("en")} words.
- **A note** where a learner needs one: an irregular verb, a false friend, a use that differs from English, for ${notes.toLocaleString("en")} words.

## How it is grouped

**Frequency band › Part of speech**, the word under it. ${nouns.length.toLocaleString("en")} of the words are nouns.

| Band | ${pos.map((p) => POS_NAME[p]).join(" | ")} |
|---|${pos.map(() => "---:").join("|")}|
${rows}
| **All** | ${total.join(" | ")} |

## Where it comes from

The words were chosen, ranked and written for this page, under its licence (Apache-2.0), from general knowledge of how often they occur in contemporary ${L.en}, written and spoken${lang === "es" ? ", in Spain and in Latin America" : ", in Germany, Austria and Switzerland"}. No published frequency dictionary's list, order, definitions or examples were copied. The ranks are approximate: they put the core vocabulary in a sensible order for learning, and are not a corpus count. The example sentences are made up for this dictionary.

## Its limits

- **Approximate ranks.** Two words a few hundred places apart may be about as common; a band is a better guide than a rank.
- **One entry per word.** A word with two parts of speech is under its main one, with the other in its meanings or note.
- **Common meanings only.** The meanings are the ones a learner needs first, not a full dictionary's senses.
- **Forms.** The forms listed are the common ones; a text's rarer forms (a verb's subjunctive, say) are not matched unless they are listed.
- **A form spelled like another word** is that word's: ${lang === "de" ? "*die* is the article *der*'s, and a noun and a verb that differ only in capitals (*Leben*, *leben*) are one entry, the other in its note" : "*vino* is the noun (wine), not *venir*'s past, and *fue* is *ser*'s, not *ir*'s"}. The page matches words without telling their senses apart.
`;
}

/**
 * A language dictionary's words as documents, to be read with a folder's: one Markdown file a group (frequency band ›
 * part of speech), its words in the dictionary's order, each with its meanings and its other fields as the shape shows
 * them: quoted fields (the example and its translations) as quotes, the rest a line each, unlabelled (a label on every
 * word would be what the documents seem to be about), those left off the cards left out. So the graph relates the
 * groups and the search finds a sentence. Made from the dictionary as it now is.
 * @param {any} d the dictionary
 * @returns {{ path: string, text: string }[]}
 */
export function examplesDocs(d) {
  const terms = dictionaryTerms(d);
  const groups = new Map();
  for (const t of terms) {
    const key = t.path.filter(Boolean).join("\u0000");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(t);
  }
  const safe = (s) => String(s).replace(/[\\/:*?"<>|]/g, "-");
  const line = (v) => (Array.isArray(v) ? `(${v.join(", ")})` : String(v));
  return [...groups].sort((a, b) => comparePaths(a[0].split("\u0000"), b[0].split("\u0000"))).map(([key, ts]) => {
    const path = key.split("\u0000");
    const lines = [`# ${path.join(" · ")}`, "", d.name, ""];
    for (const t of ts) {
      lines.push(`## ${t.name}${t.korean ? ` — ${t.korean}` : ""}`);
      if (t.about) lines.push(t.about);
      for (const { f, v } of shownFields(d, t, ["about", "korean"])) {
        const look = lookOf(f);
        if (look !== "hidden") lines.push(look === "quote" ? `> ${line(v)}` : line(v));
      }
      lines.push("");
    }
    /* the file named by its last level and the one above (Noun (501–1000).md): the graph shows file names alone */
    const last = safe(path[path.length - 1] || "words"), above = path.length > 1 ? safe(path[path.length - 2]) : "";
    return { path: (above ? above + "/" : "") + last + (above ? ` (${above})` : "") + ".md", text: lines.join("\n") };
  });
}

/**
 * A language dictionary made before its fields said how they are shown: the looks of its shape given to the fields it
 * still has (by key), unless one of its fields has a look already (then the person's are kept, as they are).
 * @param {any} d
 */
export function upgradeLanguage(d) {
  if (!d || !d.language || !Array.isArray(d.fields) || d.fields.some((f) => f.look)) return d;
  const byKey = new Map(LANGUAGE_SHAPE.fields.map((f) => [f.key, f]));
  return { ...d, fields: d.fields.map((f) => { const s = byKey.get(f.key); return s && s.look ? { ...f, look: s.look, ...(s.size ? { size: s.size } : {}) } : f; }) };
}
