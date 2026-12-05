// SPDX-License-Identifier: Apache-2.0
// The evaluation set for search by meaning (#52): a seeded folder of documents on 12 topics, each topic written in
// Korean in some documents and in English in others (and in both in a few), with a long tail of other words; a small
// dictionary that says which Korean and English words are one term; and questions whose right answers are known:
// every document of the topic asked about, in either language.
import { termsOf } from "../../src/page/domain/text/index.js";

const TOPICS = [
  { ko: "매출 실적 분기 목표 성장 영업이익", en: "revenue sales quarter target growth margin", term: ["매출", "revenue", "sales"] },
  { ko: "예산 비용 집행 절감 승인 배정", en: "budget cost spending savings approval allocation", term: ["예산", "budget"] },
  { ko: "채용 면접 후보 지원자 입사 공고", en: "hiring interview candidate applicant onboarding posting", term: ["채용", "hiring", "recruiting"] },
  { ko: "고객 만족 불만 응대 이탈 관리", en: "customer satisfaction complaint support churn retention", term: ["고객", "customer", "client"] },
  { ko: "보안 접근 권한 점검 침해 인증", en: "security access permission audit breach authentication", term: ["보안", "security"] },
  { ko: "물류 배송 창고 재고 운송 지연", en: "logistics shipping warehouse inventory freight delay", term: ["물류", "logistics"] },
  { ko: "교육 과정 연수 이수 강의 신입", en: "training course workshop completion lecture newcomer", term: ["교육", "training"] },
  { ko: "계약 조항 갱신 체결 위약 협상", en: "contract clause renewal signing penalty negotiation", term: ["계약", "contract", "agreement"] },
  { ko: "제품 출시 기능 로드맵 배포 개선", en: "product launch feature roadmap release improvement", term: ["제품", "product"] },
  { ko: "마케팅 캠페인 광고 브랜드 홍보 전환", en: "marketing campaign advertising brand promotion conversion", term: ["마케팅", "marketing"] },
  { ko: "장애 서버 복구 중단 모니터링 대응", en: "outage server recovery downtime monitoring incident", term: ["장애", "outage", "incident"] },
  { ko: "구매 공급업체 발주 단가 견적 납품", en: "procurement supplier purchase price quote delivery", term: ["구매", "procurement", "purchasing"] },
];

/**
 * @param {{ docs?: number, seed?: number, mixed?: number }} [o] `mixed`: the share of documents written in three
 *   sections, each on another topic (minutes of a meeting that went through three things); such a document is a
 *   right answer for each of its topics
 */
export function semanticCorpus(o = {}) {
  const N = o.docs ?? 480;
  let seed = o.seed ?? 7;
  const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const COMMON = "회의 보고 일정 검토 자료 공유 확인 정리 meeting report schedule review notes share check update".split(" ");
  const SYL = "ka ke ki ko ku ra re ri ro ru ma me mi mo mu ta te ti to tu na ne ni no nu".split(" ");
  const TAIL = Array.from({ length: 3000 }, (_v, k) => SYL[k % 25] + SYL[Math.floor(k / 25) % 25] + SYL[Math.floor(k / 625) % 25]);
  const docs = [];
  const sectionOf = (t, lang, length) => {
    const vocab = lang === "both" ? (TOPICS[t].ko + " " + TOPICS[t].en).split(" ") : TOPICS[t][lang].split(" ");
    return Array.from({ length }, () => { const u = rnd(); return u < 0.3 ? pick(vocab) : u < 0.45 ? pick(COMMON) : pick(TAIL); }).join(" ");
  };
  for (let i = 0; i < N; i++) {
    const t = i % TOPICS.length, lang = rnd() < 0.1 ? "both" : rnd() < 0.5 ? "ko" : "en";
    if (o.mixed && rnd() < o.mixed) {
      /* three sections: this topic and two others, each under its heading */
      const topics = [t, (t + 1 + Math.floor(rnd() * 5)) % TOPICS.length, (t + 6 + Math.floor(rnd() * 5)) % TOPICS.length];
      const sections = topics.map((x) => sectionOf(x, lang, 60));
      const blocks = sections.flatMap((text, k) => [{ type: "heading", level: 2, text: `${k + 1}.` }, { type: "paragraph", text }]);
      const text = sections.join("\n");
      docs.push({ doc: { path: `t${t}/${lang}/${i}.txt`, name: `${i}.txt`, meta: {}, text, blocks }, terms: termsOf(text), topic: t, topics, lang });
      continue;
    }
    const text = sectionOf(t, lang, 60);
    docs.push({ doc: { path: `t${t}/${lang}/${i}.txt`, name: `${i}.txt`, meta: {}, text, blocks: [{ type: "paragraph", text }] }, terms: termsOf(text), topic: t, topics: [t], lang });
  }
  /* `definitions`: each term defined in a line of its topic's words in both languages, as a dictionary's 설명 would */
  const dictionary = TOPICS.map((tp, id) => ({ id, name: tp.term[0], korean: tp.term[0], synonyms: tp.term.slice(1), path: ["eval"], formula: "", type: "", about: o.definitions ? tp.ko.split(" ").slice(1, 4).join(" ") + " / " + tp.en.split(" ").slice(1, 4).join(" ") : "" }));
  /* questions: each topic asked about in Korean and in English, by its dictionary word and by two of its own words */
  const questions = [];
  TOPICS.forEach((tp, t) => {
    const ko = tp.ko.split(" "), en = tp.en.split(" ");
    questions.push({ q: tp.term[0], lang: "ko", topic: t }, { q: tp.term[1], lang: "en", topic: t }, { q: ko[1] + " " + ko[2], lang: "ko", topic: t }, { q: en[1] + " " + en[2], lang: "en", topic: t });
  });
  const relevant = (topic) => new Set(docs.map((d, i) => [d, i]).filter(([d]) => d.topics.includes(topic)).map(([, i]) => i));
  return { docs, dictionary, questions, relevant };
}

/** recall@k, MRR and nDCG@k of a ranking against the relevant documents; k is as many as are relevant (R-precision)
 * unless given. */
export function scores(ranked, relevant, k = relevant.size) {
  const top = ranked.slice(0, k);
  const hits = top.filter((d) => relevant.has(d)).length;
  const first = ranked.findIndex((d) => relevant.has(d));
  let dcg = 0, ideal = 0;
  top.forEach((d, i) => { if (relevant.has(d)) dcg += 1 / Math.log2(i + 2); });
  for (let i = 0; i < Math.min(k, relevant.size); i++) ideal += 1 / Math.log2(i + 2);
  return { recall: hits / Math.min(k, relevant.size), mrr: first < 0 ? 0 : 1 / (first + 1), ndcg: ideal ? dcg / ideal : 0 };
}
