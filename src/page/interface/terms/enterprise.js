// SPDX-License-Identifier: Apache-2.0
// The built-in dictionary, the Enterprise Business Dictionary: one English dictionary of a company's business, its
// finance and risk, and a non-life insurer's business, for a company's corpus before it has a dictionary of its own.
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
// enterpriseReadme() writes the scope, the tree and the sources as the dictionary's README, which its README tab shows.

import { newDictionary, putRecord } from "../../domain/glossary/index.js";
import { ACTUARIAL_AREA } from "./enterprise/actuarial.js";
import { BILLING_AREA } from "./enterprise/billing.js";
import { CATASTROPHE_AREA } from "./enterprise/catastrophe.js";
import { CLAIMS_AREA } from "./enterprise/claims.js";
import { DISTRIBUTION_AREA } from "./enterprise/distribution.js";
import { FINANCE_AREA } from "./enterprise/finance.js";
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

/** The dictionary's shape: two levels, the term under the second; its fields in English. */
export const ENTERPRISE_SHAPE = {
  levels: [{ key: "area", name: "Subject area", type: "object", fields: [] }, { key: "subject", name: "Subject", type: "object", fields: [] }],
  top: [],
  termAt: 1,
  termLabel: "Term",
  fields: [
    { key: "about", name: "Definition", type: "string", role: "about" },
    { key: "note", name: "Note", type: "string", role: "" },
    { key: "synonyms", name: "Synonyms", type: "array", role: "synonyms" },
    { key: "formula", name: "Formula", type: "string", role: "formula" },
    { key: "korean", name: "Korean name", type: "string", role: "korean" },
    { key: "reference", name: "Reference", type: "string", role: "" },
  ],
};

/*
 * The parts, each with its subject areas in order. An area is [name, subjects]; a subject is [name, terms]; a term is
 * [name, Korean name, synonyms ("; " between), definition, formula, reference, note]. The note holds what ISO 704:2000
 * (6.5) keeps out of a definition: examples, typical members, values in force, a deprecated name, and the broader or
 * neighbouring term a concept is told apart from.
 */
export const ENTERPRISE_PARTS = [
  ["Business", [PARTY_AREA, PRODUCT_AREA, SALES_AREA, ORDERS_AREA, LOGISTICS_AREA, WORK_AREA, BILLING_AREA, PEOPLE_AREA, STRATEGY_AREA, REFERENCE_AREA]],
  ["Finance and risk", [FINANCE_AREA, TREASURY_AREA, RISK_AREA]],
  ["Insurance", [POLICY_AREA, UNDERWRITING_AREA, CLAIMS_AREA, DISTRIBUTION_AREA, REINSURANCE_AREA, CATASTROPHE_AREA, ACTUARIAL_AREA]],
];

/** The subject areas, in the parts' order. */
export const ENTERPRISE_TERMS = ENTERPRISE_PARTS.flatMap(([, areas]) => areas);

const termsOfArea = ([, subjects]) => subjects.flatMap(([, terms]) => terms);

/** How many terms the built-in dictionary has. */
export const ENTERPRISE_COUNT = ENTERPRISE_TERMS.reduce((n, area) => n + termsOfArea(area).length, 0);

/**
 * The built-in dictionary, made new (a dictionary of the page's own, to change as one's own).
 * @param {string} name
 */
