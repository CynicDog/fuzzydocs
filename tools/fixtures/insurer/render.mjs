#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Renders Kestrelmoor's shared drive: each written document (fixtures/insurer/docs/**/*.md) as the file its front matter
// names, and the records the company keeps as data, drawn from the world (fixtures/insurer/world): the trial balance,
// the claims triangles, the large claims and complaints registers, the broker commission statement, the marine cargo
// bordereau, the headcount, Project Larch's earned value, the claims payment run as an ISO 20022 pain.001.001.09 file,
// and the Solvency II disclosure templates (tools/fixtures/insurer/qrt.mjs).
//
//   node tools/fixtures/insurer/render.mjs [dir]                default fixtures/insurer/drive
//   node tools/fixtures/insurer/render.mjs [dir] --lang ko      the Korean edition: fixtures/insurer/ko/docs into
//                                                               fixtures/insurer/ko/drive (default), the records in
//                                                               Korean, the registry from ko/world/registry
//
// <dir>/Kestrelmoor Insurance DAC/ is the folder to open in fuzzydocs; <dir>/registry/ holds the data office's schema
// (schema-syscat.csv, schema.json) and sensitive columns (sensitive.json, sensitive.csv), to open in its settings.

import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "./check.mjs";
import { SERVERS, serverDdl } from "./databases.mjs";
import { bordereaux, brokerStatements, claimFiles, monthly, policyDocs } from "./families.mjs";
import { docx, pptx, xlsx } from "./office.mjs";
import { page, printer } from "./printer.mjs";
import { qrtSheets } from "./qrt.mjs";
import { ABOUT_KO, TERMS_KO } from "./terms-ko.mjs";
import { ACCOUNT, CAUSE, COMPLAINT, FUNCTION, GOODS, LINE_SHORT, PORTFOLIO, SERVER_ABOUT, STATUS } from "./text-ko.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(here, "..", "..", "..", "fixtures", "insurer");
const COMPANY = "Kestrelmoor Insurance DAC";

/* Markdown, the subset the writers use, as blocks: headings, paragraphs, list items, tables */
const plain = (s) => s.replace(/\*\*(.+?)\*\*/g, "$1").replace(/(^|[^*\w])\*([^*\n]+)\*(?=[^*\w]|$)/g, "$1$2").replace(/`([^`]+)`/g, "$1").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
const cells = (line) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => plain(c.trim()));
function blocks(body) {
  const lines = body.replace(/\r\n/g, "\n").split("\n"), out = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) { out.push([h[1].length === 1 ? "h1" : h[1].length === 2 ? "h2" : "h3", plain(h[2])]); continue; }
    if (/^\s*\|/.test(line)) {
      const rows = [];
      for (; i < lines.length && /^\s*\|/.test(lines[i]); i++) if (!/^\s*\|?\s*:?-{2,}/.test(lines[i])) rows.push(cells(lines[i]));
      i--;
      out.push(["table", rows]);
      continue;
    }
    const ol = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (ol) { out.push(["ol", plain(ol[1])]); continue; }
    const li = /^\s*[-*]\s+(.*)$/.exec(line);
    if (li) { out.push(["li", plain(li[1])]); continue; }
    const para = [line.trim()];
    for (; i + 1 < lines.length && lines[i + 1].trim() && !/^(#{1,6}\s|\s*\||\s*(?:[-*]|\d+[.)])\s)/.test(lines[i + 1]); i++) para.push(lines[i + 1].trim());
    out.push(["p", plain(para.join(" "))]);
  }
  return out;
}

/** A presentation: the title slide from the document's title, then each `##` a slide. */
function slidesOf(meta, bs) {
  const slides = [{ title: meta.title, bullets: [`${meta.author}`, `${meta.audience} · ${meta.date}`] }];
  for (const b of bs) {
    if (b[0] === "h1") continue;
    if (b[0] === "h2") { slides.push({ title: b[1], bullets: [] }); continue; }
    const s = slides[slides.length - 1];
    if (b[0] === "table") s.table = b[1];
    else if (b[0] === "p" && /^(Notes|발표자 메모):/i.test(b[1])) s.notes = b[1].replace(/^(Notes|발표자 메모):\s*/i, "");
    else s.bullets.push(b[1]);
  }
  return slides;
}

