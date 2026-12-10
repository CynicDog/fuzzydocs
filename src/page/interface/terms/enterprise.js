// SPDX-License-Identifier: Apache-2.0
// The built-in dictionary, the Enterprise Business Dictionary: one English dictionary of a company's business, its
// finance and risk, and an insurer's business, non-life and life and health, for a company's corpus before it has a
// dictionary of its own.
// - Two levels, subject area › subject, with the term under the subject. The taxonomy is defined once: each subject
//   area is a data file of its own under enterprise/ (its name, its subjects in order, their terms), and ENTERPRISE_PARTS
//   below orders the areas and groups them in three parts (business, finance and risk, insurance), which the README
//   and the suggestion evaluation's folds use. A term is in one subject only.
// - One concept, one term: no two terms are the same concept, and no name, Korean name or synonym belongs to two terms
//   or names another term's concept (retention is reinsurance's Net Retention, not Customer Retention Rate's).
// - Definitions are written for this page, under its licence, by ISO/IEC 11179-4 (singular, a descriptive phrase that
//   says what the concept is, precise, concise, standing alone, no rationale or procedure, not circular) and ISO
//   704:2000 (the broader concept first, then what sets this one apart; no examples, open lists or hidden definitions,
//   which go in the note; negative only where an absence is essential).
// - No data type: a column's type and whether it is personal data are the IT meta's (스키마), not the dictionary's.
// - Synonyms are other names and the abbreviations columns are written with (cust_id, qty, amt, clm_no, ibnr).
// - Formulas, for metrics, use the dictionary's own terms; the convention used is said in the definition or the note
//   where published sources differ.
// - References name the standards, laws and texts a term agrees with (ISO 4217, IFRS 17 paragraphs, Directive
//   2009/138/EC articles, Friedland's chapters...): names only, no text taken from them.
// - Each term is in Korean too: its Korean name is the official one (a law, K-IFRS, the 공공데이터 공통표준용어) where
//   there is one, the earlier or practice name kept as a synonym; its Korean definition and note are written by KS X
//   ISO 704 as a Korean standard writes them (one noun phrase, the broader concept last); its Korean sources name the
//   law article, K-IFRS paragraph or glossary entry; and its 공통표준 mapping gives the standard term, abbreviation and
//   domain a column for it takes. The page shows the Korean definition and note first when it speaks Korean.
// enterpriseReadme() writes the scope, the tree and the sources as the dictionary's README, which its README tab shows.

import { COMMON_STD_FIELDS, newDictionary, putRecord, splitSources } from "../../domain/glossary/index.js";
import { ACTUARIAL_AREA } from "./enterprise/actuarial.js";
import { BILLING_AREA } from "./enterprise/billing.js";
import { CATASTROPHE_AREA } from "./enterprise/catastrophe.js";
import { CLAIMS_AREA } from "./enterprise/claims.js";
import { DISTRIBUTION_AREA } from "./enterprise/distribution.js";
import { FINANCE_AREA } from "./enterprise/finance.js";
import { LIFE_AREA } from "./enterprise/life.js";
import { LOGISTICS_AREA } from "./enterprise/logistics.js";
import { ORDERS_AREA } from "./enterprise/orders.js";
import { PARTY_AREA } from "./enterprise/party.js";
import { PEOPLE_AREA } from "./enterprise/people.js";
import { POLICY_AREA } from "./enterprise/policy.js";
import { PRODUCT_AREA } from "./enterprise/product.js";
import { REFERENCE_AREA } from "./enterprise/reference.js";
import { REINSURANCE_AREA } from "./enterprise/reinsurance.js";
import { RISK_AREA } from "./enterprise/risk.js";
import { SALES_AREA } from "./enterprise/sales.js";
import { STRATEGY_AREA } from "./enterprise/strategy.js";
import { TREASURY_AREA } from "./enterprise/treasury.js";
import { UNDERWRITING_AREA } from "./enterprise/underwriting.js";
import { WORK_AREA } from "./enterprise/work.js";

/** The dictionary's shape: two levels, the term under the second; its fields named in English, the Korean ones beside. */
export const ENTERPRISE_SHAPE = {
  levels: [{ key: "area", name: "Subject area", type: "object", fields: [] }, { key: "subject", name: "Subject", type: "object", fields: [] }],
  top: [],
  termAt: 1,
  termLabel: "Term",
  fields: [
    { key: "about", name: "Definition", type: "string", role: "about" },
    { key: "note", name: "Note", type: "string", role: "note" },
    { key: "synonyms", name: "Synonyms", type: "array", role: "synonyms" },
    { key: "formula", name: "Formula", type: "string", role: "formula" },
    { key: "korean", name: "Korean name", type: "string", role: "korean" },
    { key: "reference", name: "Sources", type: "array", role: "sources" },
    { key: "aboutKo", name: "Korean definition", type: "string", role: "aboutKo" },
    { key: "noteKo", name: "Korean note", type: "string", role: "noteKo" },
    { key: "sourcesKo", name: "Korean sources", type: "array", role: "sourcesKo" },
    { key: "commonStd", name: "Public data standard", type: "object", role: "commonStd", children: COMMON_STD_FIELDS },
  ],
};

/*
 * The parts, each with its subject areas in order. An area is [name, subjects]; a subject is [name, terms]; a term is
 * [name, Korean name, synonyms ("; " between), definition, formula, reference, note, Korean], the Korean being
 * { about, note, sources, std: { term, abbr, domain, basis } }: the Korean definition and note, the Korean sources, and
 * the 공통표준 mapping, `registered` when the 공통표준용어 has the term and `composed` when it is made of 공통표준단어.
 * The note holds what ISO 704:2000 (6.5) keeps out of a definition: examples, typical members, values in force, a
 * deprecated name, and the broader or neighbouring term a concept is told apart from.
 */
