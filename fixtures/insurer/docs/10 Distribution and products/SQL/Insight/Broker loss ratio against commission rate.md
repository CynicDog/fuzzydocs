---
title: Broker loss ratio against commission rate
path: 10 Distribution and products/SQL/Insight/Broker loss ratio against commission rate.sql
render: sql
dialect: spark
statement: select
author: Méabh Corrigan, Distribution Analyst
date: 2026-01-27
audience: Kevin Lally, Head of Distribution; Aoife Carrabine, Chief Underwriting Officer
---
-- =====================================================================================================================
-- Broker loss ratio against commission rate, underwriting year 2025: the brokers worth a review
--
-- Purpose   gold.broker_performance gives the agreed numbers, but on calendar-year earned premium, which blurs a
--           broker who wrote a bad book in 2025 with the tail of what they wrote in 2024. This works from silver on
--           an underwriting-year basis: the terms each broker incepted in 2025, the premium and commission booked on
--           them, and the incurred at 31 December 2025 on claims made against those same terms. A broker paid
--           above the median rate whose book runs above the median loss ratio is the conversation Kevin wants first.
-- Author    Méabh Corrigan, Distribution Analyst
-- Date      2026-01-27
-- Server    KMDW01 (Spark SQL on Delta), read only
-- Reads     silver.broker, silver.policy, silver.premium_transaction, silver.claim, silver.claim_financial
--
-- Question  Is a higher commission rate buying us worse business, and which brokers sit in the high-rate,
--           high-loss corner?
--
-- Change log
--   2025-09-15  MC  First version, underwriting year 2025 to 31 August, for the mid-year distribution committee.
--   2026-01-27  MC  Year-end run; quadrants on the medians of brokers with credible volume; Storm Fennick incurred
--                   shown separately so a western household broker is not reviewed for the weather.
--
-- Caveats   - Underwriting year 2025 is immature at 31 December: premium is fully written, claims are not all in.
--             The loss ratio here is a ranking, not a forecast; Actuarial's development factors are not applied.
--           - Commission rate is commission over written premium across all transaction types, so clawback on
--             cancellations is netted, as the terms of business intend.
--           - Credible volume: EUR 150,000 written in the year. Smaller brokers are listed but sit out of the medians.
-- =====================================================================================================================

WITH uy2025 AS (
    -- Broker terms incepting in 2025
    SELECT p.policy_number, p.term_seq, p.broker_code, p.line_of_business
    FROM silver.policy AS p
    JOIN silver.broker AS b
      ON b.broker_code = p.broker_code
    WHERE p.inception_date >= DATE'2025-01-01'
      AND p.inception_date <  DATE'2026-01-01'
),
written AS (
    SELECT u.broker_code,
           SUM(t.gross_written_premium)  AS gwp,
           SUM(t.commission)             AS commission,
           COUNT(DISTINCT t.policy_number, t.term_seq) AS terms
    FROM silver.premium_transaction AS t
    JOIN uy2025 AS u
      ON u.policy_number = t.policy_number
     AND u.term_seq = t.term_seq
    GROUP BY u.broker_code
),
incurred AS (
    SELECT u.broker_code,
           COUNT(DISTINCT c.claim_number)                                                  AS claims,
           SUM(f.incurred)                                                                 AS incurred,
           SUM(CASE WHEN c.event_code = 'STORM-FENNICK' THEN f.incurred ELSE 0 END)        AS storm_incurred,
           MAX(f.incurred)                                                                 AS largest_claim
    FROM silver.claim AS c
    JOIN uy2025 AS u
      ON u.policy_number = c.policy_number
     AND u.term_seq = c.term_seq
    JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date = DATE'2025-12-31'
    GROUP BY u.broker_code
),
ratios AS (
    SELECT w.broker_code,
           w.terms, w.gwp, w.commission,
           COALESCE(i.claims, 0)                                           AS claims,
           COALESCE(i.incurred, 0)                                         AS incurred,
           COALESCE(i.storm_incurred, 0)                                   AS storm_incurred,
           i.largest_claim,
           w.commission / NULLIF(w.gwp, 0)                                 AS commission_rate,
           COALESCE(i.incurred, 0) / NULLIF(w.gwp, 0)                      AS loss_ratio,
           (COALESCE(i.incurred, 0) - COALESCE(i.storm_incurred, 0)) / NULLIF(w.gwp, 0) AS loss_ratio_ex_storm,
           w.gwp >= 150000                                                 AS credible
    FROM written AS w
    LEFT JOIN incurred AS i
      ON i.broker_code = w.broker_code
),
medians AS (
    SELECT percentile_approx(r.commission_rate, 0.5)     AS median_commission_rate,
           percentile_approx(r.loss_ratio_ex_storm, 0.5) AS median_loss_ratio_ex_storm
    FROM ratios AS r
    WHERE r.credible
)
SELECT r.broker_code,
       b.broker_name,
       b.status,
       r.terms, r.gwp, r.commission, r.claims, r.incurred, r.storm_incurred, r.largest_claim,
       round(100 * r.commission_rate, 2)                                   AS commission_rate_pct,
       round(100 * r.loss_ratio, 1)                                        AS loss_ratio_pct,
       round(100 * r.loss_ratio_ex_storm, 1)                               AS loss_ratio_ex_storm_pct,
       round(100 * (r.commission_rate - m.median_commission_rate), 2)      AS rate_vs_median_pts,
       round(100 * (r.loss_ratio_ex_storm - m.median_loss_ratio_ex_storm), 1) AS loss_vs_median_pts,
       -- one large claim can make a small broker look bad: what share of the incurred is the largest claim
       round(100 * r.largest_claim / NULLIF(r.incurred, 0), 1)             AS largest_claim_share_pct,
       CASE WHEN NOT r.credible                                                      THEN 'NOT CREDIBLE'
            WHEN r.commission_rate >  m.median_commission_rate
             AND r.loss_ratio_ex_storm > m.median_loss_ratio_ex_storm                THEN 'REVIEW: PAID MORE, LOSES MORE'
            WHEN r.commission_rate >  m.median_commission_rate                       THEN 'PAID MORE, PERFORMS'
            WHEN r.loss_ratio_ex_storm > m.median_loss_ratio_ex_storm                THEN 'WATCH: LOSES MORE'
            ELSE 'CORE' END                                                AS quadrant,
       corr(r.commission_rate, r.loss_ratio_ex_storm) OVER ()              AS rate_loss_correlation
FROM ratios AS r
CROSS JOIN medians AS m
JOIN silver.broker AS b
  ON b.broker_code = r.broker_code
ORDER BY CASE WHEN r.credible AND r.commission_rate > m.median_commission_rate
                   AND r.loss_ratio_ex_storm > m.median_loss_ratio_ex_storm THEN 0 ELSE 1 END,
         r.loss_ratio_ex_storm DESC;