/** A PDF's HTML: the blocks in the house style (tools/fixtures/insurer/printer.mjs), lists grouped, tables with headers. */
function htmlOf(meta, bs, lang = "en") {
  const out = [];
  let list = "";
  const close = () => { if (list) { out.push(list === "ol" ? "</ol>" : "</ul>"); list = ""; } };
  const e = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  for (const b of bs) {
    if (b[0] === "li" || b[0] === "ol") { const want = b[0] === "ol" ? "ol" : "ul"; if (list !== want) { close(); out.push(`<${want}>`); list = want; } out.push(`<li>${e(b[1])}</li>`); continue; }
    close();
    if (b[0] === "h1") continue;
    if (b[0] === "h2" || b[0] === "h3") out.push(`<${b[0]}>${e(b[1])}</${b[0]}>`);
    else if (b[0] === "table") out.push(`<table><thead><tr>${b[1][0].map((c) => `<th>${e(c)}</th>`).join("")}</tr></thead><tbody>${b[1].slice(1).map((r) => `<tr>${r.map((c) => `<td>${e(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
    else out.push(`<p>${e(b[1])}</p>`);
  }
  close();
  return page(meta.title, out.join(""), { meta: `${meta.author} · ${meta.audience} · ${meta.date}`, branch: meta.path.startsWith("11 ") ? (lang === "ko" ? "네덜란드 지점" : "Netherlands branch") : "", lang });
}

/** A workbook from a document: each `##` a sheet, its first table the sheet's rows; numbers as numbers. */
const cellValue = (c) => { const t = String(c).trim(); if (/^-?[\d,]+(\.\d+)?$/.test(t) && !/^0\d/.test(t)) return Number(t.replace(/,/g, "")); if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return { date: t }; return t; };
function sheetsOf(bs) {
  const sheets = [];
  let name = "Sheet1";
  for (const b of bs) {
    if (b[0] === "h2") name = b[1].slice(0, 31).replace(/[\\/?*[\]:]/g, " ");
    if (b[0] === "table") sheets.push([name, b[1].map((r, i) => (i === 0 ? r : r.map(cellValue)))]);
  }
  return sheets.length ? sheets : [["Sheet1", [["(empty)"]]]];
}

const metaOf = (meta, lang = "en") => ({ title: meta.title, creator: meta.author.split(",")[0], created: `${meta.date}T09:00:00Z`, modified: `${meta.date}T17:30:00Z`, subject: meta.audience, ...(lang === "ko" ? { lang } : {}) });
/* the slides of a presentation for the Office writer: the title slide's subtitle, then each slide */
const deckOf = (meta, bs) => slidesOf(meta, bs).map((s, i) => (i === 0 ? { title: s.title, subtitle: s.bullets.join(" · ") } : s));

/** A written document as its file. */
function renderDoc(file, pr, lang = "en") {
  const { meta, body } = parse(readFileSync(file, "utf8"));
  const confidential = lang === "ko" ? /의사록|이사회|위원회|ORSA|SIU|유출|보수/.test(meta.path) : /minutes|Board|Committee|ORSA|SIU|breach|Remuneration/i.test(meta.path);
  const bs = blocks(body), m = { ...metaOf(meta, lang), classification: lang === "ko" ? (confidential ? "대외비" : "사내한정") : confidential ? "Confidential" : "Internal" };
  const make = {
    docx: async () => docx([["title", meta.title], ...bs.filter((b) => b[0] !== "h1")], m),
    pptx: async () => pptx(deckOf(meta, bs), m),
    pdf: () => pr.pdf(htmlOf(meta, bs, lang), { footer: meta.title, classification: m.classification }),
    xlsx: async () => xlsx(sheetsOf(bs), m),
    txt: async () => Buffer.from(body.replace(/^\n+/, "")),
    md: async () => Buffer.from(body.replace(/^\n+/, "")),
    sql: async () => Buffer.from(body.replace(/^\n+/, "")),
  }[meta.render];
  return [meta.path, make];
}

/* the records kept as data */
const csvRows = (text) => text.trim().split("\n").map((line) => { const out = []; let cur = "", q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"') q = true; else if (ch === ",") { out.push(cur); cur = ""; } else cur += ch; } out.push(cur); return out; });
const table = (name) => readFileSync(path.join(ROOT, "world", "tables", name), "utf8");
const sheet = (name, text) => [name, csvRows(text).map((r, i) => (i === 0 ? r : r.map(cellValue)))];
const xmlEsc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The claims payment run as the bank receives it: ISO 20022 pain.001.001.09, as the EPC's SCT guidelines use it. */
function pain001(run) {
  const tx = run.payments.map((p) => `      <CdtTrfTxInf>
        <PmtId><EndToEndId>${xmlEsc(p.endToEndId)}</EndToEndId></PmtId>
        <Amt><InstdAmt Ccy="EUR">${p.amount.toFixed(2)}</InstdAmt></Amt>
        <CdtrAgt><FinInstnId><BICFI>${p.bic}</BICFI></FinInstnId></CdtrAgt>
        <Cdtr><Nm>${xmlEsc(p.payee)}</Nm></Cdtr>
        <CdtrAcct><Id><IBAN>${p.iban}</IBAN></Id></CdtrAcct>
        <RmtInf><Ustrd>${xmlEsc(`Claim ${p.claim} settlement`)}</Ustrd></RmtInf>
      </CdtTrfTxInf>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pain.001.001.09">
  <CstmrCdtTrfInitn>
    <GrpHdr>
      <MsgId>${run.messageId}</MsgId>
      <CreDtTm>${run.created}</CreDtTm>
      <NbOfTxs>${run.count}</NbOfTxs>
      <CtrlSum>${run.controlSum.toFixed(2)}</CtrlSum>
      <InitgPty><Nm>${xmlEsc(run.debtor)}</Nm></InitgPty>
    </GrpHdr>
    <PmtInf>
      <PmtInfId>${run.messageId}-01</PmtInfId>
      <PmtMtd>TRF</PmtMtd>
      <NbOfTxs>${run.count}</NbOfTxs>
      <CtrlSum>${run.controlSum.toFixed(2)}</CtrlSum>
      <PmtTpInf><SvcLvl><Cd>SEPA</Cd></SvcLvl></PmtTpInf>
      <ReqdExctnDt><Dt>${run.requestedExecution}</Dt></ReqdExctnDt>
      <Dbtr><Nm>${xmlEsc(run.debtor)}</Nm></Dbtr>
      <DbtrAcct><Id><IBAN>${run.debtorIban}</IBAN></Id></DbtrAcct>
      <DbtrAgt><FinInstnId><BICFI>${run.debtorBic}</BICFI></FinInstnId></DbtrAgt>
      <ChrgBr>SLEV</ChrgBr>
${tx}
    </PmtInf>
  </CstmrCdtTrfInitn>
</Document>
`;
}

function records() {
  const facts = JSON.parse(readFileSync(path.join(ROOT, "world", "facts.json"), "utf8"));
  const run = JSON.parse(readFileSync(path.join(ROOT, "world", "payment_run_2025-12-15.json"), "utf8"));
  const LINES = ["motor", "household", "commercial", "liability", "marine"];
  const by = (creator, date, title) => ({ title, creator, created: `${date}T09:00:00Z`, modified: `${date}T17:30:00Z` });
  return [
    ["02 Finance/General ledger/Trial balance 2025-12-31.csv", () => Buffer.from(table("trial_balance_2025.csv"))],
    ["02 Finance/Gross written premium by month 2025.xlsx", () => xlsx([sheet("GWP by month", table("gwp_by_month_2025.csv"))], by("Brian Treacy", "2026-01-09", "Gross written premium by month 2025"))],
    ["02 Finance/Solvency II/SFCR 2025 - public disclosure templates.xlsx", () => xlsx(qrtSheets(facts, 2025), by("Deirdre Folan", "2026-04-02", "Solvency and Financial Condition Report 2025: quantitative templates (EUR thousands)"))],
    ["03 Actuarial/Claims triangles 2025-12-31.xlsx", () => xlsx(LINES.flatMap((k) => ["paid", "incurred"].map((kind) => sheet(`${facts.portfolios[2025][k].name.slice(0, 20)} ${kind}`, table(`triangle_${k}_${kind}.csv`)))), by("Dr Padraig Lennon", "2026-01-14", "Claims development triangles at 31 December 2025, excluding Storm Fennick"))],
    ["05 Claims/Large claims register 2025.xlsx", () => xlsx([sheet("Large claims", table("large_claims_2025.csv"))], by("Ronan Tierney", "2026-01-08", "Large claims (gross incurred of EUR 250,000 or more)"))],
    ["05 Claims/Claims notified by month 2025.csv", () => Buffer.from(table("claims_notified_by_month_2025.csv"))],
    ["05 Claims/Storm Fennick/Storm Fennick claims by county.csv", () => Buffer.from(table("storm_fennick_by_county.csv"))],
    ["05 Claims/Payments/2025-12-15 SEPA payment run KM-PAY-20251215-001.xml", () => Buffer.from(pain001(run))],
    ["07 Risk and compliance/Complaints register 2025.xlsx", () => xlsx([sheet("Complaints 2025", table("complaints_register_2025.csv"))], by("Eimear Gaskin", "2026-01-12", "Complaints register 2025"))],
    ["08 People/Headcount 31 December 2025.xlsx", () => xlsx([sheet("Headcount", table("headcount_2025.csv"))], by("Gráinne Hollis", "2026-01-06", "Headcount by function and location, 31 December 2025"))],
    ["09 IT and data/Project Larch/Project Larch earned value 2025.csv", () => Buffer.from(table("project_larch_evm.csv"))],
    ["10 Distribution and products/Broker commission statement 2025 Q4.csv", () => Buffer.from(table("broker_commission_statement_2025Q4.csv"))],
    ["11 Netherlands branch/Marine cargo bordereau 2025 Q3.csv", () => Buffer.from(table("marine_bordereau_2025Q3.csv"))],
    /* each server's DDL as its DBA exported it; the mart's is the Data Governance Lead's own document */
    ...Object.entries(SERVERS).filter(([name]) => name !== "KMMART01").map(([name, sv]) => [`09 IT and data/Database DDL/${name} (${sv.dialect}).sql`, () => Buffer.from(serverDdl(name, "Database Administration", "2025-12-31") + "\n")]),
  ];
}

/* the Korean edition's records: the same tables, their headings and the values they hold as codes in Korean, CSVs with
   a byte order mark as Korean systems export them for Excel; the SEPA file as the bank takes it; the Solvency II
   templates with the labels of Implementing Regulation (EU) 2023/895, which has no Korean text */
const csvText = (rows) => rows.map((r) => r.map((c) => { const t = String(c ?? ""); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }).join(",")).join("\n") + "\n";
/** A table of the world in Korean: its header replaced, each column's values through its map. */
function koTable(name, header, maps = {}) {
  const rows = csvRows(table(name));
  return [header, ...rows.slice(1).map((r) => r.map((c, i) => (maps[i] ? (maps[i][c] ?? c) : c)))];
}
const koSheet = (name, rows) => [name, rows.map((r, i) => (i === 0 ? r : r.map(cellValue)))];
const koCsv = (rows) => Buffer.from("\ufeff" + csvText(rows));

function recordsKo() {
  const facts = JSON.parse(readFileSync(path.join(ROOT, "world", "facts.json"), "utf8"));
  const run = JSON.parse(readFileSync(path.join(ROOT, "world", "payment_run_2025-12-15.json"), "utf8"));
  const LINES = ["motor", "household", "commercial", "liability", "marine"];
  const by = (creator, date, title) => ({ title, creator, created: `${date}T09:00:00Z`, modified: `${date}T17:30:00Z`, lang: "ko" });
  const lines = Object.values(PORTFOLIO);
  return [
    ["02 재무/총계정원장/2025-12-31 시산표.csv", () => koCsv(koTable("trial_balance_2025.csv", ["계정코드", "계정과목명", "잔액(유로)"], { 1: ACCOUNT }))],
    ["02 재무/2025년 월별 원수보험료.xlsx", () => xlsx([koSheet("월별 원수보험료", koTable("gwp_by_month_2025.csv", ["월", ...lines, "합계"]))], by("Brian Treacy", "2026-01-09", "2025년 월별 원수보험료"))],
    ["02 재무/Solvency II/2025 SFCR 공시 정량서식.xlsx", () => xlsx(qrtSheets(facts, 2025), by("Deirdre Folan", "2026-04-02", "2025년 지급여력·재무상태보고서(SFCR) 정량서식(단위: 천 유로)"))],
    ["03 계리/2025-12-31 손해진전삼각형.xlsx", () => xlsx(LINES.flatMap((k) => [["paid", "지급"], ["incurred", "발생"]].map(([kind, ko]) => { const rows = csvRows(table(`triangle_${k}_${kind}.csv`)); return koSheet(`${LINE_SHORT[k]} ${ko}`, [["사고연도", ...rows[0].slice(1).map((_c, i) => `진전 ${i + 1}년차`)], ...rows.slice(1)]); })), by("Dr Padraig Lennon", "2026-01-14", "2025년 12월 31일 손해진전삼각형(폭풍 페닉 제외)"))],
    ["05 보상/2025년 대형사고 관리대장.xlsx", () => xlsx([koSheet("대형사고", koTable("large_claims_2025.csv", ["사고번호", "보종", "사고일자", "접수일자", "사고원인", "재해코드", "주(카운티)", "지점", "상태", "누적 지급보험금(유로)", "개별추산액(유로)", "발생손해액(유로)", "재보험 회수 예정액(유로)"], { 1: PORTFOLIO, 4: CAUSE, 8: STATUS }))], by("Ronan Tierney", "2026-01-08", "대형사고 관리대장(원수 발생손해액 25만 유로 이상)"))],
    ["05 보상/2025년 월별 사고 접수 현황.csv", () => koCsv(koTable("claims_notified_by_month_2025.csv", ["월", ...lines, "폭풍 페닉 해당분"]))],
    ["05 보상/폭풍 페닉/폭풍 페닉 주별 사고 현황.csv", () => koCsv(koTable("storm_fennick_by_county.csv", ["주(카운티)", "사고 건수", "원수 최종손해액(유로)"]))],
    ["05 보상/보험금 지급/2025-12-15 SEPA 일괄지급 KM-PAY-20251215-001.xml", () => Buffer.from(pain001(run))],
    ["07 리스크관리와 준법/2025년 민원 관리대장.xlsx", () => xlsx([koSheet("2025년 민원", koTable("complaints_register_2025.csv", ["민원번호", "접수일자", "민원유형", "보종", "접수채널", "접수확인일자", "최종회신일자", "처리소요일수", "처리결과", "FSPO 회부 가능"], { 2: COMPLAINT, 3: PORTFOLIO, 4: COMPLAINT, 8: COMPLAINT, 9: COMPLAINT }))], by("Eimear Gaskin", "2026-01-12", "2025년 민원 관리대장"))],
    ["08 인사/2025-12-31 기능·근무지별 인원 현황.xlsx", () => xlsx([koSheet("인원 현황", koTable("headcount_2025.csv", ["기능", "더블린", "코크", "로테르담", "전일제 환산인원(FTE)", "FTE당 평균 인건비(유로)", "2025년 입사", "2025년 퇴사"], { 0: FUNCTION }))], by("Gráinne Hollis", "2026-01-06", "2025년 12월 31일 기능·근무지별 인원 현황"))],
    ["09 IT와 데이터/Larch 프로젝트/2025 Larch 프로젝트 획득가치.csv", () => koCsv(koTable("project_larch_evm.csv", ["월", "계획가치(천 유로)", "획득가치(천 유로)", "실제원가(천 유로)", "원가성과지수(CPI)", "일정성과지수(SPI)", "완료시점 예상원가(천 유로)"]))],
    ["10 판매채널과 상품/2025Q4 중개사 수수료 명세.csv", () => koCsv(koTable("broker_commission_statement_2025Q4.csv", ["중개사", "보종", "원수보험료(유로)", "수수료율", "수수료(유로)"], { 1: PORTFOLIO }))],
    ["11 네덜란드 지점/2025Q3 적하보험 보더로.csv", () => koCsv(koTable("marine_bordereau_2025Q3.csv", ["적하증명서번호", "중개사", "출항일", "적재항(UN/LOCODE)", "양륙항(UN/LOCODE)", "HS 코드", "화물", "인코텀즈", "적용 약관", "보험가입금액(유로)", "요율", "보험료(유로)"], { 6: GOODS, 8: { "Institute Cargo Clauses (A)": "협회적하약관 ICC(A)" } }))],
    ...Object.entries(SERVERS).filter(([name]) => name !== "KMMART01").map(([name, sv]) => [`09 IT와 데이터/데이터베이스 DDL/${name} (${sv.dialect}).sql`, () => Buffer.from(serverDdl(name, "데이터베이스 관리팀", "2025-12-31", { lang: "ko", terms: TERMS_KO, about: ABOUT_KO, server: SERVER_ABOUT[name] }) + "\n")]),
  ];
}

const walk = (dir) => readdirSync(dir).flatMap((n) => { const p = path.join(dir, n); return statSync(p).isDirectory() ? walk(p) : n.endsWith(".md") ? [p] : []; });

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2), at = args.indexOf("--lang"), lang = at >= 0 ? args.splice(at, 2)[1] : "en", ko = lang === "ko";
  const out = path.resolve(args[0] || path.join(ROOT, ko ? "ko" : "", "drive"));
  const pr = await printer({ lang });
  const facts = JSON.parse(readFileSync(path.join(ROOT, "world", "facts.json"), "utf8"));
  const samples = Object.fromEntries(["claims", "policies", "broker-statements", "marine-bordereaux"].map((n) => [n, JSON.parse(readFileSync(path.join(ROOT, "world", "samples", `${n}.json`), "utf8"))]));
  const written = walk(path.join(ROOT, ko ? "ko" : "", "docs")).map((f) => renderDoc(f, pr, lang));
  const made = [...(ko ? recordsKo() : records()), ...monthly(facts, pr, lang), ...brokerStatements(samples, facts, lang), ...claimFiles(samples, pr, lang), ...policyDocs(samples, pr, lang), ...bordereaux(samples, lang)];
  const all = [...written, ...made].map(([p, make]) => [path.join(COMPANY, p), make]);
  /* the data office's registry beside the folder: the schema and the sensitive columns, for the page's settings; the
     Korean edition's schema has its terms in Korean, its sensitive columns are the English ones (codes, no text) */
  for (const f of ["schema-syscat.csv", "schema.json"]) all.push([path.join("registry", f), () => readFileSync(path.join(ROOT, ko ? "ko" : "", "world", "registry", f))]);
  for (const f of ["sensitive.json", "sensitive.csv"]) all.push([path.join("registry", f), () => readFileSync(path.join(ROOT, "world", "registry", f))]);
  rmSync(out, { recursive: true, force: true });
  for (const [rel, make] of all) { const f = path.join(out, rel); mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, await make()); }
  await pr.close();
  const counts = {};
  for (const [rel] of all) { const ext = path.extname(rel).slice(1); counts[ext] = (counts[ext] || 0) + 1; }
  console.log(`wrote ${all.length} files (${written.length} written, ${all.length - written.length} records) under ${path.relative(process.cwd(), path.join(out, COMPANY)) || out}: ${Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} .${k}`).join(", ")}`);
}
