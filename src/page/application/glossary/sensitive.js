// SPDX-License-Identifier: Apache-2.0
// What the dictionary marks sensitive, in the folder: the columns whose header names a sensitive term (by its name or
// a synonym), and every value in them. The values are masked wherever they are shown or exported (domain/privacy).

import { normalName, termNames } from "../../domain/glossary/index.js";

/**
 * @param {{ tables?: { columns: { name: string }[], rows: any[][] }[] }[]} docs
 * @param {{ sensitive?: boolean }[]} terms
 * @returns {{ names: Set<string>, values: Set<string>, columns: number }} `names` the headers that are sensitive, as
 *   normalName gives them
 */
export function sensitiveOf(docs, terms) {
  const names = new Set();
  for (const t of terms || []) if (t.sensitive) for (const n of termNames(t)) names.add(normalName(n));
  const values = new Set();
  let columns = 0;
  if (!names.size) return { names, values, columns };
  for (const d of docs) {
    for (const t of d.tables || []) {
      t.columns.forEach((c, j) => {
        if (!names.has(normalName(c.name))) return;
        columns++;
        for (const r of t.rows || []) { const v = String(r[j] ?? "").trim(); if (v) values.add(v); }
      });
    }
  }
  return { names, values, columns };
}
