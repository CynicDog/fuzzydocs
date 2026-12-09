// SPDX-License-Identifier: Apache-2.0
// The built-in dictionary, the Enterprise Business Dictionary, keeps its rules (src/page/interface/terms/enterprise.js
// and its areas under enterprise/): one taxonomy of subject areas and subjects, each subject of three terms or more;
// each name, Korean name and synonym belongs to one term, and no synonym names another term's concept; each definition
// is one descriptive sentence that does not use its own term (ISO/IEC 11179-4, ISO 704); each formula parses and names
// only the dictionary's terms; none has a data type (the IT meta's); and every column description of the fictional
// insurer's registry is a term's name or synonym, or a housekeeping or general column the dictionary leaves out. In
// Korean, each term has its official name (the earlier or practice one a synonym), a definition written by KS X ISO 704
// as one noun phrase, a note, its Korean sources and, where the 공공데이터 공통표준 has one, its standard mapping.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { formulaColumns, parseFormula } from "../../../../src/page/domain/formula/index.js";
import { dictionaryTerms, normalName } from "../../../../src/page/domain/glossary/index.js";
import { ENTERPRISE_COUNT, ENTERPRISE_PARTS, ENTERPRISE_SHAPE, ENTERPRISE_TERMS, enterpriseDictionary, enterpriseReadme, upgradeEnterprise } from "../../../../src/page/interface/terms/enterprise.js";

const terms = dictionaryTerms(enterpriseDictionary("Enterprise", 1));
const namesOf = (t) => [t.name, t.korean, ...t.synonyms].map(normalName);
const term = (name) => terms.find((t) => t.name === name);
const owner = new Map(terms.flatMap((t) => namesOf(t).map((n) => [n, t.name])));

test("every term is made, under a subject area and a subject, in three parts", () => {
  assert.equal(terms.length, ENTERPRISE_COUNT);
  assert.ok(terms.length >= 650, `${terms.length} terms`);
  for (const t of terms) assert.equal(t.path.length, 2, t.name);
  assert.deepEqual(ENTERPRISE_PARTS.map(([p]) => p), ["Business", "Finance and risk", "Insurance"]);
  assert.deepEqual(ENTERPRISE_TERMS.map(([area]) => area), [
    "Party", "Product and service", "Sales and marketing", "Agreements and orders", "Logistics and inventory", "Work and projects", "Billing and payment", "Human resources", "Strategy and performance", "Reference",
    "Finance and accounting", "Treasury and investments", "Risk and capital",
    "Policy and cover", "Underwriting", "Claims", "Life and health", "Distribution and conduct", "Reinsurance", "Catastrophe", "Actuarial",
  ]);
  assert.deepEqual(enterpriseDictionary("E", 1).levels, ENTERPRISE_SHAPE.levels);
});

test("one taxonomy: each subject once, of three terms or more; each term in one subject", () => {
  const subjects = ENTERPRISE_TERMS.flatMap(([, ss]) => ss.map(([s]) => s));
  assert.equal(new Set(subjects).size, subjects.length, "a subject's name is used once");
  for (const [area, ss] of ENTERPRISE_TERMS) for (const [s, ts] of ss) assert.ok(ts.length >= 3, `${area} › ${s}: ${ts.length} terms`);
  /* the domains that were three dictionaries' are one area each */
  const areaOf = (name) => term(name).path[0];
  for (const name of ["Journal Entry", "Expected Credit Loss", "Contractual Service Margin", "Liability for Remaining Coverage", "Fair Value"]) assert.equal(areaOf(name), "Finance and accounting", name);
  for (const name of ["Solvency Capital Requirement", "Basic Own Funds", "K-ICS Ratio", "CET1 Ratio", "Value at Risk", "Risk Appetite", "Risk"]) assert.equal(areaOf(name), "Risk and capital", name);
  for (const name of ["Chain Ladder", "Cape Cod Method", "Incurred But Not Reported Reserve", "Pure IBNR", "Pure Premium"]) assert.equal(areaOf(name), "Actuarial", name);
  for (const name of ["Quota Share", "Burning Cost", "Ceding Commission"]) assert.equal(areaOf(name), "Reinsurance", name);
  for (const name of ["Probable Maximum Loss", "Event Loss Table", "Catastrophe Event"]) assert.equal(areaOf(name), "Catastrophe", name);
});

