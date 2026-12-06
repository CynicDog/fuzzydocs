---
title: Earned premium against incurred by county
path: 10 Distribution and products/SQL/Insight/Earned premium against incurred by county.sql
render: sql
dialect: spark
statement: select
author: Tadhg Conneely, Insight Analyst
date: 2026-01-19
audience: Fionnuala Ward, Head of Customer Insight; Dr Yusuf Adeyemi, Head of Pricing; Rachel Dempsey, Risk Analyst
---
-- =====================================================================================================================
-- Earned premium against incurred claims by county and line, accident year 2025, at 31 December 2025
--
-- Purpose   Pricing's county relativities were last set on 2023 data. Before the 2026 household and motor rate
--           review, a county loss ratio on 2025 earned premium: with and without Storm Fennick, with large claims
--           capped at the gold.large_claims threshold so one fire does not move a small county, and on two
--           geographic bases, because the earned premium sits on the policyholder's county and the claim records
--           the county where the loss happened.
-- Author    Tadhg Conneely, Insight Analyst
-- Date      2026-01-19
-- Server    KMDW01 (Spark SQL on Delta), read only
-- Reads     gold.earned_exposure, gold.large_claims, silver.claim, silver.claim_financial
--
-- Question  Which counties earn their claims and which do not, once the storm and the large losses are set aside?
--
-- Change log
--   2025-07-28  TC  First version, half year: incurred by the claim's county over earned premium by county.
--   2025-10-20  TC  Claims placed on the earned exposure row of their policy term and month of occurrence, so the
--                   two sides share one county; loss-county basis kept alongside for comparison.
--   2026-01-19  TC  Year end; large claims capped at EUR 250,000; storm excluded; frequency on exposure.
--
-- Caveats   - Claims are placed on gold.earned_exposure by policy term and the month of occurrence (the month of the
--             occurrence date is the exposure month); a claim on a term with no exposure row that month (occurred
--             after a mid-term cancellation, mostly) falls out of the exposure basis and is counted in unplaced.
--           - Incurred at the 31 December 2025 month end, case reserves only, no IBNR.
--           - Marine is not by county (Netherlands branch) and is left out.
-- =====================================================================================================================

WITH earned AS (
    SELECT e.county, e.line_of_business,
           SUM(e.earned_premium)          AS earned_premium,
           SUM(e.earned_exposure_years)   AS exposure_years
    FROM gold.earned_exposure AS e
    WHERE e.month >= DATE'2025-01-01' AND e.month < DATE'2026-01-01'
      AND e.line_of_business <> 'MAR'
    GROUP BY e.county, e.line_of_business
),
claims AS (
    SELECT c.claim_number,
           c.line_of_business,
           c.county                                                   AS loss_county,
           e.county                                                   AS exposure_county,
           f.incurred,
           CASE WHEN lc.claim_number IS NOT NULL THEN least(f.incurred, 250000) ELSE f.incurred END AS incurred_capped,
           COALESCE(c.event_code, '') = 'STORM-FENNICK'               AS storm
    FROM silver.claim AS c
    JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date = DATE'2025-12-31'
    LEFT JOIN gold.earned_exposure AS e
      ON e.policy_number = c.policy_number
     AND e.term_seq = c.term_seq
     AND e.month = trunc(c.occurrence_date, 'MM')
    LEFT JOIN gold.large_claims AS lc
      ON lc.claim_number = c.claim_number
    WHERE c.occurrence_date >= DATE'2025-01-01' AND c.occurrence_date < DATE'2026-01-01'
      AND c.line_of_business <> 'MAR'
),
on_exposure AS (
    SELECT cl.exposure_county AS county, cl.line_of_business,
           COUNT(*)                                                               AS claims,
           SUM(CASE WHEN NOT cl.storm THEN 1 ELSE 0 END)                          AS claims_ex_storm,
           SUM(cl.incurred)                                                       AS incurred,
           SUM(CASE WHEN NOT cl.storm THEN cl.incurred_capped ELSE 0 END)         AS incurred_ex_storm_capped
    FROM claims AS cl
    WHERE cl.exposure_county IS NOT NULL
    GROUP BY cl.exposure_county, cl.line_of_business
),
on_loss AS (
    SELECT cl.loss_county AS county, cl.line_of_business,
           SUM(cl.incurred)                                                       AS incurred_loss_basis,
           SUM(CASE WHEN cl.exposure_county IS NULL THEN 1 ELSE 0 END)            AS unplaced_claims
    FROM claims AS cl
    GROUP BY cl.loss_county, cl.line_of_business
)
SELECT ea.county,
       ea.line_of_business,
       round(ea.exposure_years, 1)                                                AS exposure_years,
       ea.earned_premium,
       ox.claims,
       ox.incurred,
       round(100 * ox.incurred / NULLIF(ea.earned_premium, 0), 1)                 AS loss_ratio_pct,
       round(100 * ox.incurred_ex_storm_capped / NULLIF(ea.earned_premium, 0), 1) AS loss_ratio_ex_storm_capped_pct,
       round(100 * ox.claims_ex_storm / NULLIF(ea.exposure_years, 0), 2)          AS frequency_ex_storm_per_100,
       ol.incurred_loss_basis,
       round(100 * ol.incurred_loss_basis / NULLIF(ea.earned_premium, 0), 1)      AS loss_ratio_loss_county_pct,
       ol.unplaced_claims,
       -- the county's ex-storm capped loss ratio against the line's: the relativity Pricing will compare
       round((ox.incurred_ex_storm_capped / NULLIF(ea.earned_premium, 0))
             / NULLIF(SUM(ox.incurred_ex_storm_capped) OVER (PARTITION BY ea.line_of_business)
                      / SUM(ea.earned_premium) OVER (PARTITION BY ea.line_of_business), 0), 2) AS relativity_to_line,
       DENSE_RANK() OVER (PARTITION BY ea.line_of_business
                          ORDER BY ox.incurred_ex_storm_capped / NULLIF(ea.earned_premium, 0) DESC) AS rank_in_line
FROM earned AS ea
LEFT JOIN on_exposure AS ox
  ON ox.county = ea.county
 AND ox.line_of_business = ea.line_of_business
LEFT JOIN on_loss AS ol
  ON ol.county = ea.county
 AND ol.line_of_business = ea.line_of_business
ORDER BY ea.line_of_business, rank_in_line;