export const ENTERPRISE_PARTS = [
  ["Business", [PARTY_AREA, PRODUCT_AREA, SALES_AREA, ORDERS_AREA, LOGISTICS_AREA, WORK_AREA, BILLING_AREA, PEOPLE_AREA, STRATEGY_AREA, REFERENCE_AREA]],
  ["Finance and risk", [FINANCE_AREA, TREASURY_AREA, RISK_AREA]],
  ["Insurance", [POLICY_AREA, UNDERWRITING_AREA, CLAIMS_AREA, LIFE_AREA, DISTRIBUTION_AREA, REINSURANCE_AREA, CATASTROPHE_AREA, ACTUARIAL_AREA]],
];

/** The subject areas, in the parts' order. */
export const ENTERPRISE_TERMS = ENTERPRISE_PARTS.flatMap(([, areas]) => areas);

const termsOfArea = ([, subjects]) => subjects.flatMap(([, terms]) => terms);

/** How many terms the built-in dictionary has. */
export const ENTERPRISE_COUNT = ENTERPRISE_TERMS.reduce((n, area) => n + termsOfArea(area).length, 0);

/**
 * The built-in dictionary, made new (a dictionary of the page's own, to change as one's own).
 * @param {string} name
 * @param {number} [now]
 * @param {(key: string) => string} [named] its fields' names in the page's language, by role (and "commonStd.<part>"
 *   for the parts of 공통표준), and its kind's by "term": its pages show its fields under their names, as any
 *   dictionary's do
 */
export function enterpriseDictionary(name, now = Date.now(), named) {
  const shape = !named ? ENTERPRISE_SHAPE : {
    ...ENTERPRISE_SHAPE,
    termLabel: named("term") || ENTERPRISE_SHAPE.termLabel,
    fields: ENTERPRISE_SHAPE.fields.map((f) => ({ ...f, name: (f.role && named(f.role)) || f.name, ...(f.children ? { children: f.children.map((c) => ({ ...c, name: named(f.role + "." + c.key) || c.name })) } : {}) })),
  };
  const dict = { ...newDictionary(name, shape, now), readme: enterpriseReadme() };
  const records = [];
  for (const [area, subjects] of ENTERPRISE_TERMS) {
    for (const [subject, terms] of subjects) {
      for (const [term, korean, synonyms, about, formula, reference, note, ko] of terms) {
        const values = { about, synonyms: synonyms ? synonyms.split("; ") : [], korean };
        if (formula) values.formula = formula;
        if (reference) values.reference = splitSources(reference);
        if (note) values.note = note;
        if (ko) {
          values.aboutKo = ko.about;
          if (ko.note) values.noteKo = ko.note;
          if (ko.sources && ko.sources.length) values.sourcesKo = ko.sources;
          if (ko.std) values.commonStd = ko.std;
        }
        records.push({ path: [area, subject], name: term, values });
      }
    }
  }
  /* put one by one, each given the next id */
  return records.reduce((d, r) => putRecord(d, r, now), dict);
}

/** A part's subject areas, each with its subjects and their terms, and how many terms and formulas it has. */
const areaRows = (areas) => areas.map((area) => {
  const [name, subjects] = area, terms = termsOfArea(area);
  return `| ${name} | ${subjects.map(([s, ts]) => `${s} (${ts.length})`).join(", ")} | ${terms.length} | ${terms.filter((t) => t[4]).length} |`;
}).join("\n");

/** The tree, part by part, as the README shows it. */
const treeOf = () => ENTERPRISE_PARTS.map(([part, areas]) => {
  const n = areas.reduce((m, a) => m + termsOfArea(a).length, 0);
  return `### ${part}: ${n} terms in ${areas.length} subject areas\n\n| Subject area | Subjects (terms) | Terms | Formulas |\n|---|---|---|---|\n${areaRows(areas)}`;
}).join("\n\n");

/**
 * The dictionary's README: its scope, its tree, where it came from and how it is written, shown in its README tab.
 * Its numbers are counted from ENTERPRISE_PARTS, so they are the dictionary's own.
 */