test("a name, a Korean name or a synonym belongs to one term", () => {
  const seen = new Map();
  for (const t of terms) {
    assert.ok(t.korean, `${t.name} has no Korean name`);
    for (const n of new Set(namesOf(t))) {
      assert.ok(!seen.has(n), `"${n}" is both ${seen.get(n)}'s and ${t.name}'s`);
      seen.set(n, t.name);
    }
  }
});

/* a word that names one concept in one part of the business and another elsewhere is the synonym of the one an
   insurer's and a finance team's documents mean by it, or of none */
test("no synonym names another term's concept", () => {
  const SENSE = {
    retention: "Net Retention", severity: "Claim Severity", "discount rate": "Valuation Discount Rate", "line of business": "Line of Business Code",
    lob: "Line of Business Code", share: "Reinsurer Share", pv: "Present Value", "carrying amount": "Carrying Amount",
    outstanding: undefined, estimate: undefined, "to date": undefined, cat: undefined, model: undefined, "required capital": undefined, turnover: undefined,
    "tier 1": undefined, team: undefined, life: undefined, benefits: undefined, band: undefined, contribution: undefined, probability: undefined,
    credit: undefined, line: undefined, discount: undefined, category: undefined, stage: undefined, seq: undefined, "registration number": undefined, "acquisition costs": undefined, acquisitions: undefined,
  };
  for (const [word, want] of Object.entries(SENSE)) assert.equal(owner.get(normalName(word)), want, word);
  assert.equal(term("Discount Rate"), undefined, "the price discount is Price Discount Rate");
  assert.match(term("Customer Retention Rate").note, /Net Retention/);
});

test("each Korean name is written in one style: a compound noun joined, a phrase spaced", () => {
  const phrase = (k) => /(^| )(및|의)( |$)|[의이] |(된|는|있는|적인|대한) /.test(k);
  /* a regime's legal name keeps the spacing of the rule that names it */
  const legal = new Set(["건전성감독기준 재무상태표", "위험기준 지급여력제도"]);
  for (const t of terms) {
    if (!phrase(t.korean) && !legal.has(t.korean)) assert.doesNotMatch(t.korean, /[가-힣] [가-힣]/, `${t.name}: ${t.korean}`);
    assert.doesNotMatch(t.korean, /\([A-Za-z]+\)/, `${t.name}: ${t.korean}`);
  }
  assert.equal(term("Customer Identifier").korean, "고객번호");
  assert.equal(term("Policy Status Code").korean, "계약상태코드");
  assert.equal(term("Credit-impaired Financial Asset").korean, "신용이 손상된 금융자산");
  assert.equal(term("K-ICS Ratio").korean, "지급여력비율");
  assert.equal(term("Risk Adjustment").korean, "비금융위험에 대한 위험조정");
});

test("each definition is one sentence that says what the term is, without the term", () => {
  for (const t of terms) {
    assert.match(t.about, /^[A-Z0-9].*\.$/, t.name);
    assert.equal(t.about.split(/\.\s/).length, 1, `${t.name}: one sentence`);
    assert.ok(!t.about.toLowerCase().includes(t.name.toLowerCase()), `${t.name} defined by itself`);
    assert.ok(t.about.split(/\s+/).length <= 45, `${t.name}: too long`);
  }
});

/* ISO 704:2000: examples, typical members and remarks go in a note (6.3.3, 6.5); an open-ended list is not a
   definition (6.4.2); nothing in parentheses hides a definition of another concept (6.3.3) */
