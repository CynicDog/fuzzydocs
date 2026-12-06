---
title: Span of control by function
path: 08 People/SQL/Span of control by function.sql
render: sql
dialect: tsql
statement: select
author: Orlaith Breen, HR Analyst
date: 2025-10-20
audience: Gráinne Hollis, Chief People Officer; Ronan Tierney, Chief Claims Officer
---
-- =====================================================================================================================
-- Span of control: direct reports per manager, by function
--
-- Purpose   For the organisation design review after the Cork claims restructuring: how many people each line
--           manager has, summarised by the manager's function (mean, median, narrowest, widest, and how many managers
--           sit outside the 4 to 10 range the design principles set), and the reporting lines that are broken.
-- Author    Orlaith Breen, HR Analyst, for Gráinne Hollis, Chief People Officer
-- Date      2025-10-20
-- Server    KMHR01 (SQL Server), database KMHR, schema hr
-- Reads     hr.POSITION (line manager through MANAGER_EMP_NO, the self-relation to hr.EMPLOYEE), hr.EMPLOYEE,
--           hr.ORG_UNIT
-- Writes    Nothing
--
-- Question  How wide are our managers' spans, function by function, and how many people report to someone who is no
--           longer here or sits in another function?
--
-- Rules     - Line manager: MANAGER_EMP_NO on the report's position row in force at @as_at (latest VALID_FROM on or
--             before it). Only reports in employment at @as_at count.
--           - A manager is anyone with at least one such report. The manager's function is the FUNCTION_NAME of the
--             manager's own unit, not the report's.
--           - Bands: 1 to 3 narrow, 4 to 10 in range, 11 and over wide (the design principles agreed at ExCo in
--             July: 4 to 10 for team leaders, wider only for fast-track processing teams).
--
-- Change log
--   2025-07-07  OB  First version for ExCo: mean span by function only.
--   2025-09-12  OB  Median and bands; manager's own grade from POSITION through the self-relation.
--   2025-10-20  OB  Statement 2: reports to leavers and cross-function lines, for the HRBPs to correct before the new
--                   Cork teams go live on 3 November.
--
-- Caveats   A vacant manager post leaves MANAGER_EMP_NO on the reports' rows pointing at the leaver until HR updates
--           them; those reports appear in statement 2, not in the spans. Contractors are not in KMHR01.
--           Data protection: aggregates by function; statement 2 shows employee numbers only (pseudonymous within
--           HR) so the HR business partners can fix the records. No names, pay or other personal columns are read.
--           Lawful basis: GDPR Article 6(1)(b) and (f), management of the employment relationship.
-- =====================================================================================================================

DECLARE @as_at DATE = '2025-10-17';

