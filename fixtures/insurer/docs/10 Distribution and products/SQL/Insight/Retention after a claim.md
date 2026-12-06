---
title: Retention after a claim
path: 10 Distribution and products/SQL/Insight/Retention after a claim.sql
render: sql
dialect: spark
statement: select
author: Tadhg Conneely, Insight Analyst
date: 2026-01-26
audience: Fionnuala Ward, Head of Customer Insight; Ronan Tierney, Chief Claims Officer
---
-- =====================================================================================================================
-- Retention after a claim: renewal rate of terms expiring in 2025, with and without a claim, by line
--
-- Purpose   Claims is the moment of truth, and the Cork restructuring (September 2025) promised it would not cost
--           us customers. This measures it: of the annual terms that reached expiry in 2025, how many were followed
--           by a next term on the same policy, split by whether the expiring term had a claim, how big it was and
--           whether it was still open when renewal came. Claims experience is read at the month end before expiry,
--           which is what the customer knew when the renewal notice arrived.
-- Author    Tadhg Conneely, Insight Analyst, for Fionnuala Ward
-- Date      2026-01-26
-- Server    KMDW01 (Spark SQL on Delta), read only
-- Reads     silver.policy (twice: the expiring term and the next term), silver.claim, silver.claim_financial
--
-- Question  How much lower is renewal after a claim, line by line, and is it the size of the claim or an open claim
--           at renewal that loses the customer?
--
-- Change log
--   2025-04-14  TC  First version, motor only, terms expiring in Q1 2025.
--   2025-09-01  TC  All lines; claim size bands from claim_financial at the month end before expiry.
--   2026-01-26  TC  Full year 2025; open-at-renewal segment; before and after the claims restructuring (expiry
--                   before or from 1 October 2025).
--
-- Caveats   - The next term is the same policy_number with term_seq one higher and inception within 30 days of the
--             expiry; a customer who left and came back on a new policy number counts as lost.
--           - Only full annual terms (eleven months or more) are in the denominator: a term cut short is a
--             cancellation, not a renewal decision, and is in the premium leakage query instead.
--           - Terms expiring after 31 December 2025 are not here; December expiries may still be in the 30-day grace.
-- =====================================================================================================================

WITH expiring AS (
    SELECT p.policy_number, p.term_seq, p.line_of_business, p.expiry_date, p.gross_written_premium,
           n.term_seq IS NOT NULL                                   AS renewed,
           n.gross_written_premium / NULLIF(p.gross_written_premium, 0) - 1 AS premium_change
    FROM silver.policy AS p
    LEFT JOIN silver.policy AS n
      ON n.policy_number = p.policy_number
     AND n.term_seq = p.term_seq + 1
     AND n.inception_date BETWEEN p.expiry_date AND date_add(p.expiry_date, 30)
    WHERE p.expiry_date >= DATE'2025-01-01' AND p.expiry_date < DATE'2026-01-01'
      AND months_between(p.expiry_date, p.inception_date) >= 11
),
term_claims AS (
    -- the claims of each expiring term, valued at the month end before its expiry
    SELECT e.policy_number, e.term_seq,
           COUNT(*)                                                        AS claims,
           SUM(f.incurred)                                                 AS incurred,
           MAX(CASE WHEN c.closed_date IS NULL OR c.closed_date > e.expiry_date THEN 1 ELSE 0 END) AS open_at_renewal
    FROM expiring AS e
    JOIN silver.claim AS c
      ON c.policy_number = e.policy_number
     AND c.term_seq = e.term_seq
    JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date = last_day(add_months(e.expiry_date, -1))
    GROUP BY e.policy_number, e.term_seq
),
segmented AS (
    SELECT e.line_of_business, e.renewed, e.premium_change,
           CASE WHEN e.expiry_date < DATE'2025-10-01' THEN 'before restructuring' ELSE 'after restructuring' END AS period,
           CASE WHEN k.claims IS NULL                THEN '1 no claim'
                WHEN k.open_at_renewal = 1           THEN '5 claim open at renewal'
                WHEN COALESCE(k.incurred, 0) <= 0    THEN '2 claim closed at nil'
                WHEN k.incurred < 2500               THEN '3 claim under 2,500'
                ELSE '4 claim 2,500 and over' END                            AS claim_segment
    FROM expiring AS e
    LEFT JOIN term_claims AS k
      ON k.policy_number = e.policy_number
     AND k.term_seq = e.term_seq
)
SELECT s.line_of_business,
       s.claim_segment,
       s.period,
       COUNT(*)                                                                    AS terms_expiring,
       SUM(CASE WHEN s.renewed THEN 1 ELSE 0 END)                                  AS renewed,
       round(100 * AVG(CASE WHEN s.renewed THEN 1 ELSE 0 END), 1)                  AS renewal_rate_pct,
       round(100 * AVG(CASE WHEN s.renewed THEN s.premium_change END), 1)          AS avg_premium_change_on_renewal_pct,
       -- points against the no-claim renewal rate of the same line and period
       round(100 * (AVG(CASE WHEN s.renewed THEN 1 ELSE 0 END)
                    - first_value(AVG(CASE WHEN s.renewed THEN 1 ELSE 0 END))
                        OVER (PARTITION BY s.line_of_business, s.period ORDER BY s.claim_segment)), 1) AS pts_vs_no_claim
FROM segmented AS s
GROUP BY s.line_of_business, s.claim_segment, s.period
ORDER BY s.line_of_business, s.period DESC, s.claim_segment;
