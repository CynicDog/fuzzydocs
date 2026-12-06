#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Writes fixtures/insurer/testdrive: the tests' small folder from the insurer's world (fixtures/insurer/WORLD.md), in
// Korean and English, in three themes (reinsurance placed with the Korean broker, claims, hiring claims handlers), so
// the graph has groups to find. It holds a near copy of one document (a plan and its final), a link from a document to
// a sheet, the broker's placement in English whose premium column holds text (TBC) where the test dictionary declares a
// number, a CSV in EUC-KR as Korean systems write it, a sheet of several placed tables, and files the page must refuse:
// an old binary .xls, a password-protected .xlsx (an OLE container, as Office writes one), a .docx wrapped by a document
// security program (neither zip nor OLE), and the owner file Office leaves beside an open document.
//
// The Office files carry the parts the page reads and the parts their relationships name; they are not complete enough
// for Office to open (no theme, no slide master). The same run writes the same bytes.
//
//   node tools/fixtures/make.mjs [dir]       default fixtures/insurer/testdrive
import { mkdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { zipFiles } from "./zip.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PR = "http://schemas.openxmlformats.org/package/2006/relationships";

function rels(list) {
  return XML + `<Relationships xmlns="${PR}">` + list.map(([id, type, target, external]) =>
    `<Relationship Id="${id}" Type="${R}/${type}" Target="${esc(target)}"${external ? ' TargetMode="External"' : ""}/>`).join("") + "</Relationships>";
}
function core({ title, creator, created = "2026-03-02T09:00:00Z", modified = "2026-03-09T18:30:00Z", keywords = "", subject = "" }) {
  return XML + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
    `<dc:title>${esc(title)}</dc:title><dc:subject>${esc(subject)}</dc:subject><dc:creator>${esc(creator)}</dc:creator><cp:keywords>${esc(keywords)}</cp:keywords>` +
    `<cp:lastModifiedBy>${esc(creator)}</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">${created}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${modified}</dcterms:modified></cp:coreProperties>`;
}
function types(overrides) {
  return XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
    overrides.map(([part, type]) => `<Override PartName="${part}" ContentType="${type}"/>`).join("") +
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>';
}
const rootRels = (main) => rels([["rId1", "officeDocument", main], ["rId2", "../package/2006/relationships/metadata/core-properties", "docProps/core.xml"]])
  .replace(`${R}/../package/2006/relationships/metadata/core-properties`, "http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties");

/* Word: blocks are ["h1", text] | ["h2", text] | ["h3", text] | ["p", text] | ["li", text] | ["table", rows] | ["link", text, target] */
export function docx(blocks, meta) {
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="' + R + '"';
  const run = (t) => `<w:r><w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
  const links = [];
  const body = blocks.map((b) => {
    if (b[0] === "h1") return `<w:p><w:pPr><w:pStyle w:val="1"/></w:pPr>${run(b[1])}</w:p>`;
    if (b[0] === "h2") return `<w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr>${run(b[1])}</w:p>`;
    if (b[0] === "h3") return `<w:p><w:pPr><w:pStyle w:val="Heading3"/></w:pPr>${run(b[1])}</w:p>`;
    if (b[0] === "li") return `<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr>${run(b[1])}</w:p>`;
    if (b[0] === "table") return "<w:tbl>" + b[1].map((row) => "<w:tr>" + row.map((c) => `<w:tc><w:p>${run(c)}</w:p></w:tc>`).join("") + "</w:tr>").join("") + "</w:tbl>";
    if (b[0] === "link") {
      const id = "rIdL" + (links.length + 1);
      links.push([id, "hyperlink", b[2], true]);
      return `<w:p>${run(b[1].split("|")[0])}<w:hyperlink r:id="${id}">${run(b[1].split("|")[1])}</w:hyperlink></w:p>`;
    }
    /* a paragraph whose text has a tab and a line break, as Word writes them */
    return "<w:p>" + b[1].split("\n").map((line, i) => (i ? "<w:r><w:br/></w:r>" : "") + line.split("\t").map((t, j) => (j ? "<w:r><w:tab/></w:r>" : "") + run(t)).join("")).join("") + "</w:p>";
  }).join("");
  const styles = XML + `<w:styles ${W}><w:style w:type="paragraph" w:styleId="1"><w:name w:val="heading 1"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr></w:style>` +
    `<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/></w:style>` + (blocks.some((b) => b[0] === "h3") ? `<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/></w:style>` : "") + "</w:styles>";
  return zipFiles([
    ["[Content_Types].xml", types([["/word/document.xml", "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"], ["/word/styles.xml", "application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"]])],
    ["_rels/.rels", rootRels("word/document.xml")],
    ["docProps/core.xml", core(meta)],
    ["word/document.xml", XML + `<w:document ${W}><w:body>${body}<w:sectPr/></w:body></w:document>`],
    ["word/styles.xml", styles],
    ["word/_rels/document.xml.rels", rels([["rId1", "styles", "styles.xml"], ...links])],
  ]);
}

/* Excel: sheets are [name, rows], a cell a string (shared), a number, or { date: "2026-03-31" } */
export function xlsx(sheets, meta) {
  const S = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="' + R + '"';
  const shared = [], index = new Map();
  const si = (s) => { if (!index.has(s)) { index.set(s, shared.length); shared.push(s); } return index.get(s); };
  const col = (n) => { let s = ""; for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
  const serial = (iso) => Math.round((Date.parse(iso + "T00:00:00Z") - Date.UTC(1899, 11, 30)) / 86400000);
  const sheetXml = (rows) => XML + `<worksheet ${S}><sheetData>` + rows.map((row, r) => `<row r="${r + 1}">` + row.map((v, c) => {
    const ref = col(c) + (r + 1);
    if (v === null || v === undefined || v === "") return "";
    if (typeof v === "number") return `<c r="${ref}"><v>${v}</v></c>`;
    if (v.date) return `<c r="${ref}" s="1"><v>${serial(v.date)}</v></c>`;
    if (v.formula) return `<c r="${ref}"><f>${esc(v.formula)}</f><v>${v.value}</v></c>`;
    if (v.inline) return `<c r="${ref}" t="inlineStr"><is><t>${esc(v.inline)}</t></is></c>`;
    return `<c r="${ref}" t="s"><v>${si(v)}</v></c>`;
  }).join("") + "</row>").join("") + "</sheetData></worksheet>";
  const files = sheets.map(([, rows], i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(rows)]);
  return zipFiles([
    ["[Content_Types].xml", types([["/xl/workbook.xml", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"], ...sheets.map((_s, i) => [`/xl/worksheets/sheet${i + 1}.xml`, "application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"]), ["/xl/sharedStrings.xml", "application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"], ["/xl/styles.xml", "application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"]])],
    ["_rels/.rels", rootRels("xl/workbook.xml")],
    ["docProps/core.xml", core(meta)],
    ["xl/workbook.xml", XML + `<workbook ${S}><sheets>` + sheets.map(([name], i) => `<sheet name="${esc(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("") + "</sheets></workbook>"],
    ["xl/_rels/workbook.xml.rels", rels([...sheets.map((_s, i) => [`rId${i + 1}`, "worksheet", `worksheets/sheet${i + 1}.xml`]), ["rIdS", "sharedStrings", "sharedStrings.xml"], ["rIdT", "styles", "styles.xml"]])],
    ...files,
    ["xl/sharedStrings.xml", XML + `<sst ${S} count="${shared.length}" uniqueCount="${shared.length}">` + shared.map((s) => `<si><t xml:space="preserve">${esc(s)}</t></si>`).join("") + "</sst>"],
    ["xl/styles.xml", XML + `<styleSheet ${S}><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="14" applyNumberFormat="1"/></cellXfs></styleSheet>`],
  ]);
}