test("a definition keeps to ISO 704: no examples, open lists or hidden definitions; those are notes", () => {
  for (const t of terms) {
    assert.doesNotMatch(t.about, /\b(such as|e\.g\.|etc\b|for example|for instance|including)\b/i, `${t.name}: "${t.about}"`);
    assert.doesNotMatch(t.about, /[()]/, `${t.name}: "${t.about}"`);
    assert.doesNotMatch(t.about, /, not (the|their|its|a|an) /, `${t.name}: a contrast belongs in the note`);
  }
  assert.equal(term("Currency Code").about, "A three-letter code, from ISO 4217, for a currency.");
  assert.equal(term("Currency Code").note, "USD, EUR and KRW are currency codes.");
  assert.equal(term("Quota Share").about, "Reinsurance under which the reinsurer takes the same fixed share of the premium and claims of every risk in a class.");
  assert.match(term("Quota Share").note, /ceding commission/);
  const csm = term("Contractual Service Margin");
  assert.equal(csm.about, "The component of the carrying amount of a group of insurance contracts that represents the profit the entity has not yet recognised because it relates to insurance contract services still to be provided.");
  assert.equal(csm.korean, "보험계약마진");
  /* a value in force is a note, with the date it changes */
  assert.match(term("Cost-of-Capital Rate").note, /6%.*4\.75%/);
  /* a deprecated name is an admitted synonym whose note says so */
  assert.ok(term("General Measurement Model").synonyms.includes("building block approach"));
  assert.match(term("General Measurement Model").note, /deprecated/);
  /* a note names no dictionary: there is one */
  for (const t of terms) assert.doesNotMatch(t.note || "", /dictionary/i, t.name);
});

/* KS X ISO 704: a Korean definition is one noun phrase, the broader concept last, with no final period and no
   "~을 말한다"; it holds no example, open list or parenthesis and does not use its own Korean name; a note is sentences */
test("each term is in Korean: a definition, a note in sentences, the sources it follows", () => {
  for (const t of terms) {
    assert.ok(t.aboutKo, `${t.name} has no Korean definition`);
    assert.doesNotMatch(t.aboutKo, /[.。]$|(을|를) 말한다|(을|를) 의미|이다$/, `${t.name}: "${t.aboutKo}" is a noun phrase`);
    assert.doesNotMatch(t.aboutKo, /[()]|예를 들|따위| 등(\s|$)/, `${t.name}: "${t.aboutKo}"`);
    const own = t.korean.replace(/\s/g, "");
    if (own.length > 1) assert.ok(!t.aboutKo.replace(/\s/g, "").includes(own), `${t.name} defined by its Korean name`);
    if (t.noteKo) assert.match(t.noteKo, /[다.)]\.?$/, `${t.name}: the Korean note is sentences`);
    for (const word of ["다양한", "효과적으로", "에 있어서", "되어지", "것이 중요"]) assert.ok(!(t.aboutKo + t.noteKo).includes(word), `${t.name}: "${word}"`);
    assert.ok(Array.isArray(t.sourcesKo), t.name);
  }
  assert.ok(terms.filter((t) => t.sourcesKo.length).length >= 500, "most terms cite a Korean source");
  const csm = term("Contractual Service Margin");
  assert.equal(csm.aboutKo, "보험계약집합의 장부금액 가운데 앞으로 보험계약서비스를 제공하면서 인식할 미실현이익을 나타내는 구성요소");
  assert.ok(csm.sourcesKo.includes("K-IFRS 제1117호 부록 A"));
  assert.equal(term("Expected Credit Loss").aboutKo, "개별 채무불이행 발생 위험으로 가중평균한 신용손실");
  assert.match(term("K-ICS Ratio").noteKo, /보험업법 시행령 제65조/);
});