export function enterpriseDictionary(name, now = Date.now()) {
  const dict = { ...newDictionary(name, ENTERPRISE_SHAPE, now), readme: enterpriseReadme() };
  const records = [];
  for (const [area, subjects] of ENTERPRISE_TERMS) {
    for (const [subject, terms] of subjects) {
      for (const [term, korean, synonyms, about, formula, reference, note] of terms) {
        const values = { about, synonyms: synonyms ? synonyms.split("; ") : [], korean };
        if (formula) values.formula = formula;
        if (reference) values.reference = reference;
        if (note) values.note = note;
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
  return `# Enterprise Business Dictionary

An English business dictionary of **${ENTERPRISE_COUNT} terms** in **${ENTERPRISE_TERMS.length} subject areas** and ${subjects} subjects, with **${formulas} metric formulas** the page runs on the folder's tables. It is built into fuzzydocs for a company's documents and data before the company has a dictionary of its own. Once added, it is yours like any other dictionary: rename it, reshape it, add, change or delete its terms, and edit this README.

## What it covers

One dictionary, in three parts:

- **Business.** What any company has: parties and their contacts, products and prices, sales and marketing, contracts and orders, logistics, projects, billing and payment, people, strategy, and the reference data (dates, places, measures, identifiers, documents) every other area uses.
- **Finance and risk.** The ledger and the statements, budget, tax and fixed assets; financial instruments under IFRS 9 and IFRS 13; insurance contracts under IFRS 17; treasury and investments; risk management, risk measures and the regulatory capital regimes (Solvency II, K-ICS, Basel III).
- **Insurance.** A non-life insurer's business: policies and covers, underwriting and premium, claims, distribution and conduct, reinsurance, catastrophe exposure and modelling, and actuarial work (reserving, ratemaking, credibility, life contingencies, financial mathematics).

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

**Finance and accounting.** The IFRS Standards as the EU endorsed and consolidated them in Commission Regulation (EU) 2023/1803 [13]: IFRS 9 Appendix A and chapters 4–6, IFRS 13 paragraphs 9–90, IFRS 17 Appendix A, paragraphs 32–90, B61–B136 and Appendix C, IAS 1, IAS 7, IAS 12, IAS 16, IAS 21, IAS 36 and IAS 37; IFRS 18, which replaces IAS 1 from 2027 [14]. The Korean names follow the KASB's K-IFRS texts (1109, 1113, 1117, 1001, 1007, 1012, 1021, 1036, 1037) [15]. The IFRS Foundation's standards are its copyright and are cited by paragraph.

**Risk and capital.** Solvency II: Directive 2009/138/EC as amended by Directive (EU) 2025/2, which applies from 30 January 2027 [16]; Delegated Regulation (EU) 2015/35 and its amendment by Delegated Regulation (EU) 2026/269 [17]; Implementing Regulations (EU) 2023/895 and 2016/1800 [18]. Values that change on 30 January 2027 (the cost-of-capital rate, the symmetric adjustment's corridor, the volatility adjustment, the first smoothing point) are in the notes as before and after. K-ICS: 보험업감독규정 제7-1조, 제7-2조 and 보험업감독업무시행세칙 별표22 [19]. Basel III: the BCBS's consolidated Basel Framework (CAP10, RBC20, LCR20–40, NSF20–30) and the LCR (2013) and NSFR (2014) standards [20]; the Korean names follow 은행업감독규정. The EU acts, Korean regulations and BCBS standards are cited by article or chapter so that a reader can look them up.

**Insurance.** The insurance terms are what a non-life insurer's corpus carries. They were drawn from the corpus of a fictional Irish non-life insurer that writes motor, household, commercial property, liability and marine cargo business, reports under IFRS 17 with the premium allocation approach and under the Solvency II standard formula, and sells direct and through brokers: every insurance concept that its databases name in a column's description is a term here, under that name, and so are the core concepts its documents use without a column (*Loss Ratio*, *Chain Ladder*, *Solvency Capital Requirement*, *Hours Clause*, *Price Walking*). They agree with Directive (EU) 2016/97 and Implementing Regulation (EU) 2017/1469 (insurance distribution) [21]; the Consumer Insurance Contracts Act 2019, the Central Bank of Ireland's *Consumer Protection Code*, the Insurance Act 1964 and the Stamp Duties Consolidation Act 1999 [22]; ACORD's data standards, licensed to its members [23]; and the *Institute Cargo Clauses* and Incoterms 2020 [24].

**Actuarial.** Friedland's *Estimating Unpaid Claims Using Basic Techniques* [25] and Werner and Modlin's *Basic Ratemaking* [26], the CAS's texts; Mack (1993) [27]; Bornhuetter and Ferguson (1972) [28]; Bühlmann (1967) [29]; Clark's *Basics of Reinsurance Pricing* [30]; Hardy's study note on risk measures and Acerbi and Tasche on expected shortfall [31]; Homer and Li on catastrophe model results [32]; the International Actuarial Notation and the SOA's FM notation [33]; Bowers et al. and Klugman, Panjer and Willmot, cited by chapter.

## How each term is written

- **Definition.** One sentence, by ISO/IEC 11179-4 [5]: in the singular, a descriptive phrase that says what the concept is, precise, concise, able to stand alone, without rationale or procedure, and not circular. By ISO 704:2000 [6], it is an *intensional definition*: it starts from the broader concept and adds the characteristics that set this one apart (*Invoice: a commercial document that states...*; *Quota Share: reinsurance under which the reinsurer takes the same fixed share of the premium and claims of every risk in a class*) (6.2.1). It holds no examples, open-ended lists, parentheses or hidden definitions of other concepts (6.3.3, 6.4.2), does not use its own term (6.4.1), and says what the concept is rather than what it is not, unless an absence is essential, as for *Lead*, *Order Backlog* and *Incurred But Not Reported Reserve* (6.4.3).
- **Note.** What ISO 704 keeps out of a definition goes here (6.5): typical members (*USD, EUR and KRW are currency codes*), scales, rates and thresholds in force at the time of writing (the 4.75% cost of capital from 2027, 1,082 claims for full credibility), the convention other sources use, calculations the page's formula language cannot write, and the broader or neighbouring term a concept is told apart from (*Insurance Revenue* and *Revenue*, *Valuation Discount Rate* and *Price Discount Rate*).
- **Name.** The one preferred term. A data element's name ends in its ISO/IEC 11179 and CCTS representation term [10] where one fits: Customer Identifier, Order Date, Unit Price, Currency Code, Claim Number, Sum Insured, Line of Business Code. Where a column of the insurer's registry holds the concept, the name is the column's business name.
- **Synonyms.** Admitted terms and the abbreviations columns are written with: \`cust_id\`, \`qty\`, \`po_no\`, \`clm_no\`, \`ibnr\`, \`gwp\`, \`scr\`, \`ecl_amt\`, \`isin\`. Matching column names by such lists, and by splitting and expanding abbreviations, is the basic technique of schema matching [11, 12]. No synonym belongs to two terms, and none names another term's concept: *retention* is reinsurance's *Net Retention*, not *Customer Retention Rate*'s; *severity* is *Claim Severity*, not a risk's *Impact*; *discount rate* is the *Valuation Discount Rate* of IFRS 17, while the share taken off a price is *Price Discount Rate*; *line of business* is the class of insurance (*Line of Business Code*), not a *Business Unit*. A deprecated name is a synonym whose note says so and what replaced it (*building block approach* for the General Measurement Model).
- **Korean name.** Each term has one, so Korean column headers match too: the term Korean standards and regulators use where there is one (보험계약마진, 상각후원가, 기대신용손실, 신지급여력제도, 준비금부채), in Korean insurance usage (보험계약번호, 개별추산액, 보유한도), and otherwise the one Korean practitioners use. One style: a compound noun is written joined, as Korean data standards and the IT meta's logical names write a term (고객번호, 계약상태코드, 재보험자인수비율); a name that is a phrase, with a particle or a verb form in it, keeps its spaces as K-IFRS writes it (신용이 손상된 금융자산); a space beside Latin letters or digits stays (K-ICS 비율, ECL 1단계).
- **Formula.** For a metric, a formula over the dictionary's own terms: margins, turnover and days outstanding; churn and market share; earned value; the loss, expense and combined ratios on earned premium; rate on line; the solvency, K-ICS, CET1, liquidity coverage and net stable funding ratios; the IFRS 17 insurance service result; the loss ratio method's indicated rate change. Where sources differ, the definition or the note says which convention is used: DSO with receivables at the end of the period, churn against customers at the start, the loss ratio on accident years against ultimate loss.
- **Reference.** The standards, laws and texts a term agrees with, by name, paragraph, article or chapter.

These are the attributes DAMA-DMBOK [7], SBVR [8] and SKOS [9] give a glossary entry: preferred name, definition, synonyms and source.

## What it leaves out

- **Data types and personal data.** A column's type and whether it holds personal data (개인정보) come from the IT meta under 스키마, not from a business dictionary.
- **Record keys and housekeeping columns.** Row sequences, surrogate keys, load and migration timestamps, and free-text descriptions are the IT meta's.
- **A company's own terms, codes and limits.** Product names, internal codes, lines of business, treaty codes, claims teams, thresholds and local jargon are the company's to add, in the notes or as terms.
- **Life, health and pensions business.** Life contingencies are here as actuarial science; life products, unit-linked funds and their reserving bases are a life insurer's to add.
- **Bank products and the full Basel framework.** Only the Basel concepts an insurer's or group's documents share: CET1, risk-weighted assets, the liquidity coverage and net stable funding ratios.
- **IFRS 9 hedge accounting in depth, and IFRS 7 disclosures.** The hedge types and their reserve, not macro hedging or the disclosure tables.
- **Values that change.** Levies, rates, thresholds and time limits set by law or by supervisors are notes as at the time of writing; the references say where to check them.

## How it is checked

The tests hold every term to: a name, Korean name and synonyms that no other term has; a definition of one sentence that does not use its own term (ISO 704 6.4.1), with no examples, open-ended lists, parentheses or trailing contrast (6.3.3, 6.4.2); a formula that parses and names only terms of the dictionary; every subject with at least three terms; and every insurance column description in the fictional insurer's registry being a term's name or synonym.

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
`;
}

/**
 * Whether a dictionary is in the built-in one's shape, as one added before dictionaries kept a README is: the README
 * tab shows this README until the person writes their own. A dictionary that keeps its own README (any of the earlier
 * built-in ones, the insurance and finance and actuarial dictionaries among them) shows that one.
 * @param {any} d
 */
export const isEnterprise = (d) => !!d && Array.isArray(d.levels) && d.levels.map((l) => l.key).join() === "area,subject" && Array.isArray(d.fields) && d.fields.map((f) => f.key).filter((k) => k !== "note").join() === ENTERPRISE_SHAPE.fields.map((f) => f.key).filter((k) => k !== "note").join();
