// SPDX-License-Identifier: Apache-2.0
// The Korean evaluation set (#92): a seeded folder of Korean documents on 12 topics, and questions whose right answers
// are known, asked as people type them:
// - the word itself, and with a particle (매출, 매출을);
// - a typo of one letter (jamo), as a vowel or a consonant mixed up (메출);
// - initial consonants alone (ㅁㅊ);
// - in the other keyboard layout (aocnf);
// - a compound written as one (매출보고서) and spaced (매출 보고서), each asked both ways, when the folder writes it
//   both ways.
// Prints recall@10 (of at most 10 right answers), MRR, and the precision of the whole list (the share of every document
// listed that is right) for each kind:
//   node tests/eval/korean.mjs [--docs 360]
import { Corpus } from "../../src/page/application/indexing/index.js";
import { chosungOf, toQwerty } from "../../src/page/domain/search/index.js";
import { termsOf } from "../../src/page/domain/text/index.js";

const TOPICS = ["매출", "예산", "채용", "고객", "보안", "물류", "교육", "계약", "제품", "광고", "장애", "구매"];
/* the words compounds end in: each topic's compounds use some, so a piece alone does not pick a topic */
const PIECES = ["보고서", "계획서", "현황표", "회의록"];
const COMMON = "회의 일정 담당 검토 진행 결과 자료 부서 팀장 요청 확인 공유 정리 작성 문서 기준 방안 내부 외부 이번 분기 전년 대비 증가 감소 필요 협의 완료 예정 사항".split(" ");
const PARTICLES = ["", "", "을", "은", "이", "의", "에서", "으로"];

/* one vowel of the first syllable changed: a typo of one letter */
const VOWEL_SWAP = { "ㅐ": "ㅔ", "ㅔ": "ㅐ", "ㅖ": "ㅒ", "ㅒ": "ㅖ", "ㅗ": "ㅓ", "ㅓ": "ㅗ", "ㅜ": "ㅡ", "ㅡ": "ㅜ", "ㅏ": "ㅑ", "ㅑ": "ㅏ", "ㅛ": "ㅠ", "ㅠ": "ㅛ", "ㅣ": "ㅢ", "ㅢ": "ㅣ", "ㅘ": "ㅙ", "ㅙ": "ㅘ", "ㅚ": "ㅙ", "ㅝ": "ㅞ" };
const V = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ";
function typoOf(word) {
  const c = word.charCodeAt(0) - 0xac00, cho = Math.floor(c / 588), jung = Math.floor((c % 588) / 28), jong = c % 28;
  const swapped = VOWEL_SWAP[V[jung]];
  if (!swapped) return null;
  return String.fromCharCode(0xac00 + cho * 588 + V.indexOf(swapped) * 28 + jong) + word.slice(1);
}

/**
 * @param {{ docs?: number, seed?: number }} [o]
 */
export function koreanCorpus(o = {}) {
  const N = o.docs ?? 360;
  let seed = o.seed ?? 11;
  const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const docs = [];
  for (let i = 0; i < N; i++) {
    const t = i % TOPICS.length, word = TOPICS[t];
    /* a third of a topic's documents hold one of its compounds: written as one in half of them, spaced in the rest */
    const piece = PIECES[Math.floor(i / TOPICS.length) % PIECES.length], compound = rnd() < 0.34 ? (rnd() < 0.5 ? "joined" : "spaced") : "";
    const words = Array.from({ length: 50 }, () => (rnd() < 0.12 ? word + pick(PARTICLES) : pick(COMMON) + pick(PARTICLES)));
    if (compound) for (let k = 0; k < 2; k++) words.splice(Math.floor(rnd() * words.length), 0, compound === "joined" ? word + piece + pick(PARTICLES) : word + " " + piece + pick(PARTICLES));
    const text = words.join(" ");
    docs.push({ doc: { path: `t${t}/${i}.txt`, name: `${i}.txt`, meta: {}, text }, terms: termsOf(text), topic: t, compound: compound ? word + piece : "" });
  }
  const questions = [];
  TOPICS.forEach((word, t) => {
    const topic = (d) => d.topic === t;
    questions.push({ kind: "word", q: word, is: topic }, { kind: "particle", q: word + "을", is: topic });
    const typo = typoOf(word);
    if (typo) questions.push({ kind: "typo", q: typo, is: topic });
    questions.push({ kind: "chosung", q: chosungOf(word), is: topic }, { kind: "layout", q: toQwerty(word), is: topic });
    for (const piece of PIECES) {
      const c = word + piece, is = (d) => d.compound === c;
      if (!docs.some(is)) continue;
      questions.push({ kind: "compound as one", q: c, is }, { kind: "compound spaced", q: word + " " + piece, is });
    }
  });
  return { docs, questions };
}

export async function evaluateKorean(o = {}) {
  const set = koreanCorpus(o);
  const corpus = new Corpus();
  for (const d of set.docs) corpus.add(d.doc, d.terms);
  await corpus.build({});
  const byPath = new Map(set.docs.map((d) => [d.doc.path, d]));
  const out = {};
  for (const x of set.questions) {
    const relevant = new Set(corpus.docs.map((d, i) => [d, i]).filter(([d]) => x.is(byPath.get(d.path))).map(([, i]) => i));
    const ranked = corpus.search(x.q, 1000).map((r) => r.doc);
    const top = ranked.slice(0, 10).filter((d) => relevant.has(d)).length;
    const first = ranked.findIndex((d) => relevant.has(d));
    if (!out[x.kind]) out[x.kind] = { n: 0, recall: 0, mrr: 0, precision: 0 };
    const k = out[x.kind];
    k.n++;
    /* of every document the search lists, the share that is right: what a person reads past */
    k.precision += ranked.length ? ranked.filter((d) => relevant.has(d)).length / ranked.length : 0;
    k.recall += top / Math.min(10, relevant.size);
    k.mrr += first < 0 ? 0 : 1 / (first + 1);
  }
  for (const k of Object.values(out)) { k.recall /= k.n; k.mrr /= k.n; k.precision /= k.n; }
  return { docs: set.docs.length, questions: set.questions.length, kinds: out };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const at = process.argv.indexOf("--docs");
  const r = await evaluateKorean({ docs: at >= 0 ? Number(process.argv[at + 1]) : 360 });
  console.log(`${r.docs} documents, ${r.questions} questions (recall@10 of at most 10 right answers, MRR, precision of the list)`);
  for (const [kind, k] of Object.entries(r.kinds)) console.log(`  ${kind.padEnd(16)} ${String(k.n).padStart(3)}  recall@10 ${k.recall.toFixed(3)}  MRR ${k.mrr.toFixed(3)}  precision ${k.precision.toFixed(3)}`);
}