test("the Korean name is the official one; the earlier and the practice names are synonyms", () => {
  const ko = (name) => term(name).korean;
  for (const [name, official, kept] of [
    ["K-ICS Ratio", "지급여력비율", "K-ICS 비율"], ["K-ICS Available Capital", "지급여력금액", "K-ICS 가용자본"], ["K-ICS Required Capital", "지급여력기준금액", "K-ICS 요구자본"],
    ["Revenue", "수익", "매출"], ["Gender Code", "성별코드", "성별"], ["Nationality Code", "국적코드", "국적"], ["Tail Factor", "테일팩터", "잔여보험금요소"],
    ["Underwriting", "보험인수", "언더라이팅"], ["Subrogation", "청구권대위", "대위"], ["Employee Identifier", "직원번호", "사번"], ["Accrual Basis", "발생기준", "발생주의"],
    ["Insurance Finance Income or Expenses", "보험금융수익(비용)", "보험금융손익"], ["Policy Value", "보험료적립금", "장래법 책임준비금"], ["Legal Entity Identifier", "LEI", "법인식별기호"],
    ["Price Walking", "Price Walking", "갱신가격차별"], ["Solvency Capital Requirement", "지급여력요구자본", undefined], ["Mack Method", "Mack법", "Mack 방법"],
  ]) {
    assert.equal(ko(name), official, name);
    if (kept) assert.equal(owner.get(normalName(kept)), name, `${kept} leads to ${name}`);
  }
  /* a legal name another regime's term had is that regime's now: the Solvency II terms say there is no Korean one */
  assert.equal(owner.get(normalName("지급여력기준금액")), "K-ICS Required Capital");
  assert.match(term("Solvency Capital Requirement").noteKo, /공식 한국어 용어가 없다/);
  assert.match(term("Insurance Levy").noteKo, /공식 한국어 용어가 없다/);
  /* the general concept and Korea's own: a national identifier, and the resident registration number, unique identification information */
  assert.equal(ko("National Identifier"), "국가개인식별번호");
  const rrn = term("Resident Registration Number");
  assert.deepEqual([rrn.korean, rrn.path.join(" › ")], ["주민등록번호", "Party › Personal data"]);
  assert.match(rrn.noteKo, /고유식별정보/);
  assert.equal(owner.get(normalName("rrn")), "Resident Registration Number");
  /* the carrying amount and the net book value, kept apart and told apart */
  assert.equal(ko("Carrying Amount"), "장부금액");
  assert.equal(ko("Net Book Value"), "장부가액");
  assert.match(term("Net Book Value").noteKo, /손상차손/);
  assert.match(term("Carrying Amount").noteKo, /장부가액/);
});

test("the 공통표준 mapping: a registered standard term as the 공통표준용어 writes it, or one composed of its words", () => {
  const mapped = terms.filter((t) => t.commonStd);
  assert.ok(mapped.length >= 450, `${mapped.length} mapped`);
  for (const t of mapped) {
    assert.match(t.commonStd.abbr, /^[A-Z0-9]+(_[A-Z0-9]+)*$/, t.name);
    assert.ok(["registered", "composed"].includes(t.commonStd.basis), t.name);
    assert.match(t.commonStd.term, /^[가-힣0-9A-Za-z]+$/, `${t.name}: ${t.commonStd.term}`);
  }
  assert.deepEqual(term("Customer Identifier").commonStd, { term: "고객번호", abbr: "CUST_NO", domain: "번호V10", basis: "registered" });
  assert.deepEqual(term("Postal Code").commonStd, { term: "우편번호", abbr: "ZIP", domain: "우편번호C5", basis: "registered" });
  assert.deepEqual(term("Resident Registration Number").commonStd, { term: "주민등록번호", abbr: "RRNO", domain: "주민등록번호C13", basis: "registered" });
  /* currency is 화폐 in the standard words: 통화 there is a telephone call */
  assert.equal(term("Currency Code").commonStd.abbr, "CRNC_CD");
});

