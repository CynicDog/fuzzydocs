---
title: Broker profitability 2025
path: 10 Distribution and products/SQL/Insight/Broker profitability 2025.sql
render: sql
dialect: spark
statement: select
author: Méabh Corrigan, Distribution Analyst
date: 2026-01-20
audience: Kevin Lally, Head of Distribution
---
-- =====================================================================================================================
-- Broker profitability 2025: loss ratio and commission ratio by broker and line, against 2024
--
-- Purpose   For Kevin Lally's annual broker reviews (February 2026): each broker's earned premium, incurred claims,
--           loss ratio and commission ratio by line, the same for 2024, and the margin left before our own expenses.
--           Read from gold.broker_performance, the agreed year-end view, with the broker master for names, status
--           and the start of the terms of business agreement, and silver.policy for the live book carried into 2026.
-- Author    Méabh Corrigan, Distribution Analyst, for Kevin Lally, Head of Distribution
-- Date      2026-01-20
-- Server    KMDW01 (Spark SQL on Delta), read only
-- Reads     gold.broker_performance, silver.broker, silver.policy
--
-- Question  Which brokers earn us a margin on each line once claims and commission are paid, which are moving the
--           wrong way, and how much of next year's book rides on them?
--
-- Change log
--   2025-02-10  MC  First version for the 2024 reviews: loss ratio by broker, all lines together.
--   2025-08-04  MC  Split by line; commission ratio on written premium; half-year run.
--   2026-01-20  MC  2025 year end; 2024 alongside with the change in points; credibility band; live book at
--                   1 January 2026.
--
-- Caveats   - Loss ratio is incurred over earned premium; commission ratio is commission over written premium, as the
--             terms of business pay it. The two are not on one base, so "margin" is a ranking aid, not a profit.
--           - Storm Fennick sits in the 2025 incurred of every household and commercial broker in the west and
--             south. Read 2025 property loss ratios with the storm in mind; a broker is not worse for its county.
--           - Credibility: under EUR 250,000 earned in the year a broker-line ratio moves on one large claim.
-- =====================================================================================================================

WITH perf AS (
    SELECT bp.broker_code,
           bp.line_of_business,
           bp.year,
           bp.gross_written_premium,
           bp.earned_premium,
           bp.incurred,
           bp.commission,
           bp.policies,
           bp.incurred   / NULLIF(bp.earned_premium, 0)          AS loss_ratio,
           bp.commission / NULLIF(bp.gross_written_premium, 0)   AS commission_ratio
    FROM gold.broker_performance AS bp
    JOIN silver.broker AS b
      ON b.broker_code = bp.broker_code
    WHERE bp.year IN (2024, 2025)
),
-- The book each broker carries into 2026: terms live on 1 January 2026
live_book AS (
    SELECT p.broker_code,
           p.line_of_business,
           COUNT(*)                        AS live_terms,
           SUM(p.gross_written_premium)    AS live_gwp
    FROM silver.policy AS p
    JOIN silver.broker AS b
      ON b.broker_code = p.broker_code
    WHERE p.inception_date <= DATE'2026-01-01'
      AND p.expiry_date > DATE'2026-01-01'
    GROUP BY p.broker_code, p.line_of_business
),
yoy AS (
    SELECT f.broker_code, f.line_of_business, f.year, f.gross_written_premium, f.earned_premium, f.incurred,
           f.commission, f.policies, f.loss_ratio, f.commission_ratio,
           LAG(f.loss_ratio)       OVER (PARTITION BY f.broker_code, f.line_of_business ORDER BY f.year) AS loss_ratio_prior,
           LAG(f.commission_ratio) OVER (PARTITION BY f.broker_code, f.line_of_business ORDER BY f.year) AS commission_ratio_prior,
           SUM(f.earned_premium)   OVER (PARTITION BY f.line_of_business, f.year)                        AS line_earned
    FROM perf AS f
)
SELECT y.broker_code,
       b.broker_name,
       b.country_code,
       b.status,
       b.agreement_start,
       y.line_of_business,
       y.policies,
       y.gross_written_premium,
       y.earned_premium,
       y.incurred,
       y.commission,
       round(100 * y.loss_ratio, 1)                                          AS loss_ratio_pct,
       round(100 * y.commission_ratio, 1)                                    AS commission_ratio_pct,
       round(100 * (1 - y.loss_ratio - y.commission_ratio), 1)               AS margin_before_expenses_pct,
       round(100 * (y.loss_ratio - y.loss_ratio_prior), 1)                   AS loss_ratio_change_pts,
       round(100 * (y.commission_ratio - y.commission_ratio_prior), 1)       AS commission_ratio_change_pts,
       round(100 * y.earned_premium / NULLIF(y.line_earned, 0), 1)           AS share_of_line_earned_pct,
       RANK() OVER (PARTITION BY y.line_of_business ORDER BY y.earned_premium DESC) AS rank_in_line,
       lb.live_terms,
       lb.live_gwp,
       CASE WHEN y.earned_premium < 250000                                   THEN 'LOW CREDIBILITY'
            WHEN y.loss_ratio + y.commission_ratio > 1.0                     THEN 'LOSS-MAKING'
            WHEN y.loss_ratio - y.loss_ratio_prior > 0.10                    THEN 'DETERIORATING'
            WHEN y.loss_ratio + y.commission_ratio < 0.75                    THEN 'STRONG'
            ELSE 'WITHIN APPETITE' END                                       AS review_band
FROM yoy AS y
JOIN silver.broker AS b
  ON b.broker_code = y.broker_code
LEFT JOIN live_book AS lb
  ON lb.broker_code = y.broker_code
 AND lb.line_of_business = y.line_of_business
WHERE y.year = 2025
ORDER BY y.line_of_business, y.earned_premium DESC;

-- 2. One line a broker, all lines together, for the review agenda: the earned-weighted ratios
SELECT b.broker_code,
       b.broker_name,
       COUNT(DISTINCT bp.line_of_business)                                   AS lines_written,
       SUM(bp.earned_premium)                                                AS earned_premium,
       round(100 * SUM(bp.incurred) / NULLIF(SUM(bp.earned_premium), 0), 1)  AS loss_ratio_pct,
       round(100 * SUM(bp.commission) / NULLIF(SUM(bp.gross_written_premium), 0), 1) AS commission_ratio_pct,
       round(100 * SUM(bp.earned_premium) / SUM(SUM(bp.earned_premium)) OVER (), 1)  AS share_of_broker_earned_pct
FROM silver.broker AS b
JOIN gold.broker_performance AS bp
  ON bp.broker_code = b.broker_code
WHERE bp.year = 2025
GROUP BY b.broker_code, b.broker_name
ORDER BY 4 DESC;
