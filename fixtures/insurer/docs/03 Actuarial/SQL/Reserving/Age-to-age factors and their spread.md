---
title: Volume-weighted age-to-age factors and their spread by line
path: 03 Actuarial/SQL/Reserving/Age-to-age factors and their spread.sql
render: sql
dialect: spark
statement: select
author: Eoin Rafter, Senior Actuarial Analyst
date: 2026-01-10
audience: Dr Padraig Lennon, Head of Actuarial Function; the reserving team
facts:
  - reserves.2024.motor.factors
  - reserves.2024.household.factors
  - reserves.2024.commercial.factors
  - reserves.2024.liability.factors
  - reserves.2024.marine.factors
---
-- =====================================================================================================================
-- Kestrelmoor lakehouse (KMDW01): age-to-age factors from gold.claim_triangle, with their spread
--
-- Purpose   The factor exhibit for the year-end 2025 reserving review: for each line, basis and development
--           period, the individual link ratios of every accident year, the volume-weighted and simple averages,
--           the latest-three-years volume-weighted factor, the high and low, and Mack's sigma, set against last
--           year's selected factors. The selection itself is Dr Lennon's, in the reserving model.
-- Author    Eoin Rafter, Senior Actuarial Analyst, for Dr Padraig Lennon, Head of Actuarial Function
-- Date      2026-01-10
-- Server    KMDW01 (Spark SQL on Delta), actuarial workspace
-- Reads     gold.claim_triangle (storm-excluded build), joined to itself by line, basis and accident year
--
-- Question  How stable is each factor, and does the latest diagonal move it? Motor incurred DY1 to DY2 carries
--           most of the motor IBNR; liability DY1 to DY2 is the largest factor in the book and the least stable.
--
-- Method    - Link ratio of accident year i from DY d to d+1: C(i, d+1) / C(i, d), the triangle joined to
--             itself on line, basis and accident year with the development year one apart.
--           - Volume-weighted factor: sum of C(i, d+1) over sum of C(i, d), which weights each year by its size
--             and is the chain ladder's own estimator. The simple average and the spread show how much one year
--             is driving it.
--           - Mack's sigma squared for the period: sum of C(i, d) (f(i, d) - f(d))^2 over (n - 1), the variance
--             parameter behind the chain ladder's standard error; for the last period with one year it is not
--             defined and is left null (Mack extrapolates it; the model does).
--           - Coefficient of variation of the link ratios: above 5% on an early factor is the signal to look at
--             the individual years before taking the volume-weighted factor.
--
-- Change log
--   2025-01-09  ER  First version for the year-end 2024 review.
--   2026-01-10  ER  Latest-three-years factor, Mack's sigma, last year's selections side by side.
--
-- Caveats   Five accident years give four, three, two and one link ratios: the late factors are one or two
--           observations and should be read as such. Household factors after DY2 are 1.0000 by construction.
-- =====================================================================================================================

WITH links AS (
    SELECT a.portfolio,
           a.basis,
           a.accident_year,
           a.development_year                                                       AS from_dy,
           a.cumulative_amount                                                      AS c_from,
           b.cumulative_amount                                                      AS c_to,
           b.cumulative_amount / NULLIF(a.cumulative_amount, 0)                     AS link_ratio
    FROM gold.claim_triangle AS a
    JOIN gold.claim_triangle AS b
      ON b.portfolio        = a.portfolio
     AND b.basis            = a.basis
     AND b.accident_year    = a.accident_year
     AND b.excludes_event   = a.excludes_event
     AND b.development_year = a.development_year + 1
    WHERE a.excludes_event = 'STORM-FENNICK'
),
factors AS (
    SELECT portfolio, basis, from_dy,
           COUNT(*)                                                                 AS years_used,
           SUM(c_to) / SUM(c_from)                                                  AS volume_weighted,
           AVG(link_ratio)                                                          AS simple_average,
           MIN(link_ratio)                                                          AS low,
           MAX(link_ratio)                                                          AS high,
           stddev_samp(link_ratio) / AVG(link_ratio)                                AS coefficient_of_variation,
           SUM(CASE WHEN accident_year >= 2026 - from_dy - 3 THEN c_to END)
             / SUM(CASE WHEN accident_year >= 2026 - from_dy - 3 THEN c_from END)   AS latest_3_volume_weighted
    FROM links
    GROUP BY portfolio, basis, from_dy
),
mack AS (
    SELECT l.portfolio, l.basis, l.from_dy,
           CASE WHEN COUNT(*) > 1
                THEN SUM(l.c_from * power(l.link_ratio - f.volume_weighted, 2)) / (COUNT(*) - 1) END AS sigma_squared
    FROM links AS l
    JOIN factors AS f
      ON f.portfolio = l.portfolio AND f.basis = l.basis AND f.from_dy = l.from_dy
    GROUP BY l.portfolio, l.basis, l.from_dy
),
prior_selected AS (
    -- year-end 2024 selections, incurred basis (reserving report 2024, appendix B)
    SELECT * FROM VALUES
        ('MOT', 1, 1.1106), ('MOT', 2, 1.0212), ('MOT', 3, 1.0001),
        ('HHD', 1, 1.0171), ('HHD', 2, 1.0000), ('HHD', 3, 1.0000),
        ('COM', 1, 1.0090), ('COM', 2, 1.0028), ('COM', 3, 0.9960),
        ('LIA', 1, 1.6346), ('LIA', 2, 1.0324), ('LIA', 3, 0.9813),
        ('MAR', 1, 1.0295), ('MAR', 2, 0.9993), ('MAR', 3, 1.0000)
        AS v(portfolio, from_dy, selected_2024)
)
SELECT f.portfolio,
       f.basis,
       f.from_dy,
       f.from_dy + 1                                                                AS to_dy,
       f.years_used,
       ROUND(f.volume_weighted, 4)                                                  AS volume_weighted,
       ROUND(f.simple_average, 4)                                                   AS simple_average,
       ROUND(f.latest_3_volume_weighted, 4)                                         AS latest_3_volume_weighted,
       ROUND(f.low, 4)                                                              AS low,
       ROUND(f.high, 4)                                                             AS high,
       ROUND(f.coefficient_of_variation, 4)                                         AS coefficient_of_variation,
       ROUND(sqrt(m.sigma_squared), 2)                                              AS mack_sigma,
       ps.selected_2024,
       ROUND(f.volume_weighted - ps.selected_2024, 4)                               AS change_on_2024_selection,
       -- cumulative to the last observed development year: the chain ladder's development to date factor
       ROUND(exp(SUM(ln(f.volume_weighted)) OVER (PARTITION BY f.portfolio, f.basis ORDER BY f.from_dy DESC
                                                   ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)), 4) AS cumulative_to_latest,
       CASE WHEN f.coefficient_of_variation > 0.05 AND f.from_dy <= 2 THEN 'Review individual years' ELSE '' END AS flag
FROM factors AS f
JOIN mack AS m
  ON m.portfolio = f.portfolio AND m.basis = f.basis AND m.from_dy = f.from_dy
LEFT JOIN prior_selected AS ps
  ON ps.portfolio = f.portfolio AND ps.from_dy = f.from_dy AND f.basis = 'INCURRED'
ORDER BY f.portfolio, f.basis, f.from_dy;
