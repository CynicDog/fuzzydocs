// SPDX-License-Identifier: Apache-2.0
// Every sample file read into the one document shape: Word, Excel and PowerPoint, Markdown, CSV in EUC-KR, TSV and
// text, and the files the page refuses, each with its reason.

import assert from "node:assert/strict";
import { test } from "node:test";
import { extractFile } from "../../../../src/page/infrastructure/extract/index.js";
import { sampleFile } from "../../../support/fixtures.js";

const read = (rel) => extractFile(sampleFile(rel));

test("a Word document: headings by their style (id \"1\" named heading 1), lists, a table, a link, its properties", async () => {
  const d = await read("재무/2026 예산 계획.docx");
  assert.equal(d.family, "word");
  assert.equal(d.unreadable, null);
  assert.deepEqual(d.blocks.map((b) => b.type), ["heading", "paragraph", "heading", "list", "paragraph", "table", "paragraph"]);
  assert.deepEqual(d.blocks[0], { type: "heading", level: 1, text: "2026년 예산 계획" });
  assert.deepEqual(d.blocks[2], { type: "heading", level: 2, text: "예산 배분 원칙" });
  assert.deepEqual(d.blocks[3].items, ["매출 성장이 큰 부서에 예산을 우선 배분한다", "비용 절감 목표는 전년 대비 5%로 한다"]);
  assert.equal(d.blocks[4].text, "3분기 매출은 예산 집행의 기준이 된다.\t집행률은 매월 점검한다.");
  assert.deepEqual(d.blocks[5].rows[1], ["영업부", "1,200", "4,800"]);
  assert.equal(d.blocks[6].text, "집계표는 예산_집계.xlsx 파일");
  assert.deepEqual(d.links, [{ target: "예산_집계.xlsx", text: "" }]);
  assert.equal(d.meta.title, "2026년 예산 계획");
  assert.equal(d.meta.creator, "재무팀");
  assert.ok(d.parts.some((p) => p.name === "word/document.xml" && p.size > 0));
  assert.ok(d.text.startsWith("2026년 예산 계획\n예산, 매출\n"), "the index's text begins with the title and keywords");
  assert.ok(!/\b4,800\b/.test(d.text), "a number-only cell is not in the index's text");
});

test("a workbook: a section a sheet, the formula's value, a date by its format, an inline string", async () => {
  const d = await read("재무/예산_집계.xlsx");
  assert.equal(d.family, "excel");
  assert.deepEqual(d.blocks.map((b) => [b.role, b.title]), [["sheet", "부서별 예산"], ["sheet", "집행 일정"]]);
  assert.deepEqual(d.blocks[0].blocks[0].rows[1], ["영업부", "300", "300", "320", "920"]);
  assert.deepEqual(d.blocks[1].blocks[0].rows[1], ["1분기 예산 집행", "2026-03-31", "매출 실적 반영"]);
});

test("a presentation: slides in the order the presentation lists them, titles, bullets, a table, notes", async () => {
  const d = await read("재무/3분기 실적 보고.pptx");
  assert.equal(d.family, "powerpoint");
  assert.deepEqual(d.blocks.map((b) => [b.index, b.title]), [[1, "3분기 실적 보고"], [2, "매출 현황"], [3, "비용과 예산"]]);
  assert.deepEqual(d.blocks[1].blocks[0].items, ["3분기 매출 4,950백만원", "목표 대비 103% 달성", "영업부 예산 집행률 96%"]);
  assert.equal(d.blocks[1].notes, "매출 증가는 신규 고객 덕분이라고 설명할 것");
  assert.deepEqual(d.blocks[2].blocks[1].rows[0], ["부서", "예산", "집행"]);
});

test("Markdown: headings, a list, a pipe table, fenced code, a link's text kept and its target collected", async () => {
  const d = await read("고객/고객 정보 관리 지침.md");
  assert.equal(d.family, "text");
  assert.deepEqual(d.blocks.map((b) => b.type), ["heading", "paragraph", "heading", "list", "table", "code", "paragraph"]);
  assert.equal(d.blocks[1].text, "고객 정보는 암호화하여 보관하고, 접근 권한은 고객 담당자에게만 부여한다.");
  assert.deepEqual(d.links, [{ target: "customer-onboarding.docx", text: "온보딩 문서" }]);
});

