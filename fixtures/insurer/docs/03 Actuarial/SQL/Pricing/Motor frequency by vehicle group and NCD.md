---
title: Motor claim frequency by vehicle group and no claims discount
path: 03 Actuarial/SQL/Pricing/Motor frequency by vehicle group and NCD.sql
render: sql
dialect: spark
statement: select
author: Tadhg Ó Murchú, Senior Pricing Analyst
date: 2025-05-20
audience: Dr Yusuf Adeyemi, Head of Pricing
---
-- =====================================================================================================================
-- Kestrelmoor lakehouse (KMDW01): private motor frequency by vehicle group and no claims discount years
--
-- Purpose   One-way frequency relativities for two of the rating engine's factors, vehicle group (1 to 10) and
--           no claims discount (NCD) years, on accident years 2023 to 2025 to date, for the motor pricing
--           review. The output goes into the review's appendix next to the current rating factors in RTE.
-- Author    Tadhg Ó Murchú, Senior Pricing Analyst, for Dr Yusuf Adeyemi, Head of Pricing
-- Date      2025-05-20
-- Server    KMDW01 (Spark SQL on Delta), pricing workspace
-- Reads     gold.earned_exposure, silver.policy, silver.vehicle, silver.claim
--
-- Question  Has the 2025 rise in damage frequency hit every vehicle group alike, or the high-value groups 8 to
--           10 most, as the claims team believe? And is NCD still separating risks as strongly as the factor
--           table assumes, with more customers protected at 5 years and over?
--
-- Method    - Frequency per earned exposure year, from the monthly earned exposure of each term; the vehicle's
--             group and NCD are those of the term, as rated at inception or the last mid-term adjustment.
--           - Claims are matched to the term they occurred on (policy number and term sequence) and to the
--             accident year of the month earned, so a claim and its exposure always sit in the same cell.
--           - Damage (own damage, third-party property, windscreen, theft, fire) and injury are counted apart:
--             injury frequency is driven by the driver, damage frequency by the vehicle.
--           - Relativity to the all-groups frequency of the same accident year, so the year trend cancels.
--             Credibility by the limited-fluctuation standard (1,082 claims for 90% within 5%), Z = sqrt(n/1082)
--             capped at 1: cells below full credibility are shown but should be blended with the current factor.
--
-- Change log
--   2024-06-03  TÓM  First version for the 2024 review, vehicle group only.
--   2025-05-20  TÓM  NCD bands, damage and injury split, credibility weights; accident year 2025 to April.
--
-- Caveats   Cause codes (ACDM own damage, TPPD third-party property, WSCR windscreen, THFT theft, FIRE fire,
--           TPBI bodily injury) are the claims system's; claims with no cause are counted in total only.
--           Accident year 2025 is four months and unreported claims will add to it; compare relativities,
--           not frequencies, across years. The fourteen declined Hawthorn claims are still counted here.
-- =====================================================================================================================

