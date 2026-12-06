---
title: Storm Fennick - in-force exposure against claims
path: 07 Risk and compliance/SQL/Storm Fennick - in-force exposure against claims.sql
render: sql
dialect: spark
statement: select
author: Rachel Dempsey, Risk Analyst
date: 2025-09-04
audience: Marieke van Dalen, Chief Risk Officer; Dr Padraig Lennon, Head of Actuarial Function
---
-- =====================================================================================================================
-- Storm Fennick: property risks in force in the hardest-hit counties against the storm claims made on them
--
-- Purpose   The ORSA's storm section and the validation of the catastrophe model need the damage ratio the storm
--           actually produced: of the buildings we insured in each county on 3 February 2025, how many claimed,
--           what the claims cost against the sums insured, and whether roof age, construction or flood zone made a
--           building more likely to claim. The model vendor's vulnerability curves assume a damage rate by
--           construction class; this is our own evidence against them.
-- Author    Rachel Dempsey, Risk Analyst, Risk Management Function, for Marieke van Dalen
-- Date      2025-09-04
-- Server    KMDW01 (Spark SQL on Delta), read only
-- Reads     silver.policy, silver.property_risk, silver.claim, silver.claim_financial, gold.storm_event_claims
--
-- Question  In Galway, Mayo, Clare, Kerry, Cork, Limerick and Sligo, what share of insured buildings claimed after
--           Storm Fennick, at what damage ratio, and which risk features raised the claim rate?
--
-- Change log
--   2025-03-12  RD  First version for the extraordinary Board follow-up: claims per county against policy counts.
--   2025-06-02  RD  Denominator moved to buildings (silver.property_risk), by the risk's own county rather than the
--                   policyholder's correspondence county, which put Dublin landlords' western houses in Dublin.
--   2025-09-04  RD  Incurred at 31 August; roof survey age, construction class and flood zone segments; tie-out to
--                   gold.storm_event_claims per county for the ORSA appendix.
--
-- Caveats   - A claim is placed on the risk through its policy term; a commercial policy with several buildings in
--             a county counts each building in the denominator but the claim once, so commercial claim rates are
--             per building and slightly low.
--           - The claim's county (silver.claim.county) is the loss location; it is used to place the claim on the
--             building in that county when a policy has buildings in more than one.
--           - Incurred at the 31 August 2025 month end; the estimate still moved after that date.
-- =====================================================================================================================

WITH counties AS (
    SELECT explode(array('Galway', 'Mayo', 'Clare', 'Kerry', 'Cork', 'Limerick', 'Sligo')) AS county
),
-- Buildings on household and commercial terms in force on the day the storm arrived
risks AS (
    SELECT r.policy_number, r.term_seq, r.risk_seq, r.county, p.line_of_business,
           r.construction_class, r.flood_zone, r.accumulation_zone,
           r.buildings_sum_insured + COALESCE(r.contents_sum_insured, 0)   AS sum_insured,
           CASE WHEN r.roof_survey_date IS NULL                            THEN 'never surveyed'
                WHEN r.roof_survey_date < DATE'2020-02-03'                 THEN 'over 5 years'
                ELSE 'within 5 years' END                                  AS roof_survey_age
    FROM silver.property_risk AS r
    JOIN silver.policy AS p
      ON p.policy_number = r.policy_number
     AND p.term_seq = r.term_seq
    JOIN counties AS k
      ON k.county = r.county
    WHERE p.line_of_business IN ('HHD', 'COM')
      AND p.inception_date <= DATE'2025-02-03'
      AND p.expiry_date > DATE'2025-02-03'
),
storm_claims AS (
    SELECT c.policy_number, c.term_seq, c.county, c.claim_number, f.incurred
    FROM silver.claim AS c
    JOIN silver.policy AS p
      ON p.policy_number = c.policy_number
     AND p.term_seq = c.term_seq
    JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date = DATE'2025-08-31'
    WHERE c.event_code = 'STORM-FENNICK'
      AND p.line_of_business IN ('HHD', 'COM')   -- a storm-tagged motor claim (a tree on a car) is not a building
),
-- one claim to one building: the lowest risk_seq of the term in the claim's county
placed AS (
    SELECT s.claim_number, s.incurred, MIN(r.risk_seq) AS risk_seq, s.policy_number, s.term_seq, s.county
    FROM storm_claims AS s
    JOIN silver.property_risk AS r
      ON r.policy_number = s.policy_number
     AND r.term_seq = s.term_seq
     AND r.county = s.county
    GROUP BY s.claim_number, s.incurred, s.policy_number, s.term_seq, s.county
),
gold_tie AS (
    SELECT g.county, g.claims_reported, g.gross_incurred
    FROM gold.storm_event_claims AS g
    WHERE g.event_code = 'STORM-FENNICK'
      AND g.as_of_date = DATE'2025-08-31'
)
SELECT rk.county,
       rk.line_of_business,
       rk.roof_survey_age,
       rk.construction_class,
       COUNT(*)                                                                       AS buildings_in_force,
       SUM(rk.sum_insured)                                                            AS sum_insured,
       COUNT(pl.claim_number)                                                         AS storm_claims,
       round(1000 * COUNT(pl.claim_number) / COUNT(*), 1)                             AS claims_per_1000_buildings,
       SUM(pl.incurred)                                                               AS incurred,
       round(100 * SUM(pl.incurred) / NULLIF(SUM(rk.sum_insured), 0), 3)              AS damage_ratio_pct,
       round(SUM(pl.incurred) / NULLIF(COUNT(pl.claim_number), 0), 0)                 AS avg_claim,
       round(100 * AVG(CASE WHEN rk.flood_zone IN ('H', 'HIGH') THEN 1 ELSE 0 END), 1) AS pct_high_flood_zone,
       -- this segment's claim rate against its county's: above 1 means the feature raised the rate
       round((COUNT(pl.claim_number) / COUNT(*))
             / NULLIF(SUM(COUNT(pl.claim_number)) OVER (PARTITION BY rk.county)
                      / SUM(COUNT(*)) OVER (PARTITION BY rk.county), 0), 2)            AS rate_vs_county,
       MAX(gt.claims_reported)                                                        AS gold_county_claims,
       MAX(gt.gross_incurred)                                                         AS gold_county_incurred
FROM risks AS rk
LEFT JOIN placed AS pl
  ON pl.policy_number = rk.policy_number
 AND pl.term_seq = rk.term_seq
 AND pl.risk_seq = rk.risk_seq
LEFT JOIN gold_tie AS gt
  ON gt.county = rk.county
GROUP BY rk.county, rk.line_of_business, rk.roof_survey_age, rk.construction_class
ORDER BY rk.county, rk.line_of_business, 8 DESC;