test("a CSV saved in EUC-KR (Korean Windows) reads as Korean; a TSV and a text file read as UTF-8", async () => {
  const csv = await read("고객/customers.csv");
  assert.equal(csv.encoding, "EUC-KR");
  assert.deepEqual(csv.blocks[0].rows[0], ["고객번호", "이름", "지역", "등급"]);
  assert.deepEqual(csv.blocks[0].rows[1], ["1001", "김민수", "서울", "우수"]);
  const tsv = await read("채용/candidates.tsv");
  assert.deepEqual(tsv.blocks[0].rows[2], ["Candidate B", "backend engineer", "technical interview"]);
  const txt = await read("채용/interview-notes.txt");
  assert.equal(txt.blocks.length, 3);
});

test("the files the page cannot read are refused by name: old binary, password, document security", async () => {
  assert.deepEqual((await read("보관/old-report.xls")).unreadable, { why: "legacy", detail: ".xls" });
  assert.equal((await read("보관/locked.xlsx")).unreadable.why, "protected");
  assert.equal((await read("보관/secured.docx")).unreadable.why, "encrypted");
  assert.equal(await read("보관/~$2026 예산 계획.docx"), null, "Office's owner file is not listed");
});

test("text under an Office name is not what its name says, not protected; an empty file is damaged", async () => {
  const file = (name, bytes) => ({ path: name, name, size: bytes.length, modified: 0, bytes });
  assert.equal((await extractFile(file("really a csv.xlsx", new TextEncoder().encode("a,b,c\n1,2,3\n")))).unreadable.why, "damaged");
  assert.equal((await extractFile(file("empty.docx", new Uint8Array(0)))).unreadable.why, "damaged");
});

test("a sheet with tables here and there: each found, with its title, header, types, total and notes", async () => {
  const d = await read("재무/보고서/분기 매출 시트.xlsx");
  assert.deepEqual(d.tables.map((t) => [t.source, t.sheet, t.range, t.title, t.columns.map((c) => c.name).join("|"), t.rows.length, t.total]), [
    ["sheet", "요약", "A3:C6", "2026 분기 매출 요약", "부서|1분기|2분기", 3, true],
    ["sheet", "요약", "E3:F6", "", "지역|매출", 3, false],
    ["sheet", "요약", "A11:C13", "", "품목|수량|단가", 2, false],
    ["sheet", "요약", "A14:C16", "", "월|방문|구매", 2, false],
    ["excel", "일정", "A1:C3", "업무목록", "ID|업무|마감일", 2, false],
    ["sheet", "일정", "D1:H4", "", "지점|상반기 / 1월|상반기 / 2월|하반기 / 7월|하반기 / 8월", 2, false],
  ]);
  assert.deepEqual(d.tables[0].notes, ["※ 단위: 백만원"]);
  assert.deepEqual(d.tables[4].columns.map((c) => c.type), ["number", "text", "date"]);
  assert.deepEqual(d.tables[4].rows[0], ["1", "예산 점검", "2026-03-31"]);
  /* the cells keep their real places: 합계's SUM in C6 is row 5, column 2 */
  const cells = d.sheets[0].cells;
  const at = [...cells.r].findIndex((r, i) => r === 5 && cells.c[i] === 2);
  assert.equal(cells.v[at], "920");
  assert.equal(cells.num[at], 920);
  assert.ok(d.styles.formats[2].bold, "the bold format");
  assert.equal(d.styles.fonts[0].name, "맑은 고딕");
});

test("every format's tables are in one list: a Word table, a slide table, a Markdown table, a CSV file", async () => {
  const word = await read("재무/2026 예산 계획.docx");
  assert.deepEqual(word.tables.map((t) => [t.source, t.columns.map((c) => c.name + ":" + c.type).join(",")]), [["word", "부서:text,예산(백만원):number,3분기 매출 목표:text"]]);
  const deck = await read("재무/3분기 실적 보고.pptx");
  assert.deepEqual(deck.tables.map((t) => [t.source, t.slide, t.rows.length]), [["powerpoint", 3, 2]]);
  const md = await read("고객/고객 정보 관리 지침.md");
  assert.equal(md.tables[0].source, "markdown");
  const csv = await read("고객/customers.csv");
  assert.deepEqual(csv.tables[0].columns.map((c) => c.name + ":" + c.type), ["고객번호:number", "이름:text", "지역:text", "등급:text"]);
});
