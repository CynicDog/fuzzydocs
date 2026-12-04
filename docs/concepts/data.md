# Data: columns added to a table

The Data grid is one SQL statement (`src/page/application/tables/query.js`), shown under its bar and opened in SQL with
"Open in SQL". A column added to it is SQL too.

**From another table.** For each row's key, the other table's values for that key, all of them joined by ", ", matched
exactly or ignoring case and spaces:

```sql
WITH a1 AS (
  SELECT lower(trim("부서"::text)) AS k, string_agg(DISTINCT "합계"::text, ', ') AS c1
  FROM t_13
  GROUP BY 1
)
SELECT b.*, a1.c1 AS "합계 (t_13)"
FROM t_7 b
LEFT JOIN a1 ON a1.k = lower(trim(b."부서"::text))
```

The other table is grouped by its key first, so a key found there twice does not repeat the row.

**Mentioned in documents.** For each value, every line of the documents in scope that contains it, as `name:line`:

```sql
WITH a1 AS (
  SELECT v.k, string_agg(d.name || ':' || l.line_no, ', ' ORDER BY d.name, l.line_no) AS mentioned
  FROM (SELECT DISTINCT "부서"::text AS k FROM t_13 WHERE "부서" IS NOT NULL AND length(trim("부서"::text)) > 1) v
  JOIN lines l ON strpos(lower(l.text), lower(v.k)) > 0
  JOIN documents d ON d.doc_id = l.doc_id
  GROUP BY v.k
)
SELECT b.*, a1.mentioned AS "mentioned_at"
FROM t_13 b
LEFT JOIN a1 ON a1.k = b."부서"::text
```

`lines` holds every line of every document in reading order: a heading, a paragraph's lines, a list item, a table row
as `a | b | c`, a slide's or sheet's title and notes. A value of one character is not looked for. The engine refuses a
correlated subquery whose condition is not an equality, which is why the values are joined to the lines in a CTE.

Filters and the order wrap the statement, so they apply to added columns as well.
