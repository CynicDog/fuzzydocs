---
title: Complaints per thousand policies by broker
path: 10 Distribution and products/SQL/Insight/Complaints per thousand policies by broker.sql
render: sql
dialect: spark
statement: select
author: Méabh Corrigan, Distribution Analyst
date: 2026-01-22
audience: Kevin Lally, Head of Distribution; Eimear Gaskin, Head of Compliance
---
-- =====================================================================================================================
-- Complaints per thousand policies, 2025, by line and broker (direct as its own channel)
--
-- Purpose   Compliance reports complaints by category; Distribution needs them by who sold the policy. Under the
--           Insurance Distribution Directive the product oversight review asks whether a distributor's customers
--           complain more than the line's average, and the broker reviews in February will use this table. Each
--           complaint received in 2025 is placed on a policy term: through its claim where it has one, otherwise
--           on the complainant's term in the complaint's line in force on the day it was received.
-- Author    Méabh Corrigan, Distribution Analyst
-- Date      2026-01-22
-- Server    KMDW01 (Spark SQL on Delta), read only
-- Reads     silver.complaint, silver.claim, silver.policy, silver.broker, gold.complaints_sla
--
-- Question  Which brokers' customers complain more than the line's rate, about what, and are their complaints
--           upheld more often or handled late?
--
-- Change log
--   2025-07-21  MC  First version, first half 2025: claims complaints only, through the claim.
--   2025-10-13  MC  Non-claim complaints placed through the customer's term in the line; direct as a channel.
--   2026-01-22  MC  Full year; upheld share; 40-day breaches from gold.complaints_sla; rate against the line.
--
-- Caveats   - The denominator is policy terms in force at any time in 2025, by broker and line.
--           - The 14 complaints about the misdirected renewal notices (June) were about our print supplier, not the
--             broker; they are counted but flagged so a broker is not marked down for them.
--           - A complaint that cannot be placed on a term (no claim, no term in the line on the day) is shown
--             under 'UNPLACED'; there were few, mostly about quotes that never became policies.
-- =====================================================================================================================

WITH in_force AS (
    SELECT COALESCE(p.broker_code, 'DIRECT') AS channel, p.line_of_business, COUNT(*) AS terms
    FROM silver.policy AS p
    WHERE p.inception_date < DATE'2026-01-01'
      AND p.expiry_date >= DATE'2025-01-01'
    GROUP BY COALESCE(p.broker_code, 'DIRECT'), p.line_of_business
),
-- complaints with a claim: the claim's term
via_claim AS (
    SELECT k.complaint_reference, p.broker_code, p.line_of_business
    FROM silver.complaint AS k
    JOIN silver.claim AS c
      ON c.claim_number = k.claim_number
    JOIN silver.policy AS p
      ON p.policy_number = c.policy_number
     AND p.term_seq = c.term_seq
    WHERE k.received_date >= DATE'2025-01-01' AND k.received_date < DATE'2026-01-01'
),
-- complaints without a claim: the complainant's term in the same line in force on the day of receipt
via_customer AS (
    SELECT k.complaint_reference,
           max_by(p.broker_code, p.inception_date) AS broker_code,
           MIN(k.line_of_business)                 AS line_of_business
    FROM silver.complaint AS k
    JOIN silver.policy AS p
      ON p.customer_id = k.customer_id
     AND p.line_of_business = k.line_of_business
    WHERE k.claim_number IS NULL
      AND k.received_date >= DATE'2025-01-01' AND k.received_date < DATE'2026-01-01'
      AND k.received_date BETWEEN p.inception_date AND p.expiry_date
    GROUP BY k.complaint_reference
),
placed AS (
    SELECT k.complaint_reference, k.category, k.outcome,
           -- the broker of the term it was placed on; a placed complaint with no broker is direct business
           CASE WHEN COALESCE(vc.broker_code, vu.broker_code) IS NOT NULL THEN COALESCE(vc.broker_code, vu.broker_code)
                WHEN vc.complaint_reference IS NOT NULL OR vu.complaint_reference IS NOT NULL THEN 'DIRECT'
                ELSE 'UNPLACED' END                                       AS channel,
           COALESCE(vc.line_of_business, vu.line_of_business, k.line_of_business) AS line_of_business,
           COALESCE(s.breached_40_days, false)                           AS breached_40_days
    FROM silver.complaint AS k
    LEFT JOIN via_claim AS vc     ON vc.complaint_reference = k.complaint_reference
    LEFT JOIN via_customer AS vu  ON vu.complaint_reference = k.complaint_reference
    LEFT JOIN gold.complaints_sla AS s ON s.complaint_reference = k.complaint_reference
    WHERE k.received_date >= DATE'2025-01-01' AND k.received_date < DATE'2026-01-01'
),
by_channel AS (
    SELECT pl.channel,
           pl.line_of_business,
           COUNT(*)                                                         AS complaints,
           SUM(CASE WHEN pl.outcome IN ('UPHELD', 'PARTLY_UPHELD') THEN 1 ELSE 0 END) AS upheld,
           SUM(CASE WHEN pl.breached_40_days THEN 1 ELSE 0 END)             AS breached_40_days,
           SUM(CASE WHEN pl.category LIKE 'Data protection%' THEN 1 ELSE 0 END) AS supplier_breach_complaints,
           SUM(CASE WHEN pl.category LIKE 'Claims:%' THEN 1 ELSE 0 END)     AS claims_complaints
    FROM placed AS pl
    GROUP BY 1, 2
)
SELECT bc.line_of_business,
       bc.channel,
       b.broker_name,
       f.terms,
       bc.complaints,
       bc.claims_complaints,
       bc.supplier_breach_complaints,
       round(1000 * bc.complaints / NULLIF(f.terms, 0), 2)                                        AS per_1000_terms,
       round(1000 * SUM(bc.complaints) OVER (PARTITION BY bc.line_of_business)
                  / NULLIF(SUM(f.terms) OVER (PARTITION BY bc.line_of_business), 0), 2)           AS line_per_1000_terms,
       round(100 * bc.upheld / NULLIF(bc.complaints, 0), 1)                                       AS upheld_pct,
       bc.breached_40_days,
       CASE WHEN f.terms < 500 THEN 'SMALL BOOK'
            WHEN 1000 * (bc.complaints - bc.supplier_breach_complaints) / f.terms
                 > 1.5 * 1000 * SUM(bc.complaints) OVER (PARTITION BY bc.line_of_business)
                       / NULLIF(SUM(f.terms) OVER (PARTITION BY bc.line_of_business), 0) THEN 'ABOVE 1.5x LINE'
            ELSE 'IN LINE' END                                                                    AS flag
FROM by_channel AS bc
LEFT JOIN in_force AS f
  ON f.channel = bc.channel
 AND f.line_of_business = bc.line_of_business
LEFT JOIN silver.broker AS b
  ON b.broker_code = bc.channel
ORDER BY bc.line_of_business, 8 DESC;
