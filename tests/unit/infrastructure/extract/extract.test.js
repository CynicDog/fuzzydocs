// SPDX-License-Identifier: Apache-2.0
// Every sample file read into the one document shape: Word, Excel and PowerPoint, Markdown, CSV in EUC-KR, TSV and
// text, and the files the page refuses, each with its reason.

import assert from "node:assert/strict";
import { test } from "node:test";
import { extractFile } from "../../../../src/page/infrastructure/extract/index.js";
import { sampleFile } from "../../../support/fixtures.js";

const read = (rel) => extractFile(sampleFile(rel));

test("a Word document: headings by their style (id \"1\" named heading 1), lists, a table, a link, its properties", async () => {
  const d = await read("재보험/2026 재보험 계획.docx");
  assert.equal(d.family, "word");
  assert.equal(d.unreadable, null);
  assert.deepEqual(d.blocks.map((b) => b.type), ["heading", "paragraph", "heading", "list", "paragraph", "table", "paragraph"]);
  assert.deepEqual(d.blocks[0], { type: "heading", level: 1, text: "2026년 재보험 계획" });
  assert.deepEqual(d.blocks[2], { type: "heading", level: 2, text: "출재 배분 원칙" });
  assert.deepEqual(d.blocks[3].items, ["손해율이 높은 보종에 출재를 우선 배분한다", "보유 한도는 전년 대비 5%로 높인다"]);
  assert.equal(d.blocks[4].text, "3분기 수입보험료는 출재 정산의 기준이 된다.\t출재율은 매월 점검한다.");
  assert.deepEqual(d.blocks[5].rows[1], ["화재", "1,200", "4,800"]);
  assert.equal(d.blocks[6].text, "집계표는 출재_집계.xlsx 파일");
  assert.deepEqual(d.links, [{ target: "출재_집계.xlsx", text: "" }]);
  assert.equal(d.meta.title, "2026년 재보험 계획");
  assert.equal(d.meta.creator, "재보험팀");
  assert.ok(d.parts.some((p) => p.name === "word/document.xml" && p.size > 0));
  assert.ok(d.text.startsWith("2026년 재보험 계획\n출재, 수입보험료\n"), "the index's text begins with the title and keywords");
  assert.ok(!/\b4,800\b/.test(d.text), "a number-only cell is not in the index's text");
});

test("a workbook: a section a sheet, the formula's value, a date by its format, an inline string", async () => {
  const d = await read("재보험/출재_집계.xlsx");
  assert.equal(d.family, "excel");
  assert.deepEqual(d.blocks.map((b) => [b.role, b.title]), [["sheet", "보종별 출재"], ["sheet", "정산 일정"], ["sheet", "Placement"]]);
  assert.deepEqual(d.blocks[0].blocks[0].rows[1], ["화재", "300", "300", "320", "920"]);
  assert.deepEqual(d.blocks[1].blocks[0].rows[1], ["1분기 출재 정산", "2026-03-31", "수입보험료 실적 반영"]);
  assert.deepEqual(d.blocks[2].blocks[0].rows[1], ["CAT-2025", "placed", "TBC"]);
});

test("a presentation: slides in the order the presentation lists them, titles, bullets, a table, notes", async () => {
  const d = await read("재보험/3분기 출재 실적 보고.pptx");
  assert.equal(d.family, "powerpoint");
  assert.deepEqual(d.blocks.map((b) => [b.index, b.title]), [[1, "3분기 출재 실적 보고"], [2, "수입보험료 현황"], [3, "출재와 정산"]]);
  assert.deepEqual(d.blocks[1].blocks[0].items, ["3분기 수입보험료 4,950백만원", "목표 대비 103% 달성", "화재 보종 출재율 96%"]);
  assert.equal(d.blocks[1].notes, "수입보험료 증가는 신규 기업 계약 덕분이라고 설명할 것");
  assert.deepEqual(d.blocks[2].blocks[1].rows[0], ["보종", "출재", "정산"]);
});

test("Markdown: headings, a list, a pipe table, fenced code, a link's text kept and its target collected", async () => {
  const d = await read("보상/사고자 정보 관리 지침.md");
  assert.equal(d.family, "text");
  assert.deepEqual(d.blocks.map((b) => b.type), ["heading", "paragraph", "heading", "list", "table", "code", "paragraph"]);
  assert.equal(d.blocks[1].text, "사고자 정보는 암호화하여 보관하고, 접근 권한은 보상 담당자에게만 부여한다.");
  assert.deepEqual(d.links, [{ target: "claimant-onboarding.docx", text: "온보딩 문서" }]);
});

