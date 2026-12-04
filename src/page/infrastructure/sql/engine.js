// SPDX-License-Identifier: Apache-2.0
// SQL over the page's own tables, run by paris-parquet's engine (vendor/paris-parquet, Apache-2.0): PostgreSQL 18's
// SQL, joins, CTEs, window functions and temporary tables included, in the page, from file://. A statement the engine
// cannot answer as PostgreSQL would is refused by name, with where it is, before any row is read.
//
// The engine reads statements with metchurial-js's PostgreSQL front-end, which the page carries as inert text and
// evaluates the first time SQL runs (a pause of a moment, said once). A session holds the tables given it and the
// temporary tables a script makes, from one run to the next.

import { newCol, relationOf, T_BOOL, T_DATE, T_DOUBLE, T_INT, T_STRING, T_TIMESTAMP } from "../../../../vendor/paris-parquet/src/application/engine/expressions/core.js";
import { newSession, runScript, scAdoptTemp } from "../../../../vendor/paris-parquet/src/application/engine/scripts/script.js";
import { columnsOut } from "../../../../vendor/paris-parquet/src/client/values.js";

/** The column types a table of the page may have, and the engine's type for each. */
const SQL_TYPES = { int: T_INT, double: T_DOUBLE, text: T_STRING, bool: T_BOOL, date: T_DATE, timestamp: T_TIMESTAMP };

/**
 * A table as the engine holds it, from its columns and its rows (each row an array, in the columns' order). A date is
 * given as milliseconds since 1970 or as "YYYY-MM-DD"; a missing value as null or undefined.
 * @param {{ name: string, type: "int" | "double" | "text" | "bool" | "date" | "timestamp" }[]} columns
 * @param {unknown[][]} rows
 */
export function sqlRelation(columns, rows) {
  const n = rows.length;
  const cols = columns.map((c, j) => {
    const ty = SQL_TYPES[c.type] || T_STRING;
    const values = new Array(n);
    for (let i = 0; i < n; i++) {
      let v = rows[i][j];
      if (v === undefined || v === "") v = c.type === "text" && v === "" ? "" : null;
      else if (v !== null && (c.type === "date" || c.type === "timestamp") && typeof v === "string") {
        const ms = Date.parse(c.type === "date" ? v.slice(0, 10) + "T00:00:00Z" : v.includes("T") || v.endsWith("Z") ? v : v.replace(" ", "T") + "Z");
        v = Number.isFinite(ms) ? ms : null;
      } else if (v !== null && (c.type === "int" || c.type === "double") && typeof v !== "number") {
        const x = Number(String(v).replace(/,/g, ""));
        v = Number.isFinite(x) ? (c.type === "int" ? Math.trunc(x) : x) : null;
      } else if (v !== null && c.type === "bool" && typeof v !== "boolean") v = /^(true|1|yes)$/i.test(String(v));
      else if (v !== null && c.type === "text" && typeof v !== "string") v = String(v);
      values[i] = v;
    }
    return newCol(c.name, ty, values);
  });
  return relationOf(cols, n);
}

/**
 * An SQL session over tables.
 * @param {() => unknown} lib the front-end (`globalThis.Metchurial` once evaluated); called when SQL first runs
 * @param {Record<string, ReturnType<typeof sqlRelation>>} tables by name
 */
export function sqlSession(lib, tables) {
  const session = newSession({ sources: Object.entries(tables).map(([name, relation]) => ({ name, relation })) });
  return {
    /**
     * Adds a table after the session began (one made only when a statement first names it), as a temporary table, so
     * it sits beside those a script makes.
     */
    add(name, relation) {
      scAdoptTemp(session, String(name).toLowerCase(), name, relation, null);
    },
    /**
     * Runs a script of one or more statements. Each statement's outcome, the last query's rows (at most `limit`).
     * @param {string} text
     * @param {{ limit?: number, signal?: AbortSignal }} [o]
     */
    async run(text, o = {}) {
      const t0 = performance.now();
      const run = await runScript(text, { lib: lib(), session, signal: o.signal });
      const statements = run.statements.filter((st) => st.kind !== "empty").map((st) => ({
        index: st.index,
        status: st.status,
        head: st.head || st.kind,
        range: st.range || null,
        note: st.note || "",
        error: st.error ? { message: st.error.message, code: st.error.code || "", range: st.error.range || null } : null,
        refused: (st.unsupported || []).map((u) => ({ construct: u.construct || u.message || String(u), why: u.why || u.reason || "", range: u.range || null })),
        result: st.result && st.result.cols ? columnsOut(st.result, o.limit ?? 1000) : null,
        rows: st.result && st.result.cols ? st.result.n : null,
      }));
      return { statements, ms: Math.round(performance.now() - t0) };
    },
  };
}
