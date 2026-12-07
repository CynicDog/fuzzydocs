// SPDX-License-Identifier: Apache-2.0
// What the docs tools read of a Markdown file, as GitHub renders it: its headings and their anchors, its links and its
// code spans, outside fenced code blocks. Shared by the docs check (check.mjs) and the wiki writer (wiki.mjs).

/** The anchor GitHub gives a heading (github-slugger): its text lower-cased, punctuation dropped, spaces as hyphens. */
export function slugOf(heading) {
  const text = heading
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/`+([^`]*)`+/g, "$1")
    .replace(/(\*\*|__|\*)/g, "");
  return text.toLowerCase().trim().replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, "").replace(/\s/g, "-");
}

/** A file's lines, each with whether it is inside a fenced code block (the fence lines count as inside). */
export function linesOf(md) {
  let fence = null;
  return md.split("\n").map((text, i) => {
    const m = text.match(/^\s*(`{3,}|~{3,})/);
    if (fence) {
      if (m && m[1][0] === fence[0] && m[1].length >= fence.length) fence = null;
      return { text, line: i + 1, code: true };
    }
    if (m) { fence = m[1]; return { text, line: i + 1, code: true }; }
    return { text, line: i + 1, code: false };
  });
}

/** Every heading's anchor, numbered as GitHub numbers repeats (name, name-1, name-2). */
export function anchorsOf(md) {
  const seen = new Map(), out = new Set();
  for (const l of linesOf(md)) {
    if (l.code) continue;
    const m = l.text.match(/^#{1,6}\s+(.*?)\s*#*\s*$/);
    if (!m) continue;
    const base = slugOf(m[1]), n = seen.get(base) || 0;
    seen.set(base, n + 1);
    out.add(n ? `${base}-${n}` : base);
  }
  return out;
}

/** A line with its code spans' contents blanked to "x" of the same length, so a link is found around them. */
function masked(text) {
  return text.replace(/(`+)([\s\S]*?)\1/g, (_all, ticks, body) => ticks + "x".repeat(body.length) + ticks);
}

/** The code spans of a line outside fences, as written between their backticks. */
export function codeSpansOf(text) {
  return [...text.matchAll(/(`+)([\s\S]*?)\1/g)].map((m) => m[2].trim());
}

const LINK = /(!?)\[((?:[^\]\\]|\\.)*)\]\(([^()\s]+)(\s+"[^"]*")?\)/g;

/* The runs of lines a link can span: a paragraph's lines, outside fenced code (a link's text may wrap; a blank line or
   a fence ends it). Each run: its first line's number, its text joined, and the lines it is, in order. */
function runsOf(md) {
  const runs = [], all = linesOf(md);
  let run = null;
  all.forEach((l, i) => {
    if (l.code || !l.text.trim()) { run = null; runs.push({ i, keep: l.text }); return; }
    if (!run) { run = { i, line: l.line, texts: [] }; runs.push(run); }
    run.texts.push(l.text);
  });
  return runs;
}

/** Every inline link outside fenced code and code spans: its line, its text and its target. */
export function linksOf(md) {
  const out = [];
  for (const r of runsOf(md)) {
    if (!r.texts) continue;
    const text = r.texts.join("\n");
    for (const m of masked(text).matchAll(LINK)) {
      const urlAt = m.index + m[0].lastIndexOf("](") + 2;
      out.push({ line: r.line + (text.slice(0, urlAt).match(/\n/g) || []).length, url: m[3], at: m.index });
    }
  }
  return out;
}

/** The Markdown with each link's target replaced by `to(target)` (unchanged when it returns the same). */
export function rewriteLinks(md, to) {
  return runsOf(md).map((r) => {
    if (!r.texts) return r.keep;
    const text = r.texts.join("\n");
    let out = "", last = 0;
    for (const m of masked(text).matchAll(LINK)) {
      const urlAt = m.index + m[0].lastIndexOf("](") + 2;
      out += text.slice(last, urlAt) + to(m[3]);
      last = urlAt + m[3].length;
    }
    return out + text.slice(last);
  }).join("\n");
}

/** A target split into its path and anchor ("" for none). */
export function splitTarget(url) {
  const hash = url.indexOf("#");
  return hash < 0 ? { path: url, anchor: "" } : { path: url.slice(0, hash), anchor: url.slice(hash + 1) };
}

/** Whether a target leaves the repository (a web address, a mail address). */
export const isExternal = (url) => /^[a-z][a-z0-9+.-]*:/i.test(url);