test("a CSV saved in EUC-KR (Korean Windows) reads as Korean; a TSV and a text file read as UTF-8", async () => {
  const csv = await read("보상/claimants.csv");
  assert.equal(csv.encoding, "EUC-KR");
  assert.deepEqual(csv.blocks[0].rows[0], ["사고번호", "이름", "지역", "등급"]);
  assert.deepEqual(csv.blocks[0].rows[1], ["1001", "김민수", "서울", "우수"]);
  const tsv = await read("채용/candidates.tsv");
  assert.deepEqual(tsv.blocks[0].rows[2], ["Candidate B", "claims handler", "technical interview"]);
  const txt = await read("채용/interview-notes.txt");
  assert.equal(txt.blocks.length, 3);
});

test("the files the page cannot read are refused by name: old binary, password, document security", async () => {
  assert.deepEqual((await read("보관/old-report.xls")).unreadable, { why: "legacy", detail: ".xls" });
  assert.equal((await read("보관/locked.xlsx")).unreadable.why, "protected");
  assert.equal((await read("보관/secured.docx")).unreadable.why, "encrypted");
  assert.equal(await read("보관/~$2026 재보험 계획.docx"), null, "Office's owner file is not listed");
});

test("text under an Office name is not what its name says, not protected; an empty file is damaged", async () => {
  const file = (name, bytes) => ({ path: name, name, size: bytes.length, modified: 0, bytes });
  assert.equal((await extractFile(file("really a csv.xlsx", new TextEncoder().encode("a,b,c\n1,2,3\n")))).unreadable.why, "damaged");
  assert.equal((await extractFile(file("empty.docx", new Uint8Array(0)))).unreadable.why, "damaged");
});

test("a sheet with tables here and there: each found, with its title, header, types, total and notes", async () => {
  const d = await read("재보험/보고서/분기 수입보험료 시트.xlsx");
  assert.deepEqual(d.tables.map((t) => [t.source, t.sheet, t.range, t.title, t.columns.map((c) => c.name).join("|"), t.rows.length, t.total]), [
    ["sheet", "요약", "A3:C6", "2026 분기 수입보험료 요약", "보종|1분기|2분기", 3, true],
    ["sheet", "요약", "E3:F6", "", "지역|수입보험료", 3, false],
    ["sheet", "요약", "A11:C13", "", "품목|수량|단가", 2, false],
    ["sheet", "요약", "A14:C16", "", "월|상담|계약", 2, false],
    ["excel", "일정", "A1:C3", "업무목록", "ID|업무|마감일", 2, false],
    ["sheet", "일정", "D1:H4", "", "지점|상반기 / 1월|상반기 / 2월|하반기 / 7월|하반기 / 8월", 2, false],
  ]);
  assert.deepEqual(d.tables[0].notes, ["※ 단위: 백만원"]);
  assert.deepEqual(d.tables[4].columns.map((c) => c.type), ["number", "text", "date"]);
  assert.deepEqual(d.tables[4].rows[0], ["1", "출재 점검", "2026-03-31"]);
  /* the cells keep their real places: 합계's SUM in C6 is row 5, column 2 */
  const cells = d.sheets[0].cells;
  const at = [...cells.r].findIndex((r, i) => r === 5 && cells.c[i] === 2);
  assert.equal(cells.v[at], "920");
  assert.equal(cells.num[at], 920);
  assert.ok(d.styles.formats[2].bold, "the bold format");
  assert.equal(d.styles.fonts[0].name, "맑은 고딕");
});

test("every format's tables are in one list: a Word table, a slide table, a Markdown table, a CSV file", async () => {
  const word = await read("재보험/2026 재보험 계획.docx");
  assert.deepEqual(word.tables.map((t) => [t.source, t.columns.map((c) => c.name + ":" + c.type).join(",")]), [["word", "보종:text,출재(백만원):number,3분기 수입보험료 목표:text"]]);
  const deck = await read("재보험/3분기 출재 실적 보고.pptx");
  assert.deepEqual(deck.tables.map((t) => [t.source, t.slide, t.rows.length]), [["powerpoint", 3, 2]]);
  const md = await read("보상/사고자 정보 관리 지침.md");
  assert.equal(md.tables[0].source, "markdown");
  const csv = await read("보상/claimants.csv");
  assert.deepEqual(csv.tables[0].columns.map((c) => c.name + ":" + c.type), ["사고번호:number", "이름:text", "지역:text", "등급:text"]);
});
