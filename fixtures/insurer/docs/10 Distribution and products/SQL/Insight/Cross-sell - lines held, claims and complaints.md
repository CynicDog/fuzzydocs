---
title: Cross-sell - lines held, claims and complaints
path: 10 Distribution and products/SQL/Insight/Cross-sell - lines held, claims and complaints.sql
render: sql
dialect: spark
statement: select
author: Fionnuala Ward, Head of Customer Insight
date: 2025-11-18
audience: Kevin Lally, Head of Distribution; Customer Insight team
---
-- =====================================================================================================================
-- Cross-sell: customers by the number of lines they hold, with their claims and complaints
--
-- Purpose   The 2026 plan assumes direct customers who hold motor and household with us cost less to keep and
--           claim no more than single-line customers. Before Distribution builds the motor-to-home campaign on that
--           assumption, test it on our own book: customers by lines held at 31 October 2025, their premium, the
--           covers they buy, their claim frequency over the year and their complaint rate.
-- Author    Fionnuala Ward, Head of Customer Insight
-- Date      2025-11-18
-- Server    KMDW01 (Spark SQL on Delta), read only
-- Reads     silver.customer, silver.policy, silver.policy_coverage, silver.claim, silver.complaint
--
-- Question  Do multi-line customers claim and complain less per customer than single-line ones, and how many
--           single-line customers could we lawfully approach?
--
-- Change log
--   2025-06-23  FW  First version: lines held and premium, households only.
--   2025-11-18  FW  Claims and complaints over the twelve months to 31 October; covers per term; the eligible
--                   pool (marketing consent, not vulnerable, no complaint open), at Nuala Freyne's request.
--
-- Caveats   - Lines held counts portfolios with a live term, not policies: two cars on two motor policies is one line.
--           - Commercial customers are kept apart (party_type) because a landlord with five property policies is not
--             a cross-sell story.
--           - Frequency here is claims per customer, not per exposure year; multi-line customers carry more
--             exposure, so a per-customer rate that is no higher is already a good sign.
--           - The eligible pool is a count only. Names are drawn by the campaign tool against consent on the day.
-- =====================================================================================================================

WITH live_terms AS (
    SELECT p.customer_id, p.policy_number, p.term_seq, p.line_of_business, p.gross_written_premium
    FROM silver.policy AS p
    WHERE p.inception_date <= DATE'2025-10-31'
      AND p.expiry_date > DATE'2025-10-31'
),
covers AS (
    SELECT v.policy_number, v.term_seq, COUNT(*) AS covers
    FROM silver.policy_coverage AS v
    JOIN silver.policy AS p
      ON p.policy_number = v.policy_number
     AND p.term_seq = v.term_seq
    WHERE p.inception_date <= DATE'2025-10-31'
      AND p.expiry_date > DATE'2025-10-31'
    GROUP BY v.policy_number, v.term_seq
),
holdings AS (
    SELECT l.customer_id,
           COUNT(DISTINCT l.line_of_business)                      AS lines_held,
           concat_ws('+', sort_array(collect_set(l.line_of_business))) AS line_mix,
           SUM(l.gross_written_premium)                            AS gwp,
           AVG(cv.covers)                                          AS covers_per_term
    FROM live_terms AS l
    LEFT JOIN covers AS cv
      ON cv.policy_number = l.policy_number
     AND cv.term_seq = l.term_seq
    GROUP BY l.customer_id
),
claims_12m AS (
    SELECT p.customer_id, COUNT(*) AS claims
    FROM silver.claim AS c
    JOIN silver.policy AS p
      ON p.policy_number = c.policy_number
     AND p.term_seq = c.term_seq
    WHERE c.occurrence_date > DATE'2024-10-31' AND c.occurrence_date <= DATE'2025-10-31'
    GROUP BY p.customer_id
),
complaints_12m AS (
    SELECT k.customer_id,
           COUNT(*)                                                   AS complaints,
           SUM(CASE WHEN k.final_response_date IS NULL THEN 1 ELSE 0 END) AS complaints_open
    FROM silver.complaint AS k
    WHERE k.received_date > DATE'2024-10-31' AND k.received_date <= DATE'2025-10-31'
    GROUP BY k.customer_id
),
profile AS (
    SELECT cu.customer_id, cu.party_type, cu.vulnerable_flag, cu.marketing_consent,
           h.lines_held, h.line_mix, h.gwp, h.covers_per_term,
           COALESCE(cl.claims, 0)          AS claims,
           COALESCE(k.complaints, 0)       AS complaints,
           COALESCE(k.complaints_open, 0)  AS complaints_open
    FROM silver.customer AS cu
    JOIN holdings AS h         ON h.customer_id = cu.customer_id
    LEFT JOIN claims_12m AS cl ON cl.customer_id = cu.customer_id
    LEFT JOIN complaints_12m AS k ON k.customer_id = cu.customer_id
)
-- Two cuts in one pass (GROUPING SETS): by lines-held band, and by the exact line mix. The eligible pool is the
-- single-line private customers with consent, not flagged vulnerable and with no complaint open.
SELECT f.party_type,
       CASE WHEN grouping(f.line_mix) = 0 THEN 'LINE MIX' ELSE 'LINES HELD' END     AS cut,
       CASE WHEN f.lines_held >= 3 THEN '3+' ELSE CAST(f.lines_held AS STRING) END  AS lines_held_band,
       f.line_mix,
       COUNT(*)                                                                    AS customers,
       round(AVG(f.gwp), 2)                                                        AS avg_premium,
       round(AVG(f.covers_per_term), 2)                                            AS avg_covers_per_term,
       round(SUM(f.claims) / COUNT(*), 3)                                          AS claims_per_customer,
       round(1000 * SUM(f.complaints) / COUNT(*), 1)                               AS complaints_per_1000,
       round(100 * AVG(CASE WHEN f.claims > 0 THEN 1 ELSE 0 END), 1)               AS pct_with_a_claim,
       round(100 * AVG(CASE WHEN f.vulnerable_flag THEN 1 ELSE 0 END), 1)          AS pct_vulnerable,
       SUM(CASE WHEN f.lines_held = 1 AND f.party_type = 'P' AND f.marketing_consent
                 AND NOT f.vulnerable_flag AND f.complaints_open = 0 THEN 1 ELSE 0 END) AS eligible_for_campaign
FROM profile AS f
GROUP BY GROUPING SETS (
    (f.party_type, CASE WHEN f.lines_held >= 3 THEN '3+' ELSE CAST(f.lines_held AS STRING) END),
    (f.party_type, CASE WHEN f.lines_held >= 3 THEN '3+' ELSE CAST(f.lines_held AS STRING) END, f.line_mix)
)
ORDER BY 1, 2 DESC, 3, 5 DESC;
