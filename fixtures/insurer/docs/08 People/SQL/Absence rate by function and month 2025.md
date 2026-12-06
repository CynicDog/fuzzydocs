---
title: Absence rate by function and month 2025
path: 08 People/SQL/Absence rate by function and month 2025.sql
render: sql
dialect: tsql
statement: select
author: Orlaith Breen, HR Analyst
date: 2026-01-13
audience: Gráinne Hollis, Chief People Officer
---
-- =====================================================================================================================
-- Absence rate by function and month, 2025: working days lost, sickness and other unplanned absence
--
-- Purpose   The absence figures for the Workforce report 2025 and the wellbeing review: for each function and month,
--           the working days available, the days lost to sickness and to other unplanned absence, and each as a rate.
--           Days only. The reason for a sickness absence is never read.
-- Author    Orlaith Breen, HR Analyst, for Gráinne Hollis, Chief People Officer
-- Date      2026-01-13
-- Server    KMHR01 (SQL Server), database KMHR, schema hr
-- Reads     hr.ABSENCE (EMP_NO, START_DATE, END_DATE, ABSENCE_TYPE), hr.EMPLOYEE (dates, unit), hr.ORG_UNIT (function)
-- Writes    Nothing
--
-- Question  What share of the working days our people were available did each function lose to absence in each
--           month of 2025, and did the storm desk months (February to April) or the Cork consultation (September
--           and October) show in Claims?
--
-- Rules     - Working day: Monday to Friday, not an Irish public holiday (typed in below, 2025). Weekday from the day
--             count since 1 January 1900, a Monday, so that the result does not depend on SET DATEFIRST.
--           - Available days: working days on which the employee was employed (HIRE_DATE to LEAVE_DATE).
--           - Absence day: a working day inside an ABSENCE row (an open row runs to the year end). Overlapping rows
--             for one person and day count once; sickness wins over other types on that day.
--           - Sickness: ABSENCE_TYPE beginning SICK (certified and uncertified). Other unplanned: FORCE_MAJEURE,
--             CARERS, UNPAID, COMPASSIONATE. Annual leave and the statutory family leaves (maternity, paternity,
--             parental, adoptive) are not absence for this measure and are left out.
--           - Days are not weighted by FTE: a part-time employee's non-working weekday is not in ABSENCE, so the
--             rate for a function with many part-timers is slightly understated.
--
-- Change log
--   2025-05-06  OB  First version for Q1, from the payroll absence codes; calendar days.
--   2025-08-11  OB  Working-day calendar (recursive CTE); overlapping rows de-duplicated per person and day.
--   2026-01-13  OB  Full year; statutory family leave taken out of the measure; small cells suppressed.
--
-- Caveats   Rotterdam staff follow Dutch public holidays; the Irish calendar is applied to everyone, which slightly
--           overstates Rotterdam's available days in April, May and June.
--           Data protection: a sickness absence is data concerning health (GDPR Article 9). It is processed under
--           Article 9(2)(b) and section 46 of the Data Protection Act 2018 (employment law obligations), as set out in
--           the HR record of processing. SICK_REASON is not read; the HR_REPORTING role cannot read it. Output is
--           aggregate; a cell with fewer than five employees available shows no rate, so that no one's absence can be
--           worked out from it.
-- =====================================================================================================================

DECLARE @year_start DATE = '2025-01-01';
DECLARE @year_end   DATE = '2025-12-31';

