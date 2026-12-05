// SPDX-License-Identifier: Apache-2.0
// The schema measured against the IT meta (#135): each database column against the standard column its physical name
// is, and each standard column with where it is used across the servers.
// - standard: the name is a standard's, its type, length and scale as the standard says (a length the schema gives
//   for a type the standard gives none, such as DATE or INTEGER, is not a difference);
// - deviates: the name is a standard's, but its type, length or scale differ;
// - non-standard: no standard is named so; one spelt the same but for `_` and case (MBL_TELNO for MBL_TEL_NO), or
//   whose logical name is the column's description in the DDL (REMARKS: the Korean name of the English one, by the
//   company's convention), is given as near it.

import { keyOfName } from "../../domain/privacy/index.js";

const exactKey = (s) => String(s || "").trim().toUpperCase();

/**
 * @param {{ tables: { server: string, schema: string, table: string, columns: { name: string, type: string, length: number | null, scale: number | null }[] }[] }} schema
 * @param {{ columns: import("../../domain/meta/meta.js").StandardColumn[] }} meta
 */
export function conformance(schema, meta) {
  const exact = new Map(meta.columns.map((c) => [exactKey(c.physical), c])), loose = new Map(meta.columns.map((c) => [keyOfName(c.physical), c]));
  const byLogical = new Map(meta.columns.filter((c) => c.logical).map((c) => [keyOfName(c.logical), c]));
  const columns = [], uses = new Map();
  for (const t of schema.tables) {
    for (const c of t.columns) {
      const std = exact.get(exactKey(c.name));
      let status = "nonstandard", diffs = [], near = null;
      if (std) {
        if (std.type && c.type && std.type !== exactKey(c.type)) diffs.push({ what: "type", standard: std.type, actual: exactKey(c.type) });
        if (std.length !== null && c.length !== null && std.length !== c.length) diffs.push({ what: "length", standard: std.length, actual: c.length });
        if (std.scale !== null && c.scale !== null && std.scale !== c.scale) diffs.push({ what: "scale", standard: std.scale, actual: c.scale });
        status = diffs.length ? "deviates" : "standard";
        if (!uses.has(std.physical)) uses.set(std.physical, []);
        uses.get(std.physical).push({ server: t.server, schema: t.schema, table: t.table, status });
      } else near = loose.get(keyOfName(c.name)) || (c.remarks ? byLogical.get(keyOfName(c.remarks)) : null) || null;
      columns.push({ server: t.server, schema: t.schema, table: t.table, column: c.name, remarks: c.remarks || "", type: c.type, length: c.length, scale: c.scale, status, standard: std || null, diffs, near, nearBy: near ? (loose.get(keyOfName(c.name)) === near ? "name" : "remarks") : "" });
    }
  }
  const count = (s) => columns.filter((c) => c.status === s).length;
  return { columns, uses, standard: count("standard"), deviates: count("deviates"), nonstandard: count("nonstandard"), unused: meta.columns.filter((c) => !uses.has(c.physical)) };
}