-- 1. Spans by the manager's function
WITH position_at AS (
    SELECT p.EMP_NO, p.GRADE_CD, p.FTE, p.MANAGER_EMP_NO,
           ROW_NUMBER() OVER (PARTITION BY p.EMP_NO ORDER BY p.VALID_FROM DESC) AS rn
    FROM hr.POSITION AS p
    INNER JOIN hr.EMPLOYEE AS e ON e.EMP_NO = p.EMP_NO
    WHERE p.VALID_FROM <= @as_at
      AND e.HIRE_DATE <= @as_at
      AND (e.LEAVE_DATE IS NULL OR e.LEAVE_DATE > @as_at)
),
span AS (
    SELECT m.EMP_NO                                    AS manager_emp_no,
           mou.FUNCTION_NAME                           AS manager_function,
           mp.GRADE_CD                                 AS manager_grade,
           COUNT(*)                                    AS direct_reports,
           SUM(r.FTE)                                  AS direct_fte
    FROM position_at AS r
    INNER JOIN hr.EMPLOYEE AS m ON m.EMP_NO = r.MANAGER_EMP_NO
    INNER JOIN hr.ORG_UNIT AS mou ON mou.ORG_UNIT_CD = m.ORG_UNIT_CD
    LEFT JOIN hr.POSITION AS mp
           ON mp.EMP_NO = r.MANAGER_EMP_NO
          AND mp.VALID_FROM = (SELECT MAX(x.VALID_FROM) FROM hr.POSITION AS x
                               WHERE x.EMP_NO = m.EMP_NO AND x.VALID_FROM <= @as_at)
    WHERE r.rn = 1
      AND (m.LEAVE_DATE IS NULL OR m.LEAVE_DATE > @as_at)
    GROUP BY m.EMP_NO, mou.FUNCTION_NAME, mp.GRADE_CD
),
ranked AS (
    SELECT s.manager_function, s.manager_grade, s.direct_reports, s.direct_fte,
           PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY s.direct_reports)
               OVER (PARTITION BY s.manager_function)  AS median_span
    FROM span AS s
)
SELECT ISNULL(k.manager_function, 'Unassigned')                               AS manager_function,
       COUNT(*)                                                                AS managers,
       SUM(k.direct_reports)                                                   AS direct_reports,
       CAST(AVG(1.0 * k.direct_reports) AS DECIMAL(5, 1))                      AS mean_span,
       CAST(MAX(k.median_span) AS DECIMAL(5, 1))                               AS median_span,
       MIN(k.direct_reports)                                                   AS narrowest,
       MAX(k.direct_reports)                                                   AS widest,
       SUM(CASE WHEN k.direct_reports <= 3 THEN 1 ELSE 0 END)                  AS narrow_1_to_3,
       SUM(CASE WHEN k.direct_reports BETWEEN 4 AND 10 THEN 1 ELSE 0 END)      AS in_range_4_to_10,
       SUM(CASE WHEN k.direct_reports >= 11 THEN 1 ELSE 0 END)                 AS wide_11_plus,
       CAST(SUM(k.direct_fte) / NULLIF(COUNT(*), 0) AS DECIMAL(5, 1))          AS fte_per_manager
FROM ranked AS k
GROUP BY k.manager_function
ORDER BY mean_span DESC;

-- 2. Broken lines: reports whose manager has left, has no record, or sits in another function
WITH position_at AS (
    SELECT p.EMP_NO, p.MANAGER_EMP_NO,
           ROW_NUMBER() OVER (PARTITION BY p.EMP_NO ORDER BY p.VALID_FROM DESC) AS rn
    FROM hr.POSITION AS p
    WHERE p.VALID_FROM <= @as_at
)
SELECT r.EMP_NO                                                                AS report_emp_no,
       rou.FUNCTION_NAME                                                       AS report_function,
       r.MANAGER_EMP_NO                                                        AS manager_emp_no,
       mou.FUNCTION_NAME                                                       AS manager_function,
       CASE WHEN r.MANAGER_EMP_NO IS NULL THEN 'no manager recorded'
            WHEN m.EMP_NO IS NULL THEN 'manager not in EMPLOYEE'
            WHEN m.LEAVE_DATE <= @as_at THEN 'manager has left'
            ELSE 'manager in another function' END                            AS problem
FROM position_at AS r
INNER JOIN hr.EMPLOYEE AS re ON re.EMP_NO = r.EMP_NO
INNER JOIN hr.ORG_UNIT AS rou ON rou.ORG_UNIT_CD = re.ORG_UNIT_CD
LEFT JOIN hr.EMPLOYEE AS m ON m.EMP_NO = r.MANAGER_EMP_NO
LEFT JOIN hr.ORG_UNIT AS mou ON mou.ORG_UNIT_CD = m.ORG_UNIT_CD
WHERE r.rn = 1
  AND re.HIRE_DATE <= @as_at
  AND (re.LEAVE_DATE IS NULL OR re.LEAVE_DATE > @as_at)
  AND rou.ORG_UNIT_CD <> 'EXEC01'
  AND (r.MANAGER_EMP_NO IS NULL
       OR m.EMP_NO IS NULL
       OR m.LEAVE_DATE <= @as_at
       OR mou.FUNCTION_NAME <> rou.FUNCTION_NAME)
ORDER BY problem, report_function, report_emp_no;