WITH cal AS (
    SELECT @year_start AS d
    UNION ALL
    SELECT DATEADD(DAY, 1, c.d) FROM cal AS c WHERE c.d < @year_end
),
holiday AS (
    SELECT h.d FROM (VALUES ('2025-01-01'), ('2025-02-03'), ('2025-03-17'), ('2025-04-21'), ('2025-05-05'),
                            ('2025-06-02'), ('2025-08-04'), ('2025-10-27'), ('2025-12-25'), ('2025-12-26')) AS h (d)
),
work_day AS (
    SELECT c.d, DATEFROMPARTS(YEAR(c.d), MONTH(c.d), 1) AS month_start
    FROM cal AS c
    WHERE DATEDIFF(DAY, '1900-01-01', c.d) % 7 < 5
      AND NOT EXISTS (SELECT 1 FROM holiday AS h WHERE CAST(h.d AS DATE) = c.d)
),
staff AS (
    SELECT e.EMP_NO, e.HIRE_DATE, ISNULL(e.LEAVE_DATE, CAST('9999-12-31' AS DATE)) AS last_day,
           ISNULL(ou.FUNCTION_NAME, 'Unassigned') AS function_name
    FROM hr.EMPLOYEE AS e
    LEFT JOIN hr.ORG_UNIT AS ou ON ou.ORG_UNIT_CD = e.ORG_UNIT_CD
    WHERE e.HIRE_DATE <= @year_end
      AND (e.LEAVE_DATE IS NULL OR e.LEAVE_DATE >= @year_start)
),
available AS (
    SELECT s.function_name, w.month_start,
           COUNT(*)                 AS available_days,
           COUNT(DISTINCT s.EMP_NO) AS employees
    FROM staff AS s
    INNER JOIN work_day AS w
            ON w.d BETWEEN s.HIRE_DATE AND s.last_day
    GROUP BY s.function_name, w.month_start
),
absent_day AS (
    -- one row a person a working day absent; sickness wins where two rows overlap
    SELECT a.EMP_NO, w.d, w.month_start,
           MAX(CASE WHEN a.ABSENCE_TYPE LIKE 'SICK%' THEN 1 ELSE 0 END) AS is_sick
    FROM hr.ABSENCE AS a
    INNER JOIN work_day AS w
            ON w.d BETWEEN a.START_DATE AND ISNULL(a.END_DATE, CAST('9999-12-31' AS DATE))
    WHERE (a.ABSENCE_TYPE LIKE 'SICK%'
           OR a.ABSENCE_TYPE IN ('FORCE_MAJEURE', 'CARERS', 'UNPAID', 'COMPASSIONATE'))
      AND a.START_DATE <= @year_end
      AND (a.END_DATE IS NULL OR a.END_DATE >= @year_start)
    GROUP BY a.EMP_NO, w.d, w.month_start
),
lost AS (
    SELECT s.function_name, ad.month_start,
           SUM(ad.is_sick)          AS sick_days,
           SUM(1 - ad.is_sick)      AS other_days,
           COUNT(DISTINCT ad.EMP_NO) AS employees_absent
    FROM absent_day AS ad
    INNER JOIN staff AS s
            ON s.EMP_NO = ad.EMP_NO
           AND ad.d BETWEEN s.HIRE_DATE AND s.last_day
    GROUP BY s.function_name, ad.month_start
)
SELECT ISNULL(av.function_name, 'All functions')                                       AS function_name,
       ISNULL(CONVERT(CHAR(7), av.month_start, 126), 'Year')                           AS month,
       SUM(av.available_days)                                                          AS available_days,
       SUM(ISNULL(l.sick_days, 0))                                                     AS sick_days,
       SUM(ISNULL(l.other_days, 0))                                                    AS other_unplanned_days,
       CASE WHEN MAX(av.employees) < 5 THEN NULL
            ELSE CAST(100.0 * SUM(ISNULL(l.sick_days, 0)) / NULLIF(SUM(av.available_days), 0) AS DECIMAL(5, 2))
       END                                                                             AS sickness_rate_pct,
       CASE WHEN MAX(av.employees) < 5 THEN NULL
            ELSE CAST(100.0 * SUM(ISNULL(l.sick_days, 0) + ISNULL(l.other_days, 0))
                      / NULLIF(SUM(av.available_days), 0) AS DECIMAL(5, 2))
       END                                                                             AS total_absence_rate_pct
FROM available AS av
LEFT JOIN lost AS l
       ON l.function_name = av.function_name
      AND l.month_start = av.month_start
GROUP BY ROLLUP (av.function_name, av.month_start)
ORDER BY GROUPING(av.function_name), av.function_name, GROUPING(av.month_start), av.month_start
OPTION (MAXRECURSION 400);
