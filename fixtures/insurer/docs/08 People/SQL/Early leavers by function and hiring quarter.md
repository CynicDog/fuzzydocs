---
title: Early leavers by function and hiring quarter
path: 08 People/SQL/Early leavers by function and hiring quarter.sql
render: sql
dialect: tsql
statement: select
author: Orlaith Breen, HR Analyst
date: 2026-01-21
audience: Gráinne Hollis, Chief People Officer; Talent acquisition team
---
-- =====================================================================================================================
-- Leavers within their first year, by function and hiring quarter (hires of 2024 and 2025)
--
-- Purpose   First-year attrition, which the exit interviews say is where Claims and Distribution lose people: of the
--           people hired in each quarter, how many left within twelve months, how many of those within the six-month
--           probation, and the share still with us, by function; then by the grade and location they were hired
--           into. For the talent acquisition review and the 2026 onboarding plan.
-- Author    Orlaith Breen, HR Analyst, for Gráinne Hollis, Chief People Officer
-- Date      2026-01-21
-- Server    KMHR01 (SQL Server), database KMHR, schema hr
-- Reads     hr.EMPLOYEE (hire and leave dates, unit, location), hr.POSITION (grade at hire), hr.ORG_UNIT (function)
-- Writes    Nothing
--
-- Question  Which functions and hiring quarters lose new joiners in their first year, and is it the probation
--           period or the months after it?
--
-- Rules     - Cohort: HIRE_DATE in 2024 or 2025, by calendar quarter. A re-hire under the same number has only its
--             latest HIRE_DATE in EMPLOYEE and is counted in that cohort.
--           - First-year leaver: LEAVE_DATE before the first anniversary of HIRE_DATE. Probation leaver: before six
--             months.
--           - Cohorts whose twelve months had not ended at @as_at are marked open: their rates will only rise, and
--             the pack shows them greyed out.
--           - Grade at hire: the POSITION row with the earliest VALID_FROM.
--
-- Change log
--   2025-05-19  OB  First version: 2024 hires only, by function.
--   2025-10-13  OB  Probation split; hires of the storm desk (Claims, February 2025) visible as their own cohort.
--   2026-01-21  OB  2025 cohorts; open cohorts marked; statement 2 by grade and location at hire.
--
-- Caveats   HR holds no leaving reason in KMHR01, so dismissals in probation and resignations are not separable; the
--           nine voluntary redundancies of the Cork restructuring were all of longer service and do not appear here.
--           Data protection: employment dates, unit, location and grade only, by employee number as a key; output
--           is counts (GDPR Article 5(1)(c); Article 6(1)(f), workforce planning). Cells under five leavers are
--           not quoted outside HR.
-- =====================================================================================================================

DECLARE @as_at DATE = '2025-12-31';

-- 1. By function and hiring quarter
WITH hire_position AS (
    SELECT p.EMP_NO, p.GRADE_CD,
           ROW_NUMBER() OVER (PARTITION BY p.EMP_NO ORDER BY p.VALID_FROM ASC) AS rn
    FROM hr.POSITION AS p
),
cohort AS (
    SELECT e.EMP_NO,
           ISNULL(ou.FUNCTION_NAME, N'Unassigned')                                          AS function_name,
           CONCAT(YEAR(e.HIRE_DATE), '-Q', DATEPART(QUARTER, e.HIRE_DATE))                  AS hire_quarter,
           e.LOCATION_CD,
           hp.GRADE_CD                                                                      AS grade_at_hire,
           CASE WHEN e.LEAVE_DATE < DATEADD(MONTH, 6, e.HIRE_DATE) THEN 1 ELSE 0 END        AS left_in_probation,
           CASE WHEN e.LEAVE_DATE < DATEADD(YEAR, 1, e.HIRE_DATE) THEN 1 ELSE 0 END         AS left_in_first_year,
           CASE WHEN DATEADD(YEAR, 1, e.HIRE_DATE) > @as_at THEN 1 ELSE 0 END               AS year_open
    FROM hr.EMPLOYEE AS e
    LEFT JOIN hr.ORG_UNIT AS ou ON ou.ORG_UNIT_CD = e.ORG_UNIT_CD
    LEFT JOIN hire_position AS hp ON hp.EMP_NO = e.EMP_NO AND hp.rn = 1
    WHERE e.HIRE_DATE BETWEEN '2024-01-01' AND @as_at
)
SELECT c.function_name,
       c.hire_quarter,
       COUNT(*)                                                                         AS hires,
       SUM(c.left_in_probation)                                                         AS left_in_probation,
       SUM(c.left_in_first_year) - SUM(c.left_in_probation)                             AS left_months_7_to_12,
       SUM(c.left_in_first_year)                                                        AS left_in_first_year,
       CAST(100.0 * SUM(c.left_in_first_year) / COUNT(*) AS DECIMAL(5, 1))              AS first_year_attrition_pct,
       CAST(100.0 - 100.0 * SUM(c.left_in_first_year) / COUNT(*) AS DECIMAL(5, 1))      AS retained_pct,
       CASE WHEN MAX(c.year_open) = 1 THEN 'open' ELSE 'complete' END                   AS cohort_status
FROM cohort AS c
GROUP BY c.function_name, c.hire_quarter
ORDER BY c.function_name, c.hire_quarter;

-- 2. Completed cohorts only (hired before @as_at less one year): by grade and location at hire
WITH hire_position AS (
    SELECT p.EMP_NO, p.GRADE_CD,
           ROW_NUMBER() OVER (PARTITION BY p.EMP_NO ORDER BY p.VALID_FROM ASC) AS rn
    FROM hr.POSITION AS p
)
SELECT ISNULL(ou.FUNCTION_NAME, N'Unassigned')                                          AS function_name,
       ISNULL(hp.GRADE_CD, 'N/K')                                                       AS grade_at_hire,
       CASE e.LOCATION_CD WHEN 'DUB' THEN 'Dublin' WHEN 'ORK' THEN 'Cork'
                          WHEN 'RTM' THEN 'Rotterdam' ELSE 'Other' END                  AS location,
       COUNT(*)                                                                         AS hires,
       SUM(CASE WHEN e.LEAVE_DATE < DATEADD(YEAR, 1, e.HIRE_DATE) THEN 1 ELSE 0 END)    AS left_in_first_year,
       CAST(100.0 * SUM(CASE WHEN e.LEAVE_DATE < DATEADD(YEAR, 1, e.HIRE_DATE) THEN 1 ELSE 0 END)
            / COUNT(*) AS DECIMAL(5, 1))                                                AS first_year_attrition_pct,
       AVG(CASE WHEN e.LEAVE_DATE < DATEADD(YEAR, 1, e.HIRE_DATE)
                THEN DATEDIFF(DAY, e.HIRE_DATE, e.LEAVE_DATE) END)                      AS avg_days_served_by_leavers
FROM hr.EMPLOYEE AS e
LEFT JOIN hr.ORG_UNIT AS ou ON ou.ORG_UNIT_CD = e.ORG_UNIT_CD
LEFT JOIN hire_position AS hp ON hp.EMP_NO = e.EMP_NO AND hp.rn = 1
WHERE e.HIRE_DATE BETWEEN '2024-01-01' AND DATEADD(YEAR, -1, @as_at)
GROUP BY ou.FUNCTION_NAME, ISNULL(hp.GRADE_CD, 'N/K'), e.LOCATION_CD
HAVING COUNT(*) >= 5
ORDER BY first_year_attrition_pct DESC, hires DESC;
