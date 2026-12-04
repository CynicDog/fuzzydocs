// SPDX-License-Identifier: Apache-2.0
// The Data grid's state as one SQL statement: a table, the columns added to it, its filters and its order. Every
// column added is SQL the person can read and change in the SQL view:
// - a column joined from another table: for each key, that table's values (all of them, joined by ", ", when the key
//   is there more than once), matched exactly or without regard to case and spaces; the table's rows are never
//   multiplied;
// - a `mentioned_at` column: for each value of a column, each line of the documents in scope that contains it, as
//   "name:line", joined by ", ". The engine runs no correlated subquery whose condition is not an equality, so this is
//   a CTE over the column's distinct values, joined to `lines` by `strpos`, then joined back on the value.

/** An identifier quoted as PostgreSQL quotes one. */
export const ident = (name) => '"' + String(name).replace(/"/g, '""') + '"';
/** Text as a string literal. */
export const literal = (v) => "'" + String(v).replace(/'/g, "''") + "'";

/**
 * @typedef {{ kind: "table", key: string, table: string, tableKey: string, bring: string[], loose: boolean }} JoinAdd
 * @typedef {{ kind: "mentions", key: string, scope: { kind: "all" } | { kind: "folder", path: string } | { kind: "doc", id: number }, as?: string }} MentionAdd
 * @typedef {{ col: string, op: "=" | "null" | "range", value?: unknown, lo?: number, hi?: number }} Filter
 * @typedef {{ base: string, adds: (JoinAdd | MentionAdd)[], filters: Filter[], order: { col: string, dir: "asc" | "desc" } | null }} GridState
 */

/** The name an added column shows under: a joined column with its table, a mentions column as asked. */
export function addedNames(add) {
  if (add.kind === "mentions") return [add.as || "mentioned_at"];
  return add.bring.map((c) => c + " (" + add.table + ")");
}

/** A filter as a condition on the grid's statement. */
function condition(f) {
  const c = ident(f.col);
  if (f.op === "null") return `${c} IS NULL`;
  if (f.op === "range") return `${c} >= ${Number(f.lo)} AND ${c} ${f.last ? "<=" : "<"} ${Number(f.hi)}`;
  return typeof f.value === "number" ? `${c} = ${f.value}` : typeof f.value === "boolean" ? `${c} = ${f.value}` : `${c}::text = ${literal(f.value)}`;
}

/**
 * The statement of a grid's state.
 * @param {GridState} s
 */
export function gridSql(s) {
  const ctes = [], joins = [], cols = ["b.*"];
  s.adds.forEach((a, n) => {
    const name = "a" + (n + 1);
    if (a.kind === "table") {
      const k = (x) => (a.loose ? `lower(trim(${x}::text))` : `${x}::text`);
      const brought = a.bring.map((c, i) => `string_agg(DISTINCT ${ident(c)}::text, ', ') AS c${i + 1}`).join(", ");
      ctes.push(`${name} AS (\n  SELECT ${k(ident(a.tableKey))} AS k, ${brought}\n  FROM ${a.table}\n  GROUP BY 1\n)`);
      joins.push(`LEFT JOIN ${name} ON ${name}.k = ${k("b." + ident(a.key))}`);
      addedNames(a).forEach((shown, i) => { cols.push(`${name}.c${i + 1} AS ${ident(shown)}`); });
    } else {
      const where = a.scope.kind === "doc" ? `\n  WHERE d.doc_id = ${Number(a.scope.id)}` : a.scope.kind === "folder" ? `\n  WHERE d.path LIKE ${literal(a.scope.path.replace(/[%_\\]/g, "\\$&") + "/%")}` : "";
      ctes.push(`${name} AS (\n  SELECT v.k, string_agg(d.name || ':' || l.line_no, ', ' ORDER BY d.name, l.line_no) AS mentioned\n` +
        `  FROM (SELECT DISTINCT ${ident(a.key)}::text AS k FROM ${s.base} WHERE ${ident(a.key)} IS NOT NULL AND length(trim(${ident(a.key)}::text)) > 1) v\n` +
        `  JOIN lines l ON strpos(lower(l.text), lower(v.k)) > 0\n  JOIN documents d ON d.doc_id = l.doc_id${where}\n  GROUP BY v.k\n)`);
      joins.push(`LEFT JOIN ${name} ON ${name}.k = b.${ident(a.key)}::text`);
      cols.push(`${name}.mentioned AS ${ident(addedNames(a)[0])}`);
    }
  });
  let sql = (ctes.length ? "WITH " + ctes.join(",\n") + "\n" : "") + `SELECT ${cols.join(", ")}\nFROM ${s.base} b` + (joins.length ? "\n" + joins.join("\n") : "");
  if (s.filters.length || s.order) {
    /* the filters and the order apply to the grid's own columns, added ones too: they wrap the statement */
    sql = `SELECT *\nFROM (\n${sql}\n) g` + (s.filters.length ? "\nWHERE " + s.filters.map(condition).join("\n  AND ") : "") + (s.order ? `\nORDER BY ${ident(s.order.col)} ${s.order.dir === "desc" ? "DESC" : "ASC"} NULLS LAST` : "");
  }
  return sql;
}

/**
 * A "name:line, name:line" value read back into its mentions.
 * @param {string} v
 * @returns {{ name: string, line: number }[]}
 */
export function mentionsOf(v) {
  return String(v ?? "").split(/,\s+/).map((m) => {
    const at = m.lastIndexOf(":");
    return at > 0 ? { name: m.slice(0, at), line: Number(m.slice(at + 1)) } : null;
  }).filter((m) => m && Number.isInteger(m.line));
}
