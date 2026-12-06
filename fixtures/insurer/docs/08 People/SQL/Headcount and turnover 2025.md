---
title: Headcount and turnover 2025
path: 08 People/SQL/Headcount and turnover 2025.sql
render: sql
dialect: tsql
author: Rachel Dempsey, HR Analyst
date: 2026-01-15
audience: Gráinne Hollis, Chief People Officer
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: headcount and turnover 2025, by function and location
--
-- Purpose   The figures behind the Workforce report 2025: headcount and FTE at 31 December 2025 by function and
--           location (Dublin, Cork, Rotterdam), hires and leavers in 2025, and turnover on two bases: leavers over
--           the year-end headcount, and leavers over the average headcount of the twelve month ends.
-- Author    Rachel Dempsey, HR Analyst, for Gráinne Hollis, Chief People Officer
-- Date      2026-01-15
-- Server    KMHR01 (SQL Server), database KMHR, schema hr
-- Sources   hr.EMPLOYEE, hr.POSITION (the row effective at each date), hr.ORG_UNIT
-- Writes    Nothing; aggregates only
--
-- Personal data
--   This report needs to know, of each employee, only when they joined and left, where they work, their unit and
--   their FTE. It reads those columns and the employee number as a join key, and nothing else: no names, no PPS
--   numbers, no dates of birth, gender, home address, personal email, bank account or salary, and no absence
--   data. No row about one person leaves the query; every output is a count. That is data minimisation under GDPR
--   Article 5(1)(c), and it is why this script runs under the HR_REPORTING role, which cannot read those columns.
--   Cells are not suppressed: the output goes to the CPO only. A cell under five (People leavers, for example)
--   must not be quoted outside HR at location level, where it could point to a person.
--
-- Rules     - In headcount at a date: hired on or before it, and not left (LEAVE_DATE is the last day employed,
--             so someone whose last day is 31 December is a 2025 leaver and not in the year-end headcount).
--           - Function: hr.ORG_UNIT.FUNCTION_NAME of the employee's unit. EMPLOYEE holds the current unit only,
--             so a leaver is counted in the unit they left from and a mover in the unit they are in now.
--           - FTE: the hr.POSITION row with the latest VALID_FROM on or before the date.
--           - Leavers include the nine voluntary redundancies of the Cork claims restructuring; HR holds no leaving
--             reason in KMHR01, so they are not separable here (see the consultation file).
--
-- Change log
--   2025-01-14  RD  First version for 2024: headcount only, from the payroll extract.
--   2025-07-10  RD  Moved to KMHR01 directly; FTE from POSITION; personal columns dropped from the read.
--   2026-01-15  RD  2025: average headcount over twelve month ends; turnover on both bases.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @year_start DATE = DATEFROMPARTS(2025, 1, 1);
DECLARE @year_end   DATE = DATEFROMPARTS(2025, 12, 31);

-- 1. The employee facts the report needs, and no others.
DROP TABLE IF EXISTS #emp;
SELECT e.EMP_NO, e.HIRE_DATE, e.LEAVE_DATE, e.ORG_UNIT_CD,
       CASE e.LOCATION_CD WHEN 'DUB' THEN 'Dublin' WHEN 'ORK' THEN 'Cork' WHEN 'RTM' THEN 'Rotterdam'
                          ELSE 'Other' END AS location,
       ISNULL(ou.FUNCTION_NAME, 'Unassigned') AS function_name
INTO #emp
FROM hr.EMPLOYEE AS e
LEFT JOIN hr.ORG_UNIT AS ou ON ou.ORG_UNIT_CD = e.ORG_UNIT_CD
WHERE e.HIRE_DATE <= @year_end
  AND (e.LEAVE_DATE IS NULL OR e.LEAVE_DATE >= DATEADD(DAY, -1, @year_start));

-- 2. Headcount at each month end of 2025 (for the average) and at the opening date, 31 December 2024.
DROP TABLE IF EXISTS #month_end_headcount;
SELECT me.month_end, e.function_name, e.location, COUNT(*) AS headcount
INTO #month_end_headcount
FROM (VALUES (0), (1), (2), (3), (4), (5), (6), (7), (8), (9), (10), (11), (12)) AS n (months_after)
CROSS APPLY (SELECT EOMONTH(DATEADD(MONTH, n.months_after - 1, @year_start)) AS month_end) AS me
JOIN #emp AS e ON e.HIRE_DATE <= me.month_end AND (e.LEAVE_DATE IS NULL OR e.LEAVE_DATE > me.month_end)
GROUP BY me.month_end, e.function_name, e.location;

