---
title: Property accumulation by accumulation zone and flood zone, with storm claims
path: 03 Actuarial/SQL/Catastrophe/Accumulation by zone and flood zone.sql
render: sql
dialect: spark
statement: select
author: Rachel Dempsey, Senior Risk Analyst
date: 2025-11-12
audience: Fergal Dunleavy, Head of Reinsurance; Marieke van Dalen, Chief Risk Officer
facts:
  - reinsurance.programme.catastrophe
---
-- =====================================================================================================================
-- Kestrelmoor lakehouse (KMDW01): property sums insured by accumulation zone and flood zone, with 2025 storm claims
--
-- Purpose   The exposure schedule for the 2026 catastrophe renewal: buildings and contents sums insured in force
--           on 30 November 2025, household and commercial property, by accumulation zone (the Eircode routing
--           key groups the catastrophe model uses) and flood zone, with the number and cost of 2025 windstorm
--           and flood claims in each cell. The brokers' modelling team reruns the model on this file.
-- Author    Rachel Dempsey, Senior Risk Analyst, for Fergal Dunleavy, Head of Reinsurance
-- Date      2025-11-12
-- Server    KMDW01 (Spark SQL on Delta), risk workspace
-- Reads     silver.property_risk, silver.policy, silver.claim, silver.claim_financial (2025-10-31 month end)
--
-- Question  Where is our sum insured piling up, and did Storm Fennick hit the zones we hold most in? The
--           reinsurers will ask why the retention should stay where it is if the west-coast zones have grown.
--
-- Method    - Sums insured, not premium: a catastrophe takes out value, and the model's input is value by
--             location. Buildings and contents are kept apart because their damage curves differ.
--           - In force on 30 November 2025 (inception on or before, expiry after), the date the renewal
--             submission is struck at; a policy's risks are its property_risk rows for that term.
--           - Storm claims are those coded to an event or with a windstorm or flood cause (STRM, FLOD) in 2025.
--             They are placed in the zone of the risk on the claimed term, not of the current term, so a home
--             that moved zone on renewal is counted where it was when it was damaged. A claim carries no risk
--             sequence, so a multi-location commercial claim is placed at the term's first risk (risk_seq 1).
--           - Zone shares and a running total over zones ranked by sum insured: the top ten zones' share is the
--             concentration figure the Risk Committee watches.
--
-- Change log
--   2024-11-19  RD  First version for the 2025 renewal (household only, county level).
--   2025-11-12  RD  Accumulation zone and flood zone from silver.property_risk; commercial property added; storm
--                   claims and incurred per cell; rank and running share.
--
-- Caveats   Flood zone A is high, B moderate, C low probability (OPW flood maps); null means the address did not
--           geocode to the routing key and the risk is shown as zone 'U'. Commercial risks without an
--           accumulation zone are mostly Netherlands branch risks, which the model takes by postcode instead.
-- =====================================================================================================================

WITH exposure AS (
    SELECT p.line_of_business,
           COALESCE(pr.accumulation_zone, 'U')                 AS accumulation_zone,
           COALESCE(pr.flood_zone, 'U')                        AS flood_zone,
           COUNT(*)                                            AS risks,
           SUM(pr.buildings_sum_insured)                       AS buildings_sum_insured,
           SUM(pr.contents_sum_insured)                        AS contents_sum_insured
    FROM silver.property_risk AS pr
    JOIN silver.policy AS p
      ON p.policy_number = pr.policy_number
     AND p.term_seq      = pr.term_seq
    WHERE p.line_of_business IN ('HHD', 'COM')
      AND p.inception_date <= DATE '2025-11-30'
      AND p.expiry_date    >  DATE '2025-11-30'
    GROUP BY p.line_of_business, COALESCE(pr.accumulation_zone, 'U'), COALESCE(pr.flood_zone, 'U')
),
storm_claims AS (
    SELECT c.line_of_business,
           COALESCE(pr.accumulation_zone, 'U')                                              AS accumulation_zone,
           COALESCE(pr.flood_zone, 'U')                                                     AS flood_zone,
           COUNT(DISTINCT c.claim_number)                                                   AS storm_claims,
           COUNT(DISTINCT CASE WHEN c.event_code = 'STORM-FENNICK' THEN c.claim_number END) AS fennick_claims,
           SUM(f.incurred)                                                                  AS storm_incurred
    FROM silver.claim AS c
    JOIN silver.policy AS p
      ON p.policy_number = c.policy_number
     AND p.term_seq      = c.term_seq
    JOIN silver.property_risk AS pr
      ON pr.policy_number = p.policy_number
     AND pr.term_seq      = p.term_seq
     AND pr.risk_seq      = 1
    LEFT JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date   = DATE '2025-10-31'
    WHERE c.line_of_business IN ('HHD', 'COM')
      AND year(c.occurrence_date) = 2025
      AND (c.event_code = 'STORM-FENNICK' OR c.cause IN ('STRM', 'FLOD'))
    GROUP BY c.line_of_business, COALESCE(pr.accumulation_zone, 'U'), COALESCE(pr.flood_zone, 'U')
),
cells AS (
    SELECT x.line_of_business, x.accumulation_zone, x.flood_zone, x.risks,
           x.buildings_sum_insured, x.contents_sum_insured,
           x.buildings_sum_insured + x.contents_sum_insured                     AS total_sum_insured,
           COALESCE(s.storm_claims, 0)                                          AS storm_claims,
           COALESCE(s.fennick_claims, 0)                                        AS fennick_claims,
           COALESCE(s.storm_incurred, 0)                                        AS storm_incurred
    FROM exposure AS x
    LEFT JOIN storm_claims AS s
      ON s.line_of_business  = x.line_of_business
     AND s.accumulation_zone = x.accumulation_zone
     AND s.flood_zone        = x.flood_zone
),
zones AS (
    SELECT accumulation_zone,
           SUM(total_sum_insured)                                                AS zone_sum_insured,
           SUM(storm_incurred)                                                   AS zone_storm_incurred,
           dense_rank() OVER (ORDER BY SUM(total_sum_insured) DESC)              AS zone_rank
    FROM cells
    GROUP BY accumulation_zone
)
SELECT z.zone_rank,
       k.accumulation_zone,
       k.flood_zone,
       k.line_of_business,
       k.risks,
       ROUND(k.buildings_sum_insured / 1e6, 2)                                   AS buildings_sum_insured_m,
       ROUND(k.contents_sum_insured / 1e6, 2)                                    AS contents_sum_insured_m,
       ROUND(z.zone_sum_insured / SUM(k.total_sum_insured) OVER (), 4)           AS zone_share_of_sum_insured,
       ROUND(SUM(k.total_sum_insured) OVER (ORDER BY z.zone_rank, k.accumulation_zone
                                            RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)
             / SUM(k.total_sum_insured) OVER (), 4)                              AS running_share_of_sum_insured,
       k.storm_claims,
       k.fennick_claims,
       ROUND(1000 * k.storm_claims / k.risks, 2)                                 AS storm_claims_per_1000_risks,
       ROUND(1000 * k.storm_incurred / NULLIF(k.total_sum_insured, 0), 3)        AS storm_loss_per_mille,
       CASE WHEN k.flood_zone = 'A' AND z.zone_rank <= 10 THEN 'High flood zone in a top-ten accumulation'
            WHEN k.flood_zone = 'U' THEN 'Not geocoded: send by postcode'
            ELSE '' END                                                          AS note
FROM cells AS k
JOIN zones AS z
  ON z.accumulation_zone = k.accumulation_zone
ORDER BY z.zone_rank, k.flood_zone, k.line_of_business;
