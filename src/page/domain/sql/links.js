// SPDX-License-Identifier: Apache-2.0
// Queries joined to what they use. A SQL file (read by metchurial-js, its summary in `doc.sql`) is joined:
// - to a document holding a table it reads or writes: a sheet, CSV or table whose name, title or file name is the
//   table's name (orders, sales.orders, orders.csv), or whose columns share at least two of the columns the query
//   names in that table;
// - to another SQL file that reads or writes a table it does.
// Each link says which tables it is by, so the graph and the reader can say "reads orders". Its direction, `from`, is
// the way the data goes, which the graph draws as an arrow: from a sheet to the query that reads it; from a query to a
// sheet of a table it writes; from a query that writes a table to one that reads it. Two queries that only read the
// same table share it, and have no direction (`from` −1).

const SQL_MIN_SHARED = 2;
const bare = (s) => String(s || "").toLowerCase().replace(/\.[a-z0-9]+$/, "").replace(/[\s_\-"`[\]]/g, "");

/**
 * @param {{ name: string, family: string, tables?: { title?: string, sheet?: string, columns: { name: string }[], sql?: boolean }[], sql?: any }[]} docs
 * @returns {{ a: number, b: number, weight: number, kind: "link", why: string[], from: number }[]}
 */
export function sqlEdges(docs) {
  const out = new Map();
  /* `from` the document the data comes from, or −1; a pair joined both ways, or once each way, has no direction */
  const add = (i, j, table, from) => {
    if (i === j) return;
    const a = Math.min(i, j), b = Math.max(i, j), key = a + "-" + b;
    const e = out.get(key) || { a, b, weight: 0.9, kind: "link", why: [], from };
    if (e.from !== from) e.from = -1;
    const t = table.split(".").pop();
    if (!e.why.includes(t)) e.why.push(t);
    out.set(key, e);
  };
  /* every table a document holds, by its names, with its columns */
  const held = docs.map((d) => (d.family === "sql" ? [] : (d.tables || []).filter((t) => !t.sql).map((t) => ({ names: new Set([bare(t.title), bare(t.sheet), bare(d.name)].filter(Boolean)), cols: new Set(t.columns.map((c) => bare(c.name))) }))));
  const usedBy = new Map();
  docs.forEach((d, i) => {
    if (!d.sql) return;
    const writes = new Set(d.sql.writes);
    const tables = [...new Set([...d.sql.reads.map((r) => r.full), ...d.sql.writes])];
    for (const full of tables) {
      const last = bare(full.split(".").pop()), whole = bare(full);
      const cols = new Set(d.sql.columns.filter((c) => c.table === full).map((c) => bare(c.column)));
      held.forEach((list, j) => {
        for (const t of list) {
          const named = t.names.has(last) || t.names.has(whole);
          let shared = 0;
          for (const c of cols) if (t.cols.has(c)) shared++;
          if (named || shared >= SQL_MIN_SHARED) { add(i, j, full, writes.has(full) ? i : j); break; }
        }
      });
      if (!usedBy.has(whole)) usedBy.set(whole, []);
      usedBy.get(whole).push({ i, writes: writes.has(full) });
    }
  });
  for (const [whole, users] of usedBy) {
    for (const x of users) for (const y of users) {
      if (x.i >= y.i) continue;
      /* the writer to the reader; two writers, or two readers, no direction */
      add(x.i, y.i, whole, x.writes === y.writes ? -1 : x.writes ? x.i : y.i);
    }
  }
  return [...out.values()];
}
