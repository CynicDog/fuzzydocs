// SPDX-License-Identifier: Apache-2.0
// A sensitive value masked as its type and rule say, as metchurial's UDF is told to (`udf(col, enc_type, rule)`).
// Here the page masks it itself, each masked letter or digit a dot, the value's length and separators kept:
// - a rule: `BACK<n>` the last n letters and digits, `FRONT<n>` the first n, `ALL` every one;
// - else by its type: 주민번호 and 외국인번호 the last 7 (900101-1••••••), 계좌번호 the last 6, 여권번호 and 전화번호 the
//   last 4, 운전자번호 the last 6, 이메일 its local part but the first letter (k••@corp.com), 이름 all but the first
//   letter, 주소 all after its first two words;
// - a type the page does not know: all but the first letter.

import { maskValue } from "./mask.js";

const MASK = "•";
const isUnit = (ch) => /[\p{L}\p{N}]/u.test(ch);

/* masks the letters and digits at the positions `pick` chooses, counted among letters and digits only */
const maskUnits = (s, pick) => {
  const chars = [...s], n = chars.filter(isUnit).length;
  let k = 0;
  return chars.map((ch) => (isUnit(ch) ? (pick(k++, n) ? MASK : ch) : ch)).join("");
};

const BY_TYPE = {
  주민번호: "BACK7", 외국인번호: "BACK7", 주민등록번호: "BACK7", 계좌번호: "BACK6", 여권번호: "BACK4", 운전자번호: "BACK6", 운전면허번호: "BACK6", 전화번호: "BACK4", 휴대폰번호: "BACK4",
  SSN: "BACK4", RRN: "BACK7", ACCOUNT: "BACK6", PHONE: "BACK4", PASSPORT: "BACK4", TAX: "BACK4",
};

/**
 * @param {string} value
 * @param {string} [encType]
 * @param {string} [rule]
 */
export function maskByRule(value, encType = "", rule = "") {
  const s = String(value ?? "");
  const r = String(rule || BY_TYPE[encType] || BY_TYPE[String(encType).toUpperCase()] || "").toUpperCase();
  let m = /^BACK(\d+)$/.exec(r);
  if (m) { const k = Number(m[1]); return maskUnits(s, (i, n) => i >= n - k); }
  m = /^FRONT(\d+)$/.exec(r);
  if (m) { const k = Number(m[1]); return maskUnits(s, (i) => i < k); }
  if (r === "ALL") return maskUnits(s, () => true);
  if (/^(이메일|EMAIL|E-MAIL)$/i.test(encType) && s.includes("@")) { const at = s.indexOf("@"); return maskValue(s.slice(0, at)) + s.slice(at); }
  if (/^(주소|ADDRESS|ADDR)$/i.test(encType)) {
    const words = s.split(/(\s+)/);
    let seen = 0;
    return words.map((w) => (/\s/.test(w) || !w ? w : seen++ < 2 ? w : maskUnits(w, () => true))).join("");
  }
  return maskValue(s);
}