test("the Korean-standard terms: Korea's identifiers, personal data, tax, insurance law and supervision", () => {
  const at = (name) => term(name).path.join(" › ");
  for (const [name, korean, where] of [
    ["Corporate Registration Number", "법인등록번호", "Party › Organization"], ["Road Name Address", "도로명주소", "Party › Contact"],
    ["Personal Information", "개인정보", "Party › Personal data"], ["Unique Identification Information", "고유식별정보", "Party › Personal data"],
    ["Pseudonymous Information", "가명정보", "Party › Personal data"], ["Legal Dong Code", "법정동코드", "Reference › Location"],
    ["Tax Invoice", "세금계산서", "Billing and payment › Invoice"], ["Value-added Tax", "부가가치세", "Finance and accounting › Tax and currency"],
    ["Withholding", "원천징수", "Finance and accounting › Tax and currency"], ["Korean International Financial Reporting Standards", "한국채택국제회계기준", "Finance and accounting › Reporting framework"],
    ["Insured", "피보험자", "Policy and cover › Policy"], ["Insurable Value", "보험가액", "Policy and cover › Sum insured and limits"],
    ["Statutory Policy Reserve", "책임준비금", "Risk and capital › Technical provisions"], ["Contingency Reserve", "비상위험준비금", "Risk and capital › Technical provisions"],
    ["Prompt Corrective Action", "적기시정조치", "Risk and capital › K-ICS"], ["Office Premium", "영업보험료", "Underwriting › Premium"],
  ]) {
    assert.equal(term(name).korean, korean, name);
    assert.equal(at(name), where, name);
  }
  assert.match(term("Statutory Policy Reserve").noteKo, /보험업법 시행령 제63조/);
  assert.ok(term("Tax Invoice").sourcesKo.includes("부가가치세법 제32조제1항"));
});

/* a life and health insurer's terms: its products, riders, application, premium payment, persistency and agency force,
   each by the name 상법, 보험업법 or 보험업감독규정 gives it; the rider is 특약, the reinsurance treaty 재보험특약 */
test("the life and health terms, in Korean by the law's names: 특약, 청약, 해지와 해약, 유지율, 위촉과 해촉", () => {
  const at = (name) => term(name).path.join(" › ");
  for (const [name, korean, where] of [
    ["Rider", "특약", "Life and health › Riders and benefits"], ["Base Policy", "주계약", "Life and health › Riders and benefits"],
    ["Application", "청약", "Life and health › Application and issue"], ["Application Acceptance", "승낙", "Life and health › Application and issue"],
    ["Policy Surrender", "해약", "Life and health › Persistency and lapse"], ["Persistency Rate", "계약유지율", "Life and health › Persistency and lapse"],
    ["Lapse Rate", "해지율", "Life and health › Persistency and lapse"], ["Policy Replacement", "승환계약", "Life and health › Persistency and lapse"],
    ["Third-sector Insurance", "제3보험", "Life and health › Health products"], ["Whole Life Insurance", "종신보험", "Life and health › Life products"],
    ["Agent Appointment", "위촉", "Distribution and conduct › Agency force"], ["Agent Termination", "해촉", "Distribution and conduct › Agency force"],
    ["Agent Retention Rate", "설계사정착률", "Distribution and conduct › Agency force"], ["Commission Chargeback", "수수료환수", "Distribution and conduct › Intermediaries"],
  ]) {
    assert.equal(term(name).korean, korean, name);
    assert.equal(at(name), where, name);
  }
  for (const [word, want] of [["특약", "Rider"], ["유지율", "Persistency Rate"], ["13회차 유지율", "Persistency Rate"], ["해지", "Cancellation"], ["재보험특약", "Treaty"], ["특약재보험", "Treaty"], ["보험설계사", "Insurance Agent"], ["GA", "Corporate Insurance Agency"]]) assert.equal(owner.get(normalName(word)), want, word);
  assert.match(term("Rider").noteKo, /보험업감독규정 제1-2조제9호/);
  assert.match(term("Policy Replacement").noteKo, /보험업법 제97조/);
  assert.match(term("Policy Surrender").note, /Cancellation/);
  assert.equal(term("New Business Margin").formula, "[Value of New Business] ÷ [Annualised Premium Equivalent] × 100");
  assert.deepEqual(term("Agent Appointment Date").commonStd, { term: "위촉일자", abbr: "ENTRST_YMD", domain: "연월일C8", basis: "registered" });
  assert.ok(term("Policy Replacement").sources.includes("NAIC Life Insurance and Annuities Replacement Model Regulation (#613)"));
});