/*
 * Excel with cells placed anywhere: sheets are { name, cells: [[ref, value, { bold }]], merges: [ref], tables: [{ ref,
 * name, columns }] }; a value is a string, a number, { date: "2026-03-31" } or { sum: "B4:B6", value }.
 */
export function xlsxPlaced(sheets, meta) {
  const S = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="' + R + '"';
  const shared = [], index = new Map();
  const si = (s) => { if (!index.has(s)) { index.set(s, shared.length); shared.push(s); } return index.get(s); };
  const serial = (iso) => Math.round((Date.parse(iso + "T00:00:00Z") - Date.UTC(1899, 11, 30)) / 86400000);
  const rowOf = (ref) => Number(ref.replace(/^[A-Z]+/, ""));
  const colOf = (ref) => [...ref.replace(/\d+$/, "")].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
  const files = [];
  let tableNo = 0;
  sheets.forEach((sh, i) => {
    const rows = new Map();
    for (const [ref, v, o] of sh.cells) {
      const r = rowOf(ref);
      if (!rows.has(r)) rows.set(r, []);
      rows.get(r).push([ref, v, o || {}]);
    }
    const cell = ([ref, v, o]) => {
      const s = o.bold ? ' s="2"' : "";
      if (typeof v === "number") return `<c r="${ref}"${s}><v>${v}</v></c>`;
      if (v.date) return `<c r="${ref}" s="1"><v>${serial(v.date)}</v></c>`;
      if (v.sum) return `<c r="${ref}"${s}><f>SUM(${v.sum})</f><v>${v.value}</v></c>`;
      return `<c r="${ref}" t="s"${s}><v>${si(v)}</v></c>`;
    };
    const data = [...rows.keys()].sort((a, b) => a - b).map((r) => `<row r="${r}">` + rows.get(r).sort((a, b) => colOf(a[0]) - colOf(b[0])).map(cell).join("") + "</row>").join("");
    const merges = (sh.merges || []).length ? `<mergeCells count="${sh.merges.length}">` + sh.merges.map((m) => `<mergeCell ref="${m}"/>`).join("") + "</mergeCells>" : "";
    const tRels = [];
    const parts = (sh.tables || []).map((t, k) => {
      tableNo++;
      tRels.push([`rIdT${k + 1}`, "table", `../tables/table${tableNo}.xml`]);
      files.push([`xl/tables/table${tableNo}.xml`, XML + `<table ${S} id="${tableNo}" name="${esc(t.name)}" displayName="${esc(t.name)}" ref="${t.ref}"><autoFilter ref="${t.ref}"/><tableColumns count="${t.columns.length}">` + t.columns.map((c, j) => `<tableColumn id="${j + 1}" name="${esc(c)}"/>`).join("") + "</tableColumns></table>"]);
      return `<tablePart r:id="rIdT${k + 1}"/>`;
    });
    files.push([`xl/worksheets/sheet${i + 1}.xml`, XML + `<worksheet ${S}><sheetData>${data}</sheetData>${merges}${parts.length ? `<tableParts count="${parts.length}">${parts.join("")}</tableParts>` : ""}</worksheet>`]);
    if (tRels.length) files.push([`xl/worksheets/_rels/sheet${i + 1}.xml.rels`, rels(tRels)]);
  });
  return zipFiles([
    ["[Content_Types].xml", types([["/xl/workbook.xml", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"], ...sheets.map((_s, i) => [`/xl/worksheets/sheet${i + 1}.xml`, "application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"]), ["/xl/sharedStrings.xml", "application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"], ["/xl/styles.xml", "application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"]])],
    ["_rels/.rels", rootRels("xl/workbook.xml")],
    ["docProps/core.xml", core(meta)],
    ["xl/workbook.xml", XML + `<workbook ${S}><sheets>` + sheets.map((sh, i) => `<sheet name="${esc(sh.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("") + "</sheets></workbook>"],
    ["xl/_rels/workbook.xml.rels", rels([...sheets.map((_s, i) => [`rId${i + 1}`, "worksheet", `worksheets/sheet${i + 1}.xml`]), ["rIdS", "sharedStrings", "sharedStrings.xml"], ["rIdY", "styles", "styles.xml"]])],
    ...files,
    ["xl/sharedStrings.xml", XML + `<sst ${S} count="${shared.length}" uniqueCount="${shared.length}">` + shared.map((s) => `<si><t xml:space="preserve">${esc(s)}</t></si>`).join("") + "</sst>"],
    ["xl/styles.xml", XML + `<styleSheet ${S}><fonts count="2"><font><sz val="11"/><name val="맑은 고딕"/></font><font><b/><sz val="11"/><name val="맑은 고딕"/></font></fonts>` +
      '<cellXfs count="3"><xf numFmtId="0" fontId="0"/><xf numFmtId="14" fontId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" applyFont="1"/></cellXfs></styleSheet>'],
  ]);
}

/* PowerPoint: slides are { title, bullets: [], table?: rows, notes? } */
export function pptx(slides, meta) {
  const P = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="' + R + '"';
  const para = (t) => `<a:p><a:r><a:t>${esc(t)}</a:t></a:r></a:p>`;
  const shape = (ph, paras) => `<p:sp><p:nvSpPr><p:cNvPr id="2" name="x"/><p:cNvSpPr/><p:nvPr>${ph ? `<p:ph type="${ph}"/>` : ""}</p:nvPr></p:nvSpPr><p:txBody><a:bodyPr/>${paras.map(para).join("")}</p:txBody></p:sp>`;
  const table = (rows) => '<p:graphicFrame><a:graphic><a:graphicData><a:tbl>' + rows.map((r) => "<a:tr>" + r.map((c) => `<a:tc><a:txBody>${para(c)}</a:txBody></a:tc>`).join("") + "</a:tr>").join("") + "</a:tbl></a:graphicData></a:graphic></p:graphicFrame>";
  const files = [];
  slides.forEach((s, i) => {
    const n = i + 1;
    files.push([`ppt/slides/slide${n}.xml`, XML + `<p:sld ${P}><p:cSld><p:spTree>${shape(i === 0 ? "ctrTitle" : "title", [s.title])}${s.bullets.length ? shape("", s.bullets) : ""}${s.table ? table(s.table) : ""}</p:spTree></p:cSld></p:sld>`]);
    files.push([`ppt/slides/_rels/slide${n}.xml.rels`, rels(s.notes ? [["rId9", "notesSlide", `../notesSlides/notesSlide${n}.xml`]] : [])]);
    if (s.notes) files.push([`ppt/notesSlides/notesSlide${n}.xml`, XML + `<p:notes ${P}><p:cSld><p:spTree>${shape("sldNum", [String(n)])}${shape("body", [s.notes])}</p:spTree></p:cSld></p:notes>`]);
  });
  /* the slides listed in an order other than their file names', as a presentation whose slides were moved */
  const order = slides.map((_s, i) => i).reverse();
  return zipFiles([
    ["[Content_Types].xml", types([["/ppt/presentation.xml", "application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"], ...slides.map((_s, i) => [`/ppt/slides/slide${i + 1}.xml`, "application/vnd.openxmlformats-officedocument.presentationml.slide+xml"])])],
    ["_rels/.rels", rootRels("ppt/presentation.xml")],
    ["docProps/core.xml", core(meta)],
    ["ppt/presentation.xml", XML + `<p:presentation ${P}><p:sldIdLst>` + slides.map((_s, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 1}"/>`).join("") + "</p:sldIdLst></p:presentation>"],
    ["ppt/_rels/presentation.xml.rels", rels(order.map((i) => [`rId${i + 1}`, "slide", `slides/slide${i + 1}.xml`]))],
    ...files,
  ]);
}

/* EUC-KR bytes for the Korean CSV: Node decodes EUC-KR but has no encoder, so the table is the decoder's, inverted */
const EUCKR = (() => {
  const map = new Map(), dec = new TextDecoder("euc-kr");
  for (let a = 0xa1; a <= 0xfe; a++) for (let b = 0xa1; b <= 0xfe; b++) { const ch = dec.decode(Uint8Array.of(a, b)); if (ch.length === 1 && ch !== "\uFFFD" && !map.has(ch)) map.set(ch, [a, b]); }
  return map;
})();
function eucKr(text) {
  const bytes = [];
  for (const ch of text) {
    if (ch.charCodeAt(0) < 128) bytes.push(ch.charCodeAt(0));
    else if (EUCKR.has(ch)) bytes.push(...EUCKR.get(ch));
    else throw new Error("no EUC-KR bytes for " + ch + " in tools/fixtures/make.mjs");
  }
  return Buffer.from(bytes);
}

const planBody = [
  ["h1", "2026년 재보험 계획"],
  ["p", "본 문서는 2026년 보종별 재보험 출재 계획과 3분기 수입보험료 목표를 정리한다. 출재는 화재, 자동차, 배상책임 보종의 위험을 포함한다."],
  ["h2", "출재 배분 원칙"],
  ["li", "손해율이 높은 보종에 출재를 우선 배분한다"],
  ["li", "보유 한도는 전년 대비 5%로 높인다"],
  ["p", "3분기 수입보험료는 출재 정산의 기준이 된다.\t출재율은 매월 점검한다."],
  ["table", [["보종", "출재(백만원)", "3분기 수입보험료 목표"], ["화재", "1,200", "4,800"], ["자동차", "2,300", "-"], ["배상책임", "450", "-"]]],
  ["link", "집계표는 |출재_집계.xlsx 파일", "출재_집계.xlsx"],
];

const DOCS = [
  ["재보험/2026 재보험 계획.docx", () => docx(planBody, { title: "2026년 재보험 계획", creator: "재보험팀", keywords: "출재, 수입보험료" })],
  ["재보험/2026 재보험 계획 (최종).docx", () => docx([...planBody.slice(0, 5), ["li", "보유 한도는 전년 대비 7%로 높인다"], ...planBody.slice(5)], { title: "2026년 재보험 계획 (최종)", creator: "재보험팀", modified: "2026-03-20T10:00:00Z" })],
  ["재보험/출재_집계.xlsx", () => xlsx([
    ["보종별 출재", [["보종", "1분기", "2분기", "3분기", "합계"], ["화재", 300, 300, 320, { formula: "SUM(B2:D2)", value: 920 }], ["자동차", 560, 580, 600, { formula: "SUM(B3:D3)", value: 1740 }], ["배상책임", 110, 110, 115, { formula: "SUM(B4:D4)", value: 335 }]]],
    ["정산 일정", [["항목", "마감일", "메모"], ["1분기 출재 정산", { date: "2026-03-31" }, { inline: "수입보험료 실적 반영" }], ["3분기 출재 점검", { date: "2026-09-30" }, "보유 한도 확인"]]],
    /* the broker's placement, in English: the premiums not yet confirmed */
    ["Placement", [["Treaty", "Status", "Ceded Premium"], ["CAT-2025", "placed", "TBC"], ["MXL-2025", "quoted", "TBC"]]],
  ], { title: "출재 집계", creator: "재보험팀" })],
  ["재보험/3분기 출재 실적 보고.pptx", () => pptx([
    { title: "3분기 출재 실적 보고", bullets: ["재보험팀", "2026년 10월"] },
    { title: "수입보험료 현황", bullets: ["3분기 수입보험료 4,950백만원", "목표 대비 103% 달성", "화재 보종 출재율 96%"], notes: "수입보험료 증가는 신규 기업 계약 덕분이라고 설명할 것" },
    { title: "출재와 정산", bullets: ["보유 한도 5% 상향 달성"], table: [["보종", "출재", "정산"], ["화재", "320", "307"], ["자동차", "600", "588"]] },
  ], { title: "3분기 출재 실적 보고", creator: "재보험팀" })],
  ["보상/claimant-onboarding.docx", () => docx([
    ["h1", "Claimant onboarding"],
    ["p", "Every new claimant goes through identity verification before the first payment. The onboarding desk in claims checks the claimant's documents and records the result."],
    ["h2", "Verification steps"],
    ["li", "Collect the claimant's identity documents"],
    ["li", "Verify the payee by phone"],
    ["li", "Record the verification in the claims system"],
    ["table", [["Step", "Owner", "Days"], ["Identity check", "Claims", "1"], ["Payee setup", "Finance", "2"]]],
  ], { title: "Claimant onboarding", creator: "Claims" })],
  ["보상/claimants.csv", () => eucKr("사고번호,이름,지역,등급\n1001,김민수,서울,우수\n1002,박영희,부산,일반\n1003,최준호,대구,우수\n")],
  ["보상/사고자 정보 관리 지침.md", () => Buffer.from([
    "# 사고자 정보 관리 지침", "", "사고자 정보는 **암호화**하여 보관하고, 접근 권한은 보상 담당자에게만 부여한다.", "",
    "## 보관 기간", "", "- 보상 종결 후 5년", "- 사고자 요청 시 즉시 파기", "",
    "| 항목 | 보관 | 담당 |", "|---|---|---|", "| 사고번호 | 영구 | 보상팀 |", "| 연락처 | 5년 | 보상 담당자 |", "",
    "```", "access: claims-team", "```", "",
    "자세한 절차는 [온보딩 문서](claimant-onboarding.docx)를 따른다.", "",
  ].join("\n"))],
  ["채용/Hiring plan 2027.pptx", () => pptx([
    { title: "Hiring plan 2027", bullets: ["People team", "Draft for review"] },
    { title: "Open roles", bullets: ["Two claims handlers", "One data analyst", "One recruiter"], notes: "Mention that the interview loop changes in March" },
    { title: "Interview process", bullets: ["Phone screen", "Technical interview", "Final interview with the hiring manager"], table: [["Role", "Interviews", "Budget"], ["Handler", "4", "high"], ["Analyst", "3", "medium"]] },
  ], { title: "Hiring plan 2027", creator: "People team" })],
  ["채용/interview-notes.txt", () => Buffer.from("Interview notes, claims handler candidates\n\nCandidate A: strong technical interview, good questions about the hiring manager's team.\nCandidate B: phone screen passed; technical interview next week.\n\nThe hiring plan allows two claims handlers this year.\n")],
  ["채용/candidates.tsv", () => Buffer.from("name\trole\tstage\nCandidate A\tclaims handler\tfinal interview\nCandidate B\tclaims handler\ttechnical interview\nCandidate C\tdata analyst\tphone screen\n")],
  ["재보험/보고서/분기 수입보험료 시트.xlsx", () => xlsxPlaced([
    {
      name: "요약",
      cells: [
        ["A1", "2026 분기 수입보험료 요약", { bold: true }],
        ["A3", "보종", { bold: true }], ["B3", "1분기", { bold: true }], ["C3", "2분기", { bold: true }],
        ["A4", "화재"], ["B4", 300], ["C4", 320],
        ["A5", "자동차"], ["B5", 560], ["C5", 600],
        ["A6", "합계"], ["B6", { sum: "B4:B5", value: 860 }], ["C6", { sum: "C4:C5", value: 920 }],
        ["E3", "지역", { bold: true }], ["F3", "수입보험료", { bold: true }],
        ["E4", "서울"], ["F4", 1200], ["E5", "부산"], ["F5", 800], ["E6", "대구"], ["F6", 400],
        ["A8", "※ 단위: 백만원"],
        ["A11", "품목"], ["B11", "수량"], ["C11", "단가"],
        ["A12", "약관"], ["B12", 10], ["C12", 500],
        ["A13", "증권"], ["B13", 5], ["C13", 1500],
        ["A14", "월", { bold: true }], ["B14", "상담", { bold: true }], ["C14", "계약", { bold: true }],
        ["A15", "1월"], ["B15", 120], ["C15", 30],
        ["A16", "2월"], ["B16", 140], ["C16", 35],
      ],
    },
    {
      name: "일정",
      cells: [
        ["A1", "ID"], ["B1", "업무"], ["C1", "마감일"],
        ["A2", 1], ["B2", "출재 점검"], ["C2", { date: "2026-03-31" }],
        ["A3", 2], ["B3", "수입보험료 보고"], ["C3", { date: "2026-06-30" }],
        ["E1", "상반기", { bold: true }], ["G1", "하반기", { bold: true }],
        ["E2", "1월", { bold: true }], ["F2", "2월", { bold: true }], ["G2", "7월", { bold: true }], ["H2", "8월", { bold: true }],
        ["D2", "지점"], ["D3", "강남"], ["D4", "판교"],
        ["E3", 10], ["F3", 12], ["G3", 15], ["H3", 11],
        ["E4", 8], ["F4", 9], ["G4", 10], ["H4", 12],
      ],
      merges: ["E1:F1", "G1:H1"],
      tables: [{ ref: "A1:C3", name: "업무목록", columns: ["ID", "업무", "마감일"] }],
    },
  ], { title: "분기 수입보험료 시트", creator: "재보험팀" })],
  /* what the page must refuse */
  ["보관/old-report.xls", () => Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.alloc(504)])],
  ["보관/locked.xlsx", () => Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.alloc(504)])],
  ["보관/secured.docx", () => Buffer.concat([Buffer.from("<## DOCUMENT SECURITY CONTAINER ##>"), Buffer.alloc(220, 7)])],
  ["보관/~$2026 재보험 계획.docx", () => Buffer.from("owner file Office leaves while a document is open")],
];

/**
 * Writes files under a folder, emptied first.
 * @param {string} out
 * @param {[string, () => Uint8Array][]} docs
 */
export function writeFolder(out, docs) {
  rmSync(out, { recursive: true, force: true });
  for (const [rel, make] of docs) {
    const file = path.join(out, rel);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, make());
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = path.resolve(process.argv[2] || path.join(here, "..", "..", "fixtures", "insurer", "testdrive"));
  writeFolder(out, DOCS);
  console.log(`wrote ${DOCS.length} files under ${path.relative(process.cwd(), out) || out}`);
}
