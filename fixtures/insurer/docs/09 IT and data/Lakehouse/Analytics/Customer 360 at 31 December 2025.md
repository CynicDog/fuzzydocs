---
title: Customer 360 at 31 December 2025
path: 09 IT and data/Lakehouse/Analytics/Customer 360 at 31 December 2025.sql
render: sql
dialect: spark
statement: select
author: Fionnuala Ward, Head of Customer Insight
date: 2026-01-12
audience: Customer Insight team; Kevin Lally, Head of Distribution; Shane Mullarkey, Data Governance Lead
---
-- =====================================================================================================================
-- Customer 360 at 31 December 2025, rebuilt from silver and set against gold.customer_360
--
-- Purpose   One row a customer at the year end: live policies, written premium on them, claims in five years,
--           complaints in two, tenure in whole years. gold.customer_360 holds the same measures and feeds the
--           renewal propensity model and the vulnerable-customer review; before the 2026 model refit we want to know
--           that its year-end snapshot agrees with silver, measure by measure, and where it does not.
-- Author    Fionnuala Ward, Head of Customer Insight
-- Date      2026-01-12
-- Server    KMDW01 (Spark SQL on Delta), read only
-- Reads     silver.customer, silver.policy, silver.claim, silver.complaint, gold.customer_360
--
-- Question  Does the gold customer view at 31 December 2025 tell the same story as silver, and which customers
--           (and how many euro of premium) sit on a disagreement?
--
-- Change log
--   2025-07-09  FW  First version at 30 June 2025: live policies and premium only.
--   2025-10-06  FW  Claims (five years, by occurrence) and complaints (two years, by receipt) added; tenure from
--                   customer_since.
--   2026-01-12  FW  Year-end run; comparison with gold.customer_360 and a disagreement band per customer.
--
-- Caveats   - Live means in force on the day: inception on or before 31 December 2025 and expiry after it. A
--             cancelled term ends on its cancellation date in silver.policy, so it drops out on its own.
--           - Claims reach the customer through the policy term they were made on, so a claim on a policy since
--             transferred to another customer stays with the customer who held the term.
--           - Larch-only customers carry an L prefix; a migrated customer keeps the legacy number (silver_policy load).
--           - Gold's tenure is rounded down at the snapshot date; ours is too, so a one-year gap is a real difference.
-- =====================================================================================================================