test("no term has a data type: a column's type is the IT meta's; its sources name the standards, a list", () => {
  for (const t of terms) { assert.equal(t.type, "", t.name); assert.equal(t.extra.Reference, undefined, t.name); }
  assert.deepEqual(term("Currency Code").sources, ["ISO 4217"]);
  assert.match(term("Annual Cohort").sources.join("; "), /^IFRS 17 paragraph 22$/);
  assert.match(term("Solvency Capital Requirement").sources.join("; "), /Directive 2009\/138\/EC/);
  assert.deepEqual(term("12-month Expected Credit Loss").sources, ["IFRS 9 Appendix A; paragraph 5.5.5"], "a part of the same source kept with it");
  assert.match(term("Volatility Adjustment").sources.join("; "), /^Directive 2009\/138\/EC Article 77d/);
  assert.match(term("Coverage Units").sources.join("; "), /B119/);
  assert.match(term("Liquidity Coverage Ratio").sources.join("; "), /LCR20/);
  assert.match(term("Cape Cod Method").sources.join("; "), /Friedland \(2010\) chapter 10/);
});

test("each formula parses and names only terms of the dictionary", () => {
  const names = new Set(terms.flatMap((t) => [t.name, ...t.synonyms]).map(normalName));
  const metrics = terms.filter((t) => t.formula);
  assert.ok(metrics.length >= 90, `${metrics.length} formulas`);
  for (const t of metrics) {
    for (const n of formulaColumns(parseFormula(t.formula))) assert.ok(names.has(normalName(n)), `${t.name}: ${n}`);
  }
  assert.equal(term("Loss Ratio").formula, "[Ultimate Loss] ÷ [Earned Premium] × 100");
  assert.equal(term("Combined Ratio").formula, "[Loss Ratio] + [Expense Ratio]");
  assert.equal(term("Gross Carrying Amount").formula, "[Amortised Cost] + [Loss Allowance]");
  assert.equal(term("Percent Unreported").formula, "100 - 100 ÷ [Cumulative Development Factor]");
  assert.equal(term("Indicated Rate Change").formula, "([Projected Loss Ratio] + [Fixed Expense Ratio]) ÷ (100 - [Variable Expense Ratio] - [Profit Provision]) × 100 - 100");
  assert.equal(term("Liquidity Coverage Ratio").formula, "[High-quality Liquid Assets] ÷ [Total Net Cash Outflows] × 100");
  assert.equal(term("Pure Premium").formula, "[Ultimate Loss] ÷ [Earned Exposure]");
  assert.equal(term("Price Discount Rate").formula, "[Discount Amount] ÷ ([Unit Price] × [Order Quantity]) × 100");
});

/*
 * The column descriptions the dictionary leaves out: housekeeping columns and record keys (sequences, surrogate
 * identifiers, timestamps, free text, data lineage), and general business columns a company adds as its own terms.
 */
