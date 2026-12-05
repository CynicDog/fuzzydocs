// SPDX-License-Identifier: Apache-2.0
// A question asked in words, read for searching (no language model: the page's own rules). Its words are kept but the
// asking ones (어디, 알려줘, where, show...) and Korean particles at a word's end; what it asks for is read from its
// cues: how many (몇, how many), the latest (최근, latest), who (누가, 작성자, who), else the documents themselves. The
// company's dictionary, when one is open, widens each word that names a term to the term's names and synonyms. A turn
// of a conversation is read for how it builds on the one before: narrowing it (그 중, among them), dropping what holds a
// word (초안은 빼고, except drafts), keeping kinds of file (엑셀만, only PDFs).

import { normalName, termNames } from "../glossary/index.js";

const ASKING = new Set(("만 뿐 어디 어디에 어디서 어느 무엇 뭐 뭐야 개 개야 건 뭔가 어떤 어떻게 알려줘 알려 줘 주세요 찾아줘 찾아 찾기 보여줘 보여 있어 있나 있나요 있는지 있는 " +
  "관련 관련된 대한 대해 문서 문서들 파일 파일들 자료 내용 좀 해줘 해 줄래 줄 수 있을까 최근 최신 몇 몇개 몇개야 개수 누가 누구 작성자 만든 쓴 " +
  "what where which who whom how many much find show me list the a an about is are was were of in on for to with any all files file documents document docs doc latest recent newest count please").split(" "));
const PARTICLES = ["에서는", "에서", "으로", "부터", "까지", "이랑", "에게", "한테", "은", "는", "이", "가", "을", "를", "에", "의", "로", "와", "과", "도", "만", "랑"];

/** A word without the particle at its end, when what is left is a word still. */
export function stripParticle(w) {
  if (!/[가-힣]$/.test(w)) return w;
  for (const p of PARTICLES) if (w.endsWith(p) && w.length - p.length >= 2) return w.slice(0, -p.length);
  return w;
}

/**
 * @param {string} text
 * @returns {{ words: string[], intent: "count" | "latest" | "who" | "find" }}
 */
export function readQuestion(text) {
  const t = String(text || "").toLowerCase();
  const intent = /몇|개수|how many|count/.test(t) ? "count" : /최근|최신|latest|recent|newest/.test(t) ? "latest" : /누가|누구|작성자|who\b/.test(t) ? "who" : "find";
  const words = [];
  for (const raw of t.split(/[\s,.?!;:()"'“”‘’[\]{}]+/)) {
    if (!raw) continue;
    const w = stripParticle(raw.replace(/(해줘|알려줘|찾아줘|보여줘|있어|있나요|인가요|일까|이야|야)$/, "")) || raw;
    if (!w || ASKING.has(w) || ASKING.has(raw)) continue;
    if (!words.includes(w)) words.push(w);
  }
  return { words, intent };
}

/**
 * Each word that names a term, widened to the term's names and synonyms.
 * @param {string[]} words
 * @param {import("../glossary/glossary.js").Term[]} terms
 * @returns {{ words: string[], terms: import("../glossary/glossary.js").Term[] }}
 */
export function widen(words, terms) {
  const out = [...words], found = [];
  for (const w of words) {
    const k = normalName(w);
    if (!k) continue;
    for (const t of terms || []) {
      const names = termNames(t);
      if (!names.some((n) => normalName(n) === k)) continue;
      if (!found.includes(t)) found.push(t);
      for (const n of names) if (!out.some((o) => normalName(o) === normalName(n))) out.push(n);
    }
  }
  return { words: out, terms: found };
}

/* "among the ones before" */
const ASK_NARROW_RE = /그\s*중에서|그\s*중에|그\s*중|이\s*중에서|이\s*중에|이\s*중|거기서|거기에서|여기서|그\s*안에서|그\s*가운데|among (?:them|those|these)|of (?:them|those|these)|within (?:them|those|these)|\bonly\b|\bjust\b/gi;
/* the word before these is dropped (초안은 빼고), and the word after these (except drafts) */
const ASK_EXCEPT_AFTER = new Set(["빼고", "제외", "제외하고", "말고", "빼줘", "제외해줘"]);
const ASK_EXCEPT_BEFORE = new Set(["except", "without", "excluding", "not"]);
const ASK_FAMILY_WORDS = {
  excel: ["엑셀", "excel", "xlsx", "xls", "spreadsheet", "spreadsheets"], word: ["워드", "docx", "doc"],
  powerpoint: ["ppt", "pptx", "파워포인트", "powerpoint", "deck", "decks"], pdf: ["pdf", "pdfs"],
  image: ["이미지", "사진", "image", "images", "png", "jpg", "jpeg"], data: ["csv", "tsv"], text: ["텍스트", "txt", "md", "markdown"],
  chat: ["대화", "chat", "chats", "conversation", "conversations"],
};
const ASK_FAMILY_OF = new Map(Object.entries(ASK_FAMILY_WORDS).flatMap(([f, ws]) => ws.map((w) => [w, f])));

/**
 * One turn of a conversation: what `readQuestion` reads, and how it builds on the turn before.
 * @param {string} text
 * @returns {{ words: string[], intent: "count" | "latest" | "who" | "find", narrow: boolean, exclude: string[], families: string[] }}
 */
export function readTurn(text) {
  const all = String(text || "").toLowerCase();
  const narrow = new RegExp(ASK_NARROW_RE.source, "i").test(all);
  const toks = all.replace(ASK_NARROW_RE, " ").split(/[\s,.?!;:()"'“”‘’[\]{}]+/).filter(Boolean);
  const exclude = [], families = [], keep = [];
  for (let i = 0; i < toks.length; i++) {
    const raw = toks[i];
    if (ASK_EXCEPT_AFTER.has(raw)) { const prev = keep.pop(); if (prev) exclude.push(stripParticle(prev)); continue; }
    if (ASK_EXCEPT_BEFORE.has(raw)) { if (toks[i + 1]) exclude.push(stripParticle(toks[++i])); continue; }
    const fam = ASK_FAMILY_OF.get(stripParticle(raw)) || ASK_FAMILY_OF.get(raw);
    if (fam) { if (!families.includes(fam)) families.push(fam); continue; }
    keep.push(raw);
  }
  const { words } = readQuestion(keep.join(" "));
  return { words, intent: readQuestion(all).intent, narrow, exclude, families };
}
