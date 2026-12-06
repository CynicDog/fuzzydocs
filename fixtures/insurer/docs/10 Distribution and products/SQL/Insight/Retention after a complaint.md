---
title: Retention after a complaint
path: 10 Distribution and products/SQL/Insight/Retention after a complaint.sql
render: sql
dialect: spark
statement: select
author: Fionnuala Ward, Head of Customer Insight
date: 2026-01-28
audience: Eimear Gaskin, Head of Compliance; Kevin Lally, Head of Distribution; Customer Insight team
---
-- =====================================================================================================================
-- Retention after a complaint, 2025, by outcome and by how long we took to answer
--
-- Purpose   Compliance measures complaints against the Consumer Protection Code timelines; nobody has measured
--           what a complaint does to the customer relationship. For each complaint received in 2025, the
--           complainant's terms in force on the day it arrived, and whether each was renewed when it reached expiry.
--           By outcome (upheld, partly upheld, not upheld) and by the time to the final response, against the
--           renewal rate of customers who did not complain. The hypothesis from the complaints team: a fast "not
--           upheld" keeps more customers than a slow "upheld".
-- Author    Fionnuala Ward, Head of Customer Insight
-- Date      2026-01-28
-- Server    KMDW01 (Spark SQL on Delta), read only
-- Reads     silver.complaint, silver.customer, silver.policy (the term in force and its next term)
--
-- Question  Does the outcome, or the speed, of a complaint decide whether the customer stays?
--
-- Change log
--   2025-11-03  FW  First version: complaints January to June 2025, renewal of the customer's terms by outcome.
--   2026-01-28  FW  Full year (terms expiring to 31 December 2025); response-time bands; the non-complainant
--                   baseline by line; vulnerable customers shown apart, for the vulnerable-customer review.
--
-- Caveats   - A term counts only if it reached expiry by 31 December 2025 after the complaint was received, and
--             only full annual terms; the next term is the same policy, term_seq one higher.
--           - Complaints still open at expiry are their own band ('open at expiry'), not counted as slow.
--           - The misdirected renewal notice complaints (June) are a category of their own and are kept in: they
--             are the clearest test of whether an apology keeps a customer.
-- =====================================================================================================================

WITH term_outcome AS (
    -- every full annual term reaching expiry in 2025, renewed or not
    SELECT p.policy_number, p.term_seq, p.customer_id, p.line_of_business, p.inception_date, p.expiry_date,
           n.policy_number IS NOT NULL AS renewed
    FROM silver.policy AS p
    LEFT JOIN silver.policy AS n
      ON n.policy_number = p.policy_number
     AND n.term_seq = p.term_seq + 1
    WHERE p.expiry_date >= DATE'2025-01-01' AND p.expiry_date < DATE'2026-01-01'
      AND months_between(p.expiry_date, p.inception_date) >= 11
),
complained AS (
    SELECT k.complaint_reference, k.outcome, k.category, cu.vulnerable_flag,
           t.policy_number, t.term_seq, t.line_of_business, t.renewed,
           CASE WHEN k.final_response_date IS NULL OR k.final_response_date > t.expiry_date THEN 'open at expiry'
                WHEN datediff(k.final_response_date, k.received_date) <= 14 THEN 'within 2 weeks'
                WHEN datediff(k.final_response_date, k.received_date) <= 56 THEN '2 to 8 weeks'
                ELSE 'over 8 weeks' END                                        AS response_band
    FROM silver.complaint AS k
    JOIN silver.customer AS cu
      ON cu.customer_id = k.customer_id
    JOIN term_outcome AS t
      ON t.customer_id = cu.customer_id
     AND k.received_date BETWEEN t.inception_date AND t.expiry_date
    WHERE k.received_date >= DATE'2025-01-01'
),
baseline AS (
    -- the same lines, customers with no complaint in 2025
    SELECT t.line_of_business, AVG(CASE WHEN t.renewed THEN 1 ELSE 0 END) AS baseline_rate
    FROM term_outcome AS t
    LEFT ANTI JOIN silver.complaint AS k
      ON k.customer_id = t.customer_id
     AND k.received_date >= DATE'2025-01-01'
    GROUP BY t.line_of_business
)
SELECT c.line_of_business,
       COALESCE(c.outcome, 'ALL OUTCOMES')                                         AS outcome,
       COALESCE(c.response_band, 'ALL')                                            AS response_band,
       COUNT(DISTINCT c.complaint_reference)                                       AS complaints,
       COUNT(*)                                                                    AS terms_at_expiry,
       round(100 * AVG(CASE WHEN c.renewed THEN 1 ELSE 0 END), 1)                  AS renewal_rate_pct,
       round(100 * MAX(b.baseline_rate), 1)                                        AS baseline_renewal_rate_pct,
       round(100 * (AVG(CASE WHEN c.renewed THEN 1 ELSE 0 END) - MAX(b.baseline_rate)), 1) AS pts_vs_baseline,
       round(100 * AVG(CASE WHEN c.vulnerable_flag AND c.renewed THEN 1
                            WHEN c.vulnerable_flag THEN 0 END), 1)                 AS vulnerable_renewal_rate_pct,
       SUM(CASE WHEN c.vulnerable_flag THEN 1 ELSE 0 END)                          AS vulnerable_terms
FROM complained AS c
JOIN baseline AS b
  ON b.line_of_business = c.line_of_business
GROUP BY GROUPING SETS ((c.line_of_business, c.outcome, c.response_band), (c.line_of_business, c.outcome), (c.line_of_business))
ORDER BY c.line_of_business, 2, 3;
