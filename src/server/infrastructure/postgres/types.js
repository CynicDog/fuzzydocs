// SPDX-License-Identifier: Apache-2.0
// Values between JavaScript and PostgreSQL's text format:
// - a result's text read by its column's type (its OID): integers as numbers (an int8 past 2^53 as text), numeric as
//   text (exact), booleans, dates as YYYY-MM-DD, timestamps as Date, the rest (text, uuid, …) as they are;
// - a parameter written as text: null as SQL NULL, booleans as t and f, Dates in ISO, arrays as array literals (so a
//   whole column of values goes in as one parameter, `unnest($1::text[])`).

const INT = new Set([20, 21, 23, 26]), BOOL = 16, NUMERIC = 1700, DATE = 1082, TIMESTAMPTZ = 1184, TIMESTAMP = 1114;

/** A result's value, as its type reads. */
export function parseValue(text, oid) {
  if (text === null) return null;
  if (INT.has(oid)) { const n = Number(text); return Number.isSafeInteger(n) ? n : text; }
  if (oid === BOOL) return text === "t";
  if (oid === NUMERIC || oid === DATE) return text;
  if (oid === TIMESTAMPTZ || oid === TIMESTAMP) return new Date(text.replace(" ", "T").replace(/([+-]\d\d)$/, "$1:00"));
  return text;
}

/* an element of an array literal: quoted, its backslashes and quotes escaped; NULL bare */
const element = (v) => (v === null || v === undefined ? "NULL" : `"${scalar(v).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`);
const scalar = (v) => (typeof v === "boolean" ? (v ? "t" : "f") : v instanceof Date ? v.toISOString() : String(v));

/** A parameter's text: null stays null; an array is an array literal. */
export function paramText(v) {
  if (v === null || v === undefined) return null;
  if (Array.isArray(v)) return "{" + v.map(element).join(",") + "}";
  return scalar(v);
}
