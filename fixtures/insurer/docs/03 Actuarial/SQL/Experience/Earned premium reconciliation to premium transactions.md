---
title: Earned exposure reconciliation - lakehouse earned premium against premium transactions
path: 03 Actuarial/SQL/Experience/Earned premium reconciliation to premium transactions.sql
render: sql
dialect: spark
statement: select
author: Sinéad Galvin, Pricing Analyst
date: 2026-01-07
audience: Dr Yusuf Adeyemi, Head of Pricing; Hannah Brophy, Actuarial Analyst; Brian Treacy, Financial Controller
facts:
  - portfolios.2025.motor.grossWrittenPremium
  - portfolios.2025.motor.insuranceRevenue
---
-- =====================================================================================================================
-- Kestrelmoor lakehouse (KMDW01): gold.earned_exposure against silver.premium_transaction, FY2025
--
-- Purpose   Before the year-end experience exhibits use gold.earned_exposure as their denominator, check that
--           its 2025 earned premium is what the premium transactions earn when spread day by day over each
--           term, line by line and term by term; and that each term's written premium in silver.policy equals
--           the sum of its transactions. Finance's insurance revenue is the ledger's figure; this is the
--           lakehouse agreeing with itself, which is what the actuarial work needs.
-- Author    Sinéad Galvin, Pricing Analyst, for Dr Yusuf Adeyemi, Head of Pricing
-- Date      2026-01-07
-- Server    KMDW01 (Spark SQL on Delta), pricing workspace
-- Reads     gold.earned_exposure, silver.premium_transaction, silver.policy
--
-- Question  Do frequency and loss ratio denominators rest on the premium actually written? A mid-term
--           adjustment or cancellation that the earning job misses shows up as a term whose earned premium
--           differs from its transactions'.
--
-- Method    - Each transaction (new business, renewal, mid-term adjustment, cancellation) earns evenly from its
--             effective date to the term's expiry; the part of that period inside 2025 is earned in 2025. A
--             cancellation is a negative transaction and un-earns the rest of the term the same way.
--           - 1/365ths on days, not months: the earning job uses days, and a month-based check would show
--             breaks on every term starting mid-month.
--           - Tolerance €1 per term for rounding of the monthly split; anything above is listed, largest first.
--           - Written check: silver.policy.gross_written_premium against the sum of the term's transactions.
--
-- Change log
--   2025-04-08  SG  First version, Q1 2025, motor only, after the Larch migration wave 1.
--   2026-01-07  SG  FY2025, all lines, written check added, term-level breaks.
--
-- Caveats   Larch-migrated terms carry their legacy transactions re-keyed; a term migrated mid-year has its
--           history in both source systems but once in silver. Levy is excluded (not premium).
-- =====================================================================================================================

