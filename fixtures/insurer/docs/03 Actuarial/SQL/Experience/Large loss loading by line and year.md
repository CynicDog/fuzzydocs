---
title: Large loss loading by line and accident year
path: 03 Actuarial/SQL/Experience/Large loss loading by line and year.sql
render: sql
dialect: spark
statement: select
author: Sinéad Galvin, Pricing Analyst
date: 2025-10-14
audience: Dr Yusuf Adeyemi, Head of Pricing; Dr Padraig Lennon, Head of Actuarial Function
facts:
  - events.rotterdamContainerFire
---
-- =====================================================================================================================
-- Kestrelmoor lakehouse (KMDW01): share of incurred from claims of EUR 250,000 or more, by line and accident year
--
-- Purpose   The large loss loading for the 2026 technical rates: by line and accident year, the share of gross
--           incurred from claims in gold.large_claims, the part of it above the €250,000 threshold, and both
--           per earned exposure year. Attritional rates are built on claims capped at the threshold and the
--           loading is added back as a long-run average, so one bad year does not swing the rate.
-- Author    Sinéad Galvin, Pricing Analyst, for Dr Yusuf Adeyemi, Head of Pricing
-- Date      2025-10-14
-- Server    KMDW01 (Spark SQL on Delta), pricing workspace
-- Reads     gold.large_claims, silver.claim, silver.claim_financial (2025-09-30 month end), gold.earned_exposure
--
-- Question  How much of each line's claims cost is large, and how volatile is that share? Commercial property
--           and SME liability rates carry the largest loadings; marine's 2025 is dominated by one claim.
--
-- Method    - Membership of a claim in the large set is gold.large_claims (incurred at or above €250,000 at its
--             last rebuild); its incurred is taken from silver.claim_financial at 30 September 2025 like every
--             other claim, so the shares add up on one valuation.
--           - Excess over the threshold, not the whole large claim, is the loading: the first €250,000 of a large
--             claim is already in the capped attritional cost.
--           - Per earned exposure year, so the loading can be added to a burning cost and is not distorted by
--             rate changes, which a share of premium would be.
--           - Event claims are kept apart: Storm Fennick is a catastrophe load; the Rotterdam container fire is
--             flagged here because it is a single large risk loss, which is what this loading is for.
--           - The 2021 to 2024 mean is the loading; 2025 is shown but immature.
--
-- Change log
--   2024-10-08  SG  First version, threshold €100,000, motor and commercial.
--   2025-10-14  SG  Threshold €250,000 in line with gold.large_claims; all lines; excess loading; long-run mean.
--
-- Caveats   Large motor injury claims develop for years; a 2023 claim at €180,000 now may join the set later,
--           so recent years' shares are understated. A claim falling below the threshold drops out of
--           gold.large_claims at the next rebuild but stays in this year's view until then.
-- =====================================================================================================================

WITH claims AS (
    SELECT c.line_of_business,
           year(c.occurrence_date)                                                      AS accident_year,
           COUNT(*)                                                                     AS claims,
           SUM(f.incurred)                                                              AS incurred,
           SUM(CASE WHEN lc.claim_number IS NOT NULL THEN 1 ELSE 0 END)                 AS large_claims,
           SUM(CASE WHEN lc.claim_number IS NOT NULL THEN f.incurred ELSE 0 END)        AS large_incurred,
           SUM(CASE WHEN lc.claim_number IS NOT NULL THEN greatest(f.incurred - 250000, 0) ELSE 0 END) AS excess_incurred,
           MAX(CASE WHEN c.event_code = 'RTM-CONTAINER-FIRE' THEN f.incurred END)       AS container_fire_incurred,
           MAX(f.incurred)                                                              AS largest_claim
    FROM silver.claim AS c
    JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date   = DATE '2025-09-30'
    LEFT JOIN gold.large_claims AS lc
      ON lc.claim_number = c.claim_number
    WHERE c.occurrence_date >= DATE '2021-01-01' AND c.occurrence_date <= DATE '2025-09-30'
      AND COALESCE(c.event_code, '') <> 'STORM-FENNICK'
    GROUP BY c.line_of_business, year(c.occurrence_date)
),
exposure AS (
    SELECT e.line_of_business,
           year(e.month)                                                                AS accident_year,
           SUM(e.earned_exposure_years)                                                 AS earned_exposure_years
    FROM gold.earned_exposure AS e
    WHERE e.month >= DATE '2021-01-01' AND e.month < DATE '2025-10-01'
    GROUP BY e.line_of_business, year(e.month)
),
by_year AS (
    SELECT k.line_of_business, k.accident_year, k.claims, k.large_claims, k.incurred, k.large_incurred,
           k.excess_incurred, k.container_fire_incurred, k.largest_claim, x.earned_exposure_years,
           k.large_incurred / NULLIF(k.incurred, 0)                                     AS large_share,
           k.excess_incurred / NULLIF(k.incurred - k.excess_incurred, 0)                AS excess_loading_on_capped,
           k.excess_incurred / x.earned_exposure_years                                  AS excess_per_exposure_year
    FROM claims AS k
    JOIN exposure AS x
      ON x.line_of_business = k.line_of_business
     AND x.accident_year    = k.accident_year
)
SELECT line_of_business,
       accident_year,
       claims,
       large_claims,
       ROUND(incurred, 0)                                                               AS incurred,
       ROUND(large_share, 4)                                                            AS large_share_of_incurred,
       ROUND(excess_loading_on_capped, 4)                                               AS excess_loading_on_capped,
       ROUND(excess_per_exposure_year, 2)                                               AS excess_per_exposure_year,
       ROUND(largest_claim, 0)                                                          AS largest_claim,
       CASE WHEN container_fire_incurred IS NOT NULL THEN 'Includes the Rotterdam container fire' ELSE '' END AS note,
       -- the long-run loading: 2021 to 2024 pooled (sum over sum), and its year-to-year spread
       ROUND(SUM(CASE WHEN accident_year <= 2024 THEN excess_incurred END) OVER (PARTITION BY line_of_business)
             / SUM(CASE WHEN accident_year <= 2024 THEN incurred - excess_incurred END)
                 OVER (PARTITION BY line_of_business), 4)                               AS long_run_excess_loading,
       ROUND(stddev_samp(CASE WHEN accident_year <= 2024 THEN excess_loading_on_capped END)
               OVER (PARTITION BY line_of_business), 4)                                 AS loading_std_dev
FROM by_year
ORDER BY line_of_business, accident_year;
