// SPDX-License-Identifier: Apache-2.0
// A document's passages (#50), for each kind: text under a heading, a table, a slide and its notes, a sheet's tables
// with their ranges, a PDF's pages, a chat's turns; a long text cut; each with its place and its first line as
// linesOf numbers them.
import assert from "node:assert/strict";
import { test } from "node:test";
import { linesOf, passagesOf } from "../../../../src/page/domain/document/index.js";
import { extractFile } from "../../../../src/page/infrastructure/extract/index.js";
import { sampleFiles } from "../../../support/fixtures.js";

const docs = (await Promise.all(sampleFiles().map((f) => extractFile(f)))).filter(Boolean);
const doc = (p) => docs.find((d) => d.path === p);
/* a passage's line is the line linesOf gives its first words */
const lineOk = (d) => { const lines = linesOf(d.blocks); for (const p of passagesOf(d)) assert.ok(p.text.startsWith(lines[p.place.line - 1].text.trim().slice(0, 12)), `${d.path} ${p.at}: line ${p.place.line} is "${lines[p.place.line - 1].text}"`); };

test("Word: the text under each heading, a table on its own", () => {
  const d = doc("재보험/2026 재보험 계획.docx"), ps = passagesOf(d);
  assert.deepEqual(ps.map((p) => [p.at, p.place.heading]), [["0", "2026년 재보험 계획"], ["2", "출재 배분 원칙"], ["5", "출재 배분 원칙"], ["6", "출재 배분 원칙"]]);
  assert.match(ps[2].text, /^보종 \| 출재\(백만원\) \| 3분기 수입보험료 목표\n화재 \| 1,200/);
  lineOk(d);
});

test("PowerPoint: a slide at most, its title first; its notes a passage of their own", () => {
  const d = doc("재보험/3분기 출재 실적 보고.pptx"), ps = passagesOf(d);
  assert.deepEqual(ps.map((p) => [p.at, p.place.kind, p.place.n]), [["0.0", "slide", 1], ["1.0", "slide", 2], ["1", "notes", 2], ["2.0", "slide", 3], ["2.1", "slide", 3]]);
  assert.match(ps[1].text, /^수입보험료 현황\n3분기 수입보험료 4,950백만원/);
  lineOk(d);
});

test("Excel: each table its own passage, with its sheet and range; the sheet's name at the head of its first", () => {
  const d = doc("재보험/보고서/분기 수입보험료 시트.xlsx"), ps = passagesOf(d);
  assert.deepEqual(ps.map((p) => [p.place.n, p.place.range]), [[1, "A3:C6"], [1, "E3:F6"], [1, "A11:C13"], [1, "A14:C16"], [2, "A1:C3"], [2, "D1:H4"]]);
  assert.match(ps[0].text, /^요약\n2026 분기 수입보험료 요약\n보종 \| 1분기/);
  lineOk(d);
});

test("PDF pages and chat turns: never one passage across two; a long text cut between sentences", () => {
  const long = Array.from({ length: 160 }, (_v, i) => `문장 ${i}에서 예산을 설명한다.`).join(" ");
  const pdf = { blocks: [1, 2].map((n) => ({ type: "section", role: "page", title: "", index: n, blocks: [{ type: "paragraph", text: `${n}쪽 첫 문단` }, { type: "paragraph", text: n === 2 ? long : "짧은 문단" }] })) };
  const ps = passagesOf(pdf);
  assert.deepEqual(ps[0], { at: "0.0", text: "1쪽 첫 문단\n짧은 문단", place: { kind: "page", n: 1, line: 1 } });
  assert.ok(ps.slice(1).every((p) => p.place.kind === "page" && p.place.n === 2 && p.text.length <= 1200), ps.map((p) => p.text.length).join());
  assert.ok(ps.length >= 3, "the long page cut");
  assert.ok(ps.slice(2).every((p) => /^문장 \d+/.test(p.text)), "cut between sentences");
  const chat = { blocks: [{ type: "section", role: "chat", title: "예산 질문", blocks: [{ type: "heading", level: 4, text: "user · 09:00" }, { type: "paragraph", text: "예산이 얼마야?" }, { type: "heading", level: 4, text: "assistant · 09:01" }, { type: "paragraph", text: "1,200백만원입니다." }] }] };
  assert.deepEqual(passagesOf(chat).map((p) => [p.place.kind, p.place.heading, p.text]), [["chat", "user · 09:00", "예산 질문\nuser · 09:00\n예산이 얼마야?"], ["chat", "assistant · 09:01", "assistant · 09:01\n1,200백만원입니다."]]);
});