WITH txn_earned AS (
    SELECT p.policy_number,
           p.term_seq,
           p.line_of_business,
           p.source_system,
           MAX(p.gross_written_premium)                                                      AS policy_gwp,
           SUM(t.gross_written_premium)                                                      AS transactions_gwp,
           SUM(t.gross_written_premium
               * greatest(0, datediff(least(p.expiry_date, DATE '2026-01-01'),
                                      greatest(t.effective_date, DATE '2025-01-01')))
               / NULLIF(datediff(p.expiry_date, t.effective_date), 0))                       AS transactions_earned_2025,
           SUM(CASE WHEN t.transaction_type = 'MA' THEN 1 ELSE 0 END)                        AS adjustments,
           SUM(CASE WHEN t.transaction_type = 'CN' THEN 1 ELSE 0 END)                        AS cancellations
    FROM silver.premium_transaction AS t
    JOIN silver.policy AS p
      ON p.policy_number = t.policy_number
     AND p.term_seq      = t.term_seq
    WHERE p.expiry_date > DATE '2025-01-01'
      AND p.inception_date < DATE '2026-01-01'
    GROUP BY p.policy_number, p.term_seq, p.line_of_business, p.source_system
),
lake_earned AS (
    SELECT e.policy_number, e.term_seq,
           SUM(e.earned_premium)                                                             AS earned_premium_2025,
           SUM(e.earned_exposure_years)                                                      AS earned_exposure_2025
    FROM gold.earned_exposure AS e
    WHERE e.month >= DATE '2025-01-01' AND e.month < DATE '2026-01-01'
    GROUP BY e.policy_number, e.term_seq
),
terms AS (
    SELECT x.policy_number, x.term_seq, x.line_of_business, x.source_system, x.adjustments, x.cancellations,
           x.policy_gwp, x.transactions_gwp, x.transactions_earned_2025,
           COALESCE(l.earned_premium_2025, 0)                                                AS lake_earned_2025,
           COALESCE(l.earned_premium_2025, 0) - x.transactions_earned_2025                   AS earned_difference,
           x.policy_gwp - x.transactions_gwp                                                 AS written_difference
    FROM txn_earned AS x
    LEFT JOIN lake_earned AS l
      ON l.policy_number = x.policy_number
     AND l.term_seq      = x.term_seq
)
-- 1. By line and source system: the totals and the count of terms that break
SELECT line_of_business,
       source_system,
       COUNT(*)                                                                              AS terms,
       ROUND(SUM(transactions_earned_2025), 0)                                               AS transactions_earned_2025,
       ROUND(SUM(lake_earned_2025), 0)                                                       AS lake_earned_2025,
       ROUND(SUM(earned_difference), 0)                                                      AS earned_difference,
       ROUND(SUM(earned_difference) / NULLIF(SUM(transactions_earned_2025), 0), 6)           AS earned_difference_share,
       SUM(CASE WHEN abs(earned_difference) > 1 THEN 1 ELSE 0 END)                           AS earned_breaks,
       SUM(CASE WHEN abs(earned_difference) > 1 AND (adjustments > 0 OR cancellations > 0) THEN 1 ELSE 0 END)
                                                                                             AS earned_breaks_with_mta_or_cancellation,
       SUM(CASE WHEN abs(written_difference) > 1 THEN 1 ELSE 0 END)                          AS written_breaks
FROM terms
GROUP BY line_of_business, source_system
ORDER BY line_of_business, source_system;

-- 2. Exposure check, for Data Governance (Shane Mullarkey's team) to trace: terms whose 2025 earned exposure
--    years differ by more than 1% from their days on risk in 2025. A cancelled term earns less exposure than its
--    dates suggest, which is right and is shown; anything else is the earning job, largest premium first.
SELECT p.policy_number, p.term_seq, p.line_of_business, p.inception_date, p.expiry_date,
       ROUND(SUM(e.earned_premium), 2)                                                       AS lake_earned_2025,
       ROUND(MAX(p.gross_written_premium), 2)                                                AS policy_gwp,
       COUNT(DISTINCT e.month)                                                               AS months_earned_2025,
       ROUND(SUM(e.earned_exposure_years) * 365.0
             / NULLIF(datediff(least(p.expiry_date, DATE '2026-01-01'),
                               greatest(p.inception_date, DATE '2025-01-01')), 0), 4)        AS exposure_to_days_ratio,
       MAX(cn.cancelled_from)                                                                AS cancelled_from
FROM gold.earned_exposure AS e
JOIN silver.policy AS p
  ON p.policy_number = e.policy_number
 AND p.term_seq      = e.term_seq
LEFT JOIN (SELECT t.policy_number, t.term_seq, MIN(t.effective_date) AS cancelled_from
           FROM silver.premium_transaction AS t
           WHERE t.transaction_type = 'CN'
           GROUP BY t.policy_number, t.term_seq) AS cn
  ON cn.policy_number = p.policy_number
 AND cn.term_seq      = p.term_seq
WHERE e.month >= DATE '2025-01-01' AND e.month < DATE '2026-01-01'
GROUP BY p.policy_number, p.term_seq, p.line_of_business, p.inception_date, p.expiry_date
HAVING abs(SUM(e.earned_exposure_years) * 365.0
           / NULLIF(datediff(least(p.expiry_date, DATE '2026-01-01'),
                             greatest(p.inception_date, DATE '2025-01-01')), 0) - 1) > 0.01
ORDER BY MAX(p.gross_written_premium) DESC
LIMIT 200;
