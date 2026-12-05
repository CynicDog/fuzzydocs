// SPDX-License-Identifier: Apache-2.0
// The IT meta (#134): standard columns read with Korean or English headings, personal data and masking from it, by
// physical and by logical name; standard words; a sheet's column, named by its logical name, masked by the meta's rule.
import assert from "node:assert/strict";
import { test } from "node:test";
import { metaIndex, readMeta, readWords } from "../../../../src/page/domain/meta/index.js";
import { matchColumn, sensitiveIndex } from "../../../../src/page/domain/privacy/index.js";

const KO = "표준컬럼명,논리명,데이터타입,길이,소수점,도메인,개인정보여부,암호화유형,마스킹규칙,설명\nCUST_NO,고객번호,VARCHAR,10,,번호,N,,,고객 식별\nMBL_TEL_NO,휴대전화번호,varchar,20,,전화번호,Y,전화번호,BACK4,연락처\nSAL_AMT,급여금액,DECIMAL,15,0,금액,예,급여,ALL,\n,빈 행,,,,,,,,\n";

test("standard columns read with Korean headings, or English as JSON; personal data from Y, 예, true", () => {
  const m = readMeta(KO);
  assert.equal(m.columns.length, 3);
  assert.equal(m.skipped, 1);
  assert.deepEqual(m.columns[1], { physical: "MBL_TEL_NO", logical: "휴대전화번호", type: "VARCHAR", length: 20, scale: null, domain: "전화번호", sensitive: true, encType: "전화번호", rule: "BACK4", about: "연락처" });
  assert.equal(m.columns[2].sensitive, true);
  assert.equal(m.columns[2].scale, 0);
  const en = readMeta('[{"physical": "EMAIL_ADDR", "logical": "이메일주소", "type": "VARCHAR", "length": 100, "sensitive": true, "enc_type": "이메일"}]');
  assert.deepEqual([en.columns[0].physical, en.columns[0].sensitive, en.columns[0].encType], ["EMAIL_ADDR", true, "이메일"]);
});

test("standard words; the index by physical and logical name; its personal data as entries, by both names", () => {
  assert.deepEqual(readWords("표준단어,영문약어\n고객,cust\n번호,NO\n,X\n"), [{ word: "고객", abbr: "CUST" }, { word: "번호", abbr: "NO" }]);
  const ix = metaIndex(readMeta(KO).columns, readWords("표준단어,영문약어\n고객,CUST\n고객번호,CUST_NO\n"));
  assert.equal(ix.physical("mbl-tel-no").logical, "휴대전화번호");
  assert.equal(ix.logical("휴대전화 번호").physical, "MBL_TEL_NO");
  assert.deepEqual(ix.words.map((w) => w.word), ["고객번호", "고객"], "longest first");
  const entries = ix.sensitiveEntries();
  assert.deepEqual(entries.map((e) => [e.column, e.rule, e.from]), [["MBL_TEL_NO", "BACK4", "meta"], ["휴대전화번호", "BACK4", "meta"], ["SAL_AMT", "ALL", "meta"], ["급여금액", "ALL", "meta"]]);
  /* a sheet's column named by the logical name is masked by the meta's rule */
  const m = matchColumn(sensitiveIndex(entries), "휴대전화번호", { tables: ["고객 명부"] });
  assert.deepEqual([m.entry.encType, m.entry.rule], ["전화번호", "BACK4"]);
});