export function enterpriseReadme() {
  const all = ENTERPRISE_TERMS.flatMap(termsOfArea);
  const formulas = all.filter((t) => t[4]).length, subjects = ENTERPRISE_TERMS.reduce((n, [, ss]) => n + ss.length, 0);
  const koSourced = all.filter((t) => t[7] && t[7].sources && t[7].sources.length).length;
  const registered = all.filter((t) => t[7] && t[7].std && t[7].std.basis === "registered").length, composed = all.filter((t) => t[7] && t[7].std && t[7].std.basis === "composed").length;
  return `# Enterprise Business Dictionary

An English business dictionary of **${ENTERPRISE_COUNT} terms** in **${ENTERPRISE_TERMS.length} subject areas** and ${subjects} subjects, with **${formulas} metric formulas** the page runs on the folder's tables. It is built into fuzzydocs for a company's documents and data before the company has a dictionary of its own. Once added, it is yours like any other dictionary: rename it, reshape it, add, change or delete its terms, and edit this README.

## What it covers

One dictionary, in three parts:

- **Business.** What any company has: parties and their contacts, products and prices, sales and marketing, contracts and orders, logistics, projects, billing and payment, people, strategy, and the reference data (dates, places, measures, identifiers, documents) every other area uses.
- **Finance and risk.** The ledger and the statements, budget, tax and fixed assets; financial instruments under IFRS 9 and IFRS 13; insurance contracts under IFRS 17; treasury and investments; risk management, risk measures and the regulatory capital regimes (Solvency II, K-ICS, Basel III).
- **Insurance.** An insurer's business: policies and covers, underwriting and premium, claims; life and health insurance (life and health products, riders and benefits, the application and the issue of a policy, premium payment, persistency and lapse, life underwriting, the value of new business); distribution and conduct, with the agency force and its channels; reinsurance, catastrophe exposure and modelling, and actuarial work (reserving, ratemaking, credibility, life contingencies, financial mathematics).

It was three dictionaries, the enterprise, insurance and finance and actuarial ones, made into one: each concept is one term, under one subject, with one set of names. A column name leads to one term, whatever part its table comes from.

## How it is organized

Two levels, **Subject area › Subject**, with the term under the subject. The business areas follow the core that the enterprise data models agree on: Silverston's universal data models (parties, products, orders, shipments, work efforts, invoicing, accounting and budgeting, human resources) [1], the Enterprise Ontology's activity, organisation, strategy, marketing and time [2], REA's resources, events and agents [3], and TOVE [4]. The finance and risk areas follow the standards a finance, actuarial or risk team reports under; the insurance areas follow a non-life insurer's work, from writing a policy to reserving for its claims. Subject areas that are one domain are one area: Finance and accounting holds the ledger and the IFRS 9 and IFRS 17 subjects together, Risk and capital holds every capital regime, and Reserving, Reinsurance and Catastrophe each gather the operational and the actuarial terms of their field.

${treeOf()}

## Where it comes from

Every definition is written for this dictionary, under the app's licence (Apache-2.0), and each term's **Reference** names the standards, laws and texts it agrees with, by paragraph, article or chapter where it has them. Names only: no text is taken from them.

**Business.** It is not copied from one published vocabulary. The open ones that cover a company's everyday concepts do not allow that:

| Source | What it covers | Why its text is not used |
|---|---|---|
| UN/CEFACT Web Vocabulary | Trade, parties, invoices, payment, delivery | Its terms of use forbid redistribution and derivative works |
| IFRS Taxonomy | Financial reporting | Not for commercial use |
| APQC Process Classification Framework | Business processes | Reproduction is forbidden |
| US GAAP Financial Reporting Taxonomy | US financial reporting | Verbatim copies only |
| W3C ORG ontology | Organizations | Verbatim copies only (W3C document licence) |
| schema.org | A broad web vocabulary | CC BY-SA 3.0: copied text would be share-alike |

The business terms agree with ISO 4217, ISO 3166-1, ISO 8601, ISO 17442, ISO 13616, ISO 9362, GS1, ICC Incoterms 2020, UN/CEFACT Recommendation 20, UN/LOCODE, schema.org, Microsoft CDM, W3C ORG, and the metric formulas published by the CFA Institute and OpenStax (margins, turnover, DSO, DPO, current ratio), SHRM and the BLS (employee turnover), PMI (earned value) and Farris et al. (churn, market share).

**Sources of each term.** A term's sources come first under 출처, international and other countries' before the Korean ones. Beside the standards above they are: the European e-invoicing standard EN 16931-1, by business term (BT-1 the invoice number, BT-20 the payment terms, BT-131 the line amount), with UNTDID 1001 [40]; UN/EDIFACT ORDERS, DESADV and RECADV, OASIS UBL 2.1 and ISO 20022 [41]; the Open Contracting Data Standard [42]; the XBRL Global Ledger taxonomy (gl-cor) [43]; the IASB's *Conceptual Framework for Financial Reporting* (2018), IFRS 15, IFRS 7, IAS 2, IAS 19 and IAS 34, and IPSAS 24 [44]; CIMA's *Official Terminology* [45]; the ILO's ISCO-08, ICSE-18 and resolution concerning the measurement of working time (2008), Eurostat's glossary, ISO 30414, and the BLS's JOLTS and employer costs for employee compensation [46]; the ASCM *Supply Chain Dictionary* [47]; NIST SP 811, IEC 31010:2019 and ISO 10002:2018 [48]; the SEC's Investor.gov glossary and the NAIC's annual statement, *Insurance Fraud Prevention Model Act* and antifraud plan guideline [49]; ISO (Verisk) commercial property forms and construction codes, Verisk PCS, FEMA flood zones and Thatcham group rating [50]; Directive 1999/37/EC, Directive 2006/126/EC, Directive 2009/103/EC and the EIOPA complaints-handling guidelines; Ireland's Road Traffic Act 2002, Criminal Justice Act 2011, Personal Injuries Assessment Board Act 2003 and Personal Injuries Guidelines [51]; for reinsurance and catastrophe, Mata (2000), Morel (2013) and Grossi and Kunreuther (2005) [52]; and, for life and health insurance, Black, Skipper and Black (2015), Dickson, Hardy and Waters (2020), the NAIC's life, annuity, long-term care and producer model laws, the IAIS's Insurance Core Principles, the ABI's statement on critical illness cover and the CFO Forum's EEV and MCEV principles [53]. A term none of these defines (a company's own codes and housekeeping fields, most of them) has none, and so does a common insurance word whose source could not be checked.

**Finance and accounting.** The IFRS Standards as the EU endorsed and consolidated them in Commission Regulation (EU) 2023/1803 [13]: IFRS 9 Appendix A and chapters 4–6, IFRS 13 paragraphs 9–90, IFRS 17 Appendix A, paragraphs 32–90, B61–B136 and Appendix C, IAS 1, IAS 7, IAS 12, IAS 16, IAS 21, IAS 36 and IAS 37; IFRS 18, which replaces IAS 1 from 2027 [14]. The Korean names follow the KASB's K-IFRS texts (1109, 1113, 1117, 1001, 1007, 1012, 1021, 1036, 1037) [15]. The IFRS Foundation's standards are its copyright and are cited by paragraph.

**Risk and capital.** Solvency II: Directive 2009/138/EC as amended by Directive (EU) 2025/2, which applies from 30 January 2027 [16]; Delegated Regulation (EU) 2015/35 and its amendment by Delegated Regulation (EU) 2026/269 [17]; Implementing Regulations (EU) 2023/895 and 2016/1800 [18]. Values that change on 30 January 2027 (the cost-of-capital rate, the symmetric adjustment's corridor, the volatility adjustment, the first smoothing point) are in the notes as before and after. K-ICS: 보험업감독규정 제7-1조, 제7-2조 and 보험업감독업무시행세칙 별표22 [19]. Basel III: the BCBS's consolidated Basel Framework (CAP10, RBC20, LCR20–40, NSF20–30) and the LCR (2013) and NSFR (2014) standards [20]; the Korean names follow 은행업감독규정. The EU acts, Korean regulations and BCBS standards are cited by article or chapter so that a reader can look them up.

**Insurance.** The insurance terms are what a non-life insurer's corpus carries. They were drawn from the corpus of a fictional Irish non-life insurer that writes motor, household, commercial property, liability and marine cargo business, reports under IFRS 17 with the premium allocation approach and under the Solvency II standard formula, and sells direct and through brokers: every insurance concept that its databases name in a column's description is a term here, under that name, and so are the core concepts its documents use without a column (*Loss Ratio*, *Chain Ladder*, *Solvency Capital Requirement*, *Hours Clause*, *Price Walking*). They agree with Directive (EU) 2016/97 and Implementing Regulation (EU) 2017/1469 (insurance distribution) [21]; the Consumer Insurance Contracts Act 2019, the Central Bank of Ireland's *Consumer Protection Code*, the Insurance Act 1964 and the Stamp Duties Consolidation Act 1999 [22]; ACORD's data standards, licensed to its members [23]; and the *Institute Cargo Clauses* and Incoterms 2020 [24]. The life and health terms are what a life and health insurer that sells through its own agents, corporate agencies and banks carries: its products (term, whole life, endowment, annuity, variable and universal life; critical illness, medical expense and long-term care), the base policy and its riders, the application and its acceptance, the premium payment term and the grace period, persistency, lapse and surrender, replacement, the agent's appointment and termination, agent retention, up-front and servicing commission and its chargeback, and the value of new business. They agree with Black, Skipper and Black's *Life Insurance* and Dickson, Hardy and Waters's *Actuarial Mathematics for Life Contingent Risks*, the NAIC's model laws on nonforfeiture, replacement, universal and variable life, annuity disclosure, accelerated benefits, long-term care and producer licensing, and the CFO Forum's embedded value principles [53]; in Korean, with 상법's 인보험 (제727조~제739조의3), 보험업법 (보험설계사, 보험대리점, 승환계약, 변액보험, 배당보험계약), 보험업감독규정 (주계약과 특약, 보장성보험과 저축성보험, 수수료등 지급기준, 계약유지율과 설계사정착률의 공시) and the glossaries of 금융감독원 and 손해보험협회.

**Actuarial.** Friedland's *Estimating Unpaid Claims Using Basic Techniques* [25] and Werner and Modlin's *Basic Ratemaking* [26], the CAS's texts; Mack (1993) [27]; Bornhuetter and Ferguson (1972) [28]; Bühlmann (1967) [29]; Clark's *Basics of Reinsurance Pricing* [30]; Hardy's study note on risk measures and Acerbi and Tasche on expected shortfall [31]; Homer and Li on catastrophe model results [32]; the International Actuarial Notation and the SOA's FM notation [33]; Bowers et al. and Klugman, Panjer and Willmot, cited by chapter.

## How each term is written

- **Definition.** One sentence, by ISO/IEC 11179-4 [5]: in the singular, a descriptive phrase that says what the concept is, precise, concise, able to stand alone, without rationale or procedure, and not circular. By ISO 704:2000 [6], it is an *intensional definition*: it starts from the broader concept and adds the characteristics that set this one apart (*Invoice: a commercial document that states...*; *Quota Share: reinsurance under which the reinsurer takes the same fixed share of the premium and claims of every risk in a class*) (6.2.1). It holds no examples, open-ended lists, parentheses or hidden definitions of other concepts (6.3.3, 6.4.2), does not use its own term (6.4.1), and says what the concept is rather than what it is not, unless an absence is essential, as for *Lead*, *Order Backlog* and *Incurred But Not Reported Reserve* (6.4.3).
- **Note.** What ISO 704 keeps out of a definition goes here (6.5): typical members (*USD, EUR and KRW are currency codes*), scales, rates and thresholds in force at the time of writing (the 4.75% cost of capital from 2027, 1,082 claims for full credibility), the convention other sources use, calculations the page's formula language cannot write, and the broader or neighbouring term a concept is told apart from (*Insurance Revenue* and *Revenue*, *Valuation Discount Rate* and *Price Discount Rate*).
- **Name.** The one preferred term. A data element's name ends in its ISO/IEC 11179 and CCTS representation term [10] where one fits: Customer Identifier, Order Date, Unit Price, Currency Code, Claim Number, Sum Insured, Line of Business Code. Where a column of the insurer's registry holds the concept, the name is the column's business name.
- **Synonyms.** Admitted terms and the abbreviations columns are written with: \`cust_id\`, \`qty\`, \`po_no\`, \`clm_no\`, \`ibnr\`, \`gwp\`, \`scr\`, \`ecl_amt\`, \`isin\`. Matching column names by such lists, and by splitting and expanding abbreviations, is the basic technique of schema matching [11, 12]. No synonym belongs to two terms, and none names another term's concept: *retention* is reinsurance's *Net Retention*, not *Customer Retention Rate*'s; *severity* is *Claim Severity*, not a risk's *Impact*; *discount rate* is the *Valuation Discount Rate* of IFRS 17, while the share taken off a price is *Price Discount Rate*; *line of business* is the class of insurance (*Line of Business Code*), not a *Business Unit*. A deprecated name is a synonym whose note says so and what replaced it (*building block approach* for the General Measurement Model).
- **Korean name.** Each term has one, so Korean column headers match too: the official term where a Korean law, K-IFRS or the 공공데이터 공통표준용어 has one (보험계약마진, 상각후원가, 지급여력비율, 보험인수, 청구권대위, 고객번호), and otherwise the one Korean practitioners use (개별추산액, 테일팩터). The earlier or practice name stays a synonym, so it still finds the term (K-IFRS 매출 → 수익, K-ICS 비율 → 지급여력비율, 언더라이팅 → 보험인수). One style: a compound noun is written joined, as Korean data standards and the IT meta's logical names write a term (고객번호, 계약상태코드, 재보험자인수비율); a name that is a phrase, with a particle or a verb form in it, keeps its spaces as K-IFRS writes it (신용이 손상된 금융자산, 비금융위험에 대한 위험조정); a regime's legal name keeps the spacing of the rule that names it (건전성감독기준 재무상태표); a space beside Latin letters or digits stays (ECL 1단계, Solvency II 지급여력비율).
- **Korean definition and note.** Written by KS X ISO 704, the Korean adoption of ISO 704, as a Korean standard writes a definition: one noun phrase with the broader concept last and no final period (고객번호: 기업 안에서 한 고객을 다른 모든 고객과 구별하는 식별자), quoted or paraphrased from the law, K-IFRS paragraph or glossary entry that defines the concept where one does. The Korean note is plain sentences: the Korean law or K-IFRS paragraph that governs the concept, and where Korean practice differs from the English.
- **Korean sources.** The article, paragraph or entry the Korean text follows (보험업법 시행령 제65조제1항제3호, K-IFRS 제1117호 부록 A, 공통표준용어(8차) 「고객번호」), for ${koSourced} of the terms.
- **Public data standard (공통표준).** The 공공데이터 공통표준 a column for the term takes: the standard term, its English abbreviation and its domain (고객번호 · CUST_NO · 번호V10). For ${registered} terms the 공통표준용어 registers the term; for ${composed} more it is composed of 공통표준단어, each word checked for its meaning there (통화 in the standard words is a telephone call, so a currency is 화폐, CRNC).
- **Formula.** For a metric, a formula over the dictionary's own terms: margins, turnover and days outstanding; churn and market share; earned value; the loss, expense and combined ratios on earned premium; rate on line; the solvency, K-ICS, CET1, liquidity coverage and net stable funding ratios; the IFRS 17 insurance service result; the loss ratio method's indicated rate change. Where sources differ, the definition or the note says which convention is used: DSO with receivables at the end of the period, churn against customers at the start, the loss ratio on accident years against ultimate loss.
- **Reference.** The standards, laws and texts a term agrees with, by name, paragraph, article or chapter.

These are the attributes DAMA-DMBOK [7], SBVR [8] and SKOS [9] give a glossary entry: preferred name, definition, synonyms and source.

## In Korean

Every term is in Korean too: its Korean name, a Korean definition and note, the Korean sources they follow and the 공통표준 mapping. When the page speaks Korean, a term's page shows the Korean definition and note first and the English beneath; in English, the reverse. The JSON export keeps every field.

**Korean sources.** Only sources that were opened and read, cited by article, paragraph or entry:

| Source | What it gives |
|---|---|
| 국가법령정보센터 [34]: 상법 (보험편), 보험업법 and its 시행령, 보험업감독규정 and 보험업감독업무시행세칙, 개인정보 보호법 and its 시행령, 신용정보법, 부가가치세법 and its 시행령, 법인세법, 소득세법, 국세기본법, 외부감사법 and its 시행령, 자본시장법, 금융소비자보호법, 금융사지배구조법, 근로기준법, 도로명주소법, 주민등록법, 출입국관리법, 여권법, 국가공무원법 | Legal names and definitions: 보험자, 피보험자, 보험가액, 책임준비금, 지급여력비율, 고유식별정보, 세금계산서, 원천징수 |
| K-IFRS 한국어판, 한국회계기준원 회계기준 열람서비스 [35]: 제1001, 1002, 1007, 1012, 1016, 1019, 1021, 1036, 1037, 1038, 1107, 1109, 1113, 1115, 1117호; 일반기업회계기준 제1장 | The standards' Korean terms and their 부록 A definitions |
| 공공데이터 공통표준용어, 공통표준단어, 공통표준도메인 (행정안전부, 8차, 2025-11) [36] | Column names, abbreviations and domains |
| 금융감독원 금융용어사전, 한국은행 경제금융용어 700선, 손해보험협회 보험용어 [37] | Market and supervisory usage |
| 금융위원회 보도자료 (2025.10.20.), 보험부채 할인율 현실화 방안 [38] | 최종관찰만기, 장기선도금리, 유동성프리미엄 |
| 한국산업표준: KS X ISO 704, KS X ISO 8601-1, KS X ISO/IEC 11179-4 and -5, KS X ISO/IEC 5218, KS X 1510-1, KS X ISO 6166 [39]; 표준국어대사전 | How definitions and data names are written; dates, gender and country codes, ISIN |

ISO 4217, ISO 3166-1, ISO 17442, ISO 9362 and ISO 13616 have no Korean Industrial Standard of their own and are cited by their ISO numbers.

**Decisions.**

- The official Korean term is the Korean name, and the practice or earlier name is a synonym: 수익 (매출), 성별코드 (성별), 국적코드 (국적), 테일팩터 (잔여보험금요소), 보험인수 (언더라이팅), 발생기준 (발생주의); *LEI* keeps its letters, with 법인식별기호 a synonym.
- K-ICS takes the legal names of 보험업법 시행령 제65조 and 보험업감독규정 제7-1조 and 제7-2조: 지급여력비율, 지급여력금액, 지급여력기준금액, 기본요구자본. The Solvency II terms that held some of them before take renderings (지급여력요구자본, 최소요구자본, Solvency II 지급여력비율), and their notes say there is no official Korean term; so do the Irish terms'. *Price Walking* and the *IPID* keep their English names, glossed in Korean.
- *Policy Value* is 보험료적립금, with 장래법 책임준비금 a synonym; the statutory 책임준비금 of 보험업법 제120조 is a term of its own.
- *National Identifier* is the general concept, 국가개인식별번호; Korea's 주민등록번호 is a term of its own, under Party › Personal data, with the other kinds of personal data Korean law names (개인정보, 고유식별정보, 민감정보, 가명정보, 정보주체, 개인신용정보).
- *Net Book Value* (장부가액) and *Carrying Amount* (장부금액) are both kept, and their notes tell them apart: the first is cost less accumulated depreciation, the second the amount recognised, after impairment and loss allowances.
- *Country Code* stays the two-letter ISO 3166-1 code; the 공통표준 국가코드, a three-digit number, is in its note.
- Korean-standard terms the dictionary lacked are added: Korea's identifiers and addresses (법인등록번호, 외국인등록번호, 도로명주소, 법정동코드, 행정표준코드), value-added tax and withholding, the reporting frameworks (Finance and accounting › Reporting framework), the 상법's insurance concepts, and K-ICS supervision (책임준비금, 비상위험준비금, 적기시정조치, 자산건전성분류).
- The Korean column descriptions of the fictional insurer's Korean registry (증권번호, 사고번호, 보종코드, 출재보험료) are synonyms of their terms, so its standard columns find their terms as the English ones do.

## 한국어로 읽기

이 사전의 모든 용어는 한국어로도 쓰여 있다. 한글명, 한국어 정의와 주석, 그 근거가 된 출처, 공공데이터 공통표준 매핑을 함께 둔다. 화면이 한국어이면 용어 페이지에 한국어 정의와 주석이 먼저 나오고 영문 정의가 그 아래에 나온다.

- **한글명.** 법령, K-IFRS 한국어판, 공공데이터 공통표준용어에 정해진 이름이 있으면 그 이름을 쓴다(보험계약마진, 상각후원가, 지급여력비율, 보험인수, 청구권대위). 정해진 이름이 없으면 국내 실무에서 쓰는 이름을 쓴다. 전에 쓰던 이름과 현업에서 흔히 쓰는 이름은 유사어로 남겨 두므로 그 이름으로 찾아도 같은 용어에 이른다(매출 → 수익, K-ICS 비율 → 지급여력비율). 합성 명사는 붙여 쓰고, 조사나 어미가 들어간 구는 기준서처럼 띄어 쓴다(신용이 손상된 금융자산).
- **정의.** KS X ISO 704에 따라 한 개의 명사구로 쓴다. 상위 개념을 끝에 두고 그 앞에 구별 특성을 적으며, 마침표를 찍지 않는다. 예시, 열린 목록, 괄호는 정의에 넣지 않고 주석으로 보낸다. 법령이나 기준서에 정의가 있으면 그 정의를 옮기거나 다듬어 쓰고, 출처에 조문과 문단을 밝힌다.
- **주석.** 국내에서 그 개념을 다루는 법령 조문이나 K-IFRS 문단, 그리고 국내 실무가 영문 정의와 다른 점을 평서문으로 적는다. Solvency II와 아일랜드 제도의 용어는 공식 한국어 용어가 없다는 점을 주석에 밝힌다.
- **출처.** 실제로 열람한 원문만 적는다. 국가법령정보센터의 법령과 행정규칙, 한국회계기준원의 K-IFRS 한국어판, 행정안전부의 공공데이터 공통표준(8차), 금융감독원 금융용어사전, 한국은행 경제금융용어 700선, 손해보험협회 보험용어, 금융위원회 보도자료가 그것이다.
- **공통표준.** 용어를 담는 컬럼이 따를 표준용어, 영문약어, 표준도메인을 적는다(고객번호 · CUST_NO · 번호V10). 공통표준용어에 등록된 용어는 그대로 옮기고, 등록되지 않은 용어는 공통표준단어로 조합하되 단어마다 표준에서의 뜻을 확인한다. 표준단어의 '통화'는 전화 통화를 뜻하므로, 돈의 단위인 통화는 '화폐'(CRNC)로 조합한다.
- **새로 더한 용어.** 법인등록번호, 외국인등록번호, 도로명주소, 법정동코드, 행정표준코드 같은 국내 식별자와 주소, 주민등록번호를 비롯한 개인정보 보호법의 분류, 부가가치세와 원천징수, 한국채택국제회계기준과 일반기업회계기준, 상법 보험편의 보험자, 피보험자, 보험가액, 고지의무, 그리고 책임준비금, 비상위험준비금, 적기시정조치 같은 K-ICS 감독 용어를 더했다. 생명·건강보험 영역에는 정기보험, 종신보험, 생사혼합보험, 연금보험, 변액보험, 유니버설보험과 제3보험(CI보험, 실손의료보험, 간병보험), 주계약과 특약, 청약과 승낙, 책임개시일, 납입기간과 납입최고기간, 계약유지율, 해지율, 해약, 승환계약, 표준체와 표준미달체, 부담보를 두고, 모집 영역에는 보험설계사의 위촉과 해촉, 설계사정착률, 보험대리점, 법인보험대리점, 방카슈랑스, 선지급수수료, 유지관리수수료, 수수료환수를 더했다. 보험약관의 특약이 '특약'이라는 이름을 갖고, 재보험의 특약은 재보험특약으로 부른다.

## What it leaves out

- **Data types and personal data.** A column's type and whether it holds personal data (개인정보) come from the IT meta under 스키마, not from a business dictionary.
- **Record keys and housekeeping columns.** Row sequences, surrogate keys, load and migration timestamps, and free-text descriptions are the IT meta's.
- **A company's own terms, codes and limits.** Product names, internal codes, lines of business, treaty codes, claims teams, thresholds and local jargon are the company's to add, in the notes or as terms.
- **Pensions and a life insurer's own bases.** Life and health products, riders, persistency and the agency force are here; pension schemes, unit-linked fund prices, and each product's premium and reserving bases are a life insurer's to add.
- **Bank products and the full Basel framework.** Only the Basel concepts an insurer's or group's documents share: CET1, risk-weighted assets, the liquidity coverage and net stable funding ratios.
- **IFRS 9 hedge accounting in depth, and IFRS 7 disclosures.** The hedge types and their reserve, not macro hedging or the disclosure tables.
- **Values that change.** Levies, rates, thresholds and time limits set by law or by supervisors are notes as at the time of writing; the references say where to check them.

## How it is checked

The tests hold every term to: a name, Korean name and synonyms that no other term has; a definition of one sentence that does not use its own term (ISO 704 6.4.1), with no examples, open-ended lists, parentheses or trailing contrast (6.3.3, 6.4.2); a formula that parses and names only terms of the dictionary; every subject with at least three terms; every insurance column description in the fictional insurer's registry being a term's name or synonym; and, in Korean, a definition of one noun phrase that does not use its own Korean name, a note in sentences, Korean names and synonyms that no other term has, and a 공통표준 mapping written as the standard writes it.

## References

1. L. Silverston, *The Data Model Resource Book, Vol. 1*, rev. ed. Wiley, 2001.
2. M. Uschold, M. King, S. Moralee, Y. Zorgios, "The Enterprise Ontology," *Knowledge Engineering Review* 13(1), 1998.
3. W. E. McCarthy, "The REA Accounting Model," *The Accounting Review* 57(3), 1982; ISO/IEC 15944-4.
4. M. S. Fox, M. Grüninger, "Enterprise Modeling," *AI Magazine* 19(3), 1998.
5. ISO/IEC 11179-4, *Formulation of data definitions*.
6. ISO 704:2000, *Terminology work: principles and methods*, 2nd ed. Checked against this edition; later editions (2009, 2022) were not read.
7. DAMA International, *DAMA-DMBOK*, 2nd ed., 2017.
8. OMG, *Semantics of Business Vocabulary and Business Rules (SBVR)* 1.5, 2019.
9. W3C, *SKOS Simple Knowledge Organization System Reference*, 2009.
10. UN/CEFACT, *Core Components Technical Specification*; ISO/IEC 11179-5.
11. E. Rahm, P. A. Bernstein, "A survey of approaches to automatic schema matching," *VLDB Journal* 10(4), 2001.
12. S. Sorrentino, S. Bergamaschi, M. Gawinecki, L. Po, "Schema label normalization for improving schema matching," *Data & Knowledge Engineering* 69(12), 2010.
13. Commission Regulation (EU) 2023/1803, consolidated text: https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:02023R1803-20250730
14. IFRS Foundation, *IFRS 18 Presentation and Disclosure in Financial Statements*: https://www.ifrs.org/issued-standards/list-of-standards/ifrs-18-presentation-and-disclosure-in-financial-statements/
15. 한국회계기준원, K-IFRS 제1109호, 제1113호, 제1117호 등: https://www.kasb.or.kr/front/board/ingAccountingList.do
16. Directive 2009/138/EC, consolidated with Directive (EU) 2025/2: https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:02009L0138-20270130 ; Directive (EU) 2025/2: https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32025L0002
17. Delegated Regulation (EU) 2015/35: https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32015R0035 ; Delegated Regulation (EU) 2026/269: https://publications.europa.eu/resource/celex/32026R0269
18. Implementing Regulation (EU) 2023/895; Implementing Regulation (EU) 2016/1800.
19. 보험업감독규정 and 보험업감독업무시행세칙: https://www.law.go.kr/행정규칙/보험업감독규정
20. BCBS, *The Basel Framework*: https://www.bis.org/basel_framework/ ; *Basel III: The Liquidity Coverage Ratio* (2013); *Basel III: the net stable funding ratio* (2014).
21. Directive (EU) 2016/97 (Insurance Distribution Directive); Implementing Regulation (EU) 2017/1469.
22. Consumer Insurance Contracts Act 2019; Central Bank of Ireland, *Consumer Protection Code*; Insurance Act 1964; Stamp Duties Consolidation Act 1999.
23. ACORD, *ACORD data standards*.
24. Lloyd's Market Association and International Underwriting Association, *Institute Cargo Clauses*, 2009; ICC, *Incoterms 2020*.
25. J. Friedland, *Estimating Unpaid Claims Using Basic Techniques*, CAS, 2010: https://www.casact.org/library/studynotes/Friedland_estimating.pdf
26. G. Werner and C. Modlin, *Basic Ratemaking*, 5th ed., CAS, 2016: https://www.casact.org/library/studynotes/Werner_Modlin_Ratemaking.pdf
27. T. Mack, "Distribution-free calculation of the standard error of chain ladder reserve estimates", *ASTIN Bulletin* 23(2), 1993: https://www.casact.org/library/astin/vol23no2/213.pdf
28. R. Bornhuetter and R. Ferguson, "The Actuary and IBNR", *PCAS* LIX, 1972.
29. H. Bühlmann, "Experience Rating and Credibility", *ASTIN Bulletin* 4(3), 1967.
30. D. Clark, *Basics of Reinsurance Pricing*, CAS, 2014.
31. M. Hardy, *An Introduction to Risk Measures for Actuarial Applications*, SOA/CAS, 2006; C. Acerbi and D. Tasche, "On the coherence of Expected Shortfall", *Journal of Banking and Finance* 26(7), 2002.
32. D. Homer and M. Li, "Notes on Using Property Catastrophe Model Results", CAS E-Forum, 2017.
33. "International Actuarial Notation", *PCAS*; SOA, *Notation and terminology used for Exam FM*.
34. 국가법령정보센터: https://www.law.go.kr (보험업감독규정: https://www.law.go.kr/행정규칙/보험업감독규정)
35. 한국회계기준원, 회계기준 열람서비스: https://db.kasb.or.kr/standard/
36. 행정안전부, 공공데이터 공통표준용어: https://www.data.go.kr/data/15156379/fileData.do ; 공통표준단어: https://www.data.go.kr/data/15156439/fileData.do ; 공통표준도메인: https://www.data.go.kr/data/15156442/fileData.do
37. 금융감독원 금융용어사전: https://fine.fss.or.kr/fine/fnctip/fncDicary/list.do?menuNo=900021 ; 한국은행 경제용어사전: https://www.bok.or.kr/portal/ecEdu/ecWordDicary/search.do?menuNo=200688 ; 손해보험협회 보험용어: https://www.knia.or.kr/howtouse/dictionary
38. 금융위원회 보도자료, 2025.10.20.: https://www.fsc.go.kr/no010101/85446
39. e-나라표준인증: https://www.standard.go.kr
40. CEN, EN 16931-1:2017+A1:2019, *Electronic invoicing: Semantic data model of the core elements of an electronic invoice*; UN/CEFACT, UNTDID 1001 *Document name code*.
41. UN/EDIFACT directories (ORDERS, DESADV, RECADV); OASIS, *Universal Business Language* 2.1; ISO 20022, *Customer Credit Transfer Initiation* (pain.001).
42. Open Contracting Partnership, *Open Contracting Data Standard*: https://standard.open-contracting.org
43. XBRL International, *XBRL Global Ledger Taxonomy Framework*: https://specifications.xbrl.org/work-product-index-xbrl-gl-xbrl-gl-2015.html
44. IFRS Foundation, *Conceptual Framework for Financial Reporting*, 2018; IFRS 15, IFRS 7, IAS 2, IAS 19, IAS 34: https://www.ifrs.org/issued-standards/list-of-standards/ ; IPSASB, IPSAS 24 *Presentation of Budget Information in Financial Statements*.
45. CIMA, *Official Terminology*, 2005 ed.
46. ILO, *International Standard Classification of Occupations* (ISCO-08); *International Classification of Status in Employment* (ICSE-18); *Resolution concerning the measurement of working time*, 18th ICLS, 2008; Eurostat, *Glossary: Full-time equivalent (FTE)*; ISO 30414, *Human capital reporting*; U.S. Bureau of Labor Statistics, *Job Openings and Labor Turnover Survey* and *Employer Costs for Employee Compensation*.
47. ASCM, *ASCM Supply Chain Dictionary* (formerly the APICS Dictionary).
48. NIST Special Publication 811, *Guide for the Use of the International System of Units*, section 8.3; IEC 31010:2019, *Risk management: Risk assessment techniques*; ISO 10002:2018, *Quality management: Customer satisfaction: Guidelines for complaints handling in organizations*.
49. U.S. Securities and Exchange Commission, Investor.gov glossary: https://www.investor.gov/introduction-investing/investing-basics/glossary ; NAIC, *Annual Statement Instructions* (Exhibit of Net Investment Income); NAIC, *Insurance Fraud Prevention Model Act* (#680) and *Antifraud Plan Guideline* (GDL-1690): https://content.naic.org/sites/default/files/inline-files/MDL-680.pdf
50. ISO (Verisk), *Commercial Lines Manual* and forms CP 00 10 and CP 00 30; Verisk, *Property Claim Services*; FEMA, *Flood Insurance Rate Maps* (National Flood Insurance Program); Thatcham Research, group rating.
51. Council Directive 1999/37/EC; Directive 2006/126/EC; Directive 2009/103/EC; EIOPA, *Guidelines on complaints-handling by insurance undertakings*, 2012; Road Traffic Act 2002, Criminal Justice Act 2011 (section 19), Personal Injuries Assessment Board Act 2003: https://www.irishstatutebook.ie ; Judicial Council, *Personal Injuries Guidelines*, 2021.
52. A. J. Mata, "Pricing excess of loss reinsurance with reinstatements", *ASTIN Bulletin* 30(2), 2000; D. Morel, "Pricing Catastrophe Excess of Loss Reinsurance using Market Curves", CAS E-Forum, 2013; P. Grossi and H. Kunreuther (eds.), *Catastrophe Modeling: A New Approach to Managing Risk*, Springer, 2005.
53. K. Black Jr., H. D. Skipper and K. Black III, *Life Insurance*, 14th ed., Lucretian, 2015; D. C. M. Dickson, M. R. Hardy and H. R. Waters, *Actuarial Mathematics for Life Contingent Risks*, 3rd ed., Cambridge University Press, 2020; NAIC model laws and regulations #171, #218, #245, #270, #585, #613, #620, #640, #808 and #880; IAIS, *Insurance Core Principles* (ICP 18, ICP 19); ABI, *Statement of Best Practice for Critical Illness Cover*; CFO Forum, *European Embedded Value Principles* and *Market Consistent Embedded Value Principles*, 2016.
`;
}

