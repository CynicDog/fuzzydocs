---
title: Gender pay gap inputs 2025
path: 08 People/SQL/Gender pay gap inputs 2025.sql
render: sql
dialect: tsql
statement: select
author: Orlaith Breen, HR Analyst
date: 2025-07-28
audience: Gráinne Hollis, Chief People Officer
---
-- =====================================================================================================================
-- Gender pay gap inputs, snapshot 30 June 2025: mean and median hourly pay by gender and grade, aggregated
--
-- Purpose   The figures behind the 2025 gender pay gap report under the Gender Pay Gap Information Act 2021 and its
--           regulations: mean and median hourly pay of men and women in each grade and overall, the gaps, the
--           share of men and women in each pay quartile, and how many of each received a bonus in the twelve
--           months to the snapshot (the bonus gap itself comes from the reward team's bonus file). The report is
--           published by the end of December; Gráinne wants the drafts in September.
-- Author    Orlaith Breen, HR Analyst, for Gráinne Hollis, Chief People Officer
-- Date      2025-07-28
-- Server    KMHR01 (SQL Server), database KMHR, schema hr
-- Reads     hr.POSITION (grade and FTE at the snapshot), hr.EMPLOYEE (gender, employment dates), hr.PAYROLL_LINE
-- Writes    Nothing
--
-- Question  What are our mean and median hourly pay gaps between men and women, overall and grade by grade, and where
--           in the pay distribution do women sit?
--
-- Rules     - Snapshot date 30 June 2025 (the company's chosen date, as in 2024); relevant employees: employed on it.
--           - Hourly pay: ordinary pay of the June 2025 period (BASIC, ALLOWANCE, SHIFT; not OVERTIME, not BONUS,
--             not employer costs) over the period's contractual hours, FTE x 37.5 hours x 52 / 12.
--           - Bonus: element BONUS paid in the twelve periods July 2024 to June 2025.
--           - Gap: (men's figure less women's) over men's, in per cent; positive means women are paid less.
--           - The Act reports on men and women. Employees recorded as X are left out of the gap and the quartiles;
--             HR gives their number in the report's narrative, not here.
--
-- Change log
--   2024-08-05  OB  First version for the 2024 report, snapshot 28 June 2024.
--   2025-07-28  OB  2025 snapshot; gaps by grade; cells with fewer than five men or women suppressed.
--
-- Caveats   Hours are contractual, not worked: overtime hours are not in KMHR01, which is why overtime pay is out
--           of ordinary pay. Salary sacrifice is not netted here.
--           Data protection: gender and pay are personal data; this reads them by employee number to aggregate and
--           returns no row about one person. A grade with fewer than five men or five women shows no figures, so
--           that nobody's pay can be inferred from it. Lawful basis: GDPR Article 6(1)(c), the legal obligation of
--           the Act. Names and other personal columns are not read.
-- =====================================================================================================================

DECLARE @snapshot DATE = '2025-06-30';

-- 1. Mean and median hourly pay by grade and gender, with the gaps (grade 'All' is the company)
WITH position_at AS (
    SELECT p.EMP_NO, p.GRADE_CD, p.FTE,
           ROW_NUMBER() OVER (PARTITION BY p.EMP_NO ORDER BY p.VALID_FROM DESC) AS rn
    FROM hr.POSITION AS p
    WHERE p.VALID_FROM <= @snapshot
),
ordinary_pay AS (
    SELECT pl.EMP_NO, SUM(pl.AMOUNT) AS june_pay
    FROM hr.PAYROLL_LINE AS pl
    WHERE pl.PAY_PERIOD = '2025-06'
      AND pl.PAY_ELEMENT IN ('BASIC', 'ALLOWANCE', 'SHIFT')
    GROUP BY pl.EMP_NO
),
relevant AS (
    SELECT e.EMP_NO, e.GENDER_CD, pa.GRADE_CD,
           op.june_pay / (pa.FTE * 37.5 * 52 / 12) AS hourly_pay
    FROM hr.EMPLOYEE AS e
    INNER JOIN position_at AS pa ON pa.EMP_NO = e.EMP_NO AND pa.rn = 1
    INNER JOIN ordinary_pay AS op ON op.EMP_NO = e.EMP_NO
    WHERE e.HIRE_DATE <= @snapshot
      AND (e.LEAVE_DATE IS NULL OR e.LEAVE_DATE > @snapshot)
      AND e.GENDER_CD IN ('F', 'M')
      AND pa.FTE > 0
),
by_grade AS (
    SELECT r.GRADE_CD, r.GENDER_CD, r.hourly_pay,
           PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY r.hourly_pay) OVER (PARTITION BY r.GRADE_CD, r.GENDER_CD) AS median_pay
    FROM relevant AS r
    UNION ALL
    SELECT 'All', r.GENDER_CD, r.hourly_pay,
           PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY r.hourly_pay) OVER (PARTITION BY r.GENDER_CD)
    FROM relevant AS r
),
cell AS (
    SELECT g.GRADE_CD,
           SUM(CASE WHEN g.GENDER_CD = 'M' THEN 1 ELSE 0 END)                AS men,
           SUM(CASE WHEN g.GENDER_CD = 'F' THEN 1 ELSE 0 END)                AS women,
           AVG(CASE WHEN g.GENDER_CD = 'M' THEN g.hourly_pay END)            AS mean_men,
           AVG(CASE WHEN g.GENDER_CD = 'F' THEN g.hourly_pay END)            AS mean_women,
           MAX(CASE WHEN g.GENDER_CD = 'M' THEN g.median_pay END)            AS median_men,
           MAX(CASE WHEN g.GENDER_CD = 'F' THEN g.median_pay END)            AS median_women
    FROM by_grade AS g
    GROUP BY g.GRADE_CD
)
SELECT c.GRADE_CD, c.men, c.women,
       CASE WHEN c.men < 5 OR c.women < 5 THEN NULL ELSE CAST(c.mean_men AS DECIMAL(9, 2)) END     AS mean_hourly_men,
       CASE WHEN c.men < 5 OR c.women < 5 THEN NULL ELSE CAST(c.mean_women AS DECIMAL(9, 2)) END   AS mean_hourly_women,
       CASE WHEN c.men < 5 OR c.women < 5 THEN NULL ELSE CAST(c.median_men AS DECIMAL(9, 2)) END   AS median_hourly_men,
       CASE WHEN c.men < 5 OR c.women < 5 THEN NULL ELSE CAST(c.median_women AS DECIMAL(9, 2)) END AS median_hourly_women,
       CASE WHEN c.men < 5 OR c.women < 5 THEN NULL
            ELSE CAST(100.0 * (c.mean_men - c.mean_women) / c.mean_men AS DECIMAL(5, 1)) END       AS mean_gap_pct,
       CASE WHEN c.men < 5 OR c.women < 5 THEN NULL
            ELSE CAST(100.0 * (c.median_men - c.median_women) / c.median_men AS DECIMAL(5, 1)) END AS median_gap_pct