WITH term_exposure AS (
    SELECT e.policy_number, e.term_seq, year(e.month) AS accident_year,
           SUM(e.earned_exposure_years) AS earned_exposure_years
    FROM gold.earned_exposure AS e
    WHERE e.line_of_business = 'MOT'
      AND e.month >= DATE '2023-01-01' AND e.month < DATE '2025-05-01'
    GROUP BY e.policy_number, e.term_seq, year(e.month)
),
term_claims AS (
    SELECT c.policy_number, c.term_seq, year(c.occurrence_date) AS accident_year,
           COUNT(*)                                                                              AS claims,
           SUM(CASE WHEN c.cause IN ('ACDM', 'TPPD', 'WSCR', 'THFT', 'FIRE') THEN 1 ELSE 0 END)   AS damage_claims,
           SUM(CASE WHEN c.cause = 'TPBI' THEN 1 ELSE 0 END)                                     AS injury_claims
    FROM silver.claim AS c
    WHERE c.line_of_business = 'MOT'
      AND c.occurrence_date >= DATE '2023-01-01' AND c.occurrence_date < DATE '2025-05-01'
    GROUP BY c.policy_number, c.term_seq, year(c.occurrence_date)
),
cells AS (
    SELECT te.accident_year,
           v.vehicle_group,
           CASE WHEN v.ncd_years = 0 THEN '0'
                WHEN v.ncd_years BETWEEN 1 AND 2 THEN '1-2'
                WHEN v.ncd_years BETWEEN 3 AND 4 THEN '3-4'
                WHEN v.ncd_years BETWEEN 5 AND 8 THEN '5-8'
                ELSE '9+' END                         AS ncd_band,
           SUM(te.earned_exposure_years)               AS earned_exposure_years,
           SUM(COALESCE(tc.claims, 0))                 AS claims,
           SUM(COALESCE(tc.damage_claims, 0))          AS damage_claims,
           SUM(COALESCE(tc.injury_claims, 0))          AS injury_claims,
           -- the youngest driver's age is the strongest confounder of NCD: shown so the reader can see it
           SUM(v.youngest_driver_age * te.earned_exposure_years) / SUM(te.earned_exposure_years) AS mean_youngest_driver_age
    FROM term_exposure AS te
    JOIN silver.policy AS p
      ON p.policy_number = te.policy_number
     AND p.term_seq      = te.term_seq
    JOIN silver.vehicle AS v
      ON v.policy_number = p.policy_number
     AND v.term_seq      = p.term_seq
    LEFT JOIN term_claims AS tc
      ON tc.policy_number = te.policy_number
     AND tc.term_seq      = te.term_seq
     AND tc.accident_year = te.accident_year
    GROUP BY te.accident_year, v.vehicle_group,
             CASE WHEN v.ncd_years = 0 THEN '0' WHEN v.ncd_years BETWEEN 1 AND 2 THEN '1-2'
                  WHEN v.ncd_years BETWEEN 3 AND 4 THEN '3-4' WHEN v.ncd_years BETWEEN 5 AND 8 THEN '5-8' ELSE '9+' END
)
SELECT accident_year,
       vehicle_group,
       ncd_band,
       ROUND(earned_exposure_years, 1)                                          AS earned_exposure_years,
       claims,
       ROUND(1000 * damage_claims / earned_exposure_years, 2)                   AS damage_frequency_per_1000,
       ROUND(1000 * injury_claims / earned_exposure_years, 2)                   AS injury_frequency_per_1000,
       ROUND((claims / earned_exposure_years)
             / (SUM(claims) OVER (PARTITION BY accident_year)
                / SUM(earned_exposure_years) OVER (PARTITION BY accident_year)), 3)        AS frequency_relativity,
       -- the vehicle-group marginal, across all NCD bands, for the one-way table
       ROUND((SUM(claims) OVER (PARTITION BY accident_year, vehicle_group)
              / SUM(earned_exposure_years) OVER (PARTITION BY accident_year, vehicle_group))
             / (SUM(claims) OVER (PARTITION BY accident_year)
                / SUM(earned_exposure_years) OVER (PARTITION BY accident_year)), 3)        AS vehicle_group_relativity,
       ROUND((SUM(claims) OVER (PARTITION BY accident_year, ncd_band)
              / SUM(earned_exposure_years) OVER (PARTITION BY accident_year, ncd_band))
             / (SUM(claims) OVER (PARTITION BY accident_year)
                / SUM(earned_exposure_years) OVER (PARTITION BY accident_year)), 3)        AS ncd_relativity,
       ROUND(LEAST(1.0, sqrt(claims / 1082.0)), 3)                              AS credibility_z,
       ROUND(mean_youngest_driver_age, 1)                                       AS mean_youngest_driver_age
FROM cells
WHERE earned_exposure_years > 0
ORDER BY accident_year, vehicle_group, ncd_band;