/* the fields every built-in dictionary had; the note and the Korean ones came later */
const LATER_FIELDS = new Set(["note", "aboutKo", "noteKo", "sourcesKo", "commonStd"]);
const baseKeys = (fields) => fields.map((f) => f.key).filter((k) => !LATER_FIELDS.has(k)).join();

/**
 * Whether a dictionary is in the built-in one's shape, as one added before dictionaries kept a README is: the README
 * tab shows this README until the person writes their own. A dictionary that keeps its own README (any of the earlier
 * built-in ones, the insurance and finance and actuarial dictionaries among them) shows that one.
 * @param {any} d
 */
/**
 * A built-in dictionary kept before its references were sources: the field given its role, each term's line of
 * references made a list (split at its semicolons). Others, and one already so, are returned as they are.
 * @param {any} d
 */
export function upgradeEnterprise(d) {
  const term = isEnterprise(d) && d.kinds[0], f = term && term.fields.find((x) => x.key === "reference");
  if (!f || f.role === "sources") return d;
  const split = (v) => (typeof v === "string" ? splitSources(v) : v);
  const kinds = d.kinds.map((k) => (k === term ? { ...k, fields: k.fields.map((x) => (x === f ? { ...x, name: "Sources", type: "array", role: "sources" } : x)) } : k));
  return { ...d, kinds, records: d.records.map((r) => (r.kind === term.key && r.values && r.values.reference !== undefined ? { ...r, values: { ...r.values, reference: split(r.values.reference) } } : r)) };
}
/** Whether a dictionary (as this version keeps it, one kind) is the built-in Enterprise Business Dictionary. */
export const isEnterprise = (d) => !!d && Array.isArray(d.levels) && d.levels.map((l) => l.key).join() === "area,subject" && Array.isArray(d.kinds) && d.kinds.length === 1 && baseKeys(d.kinds[0].fields) === baseKeys(ENTERPRISE_SHAPE.fields);
