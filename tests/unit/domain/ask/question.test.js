// SPDX-License-Identifier: Apache-2.0
// A question read: its words without the asking ones and the particles; what it asks for; widened by the dictionary.

import assert from "node:assert/strict";
import { test } from "node:test";
import { readQuestion, readTurn, stripParticle, widen } from "../../../../src/page/domain/ask/index.js";

test("the words of a question, the asking ones and particles left out; what it asks for", () => {
  assert.deepEqual(readQuestion("3분기 매출 목표가 있는 문서 어디에 있어?"), { words: ["3분기", "매출", "목표"], intent: "find" });
  assert.deepEqual(readQuestion("채용 관련 파일 몇 개야?"), { words: ["채용"], intent: "count" });
  assert.deepEqual(readQuestion("최근 예산 보고서 보여줘"), { words: ["예산", "보고서"], intent: "latest" });
  assert.deepEqual(readQuestion("Who wrote the hiring plan?").intent, "who");
  assert.deepEqual(readQuestion("where are the interview notes").words, ["interview", "notes"]);
  assert.equal(stripParticle("고객을"), "고객");
  assert.equal(stripParticle("나는"), "나는", "too short to lose its end");
});

test("a word naming a term is widened to the term's names and synonyms", () => {
  const terms = [{ name: "매출", korean: "매출 금액", synonyms: ["Revenue", "매출액"], path: [] }];
  const w = widen(["매출액", "목표"], terms);
  assert.deepEqual(w.words, ["매출액", "목표", "매출", "매출 금액", "Revenue"]);
  assert.equal(w.terms.length, 1);
  assert.deepEqual(widen(["목표"], terms).terms, []);
});

test("a turn builds on the one before: narrowing, dropping a word, keeping kinds of file", () => {
  assert.deepEqual(readTurn("그 중 엑셀만"), { words: [], intent: "find", narrow: true, exclude: [], families: ["excel"] });
  assert.deepEqual(readTurn("초안은 빼고 최신은?"), { words: [], intent: "latest", narrow: false, exclude: ["초안"], families: [] });
  assert.deepEqual(readTurn("among them, only PDFs about budget"), { words: ["budget"], intent: "find", narrow: true, exclude: [], families: ["pdf"] });
  assert.deepEqual(readTurn("hiring files except drafts"), { words: ["hiring"], intent: "find", narrow: false, exclude: ["drafts"], families: [] });
  assert.deepEqual(readTurn("3분기 매출 목표"), { words: ["3분기", "매출", "목표"], intent: "find", narrow: false, exclude: [], families: [] });
});

test("a lone 만 (only), spaced from its word, is not a word to search", () => {
  assert.deepEqual(readTurn("엑셀 만"), { words: [], intent: "find", narrow: false, exclude: [], families: ["excel"] });
  assert.deepEqual(readTurn("그 중 pdf 만"), { words: [], intent: "find", narrow: true, exclude: [], families: ["pdf"] });
});
