// SPDX-License-Identifier: Apache-2.0
// The dictionary in use read as documents too (bootstrap): its terms, a document a group, beside the folders open.

import { comparePaths, dictionaryTerms } from "../../domain/glossary/index.js";
import { lookOf, shownFields } from "./fields.js";

/**
 * A dictionary's terms as documents, to be read with a folder's: one Markdown file a group (its levels: a frequency
 * band › part of speech, a subject area › subject), its terms in the dictionary's order, each with its names and
 * meanings and its other fields as the shape shows them: quoted fields (an example and its translations) as quotes,
 * the rest a line each, unlabelled (a label on every term would be what the documents seem to be about), those left
 * off the cards left out. So the graph relates the groups and the search finds a definition, a formula or a sentence.
 * Made from the dictionary as it now is.
 * @param {any} d the dictionary
 * @returns {{ path: string, text: string }[]}
 */
export function dictionaryDocs(d) {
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