-- 3. By function and location: year-end headcount and FTE, hires, leavers, average headcount, turnover.
WITH year_end AS (
    SELECT e.function_name, e.location, COUNT(*) AS headcount, SUM(p.FTE) AS fte
    FROM #emp AS e
    CROSS APPLY (SELECT TOP (1) pos.FTE
                 FROM hr.POSITION AS pos
                 WHERE pos.EMP_NO = e.EMP_NO AND pos.VALID_FROM <= @year_end
                 ORDER BY pos.VALID_FROM DESC) AS p
    WHERE e.LEAVE_DATE IS NULL OR e.LEAVE_DATE > @year_end
    GROUP BY e.function_name, e.location
), movements AS (
    SELECT function_name, location,
           SUM(CASE WHEN HIRE_DATE BETWEEN @year_start AND @year_end THEN 1 ELSE 0 END)  AS hires,
           SUM(CASE WHEN LEAVE_DATE BETWEEN @year_start AND @year_end THEN 1 ELSE 0 END) AS leavers
    FROM #emp
    GROUP BY function_name, location
), average AS (
    SELECT function_name, location, SUM(headcount) / 12.0 AS average_headcount
    FROM #month_end_headcount
    WHERE month_end BETWEEN @year_start AND @year_end
    GROUP BY function_name, location
), cell AS (
    SELECT COALESCE(y.function_name, m.function_name) AS function_name,
           COALESCE(y.location, m.location)           AS location,
           ISNULL(y.headcount, 0) AS headcount, ISNULL(y.fte, 0) AS fte,
           ISNULL(m.hires, 0) AS hires, ISNULL(m.leavers, 0) AS leavers,
           ISNULL(a.average_headcount, 0) AS average_headcount
    FROM year_end AS y
    FULL JOIN movements AS m ON m.function_name = y.function_name AND m.location = y.location
    LEFT JOIN average AS a
      ON a.function_name = COALESCE(y.function_name, m.function_name) AND a.location = COALESCE(y.location, m.location)
)
SELECT ISNULL(function_name, 'All functions') AS function_name,
       ISNULL(location, 'All locations')      AS location,
       SUM(headcount) AS headcount_31_dec, SUM(fte) AS fte_31_dec,
       SUM(hires) AS hires_2025, SUM(leavers) AS leavers_2025,
       CAST(SUM(average_headcount) AS DECIMAL(9, 1)) AS average_headcount,
       CAST(100.0 * SUM(leavers) / NULLIF(SUM(headcount), 0) AS DECIMAL(5, 1))         AS turnover_on_year_end_pct,
       CAST(100.0 * SUM(leavers) / NULLIF(SUM(average_headcount), 0) AS DECIMAL(5, 1)) AS turnover_on_average_pct
FROM cell
GROUP BY GROUPING SETS ((function_name, location), (function_name), ())
ORDER BY GROUPING(function_name), function_name, GROUPING(location), location;

-- 4. Opening to closing bridge for the whole company: opening headcount + hires - leavers = closing. A break
--    means a record with a hire date after its leave date, or a leaver re-hired under the same number.
SELECT o.opening, mv.hires, mv.leavers, c.closing, o.opening + mv.hires - mv.leavers - c.closing AS break_count
FROM (SELECT SUM(headcount) AS opening FROM #month_end_headcount WHERE month_end = DATEADD(DAY, -1, @year_start)) AS o
CROSS JOIN (SELECT SUM(headcount) AS closing FROM #month_end_headcount WHERE month_end = @year_end) AS c
CROSS JOIN (SELECT SUM(CASE WHEN HIRE_DATE >= @year_start THEN 1 ELSE 0 END) AS hires,
                   SUM(CASE WHEN LEAVE_DATE BETWEEN @year_start AND @year_end THEN 1 ELSE 0 END) AS leavers
            FROM #emp) AS mv;