FROM cell AS c
ORDER BY CASE WHEN c.GRADE_CD = 'All' THEN 1 ELSE 0 END, c.GRADE_CD;

-- 2. Pay quartiles and bonus: share of women and men in each quarter of the hourly pay distribution, and who got a
--    bonus in the twelve months to the snapshot
WITH position_at AS (
    SELECT p.EMP_NO, p.FTE,
           ROW_NUMBER() OVER (PARTITION BY p.EMP_NO ORDER BY p.VALID_FROM DESC) AS rn
    FROM hr.POSITION AS p
    WHERE p.VALID_FROM <= @snapshot
),
pay AS (
    SELECT pl.EMP_NO,
           SUM(CASE WHEN pl.PAY_PERIOD = '2025-06' AND pl.PAY_ELEMENT IN ('BASIC', 'ALLOWANCE', 'SHIFT')
                    THEN pl.AMOUNT ELSE 0 END)                                AS june_pay,
           SUM(CASE WHEN pl.PAY_ELEMENT = 'BONUS' THEN pl.AMOUNT ELSE 0 END)  AS bonus_12m
    FROM hr.PAYROLL_LINE AS pl
    WHERE pl.PAY_PERIOD BETWEEN '2024-07' AND '2025-06'
    GROUP BY pl.EMP_NO
),
ranked AS (
    SELECT e.GENDER_CD, py.bonus_12m,
           NTILE(4) OVER (ORDER BY py.june_pay / (pa.FTE * 37.5 * 52 / 12)) AS pay_quartile
    FROM hr.EMPLOYEE AS e
    INNER JOIN position_at AS pa ON pa.EMP_NO = e.EMP_NO AND pa.rn = 1
    INNER JOIN pay AS py ON py.EMP_NO = e.EMP_NO
    WHERE e.HIRE_DATE <= @snapshot
      AND (e.LEAVE_DATE IS NULL OR e.LEAVE_DATE > @snapshot)
      AND e.GENDER_CD IN ('F', 'M')
      AND pa.FTE > 0 AND py.june_pay > 0
)
SELECT k.pay_quartile,
       COUNT(*)                                                                                 AS employees,
       CAST(100.0 * SUM(CASE WHEN k.GENDER_CD = 'F' THEN 1 ELSE 0 END) / COUNT(*) AS DECIMAL(5, 1)) AS women_pct,
       CAST(100.0 * SUM(CASE WHEN k.GENDER_CD = 'M' THEN 1 ELSE 0 END) / COUNT(*) AS DECIMAL(5, 1)) AS men_pct,
       SUM(CASE WHEN k.GENDER_CD = 'F' AND k.bonus_12m > 0 THEN 1 ELSE 0 END)                   AS women_with_bonus,
       SUM(CASE WHEN k.GENDER_CD = 'M' AND k.bonus_12m > 0 THEN 1 ELSE 0 END)                   AS men_with_bonus
FROM ranked AS k
GROUP BY k.pay_quartile
ORDER BY k.pay_quartile;