const HOUSEKEEPING = [
  "Appointment Identifier", "Case Name", "Claimant Sequence", "Coverage Identifier", "Created Timestamp", "Driver Sequence",
  "Injury Description", "Injury Sequence", "Linked Entity Key", "Linked Entity Type", "Migration Timestamp", "Note Sequence",
  "Party Contact Identifier", "Payment Run Identifier", "Policy Identifier", "Policy Version Identifier",
  "Premium Transaction Identifier", "Reconciliation Status", "Recovery Identifier", "Reserve Movement Sequence", "Risk Sequence",
  "Source System",
];
const GENERAL = [
  "Absence Reason", "Absence Type", "Agreement Start Date", "Appointment Date", "Bank Identifier Code",
  "Business Function", "Contact Channel", "Contact Type", "County", "Days to Resolve", "Duration", "End Date", "End-to-End Identifier",
  "Fee Amount", "Journal Identifier", "Mandate Reference", "Marketing Consent Indicator", "Party Identifier",
  "Party Type Code", "Pay Element", "Payee Name", "Received Date", "Report Date", "Start Date",
  "Transaction Date", "Transaction Type",
  /* a salutation (Mr, Ms), a company's to define: no synonym of Job Title */
  "Title",
  /* the lakehouse's customer and complaint attributes */
  "Birth Year", "Customer Since Date", "Complaint Count", "Customer Tenure",
];

test("each column description of the insurer's registry is a term's name or synonym, or left out", () => {
  const url = new URL("../../../../fixtures/insurer/world/registry/schema.json", import.meta.url);
  const servers = new Set(["KMPAS01", "LARCH01", "KMCLM01", "KMFIN01", "KMHR01", "KMDW01"]);
  const remarks = new Set(JSON.parse(readFileSync(url, "utf8")).filter((t) => servers.has(t.server)).flatMap((t) => t.columns.map((c) => c.remarks).filter(Boolean)));
  const left = new Set([...HOUSEKEEPING, ...GENERAL]);
  const covered = [...remarks].filter((r) => !left.has(r));
  assert.ok(covered.length >= 150, `${covered.length} remarks`);
  for (const r of covered) assert.ok(owner.has(normalName(r)), `"${r}" is neither a term nor left out`);
  for (const r of left) {
    assert.ok(remarks.has(r), `"${r}" is left out but no column has it`);
    assert.ok(!owner.has(normalName(r)), `"${r}" is left out but is ${owner.get(normalName(r))}`);
  }
  const named = new Set(terms.map((t) => t.name));
  for (const r of ["Claim Number", "Case Reserve", "Incurred But Not Reported Reserve", "Rate on Line", "Template Row Code", "Account Class", "Financial Statement Line", "Market Value"]) assert.ok(named.has(r), r);
  /* the registry's discount rate is the valuation rate of IFRS 17, not a price discount */
  assert.equal(owner.get(normalName("Discount Rate")), "Valuation Discount Rate");
});

test("the finance columns of the insurer's registry take their terms", () => {
  const url = new URL("../../../../fixtures/insurer/world/registry/schema.json", import.meta.url);
  const tables = JSON.parse(readFileSync(url, "utf8"));
  const column = (table, name) => tables.find((t) => t.server === "KMFIN01" && t.table === table).columns.find((c) => c.name === name);
  for (const [table, name, want] of [["holding", "asset_class", "Asset Class"], ["holding", "isin", "Security Identifier"], ["holding", "market_value_eur", "Market Value"], ["holding", "modified_duration", "Modified Duration"], ["account", "account_class", "Account Class"], ["account", "ifrs_line", "Financial Statement Line"], ["treaty_share", "share", "Reinsurer Share"]]) {
    const c = column(table, name);
    assert.equal(owner.get(normalName(c.remarks)) || owner.get(normalName(c.name)), want, `${table}.${name}`);
  }
});

