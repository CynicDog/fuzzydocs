// SPDX-License-Identifier: Apache-2.0
// The IT meta: the company's centralized standard columns, and the standard words they are made of.
// - `readMeta`: a standard column a row, read from JSON or CSV with the headings meta exports use, Korean or English:
//   its physical name (표준컬럼명, 컬럼명, 물리명), logical name (논리명, 한글명), type (데이터타입), length (길이),
//   scale (소수점), domain (도메인), whether it is personal data (개인정보여부: Y, 예, true), its enc_type (암호화유형)
//   and masking rule (마스킹규칙), and a description (설명).
// - `readWords`: the standard words and their abbreviations (표준단어, 영문약어): 고객 = CUST, 번호 = NO.
// - `metaIndex`: the standard columns by physical and by logical name; the words, longest first, for cutting a name.

import { normalName } from "../glossary/index.js";
import { keyOfName, registryRows } from "../privacy/index.js";

const pick = (r, keys) => { for (const k of keys) if (r[k] !== undefined && r[k] !== null && String(r[k]).trim() !== "") return String(r[k]).trim(); return ""; };
const metaNum = (v) => (v === "" || Number.isNaN(Number(v)) ? null : Number(v));
const yes = (v) => /^(y|yes|예|true|1|o|대상)$/i.test(String(v || "").trim());

/**
 * @typedef {{ physical: string, logical: string, type: string, length: number | null, scale: number | null, domain: string, sensitive: boolean, encType: string, rule: string, about: string }} StandardColumn
 * @param {string} text
 * @returns {{ columns: StandardColumn[], skipped: number }}
 */
export function readMeta(text) {
  const columns = [];
  let skipped = 0;
  for (const r of registryRows(text)) {
    const physical = pick(r, ["표준컬럼명", "컬럼명", "물리명", "표준컬럼", "column", "physical", "physical_name", "col_name", "colname"]);
    if (!physical) { skipped++; continue; }
    columns.push({
      physical,
      logical: pick(r, ["논리명", "한글명", "표준용어명", "컬럼한글명", "logical", "logical_name", "name"]),
      type: pick(r, ["데이터타입", "타입", "자료형", "type", "datatype", "data_type", "typename"]).toUpperCase(),
      length: metaNum(pick(r, ["길이", "length", "len"])),
      scale: metaNum(pick(r, ["소수점", "소수점자리", "scale"])),
      domain: pick(r, ["도메인", "도메인명", "domain"]),
      sensitive: yes(pick(r, ["개인정보여부", "개인정보", "민감정보여부", "민감", "sensitive", "pii"])),
      encType: pick(r, ["암호화유형", "개인정보유형", "enc_type", "enctype"]),
      rule: pick(r, ["마스킹규칙", "마스킹", "rule", "mask_rule"]),
      about: pick(r, ["설명", "정의", "description", "comment"]),
    });
  }
  return { columns, skipped };
}

/**
 * @param {string} text
 * @returns {{ word: string, abbr: string }[]}
 */
export function readWords(text) {
  return registryRows(text).map((r) => ({ word: pick(r, ["표준단어", "단어", "표준단어명", "word"]), abbr: pick(r, ["영문약어", "약어", "영문명", "abbr", "abbreviation"]).toUpperCase() })).filter((w) => w.word && w.abbr);
}

/**
 * @param {StandardColumn[]} columns
 * @param {{ word: string, abbr: string }[]} [words]
 */
export function metaIndex(columns, words = []) {
  const byPhysical = new Map(), byLogical = new Map();
  for (const c of columns) {
    if (!byPhysical.has(keyOfName(c.physical))) byPhysical.set(keyOfName(c.physical), c);
    if (c.logical && !byLogical.has(normalName(c.logical))) byLogical.set(normalName(c.logical), c);
  }
  const sorted = [...words].sort((a, b) => b.word.length - a.word.length);
  return {
    columns, words: sorted, size: columns.length,
    /** The standard column a physical name is, or null. */
    physical: (name) => byPhysical.get(keyOfName(name)) || null,
    /** The standard column a logical name is, or null. */
    logical: (name) => byLogical.get(normalName(name)) || null,
    /** The sensitive standard columns as entries of a sensitive file, by physical and by logical name. */
    sensitiveEntries: () => columns.filter((c) => c.sensitive).flatMap((c) => [c.physical, c.logical].filter(Boolean).map((column) => ({ server: "", catalog: "", schema: "", table: "", column, encType: c.encType, rule: c.rule, from: "meta" }))),
  };
}