WITH as_at AS (
    SELECT DATE'2025-12-31' AS as_of_date
),
-- Live terms and their premium, per customer
live AS (
    SELECT p.customer_id,
           COUNT(*)                                     AS live_policies,
           SUM(p.gross_written_premium)                 AS live_gwp,
           COUNT(DISTINCT p.line_of_business)           AS live_lines
    FROM silver.policy AS p
    CROSS JOIN as_at AS a
    WHERE p.inception_date <= a.as_of_date
      AND p.expiry_date > a.as_of_date
    GROUP BY p.customer_id
),
-- Claims on any term the customer held, occurring in the five years to the snapshot
claims AS (
    SELECT p.customer_id,
           COUNT(DISTINCT c.claim_number)                                   AS claims_5y,
           SUM(CASE WHEN c.status IN ('OPEN', 'REOPENED') THEN 1 ELSE 0 END) AS open_claims
    FROM silver.claim AS c
    JOIN silver.policy AS p
      ON p.policy_number = c.policy_number
     AND p.term_seq = c.term_seq
    CROSS JOIN as_at AS a
    WHERE c.occurrence_date > add_months(a.as_of_date, -60)
      AND c.occurrence_date <= a.as_of_date
    GROUP BY p.customer_id
),
-- Complaints received in the two years to the snapshot, by the customer recorded on the complaint
complaints AS (
    SELECT k.customer_id,
           COUNT(*)                                                         AS complaints_2y,
           SUM(CASE WHEN k.outcome IN ('UPHELD', 'PARTLY_UPHELD') THEN 1 ELSE 0 END) AS upheld_2y
    FROM silver.complaint AS k
    JOIN silver.customer AS cu
      ON cu.customer_id = k.customer_id
    CROSS JOIN as_at AS a
    WHERE k.received_date > add_months(a.as_of_date, -24)
      AND k.received_date <= a.as_of_date
    GROUP BY k.customer_id
),
rebuilt AS (
    SELECT cu.customer_id,
           cu.party_type,
           cu.county,
           cu.vulnerable_flag,
           COALESCE(l.live_policies, 0)                                     AS live_policies,
           CAST(COALESCE(l.live_gwp, 0) AS DECIMAL(15,2))                   AS gross_written_premium,
           COALESCE(l.live_lines, 0)                                        AS live_lines,
           COALESCE(c.claims_5y, 0)                                         AS claims_5y,
           COALESCE(c.open_claims, 0)                                       AS open_claims,
           COALESCE(k.complaints_2y, 0)                                     AS complaints_2y,
           COALESCE(k.upheld_2y, 0)                                         AS upheld_2y,
           CAST(floor(months_between(a.as_of_date, cu.customer_since) / 12) AS INT) AS tenure_years
    FROM silver.customer AS cu
    CROSS JOIN as_at AS a
    LEFT JOIN live AS l        ON l.customer_id = cu.customer_id
    LEFT JOIN claims AS c      ON c.customer_id = cu.customer_id
    LEFT JOIN complaints AS k  ON k.customer_id = cu.customer_id
),
-- Silver against gold, customer by customer, with the first measure that disagrees
compared AS (
    SELECT r.customer_id, r.party_type, r.county, r.vulnerable_flag,
           r.live_policies,          g.live_policies          AS gold_live_policies,
           r.gross_written_premium,  g.gross_written_premium  AS gold_gwp,
           r.claims_5y,              g.claims_5y              AS gold_claims_5y,
           r.complaints_2y,          g.complaints_2y          AS gold_complaints_2y,
           r.tenure_years,           g.tenure_years           AS gold_tenure_years,
           CASE WHEN g.customer_id IS NULL                                 THEN 'MISSING FROM GOLD'
                WHEN r.live_policies <> g.live_policies                    THEN 'LIVE POLICIES'
                WHEN abs(r.gross_written_premium - g.gross_written_premium) > 1 THEN 'PREMIUM'
                WHEN r.claims_5y <> g.claims_5y                            THEN 'CLAIMS'
                WHEN r.complaints_2y <> g.complaints_2y                    THEN 'COMPLAINTS'
                WHEN r.tenure_years <> g.tenure_years                      THEN 'TENURE'
                ELSE 'AGREES' END                                          AS disagreement
    FROM rebuilt AS r
    LEFT JOIN gold.customer_360 AS g
      ON g.customer_id = r.customer_id
     AND g.as_of_date = DATE'2025-12-31'
    WHERE r.live_policies > 0
)
-- Each customer, with the size of the disagreement band it sits in, so the refit note can quote both from one run:
-- customers and live premium per band, and the band's share of all live premium
SELECT x.*,
       COUNT(*)                     OVER (PARTITION BY x.disagreement)                         AS customers_in_band,
       SUM(x.gross_written_premium) OVER (PARTITION BY x.disagreement)                         AS band_live_gwp,
       round(100 * SUM(x.gross_written_premium) OVER (PARTITION BY x.disagreement)
                 / SUM(x.gross_written_premium) OVER (), 1)                                    AS band_pct_of_live_gwp,
       SUM(CASE WHEN x.vulnerable_flag THEN 1 ELSE 0 END) OVER (PARTITION BY x.disagreement)   AS vulnerable_in_band,
       -- the premium-weighted rank inside the band: the review starts at the largest customers
       row_number() OVER (PARTITION BY x.disagreement ORDER BY x.gross_written_premium DESC)   AS rank_in_band
FROM compared AS x
ORDER BY CASE WHEN x.disagreement = 'AGREES' THEN 1 ELSE 0 END, x.disagreement, x.gross_written_premium DESC;
