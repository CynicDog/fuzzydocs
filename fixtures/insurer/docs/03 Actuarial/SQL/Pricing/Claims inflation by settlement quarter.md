---
title: Claims inflation - average settled severity by quarter of settlement
path: 03 Actuarial/SQL/Pricing/Claims inflation by settlement quarter.sql
render: sql
dialect: spark
statement: select
author: Tadhg Ó Murchú, Senior Pricing Analyst
date: 2025-06-10
audience: Dr Yusuf Adeyemi, Head of Pricing
---
-- =====================================================================================================================
-- Kestrelmoor lakehouse (KMDW01): average settled severity by quarter of settlement and line, and its trend
--
-- Purpose   The claims inflation evidence for the motor pricing review and the household rate review: the
--           average indemnity paid on claims settled in each quarter since 2022, by line and, for motor, by
--           damage and injury, with the year-on-year change and a fitted annual trend.
-- Author    Tadhg Ó Murchú, Senior Pricing Analyst, for Dr Yusuf Adeyemi, Head of Pricing
-- Date      2025-06-10
-- Server    KMDW01 (Spark SQL on Delta), pricing workspace
-- Reads     silver.claim, silver.claim_payment
--
-- Question  How fast are repair, courtesy car and injury costs rising? The repairers' price list rose in the
--           spring, and the review needs one trend figure per line to project 2024 experience to the 2026
--           rating period, and to show the Board it is not just the 2025 mix.
--
-- Method    - Settled severity: the sum of indemnity payments (payment type IN) on a claim closed in the
--             quarter, over claims with a positive indemnity paid. Expenses (EX) are left out: they follow
--             handling and legal costs, a different index. A reopened claim is excluded until it closes again.
--           - By quarter of settlement, not of accident: settlement is when today's prices are paid, which is
--             what claims inflation means for the rating period. The catch is that a shift in mix towards slower,
--             larger claims looks like inflation, so injury and damage are shown apart.
--           - Claims settled at €250,000 or more are excluded from the averages: two large injury settlements in
--             a quarter would otherwise read as inflation. They are priced through the large loss loading.
--           - The fitted trend is the least-squares slope of the log of the quarterly average on the quarter
--             index (covariance over variance), weighted equally by quarter; exp(4 x slope) - 1 is annual.
--
-- Change log
--   2024-05-28  TÓM  First version, motor own damage only, by year of settlement.
--   2025-06-10  TÓM  By quarter; all lines; damage and injury split; €250,000 cap; fitted annual trend.
--
-- Caveats   Quarter 2025 Q2 is to 31 May. Storm Fennick's household settlements are excluded (they cluster in
--           2025 Q1 and are smaller than attritional claims, which would show household deflation).
-- =====================================================================================================================

WITH settled AS (
    SELECT c.claim_number,
           c.line_of_business,
           CASE WHEN c.line_of_business <> 'MOT' THEN 'All'
                WHEN c.cause = 'TPBI' THEN 'Injury'
                ELSE 'Damage' END                                                   AS claim_type,
           date_trunc('QUARTER', c.closed_date)                                     AS settlement_quarter,
           SUM(CASE WHEN pay.payment_type = 'IN' THEN pay.amount ELSE 0 END)        AS indemnity_paid,
           SUM(CASE WHEN pay.payment_type = 'EX' THEN pay.amount ELSE 0 END)        AS expenses_paid,
           MAX(pay.payment_date)                                                    AS last_payment_date
    FROM silver.claim AS c
    JOIN silver.claim_payment AS pay
      ON pay.claim_number = c.claim_number
    WHERE c.status = 'CL'
      AND c.closed_date >= DATE '2022-01-01' AND c.closed_date <= DATE '2025-05-31'
      AND COALESCE(c.event_code, '') <> 'STORM-FENNICK'
    GROUP BY c.claim_number, c.line_of_business,
             CASE WHEN c.line_of_business <> 'MOT' THEN 'All' WHEN c.cause = 'TPBI' THEN 'Injury' ELSE 'Damage' END,
             date_trunc('QUARTER', c.closed_date)
),
quarters AS (
    SELECT line_of_business,
           claim_type,
           settlement_quarter,
           COUNT(*)                                                                 AS claims_settled,
           AVG(indemnity_paid)                                                      AS average_settled,
           percentile_approx(indemnity_paid, 0.5)                                   AS median_settled,
           AVG(expenses_paid)                                                       AS average_expenses,
           -- the quarter index from 2022 Q1 = 0, for the trend fit
           (year(settlement_quarter) - 2022) * 4 + quarter(settlement_quarter) - 1  AS q_index
    FROM settled
    WHERE indemnity_paid > 0
      AND indemnity_paid < 250000
    GROUP BY line_of_business, claim_type, settlement_quarter
)
SELECT line_of_business,
       claim_type,
       CAST(settlement_quarter AS DATE)                                             AS settlement_quarter,
       claims_settled,
       ROUND(average_settled, 0)                                                    AS average_settled,
       ROUND(median_settled, 0)                                                     AS median_settled,
       ROUND(average_expenses, 0)                                                   AS average_expenses,
       ROUND(average_settled / lag(average_settled, 4)
                 OVER (PARTITION BY line_of_business, claim_type ORDER BY settlement_quarter) - 1, 4)
                                                                                    AS change_on_same_quarter_last_year,
       -- four-quarter rolling average, claim-weighted, to smooth the quarter-end payment runs
       ROUND(SUM(average_settled * claims_settled) OVER (PARTITION BY line_of_business, claim_type ORDER BY settlement_quarter
                                                    ROWS BETWEEN 3 PRECEDING AND CURRENT ROW)
             / SUM(claims_settled) OVER (PARTITION BY line_of_business, claim_type ORDER BY settlement_quarter
                                                    ROWS BETWEEN 3 PRECEDING AND CURRENT ROW), 0) AS rolling_4q_average,
       ROUND(exp(4 * covar_pop(q_index, ln(average_settled)) OVER (PARTITION BY line_of_business, claim_type)
                   / var_pop(q_index) OVER (PARTITION BY line_of_business, claim_type)) - 1, 4)                               AS fitted_annual_trend
FROM quarters
ORDER BY line_of_business, claim_type, settlement_quarter;
