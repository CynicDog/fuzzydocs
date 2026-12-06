---
title: Headcount by organisation tree
path: 08 People/SQL/Headcount by organisation tree.sql
render: sql
dialect: tsql
statement: select
author: Orlaith Breen, HR Analyst
date: 2026-01-09
audience: Gráinne Hollis, Chief People Officer
---
-- =====================================================================================================================
-- Headcount by the organisation tree, rolled up through parents, at 31 December 2025
--
-- Purpose   The organisation chart in numbers: for every unit in hr.ORG_UNIT, the people in the unit itself and the
--           people in the unit and everything below it, with FTE and the Dublin, Cork and Rotterdam split. The
--           functional totals in the Workforce report are the rolled-up figures of the units directly under the CEO's
--           office; this query is how they tie to the tree, and it shows where the tree itself is broken.
-- Author    Orlaith Breen, HR Analyst, for Gráinne Hollis, Chief People Officer
-- Date      2026-01-09
-- Server    KMHR01 (SQL Server), database KMHR, schema hr
-- Reads     hr.ORG_UNIT (the tree, through PARENT_CD), hr.EMPLOYEE (who is in each unit), hr.POSITION (FTE)
-- Writes    Nothing
--
-- Question  How many people does each unit hold, on its own and with everything that reports up into it, and does
--           every employee sit in a unit that the tree reaches from the top?
--
-- Rules     - In headcount at @as_at: HIRE_DATE on or before it and LEAVE_DATE null or after it (LEAVE_DATE is the
--             last day employed).
--           - FTE: the hr.POSITION row with the latest VALID_FROM on or before @as_at.
--           - The tree starts at the unit with no parent (EXEC01, the CEO's office). A unit whose PARENT_CD points
--             at a unit that does not exist, or a loop, is not reached; statement 2 lists the people stranded there.
--           - Head of unit: HEAD_EMP_NO. Shown only as vacant or filled: a head who has left is "vacant (left)".
--
-- Change log
--   2025-04-02  OB  First version: one level only (units under each function), no rollup.
--   2025-09-29  OB  Recursive tree; the Cork claims teams of the restructuring (FST, COR, CLL, LIT) added under
--                   Claims Operations before go-live, so they show with no one in them until 3 November.
--   2026-01-09  OB  Year-end run; stranded-employee check (statement 2); head of unit shown vacant or filled.
--
-- Caveats   EMPLOYEE holds the current unit only, so the tree is today's tree with year-end membership: a mover
--           counts where they are now. Units are not dated in KMHR01: a unit closed in the year still shows, with
--           nobody in it.
--           Data protection: reads EMP_NO as a join key and the employment dates, location, unit and FTE needed to
--           count; no names or other personal columns. Outputs are counts (GDPR Article 5(1)(c), Article 6(1)(b)
--           and (f) for workforce planning). A unit with fewer than five people must not be shown outside HR with
--           its location split.
-- =====================================================================================================================

DECLARE @as_at DATE = '2025-12-31';

-- 1. The tree with direct and rolled-up headcount
WITH current_position AS (
    SELECT p.EMP_NO, p.FTE,
           ROW_NUMBER() OVER (PARTITION BY p.EMP_NO ORDER BY p.VALID_FROM DESC) AS rn
    FROM hr.POSITION AS p
    WHERE p.VALID_FROM <= @as_at
),
in_post AS (
    SELECT e.EMP_NO, e.ORG_UNIT_CD, e.LOCATION_CD
    FROM hr.EMPLOYEE AS e
    WHERE e.HIRE_DATE <= @as_at
      AND (e.LEAVE_DATE IS NULL OR e.LEAVE_DATE > @as_at)
),
unit_direct AS (
    -- the unit's own people, not its children's
    SELECT ou.ORG_UNIT_CD,
           COUNT(e.EMP_NO)                                             AS headcount,
           SUM(ISNULL(cp.FTE, 0))                                      AS fte,
           SUM(CASE WHEN e.LOCATION_CD = 'DUB' THEN 1 ELSE 0 END)      AS dublin,
           SUM(CASE WHEN e.LOCATION_CD = 'ORK' THEN 1 ELSE 0 END)      AS cork,
           SUM(CASE WHEN e.LOCATION_CD = 'RTM' THEN 1 ELSE 0 END)      AS rotterdam,
           SUM(CASE WHEN cp.EMP_NO IS NULL AND e.EMP_NO IS NOT NULL THEN 1 ELSE 0 END) AS no_position
    FROM hr.ORG_UNIT AS ou
    LEFT JOIN in_post AS e ON e.ORG_UNIT_CD = ou.ORG_UNIT_CD
    LEFT JOIN current_position AS cp ON cp.EMP_NO = e.EMP_NO AND cp.rn = 1
    GROUP BY ou.ORG_UNIT_CD
),
tree AS (
    SELECT ou.ORG_UNIT_CD, ou.ORG_UNIT_NAME, ou.FUNCTION_NAME, ou.HEAD_EMP_NO, 0 AS depth,
           CAST(ou.ORG_UNIT_CD AS NVARCHAR(400)) AS tree_path
    FROM hr.ORG_UNIT AS ou
    WHERE ou.PARENT_CD IS NULL
    UNION ALL
    SELECT ch.ORG_UNIT_CD, ch.ORG_UNIT_NAME, ch.FUNCTION_NAME, ch.HEAD_EMP_NO, t.depth + 1,
           CAST(t.tree_path + N' > ' + ch.ORG_UNIT_CD AS NVARCHAR(400))
    FROM hr.ORG_UNIT AS ch
    INNER JOIN tree AS t ON ch.PARENT_CD = t.ORG_UNIT_CD
    WHERE t.depth < 12
),
ancestry AS (
    -- every unit paired with itself and with each unit below it
    SELECT t.ORG_UNIT_CD AS ancestor_cd, t.ORG_UNIT_CD AS descendant_cd, 0 AS levels_down
    FROM tree AS t
    UNION ALL
    SELECT a.ancestor_cd, ch.ORG_UNIT_CD, a.levels_down + 1
    FROM ancestry AS a
    INNER JOIN hr.ORG_UNIT AS ch ON ch.PARENT_CD = a.descendant_cd
    WHERE a.levels_down < 12
)
SELECT REPLICATE(N'    ', t.depth) + t.ORG_UNIT_NAME                         AS org_unit,
       t.ORG_UNIT_CD,
       t.FUNCTION_NAME,
       t.depth,
       CASE WHEN t.HEAD_EMP_NO IS NULL THEN 'vacant'
            WHEN h.LEAVE_DATE IS NOT NULL AND h.LEAVE_DATE <= @as_at THEN 'vacant (left)'
            ELSE 'filled' END                                                 AS head_of_unit,
       SUM(CASE WHEN a.levels_down = 0 THEN d.headcount ELSE 0 END)          AS direct_headcount,
       SUM(d.headcount)                                                      AS rolled_up_headcount,
       CAST(SUM(d.fte) AS DECIMAL(9, 2))                                     AS rolled_up_fte,
       SUM(d.dublin)                                                         AS dublin,
       SUM(d.cork)                                                           AS cork,
       SUM(d.rotterdam)                                                      AS rotterdam,
       COUNT(*) - 1                                                          AS units_below,
       SUM(d.no_position)                                                    AS without_position_row
FROM tree AS t
INNER JOIN ancestry AS a ON a.ancestor_cd = t.ORG_UNIT_CD
INNER JOIN unit_direct AS d ON d.ORG_UNIT_CD = a.descendant_cd
LEFT JOIN hr.EMPLOYEE AS h ON h.EMP_NO = t.HEAD_EMP_NO
GROUP BY t.tree_path, t.ORG_UNIT_NAME, t.ORG_UNIT_CD, t.FUNCTION_NAME, t.depth, t.HEAD_EMP_NO, h.LEAVE_DATE
ORDER BY t.tree_path
OPTION (MAXRECURSION 50);

-- 2. People in units the tree does not reach (a missing parent or a loop): they are in no functional total
WITH tree AS (
    SELECT ou.ORG_UNIT_CD, 0 AS depth
    FROM hr.ORG_UNIT AS ou
    WHERE ou.PARENT_CD IS NULL
    UNION ALL
    SELECT ch.ORG_UNIT_CD, t.depth + 1
    FROM hr.ORG_UNIT AS ch
    INNER JOIN tree AS t ON ch.PARENT_CD = t.ORG_UNIT_CD
    WHERE t.depth < 12
)
SELECT e.ORG_UNIT_CD,
       ou.PARENT_CD,
       CASE WHEN ou.ORG_UNIT_CD IS NULL THEN 'unit not in ORG_UNIT'
            WHEN pa.ORG_UNIT_CD IS NULL THEN 'parent not in ORG_UNIT'
            ELSE 'not reached from the top (loop)' END                       AS problem,
       COUNT(*)                                                              AS employees
FROM hr.EMPLOYEE AS e
LEFT JOIN hr.ORG_UNIT AS ou ON ou.ORG_UNIT_CD = e.ORG_UNIT_CD
LEFT JOIN hr.ORG_UNIT AS pa ON pa.ORG_UNIT_CD = ou.PARENT_CD
LEFT JOIN tree AS t ON t.ORG_UNIT_CD = e.ORG_UNIT_CD
WHERE t.ORG_UNIT_CD IS NULL
  AND e.HIRE_DATE <= @as_at
  AND (e.LEAVE_DATE IS NULL OR e.LEAVE_DATE > @as_at)
GROUP BY e.ORG_UNIT_CD, ou.PARENT_CD, ou.ORG_UNIT_CD, pa.ORG_UNIT_CD
ORDER BY employees DESC
OPTION (MAXRECURSION 50);
