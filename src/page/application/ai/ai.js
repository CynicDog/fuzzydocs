// SPDX-License-Identifier: Apache-2.0
// AI as the page uses it (docs/09-ask-and-ai.md): providers of two optional capabilities, through one interface.
// - `embed(texts, role)` → unit vectors; `role` is "query" or "passage".
// - `answer({ system, user })` → text citing the passages sent as [1], [2], …
// A provider says where its work runs ("page", "pc" or "network"), which the page shows while it is on.
// This module holds what does not depend on any provider: the prompt, the citations read back, and the blending of
// vector scores into a ranking.

/**
 * @typedef {{ id: string, name: string, where: "page" | "pc" | "network", embed?: (texts: string[], role: "query" | "passage") => Promise<Float32Array[]>, answer?: (prompt: { system: string, user: string }) => Promise<{ text: string, refused?: boolean, model?: string }> }} Provider
 * @typedef {{ file: string, place: string, text: string }} SentPassage
 */

const SYSTEM = "You answer questions about a company's documents using only the numbered passages given. Cite each passage you use by its number in square brackets, as [1] or [2][3], right after the claim it supports. If the passages do not answer the question, say so plainly; do not use other knowledge. Answer in the language of the question.";

/**
 * The prompt for a question and the passages search found: each passage numbered, with its file and place.
 * @param {string} question
 * @param {SentPassage[]} passages
 * @returns {{ system: string, user: string }}
 */
export function promptFor(question, passages) {
  const list = passages.map((p, i) => `[${i + 1}] ${p.file}${p.place ? " · " + p.place : ""}\n${p.text.trim()}`).join("\n\n");
  return { system: SYSTEM, user: `Passages:\n\n${list}\n\nQuestion: ${question.trim()}` };
}

/** The prompt as one text, for handing off to an AI by pasting (Copilot, a company chat). */
export function promptText(p) {
  return `${p.system}\n\n${p.user}\n`;
}

/**
 * An answer's citations read back: the text in parts, each a run of text or a citation of passage n (1-based); the
 * passages it cites; the numbers it cites that were not sent; and whether it cites nothing sent at all.
 * @param {string} text
 * @param {number} sent how many passages were sent
 */
export function citationsOf(text, sent) {
  const parts = [], cited = new Set(), unknown = new Set();
  let at = 0;
  for (const m of String(text).matchAll(/\[(\d{1,3}(?:\s*[,–-]\s*\d{1,3})*)\]/g)) {
    if (m.index > at) parts.push({ text: text.slice(at, m.index) });
    const ns = [];
    for (const piece of m[1].split(/\s*,\s*/)) {
      const range = piece.split(/\s*[–-]\s*/).map(Number);
      if (range.length === 2 && range[1] >= range[0] && range[1] - range[0] < 20) for (let k = range[0]; k <= range[1]; k++) ns.push(k);
      else ns.push(range[0]);
    }
    for (const n of ns) {
      if (n >= 1 && n <= sent) { cited.add(n); parts.push({ cite: n }); }
      else { unknown.add(n); parts.push({ text: `[${n}]` }); }
    }
    at = m.index + m[0].length;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return { parts, cited: [...cited].sort((a, b) => a - b), unknown: [...unknown], unsupported: cited.size === 0 };
}

/** The cosine of two unit vectors. */
export function cosine(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

/**
 * Results re-ranked by blending their own order with a vector's: reciprocal rank fusion of the given ranking and the
 * ranking by cosine to the query (k = 60), so neither score's scale matters.
 * @template {{ doc: number }} R
 * @param {R[]} results best first
 * @param {Float32Array} query
 * @param {Float32Array[]} vectors one a result
 * @param {number} [weight] of the vector ranking against the first, 1 for equal
 * @returns {(R & { cosine: number })[]}
 */
export function blendByVectors(results, query, vectors, weight = 1) {
  const cos = vectors.map((v) => cosine(query, v));
  const byVector = cos.map((c, i) => [i, c]).sort((a, b) => b[1] - a[1]).map(([i]) => i);
  const score = new Float64Array(results.length);
  results.forEach((_r, i) => { score[i] += 1 / (60 + i + 1); });
  byVector.forEach((i, rank) => { score[i] += weight / (60 + rank + 1); });
  return results.map((r, i) => ({ ...r, cosine: cos[i], blended: score[i] })).sort((a, b) => b.blended - a.blended);
}
