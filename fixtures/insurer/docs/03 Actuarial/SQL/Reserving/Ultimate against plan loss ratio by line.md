---
title: Ultimate loss ratio against plan by line and accident year
path: 03 Actuarial/SQL/Reserving/Ultimate against plan loss ratio by line.sql
render: sql
dialect: spark
statement: select
author: Hannah Brophy, Actuarial Analyst
date: 2026-01-16
audience: Dr Padraig Lennon, Head of Actuarial Function; Declan Moynihan, Chief Financial Officer
facts:
  - reserves.2025.motor.aPrioriLossRatio
  - reserves.2025.household.aPrioriLossRatio
  - reserves.2025.commercial.aPrioriLossRatio
  - reserves.2025.liability.aPrioriLossRatio
  - reserves.2025.marine.aPrioriLossRatio
  - reserves.2025.motor.tail
  - reserves.2025.commercial.tail
  - reserves.2025.liability.tail
---
-- =====================================================================================================================
-- Kestrelmoor lakehouse (KMDW01): chain ladder and Bornhuetter-Ferguson ultimate loss ratios against plan
--
-- Purpose   A first cut of each line's ultimate loss ratio by accident year, from the storm-excluded incurred
--           triangle and earned premium, set against the plan (a priori) loss ratio used for the
--           Bornhuetter-Ferguson method. It is the check the reserving model's results are read against, and the
--           table the CFO asked for: which lines are running worse than the plan they were priced to.
-- Author    Hannah Brophy, Actuarial Analyst, for Dr Padraig Lennon, Head of Actuarial Function
-- Date      2026-01-16
-- Server    KMDW01 (Spark SQL on Delta), actuarial workspace
-- Reads     gold.claim_triangle (incurred, storm-excluded), gold.earned_exposure
--
-- Question  Motor accident year 2025: the a priori is 71.5%; on the October diagonal the chain ladder put the
--           year near 75% and Bornhuetter-Ferguson near 74%. Where does the December diagonal put it, and is any
--           other line's latest year more than five points from its plan?
--
-- Method    - Chain ladder: latest incurred times the product of the volume-weighted factors from its age to
--             DY5, times the tail. Unselected factors: this is a check, not the reserve.
--           - Bornhuetter-Ferguson: latest incurred plus (1 - 1 / CDF) times the a priori loss ratio times
--             earned premium; it leans on the plan where little has emerged, which is why the reserving report
--             uses it for the latest year of the long-tailed lines.
--           - Earned premium by calendar year of the earning month is the accident year's premium: a loss ratio
--             on an accident-year basis divides by what was earned in that year.
--           - Storm Fennick is excluded from the triangle and so from the loss ratio. The plan ratios exclude
--             catastrophes too; the storm is reported against the catastrophe budget, not here.
--
-- Change log
--   2025-07-10  HB  First version on the June half-year triangles, chain ladder only.
--   2026-01-16  HB  Year-end 2025; Bornhuetter-Ferguson on the 2025 a priori ratios and tails.
--
-- Caveats   Factors beyond the data (DY5 onwards) are the tail only. Marine earned premium is gross of the 40%
--           quota share; so is its incurred, so the gross ratio is consistent.
-- =====================================================================================================================

WITH factors AS (
    SELECT a.portfolio, a.development_year AS from_dy,
           SUM(b.cumulative_amount) / SUM(a.cumulative_amount)                     AS f
    FROM gold.claim_triangle AS a
    JOIN gold.claim_triangle AS b
      ON b.portfolio = a.portfolio AND b.basis = a.basis AND b.accident_year = a.accident_year
     AND b.excludes_event = a.excludes_event AND b.development_year = a.development_year + 1
    WHERE a.basis = 'INCURRED' AND a.excludes_event = 'STORM-FENNICK'
    GROUP BY a.portfolio, a.development_year
),
plan AS (
    SELECT * FROM VALUES
        ('MOT', 0.715, 1.035), ('HHD', 0.580, 1.000), ('COM', 0.560, 1.005),
        ('LIA', 0.620, 1.060), ('MAR', 0.550, 1.000)
        AS v(portfolio, plan_loss_ratio, tail)
),
latest AS (
    SELECT t.portfolio, t.accident_year, t.development_year, t.cumulative_amount AS incurred,
           -- product of the factors from this age onwards; exp(sum(ln)) as Spark has no product aggregate
           COALESCE((SELECT exp(SUM(ln(f2.f))) FROM factors AS f2
                     WHERE f2.portfolio = t.portfolio AND f2.from_dy >= t.development_year), 1.0) AS cdf_to_dy5
    FROM gold.claim_triangle AS t
    WHERE t.basis = 'INCURRED'
      AND t.excludes_event = 'STORM-FENNICK'
      AND t.accident_year + t.development_year - 1 = 2025
),
premium AS (
    SELECT e.line_of_business,
           trunc(e.month, 'YEAR')                                                   AS earning_year_start,
           SUM(e.earned_premium)                                                    AS earned_premium
    FROM gold.earned_exposure AS e
    WHERE e.month >= DATE '2021-01-01' AND e.month < DATE '2026-01-01'
    GROUP BY e.line_of_business, trunc(e.month, 'YEAR')
),
projected AS (
    SELECT l.portfolio, l.accident_year, l.development_year, l.incurred, pr.earned_premium,
           pl.plan_loss_ratio,
           l.cdf_to_dy5 * pl.tail                                                   AS cdf,
           l.incurred * l.cdf_to_dy5 * pl.tail                                      AS cl_ultimate,
           l.incurred + (1 - 1 / (l.cdf_to_dy5 * pl.tail)) * pl.plan_loss_ratio * pr.earned_premium AS bf_ultimate
    FROM latest AS l
    JOIN premium AS pr
      ON pr.line_of_business   = l.portfolio
     AND pr.earning_year_start = make_date(l.accident_year, 1, 1)
    JOIN plan AS pl
      ON pl.portfolio = l.portfolio
)
SELECT portfolio,
       accident_year,
       development_year,
       ROUND(earned_premium, 0)                                                     AS earned_premium,
       ROUND(incurred, 0)                                                           AS incurred,
       ROUND(cdf, 4)                                                                AS cdf_to_ultimate,
       ROUND(incurred / earned_premium, 4)                                          AS incurred_loss_ratio,
       ROUND(cl_ultimate / earned_premium, 4)                                       AS chain_ladder_loss_ratio,
       ROUND(bf_ultimate / earned_premium, 4)                                       AS bf_loss_ratio,
       plan_loss_ratio,
       ROUND(100 * (bf_ultimate / earned_premium - plan_loss_ratio), 1)             AS bf_points_over_plan,
       ROUND(100 * (cl_ultimate - bf_ultimate) / earned_premium, 1)                 AS cl_less_bf_points,
       ROUND(bf_ultimate - incurred, 0)                                             AS bf_ibnr,
       CASE WHEN abs(bf_ultimate / earned_premium - plan_loss_ratio) > 0.05 THEN 'More than 5 points from plan'
            ELSE '' END                                                             AS flag
FROM projected
ORDER BY portfolio, accident_year;
