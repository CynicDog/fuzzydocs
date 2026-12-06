---
title: Policy lifetime value by inception cohort
path: 10 Distribution and products/SQL/Insight/Policy lifetime value by inception cohort.sql
render: sql
dialect: spark
statement: select
author: Tadhg Conneely, Insight Analyst
date: 2026-01-14
audience: Fionnuala Ward, Head of Customer Insight; Dr Yusuf Adeyemi, Head of Pricing
---
-- =====================================================================================================================
-- Policy lifetime value by first-inception cohort, 2021 to 2025, to 31 December 2025
--
-- Purpose   What a policy has been worth to us since it was first written: premium booked on all its terms, less
--           commission paid on them, less claims paid and still reserved on claims made under them. By the year the
--           policy first incepted and its line, so Pricing can see whether the 2021 and 2022 cohorts that were
--           bought on introductory rates ever paid back, and the plan can use a value per new policy by line
--           instead of the flat figure in the 2025 plan.
-- Author    Tadhg Conneely, Insight Analyst, for Fionnuala Ward
-- Date      2026-01-14
-- Server    KMDW01 (Spark SQL on Delta), read only
-- Reads     silver.policy, silver.premium_transaction, silver.claim, silver.claim_payment,
--           silver.claim_reserve_movement
--
-- Question  Per first-inception cohort and line, what is a policy worth to date, how many terms does it survive,
--           and how much of the value is still sitting in outstanding reserves?
--
-- Change log
--   2025-05-20  TC  First version: premium less paid claims, motor and household only.
--   2025-09-29  TC  Commission from premium transactions; all lines; outstanding case reserve from the latest
--                   reserve movement of each type.
--   2026-01-14  TC  Year-end run; terms survived and the value per policy-year; Storm Fennick split out.
--
-- Caveats   - No expenses other than commission, no investment income, no discounting: this is a contribution, not
--             a profit, and it is what Pricing asked for.
--           - The cohort is the year of the earliest inception_date on silver.policy for the policy number. Larch
--             terms of a migrated policy continue its legacy term sequence (silver_policy load), so cohorts hold.
--           - Outstanding is the latest new_reserve per claim and reserve type; IBNR is not here, so the youngest
--             cohort looks better than it will.
-- =====================================================================================================================

-- Everything is built per policy term and joined to the term on its full key; the policy is the sum of its terms.
WITH premium AS (
    SELECT t.policy_number, t.term_seq,
           SUM(t.gross_written_premium)  AS gwp,
           SUM(t.commission)             AS commission
    FROM silver.premium_transaction AS t
    WHERE t.transaction_date <= DATE'2025-12-31'
    GROUP BY t.policy_number, t.term_seq
),
paid AS (
    SELECT c.policy_number, c.term_seq,
           SUM(cp.amount)                                                             AS paid,
           SUM(CASE WHEN c.event_code = 'STORM-FENNICK' THEN cp.amount ELSE 0 END)    AS storm_paid
    FROM silver.claim AS c
    JOIN silver.claim_payment AS cp
      ON cp.claim_number = c.claim_number
    WHERE cp.payment_date <= DATE'2025-12-31'
    GROUP BY c.policy_number, c.term_seq
),
outstanding AS (
    -- the latest reserve of each type on each claim, summed to the term
    SELECT c.policy_number, c.term_seq, SUM(m.new_reserve) AS outstanding
    FROM silver.claim AS c
    JOIN (SELECT r.claim_number, r.reserve_type, r.new_reserve,
                 row_number() OVER (PARTITION BY r.claim_number, r.reserve_type
                                    ORDER BY r.movement_date DESC, r.movement_seq DESC) AS rn
          FROM silver.claim_reserve_movement AS r
          WHERE r.movement_date <= DATE'2025-12-31') AS m
      ON m.claim_number = c.claim_number
    WHERE m.rn = 1
    GROUP BY c.policy_number, c.term_seq
),
term_value AS (
    SELECT p.policy_number, p.term_seq, p.line_of_business, p.inception_date, p.expiry_date,
           year(MIN(p.inception_date) OVER (PARTITION BY p.policy_number))                    AS cohort_year,
           datediff(least(p.expiry_date, DATE'2025-12-31'), p.inception_date) / 365.25        AS policy_years,
           COALESCE(pr.gwp, 0)          AS gwp,
           COALESCE(pr.commission, 0)   AS commission,
           COALESCE(pd.paid, 0)         AS paid,
           COALESCE(pd.storm_paid, 0)   AS storm_paid,
           COALESCE(o.outstanding, 0)   AS outstanding
    FROM silver.policy AS p
    LEFT JOIN premium AS pr
      ON pr.policy_number = p.policy_number AND pr.term_seq = p.term_seq
    LEFT JOIN paid AS pd
      ON pd.policy_number = p.policy_number AND pd.term_seq = p.term_seq
    LEFT JOIN outstanding AS o
      ON o.policy_number = p.policy_number AND o.term_seq = p.term_seq
    WHERE p.inception_date <= DATE'2025-12-31'
),
value AS (
    SELECT tv.policy_number,
           MIN(tv.cohort_year)                          AS cohort_year,
           MIN(tv.line_of_business)                     AS line_of_business,
           COUNT(*)                                     AS terms,
           MAX(tv.expiry_date) > DATE'2025-12-31'       AS still_live,
           SUM(tv.policy_years)                         AS policy_years,
           SUM(tv.gwp)                                  AS gwp,
           SUM(tv.commission)                           AS commission,
           SUM(tv.paid)                                 AS paid,
           SUM(tv.storm_paid)                           AS storm_paid,
           SUM(tv.outstanding)                          AS outstanding,
           SUM(tv.gwp - tv.commission - tv.paid - tv.outstanding) AS lifetime_value
    FROM term_value AS tv
    GROUP BY tv.policy_number
)
SELECT v.cohort_year,
       v.line_of_business,
       COUNT(*)                                                                AS policies,
       round(AVG(v.terms), 2)                                                  AS avg_terms,
       round(100 * AVG(CASE WHEN v.still_live THEN 1 ELSE 0 END), 1)           AS pct_still_live,
       SUM(v.gwp)                                                              AS gwp,
       SUM(v.commission)                                                       AS commission,
       SUM(v.paid)                                                             AS paid,
       SUM(v.outstanding)                                                      AS outstanding,
       SUM(v.lifetime_value)                                                   AS lifetime_value,
       round(SUM(v.lifetime_value) / COUNT(*), 2)                              AS value_per_policy,
       round(SUM(v.lifetime_value) / NULLIF(SUM(v.policy_years), 0), 2)        AS value_per_policy_year,
       round(100 * SUM(v.lifetime_value) / NULLIF(SUM(v.gwp), 0), 1)           AS value_margin_pct,
       round(100 * SUM(v.outstanding) / NULLIF(SUM(v.paid) + SUM(v.outstanding), 0), 1) AS pct_of_claims_unpaid,
       round(SUM(v.lifetime_value + v.storm_paid) / COUNT(*), 2)               AS value_per_policy_ex_storm_paid,
       -- the same cohort's value per policy against the previous cohort of the line
       round(SUM(v.lifetime_value) / COUNT(*)
             - LAG(SUM(v.lifetime_value) / COUNT(*)) OVER (PARTITION BY v.line_of_business ORDER BY v.cohort_year), 2)
                                                                               AS change_on_prior_cohort
FROM value AS v
WHERE v.cohort_year >= 2021
GROUP BY v.cohort_year, v.line_of_business
ORDER BY v.line_of_business, v.cohort_year;
