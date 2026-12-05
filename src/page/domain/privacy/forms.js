// SPDX-License-Identifier: Apache-2.0
// Sensitive values known by their form, wherever they are written: a 주민번호 in a Word paragraph is as sensitive as
// one in the column a sensitive file names.
// - `FORMS`: each kind's pattern, and the enc_type names that mean it (as companies write them: 주민번호, 주민등록번호,
//   RRN; 이메일, EMAIL; …). Account numbers have no form of their own and are known by their columns only.
// - `formMasker(encTypes)`: the kinds the sensitive file lists are found in running text and masked by their type.
// - `formOf(values)`: the kind most of a column's values have, for columns that look sensitive but no entry names.

import { maskByRule } from "./rules.js";

export const FORMS = [
  { kind: "주민번호", names: ["주민번호", "주민등록번호", "RRN", "RRNO", "JUMIN"], re: /(?<![\d-])\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])-?[1-4]\d{6}(?![\d-])/g },
  { kind: "외국인번호", names: ["외국인번호", "외국인등록번호", "FRN"], re: /(?<![\d-])\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])-?[5-8]\d{6}(?![\d-])/g },
  { kind: "이메일", names: ["이메일", "메일", "EMAIL", "E-MAIL", "MAIL"], re: /(?<![\w.+-])[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g },
  { kind: "전화번호", names: ["전화번호", "휴대폰번호", "휴대전화", "연락처", "PHONE", "MOBILE", "TEL"], re: /(?<![\d-])(?:01[016789]-?\d{3,4}-?\d{4}|0(?:2|[3-6][1-5])-\d{3,4}-\d{4})(?![\d-])/g },
  { kind: "여권번호", names: ["여권번호", "PASSPORT"], re: /(?<![A-Z\d])[MSRODG]\d{8}(?![A-Z\d])|(?<![A-Z\d])[MSRODG]\d{3}[A-Z]\d{4}(?![A-Z\d])/g },
  { kind: "운전자번호", names: ["운전자번호", "운전면허번호", "면허번호", "DRIVER", "LICENSE"], re: /(?<![\d-])\d{2}-\d{2}-\d{6}-\d{2}(?![\d-])/g },
  { kind: "SSN", names: ["SSN"], re: /(?<![\d-])\d{3}-\d{2}-\d{4}(?![\d-])/g },
];
const KIND_OF = new Map(FORMS.flatMap((f) => f.names.map((n) => [n.toUpperCase(), f])));

/** The form an enc_type names, or null when it has none (an account number, a name). */
export const formFor = (encType) => KIND_OF.get(String(encType || "").trim().toUpperCase()) || null;

/**
 * The values of the kinds the given enc_types name, found in running text and masked by their type.
 * @param {Iterable<string>} encTypes
 * @returns {{ kinds: string[], text: (s: string) => string }}
 */
export function formMasker(encTypes) {
  const forms = [...new Set([...encTypes].map(formFor).filter(Boolean))];
  return {
    kinds: forms.map((f) => f.kind),
    text: (s) => {
      let out = String(s ?? "");
      for (const f of forms) out = out.replace(f.re, (m) => maskByRule(m, f.kind, ""));
      return out;
    },
  };
}

/**
 * The kind most of a column's values have: at least three values, and four in five of them; null when none.
 * @param {string[]} values
 * @returns {{ kind: string, share: number, sample: string } | null}
 */
export function formOf(values) {
  const vs = values.map((v) => String(v ?? "").trim()).filter(Boolean);
  if (vs.length < 3) return null;
  let best = null;
  for (const f of FORMS) {
    const whole = new RegExp("^(?:" + f.re.source + ")$");
    const hits = vs.filter((v) => whole.test(v));
    const share = hits.length / vs.length;
    if (share >= 0.8 && (!best || share > best.share)) best = { kind: f.kind, share, sample: hits[0] };
  }
  return best;
}