test("the README counts the dictionary's own terms and draws its tree", () => {
  const readme = enterpriseReadme();
  assert.match(readme, new RegExp(`\\*\\*${ENTERPRISE_COUNT} terms\\*\\* in \\*\\*${ENTERPRISE_TERMS.length} subject areas\\*\\*`));
  for (const [part] of ENTERPRISE_PARTS) assert.match(readme, new RegExp(`^### ${part}: \\d+ terms in \\d+ subject areas$`, "m"), part);
  for (const [area, ss] of ENTERPRISE_TERMS) {
    assert.ok(readme.includes(`| ${area} |`), area);
    for (const [s, ts] of ss) assert.ok(readme.includes(`${s} (${ts.length})`), `${area} › ${s}`);
  }
  /* the sources of every domain */
  for (const source of ["UN/CEFACT", "Regulation (EU) 2023/1803", "Directive 2009/138/EC", "보험업감독규정", "Basel Framework", "Directive (EU) 2016/97", "Friedland", "Werner and Modlin", "Bühlmann"]) assert.ok(readme.includes(source), source);
  /* in Korean: the sources read, the decisions, and a section in Korean */
  for (const source of ["국가법령정보센터", "보험업법 시행령", "K-IFRS 한국어판", "공통표준용어", "금융감독원 금융용어사전", "한국은행 경제금융용어 700선", "손해보험협회 보험용어", "KS X ISO 704"]) assert.ok(readme.includes(source), source);
  assert.match(readme, /^## In Korean$/m);
  assert.match(readme, /^## 한국어로 읽기$/m);
  assert.match(readme, /국가개인식별번호/);
  assert.equal(enterpriseDictionary("Enterprise", 1).readme, readme);
});

test("a built-in dictionary kept with its references as one line: upgraded to sources, a list; one already upgraded kept", () => {
  const now = enterpriseDictionary("E", 1);
  const old = { ...now, kinds: [{ ...now.kinds[0], fields: now.kinds[0].fields.map((f) => (f.key === "reference" ? { key: "reference", name: "Reference", type: "string", role: "" } : f)) }], records: now.records.map((r) => (Array.isArray(r.values.reference) ? { ...r, values: { ...r.values, reference: r.values.reference.join("; ") } } : r)) };
  const up = upgradeEnterprise(old);
  assert.deepEqual(up.kinds[0].fields.find((f) => f.key === "reference"), { key: "reference", name: "Sources", type: "array", role: "sources" });
  assert.deepEqual(up.records, now.records);
  assert.equal(upgradeEnterprise(now), now);
  assert.deepEqual(dictionaryTerms(up).find((t) => t.name === "12-month Expected Credit Loss").sources, ["IFRS 9 Appendix A; paragraph 5.5.5"]);
});

test("most terms cite an international or another country's source, shown before the Korean ones", () => {
  assert.ok(terms.filter((t) => t.sources.length).length >= 620, `${terms.filter((t) => t.sources.length).length} terms with sources`);
  /* a Korean law or standard is a Korean source, never an international one */
  for (const t of terms) for (const x of t.sources) assert.doesNotMatch(x, /[가-힣]|\(Korea\)|\(MOIS\)/, `${t.name}: ${x}`);
  assert.deepEqual(term("Resident Registration Number").sources, []);
  assert.ok(term("Korean Insurance Capital Standard").sourcesKo.includes("보험업법 제123조"));
  assert.deepEqual(term("Invoice Number").sources, ["EN 16931-1 BT-1"]);
  assert.deepEqual(term("Expense").sources, ["Conceptual Framework for Financial Reporting (2018) paragraph 4.69"]);
  assert.deepEqual(term("Chain Ladder").sources, ["Friedland (2010) chapter 7", "Mack (1993)"]);
  assert.deepEqual(term("Special Investigations Unit").sources, ["NAIC Insurance Fraud Prevention Model Act (#680)", "NAIC Antifraud Plan Guideline (GDL-1690)"]);
  assert.deepEqual(term("Aging Bucket").sources, ["IFRS 9 paragraph B5.5.35", "IFRS 7 paragraph 35N"]);
  assert.match(enterpriseReadme(), /^52\. A\. J\. Mata/m, "the README lists the bodies cited");
  assert.match(enterpriseReadme(), /^53\. K\. Black Jr\./m, "and the life and health texts");
});
