---
title: Storm Fennick household damage ratios by county
path: 03 Actuarial/SQL/Catastrophe/Storm Fennick damage ratios by county.sql
render: sql
dialect: spark
statement: select
author: Rachel Dempsey, Senior Risk Analyst
date: 2025-10-20
audience: Marieke van Dalen, Chief Risk Officer; Fergal Dunleavy, Head of Reinsurance
facts:
  - events.stormFennick.modelledLoss
  - events.stormFennick.byCounty
---
-- =====================================================================================================================
-- Kestrelmoor lakehouse (KMDW01): Storm Fennick household loss against sums insured, by county
--
-- Purpose   Damage ratios of Storm Fennick on the household book, county by county: the loss as a share of the
--           sums insured of the homes that claimed, and as a share of all household sums insured in force on
--           3 February 2025. These are the observed vulnerability the catastrophe model is checked against
--           before the 2026 reinsurance submission.
-- Author    Rachel Dempsey, Senior Risk Analyst, for Marieke van Dalen, Chief Risk Officer
-- Date      2025-10-20
-- Server    KMDW01 (Spark SQL on Delta), risk workspace
-- Reads     silver.claim, silver.claim_financial (2025-09-30 month end), silver.policy, silver.property_risk
--
-- Question  The model's central estimate of 5 February was close to the claims-led estimate in total, but did
--           it get the counties right? If the model's damage curve is too gentle on the Atlantic counties and
--           too harsh inland, the 1-in-200 loss the ORSA rests on is in the wrong place, even if the total held.
--
-- Method    - Two ratios. The claimed damage ratio (incurred over the claimed home's buildings and contents sum
--             insured) is the model's vulnerability: how badly a home is hurt when it is hit. The loss cost per
--             mille (incurred over the sum insured of every home in force in the county) is hazard and
--             vulnerability together, which is what the model's county loss is.
--           - In force on 3 February 2025: inception on or before, expiry after. A home is its policy term's
--             property risks summed; household terms nearly always have one.
--           - Incurred at 30 September 2025: all but 181 of the storm's claims are closed; the remaining reserves are
--             on a few large losses in Galway and Clare, which is why the 90th percentile is shown.
--
-- Change log
--   2025-03-04  RD  First version on the 28 February month end, claim counts and incurred only.
--   2025-07-15  RD  Sums insured from silver.property_risk; claimed damage ratio added.
--   2025-10-20  RD  Loss cost per mille on the in-force book; percentiles; 30 September valuation.
--
-- Caveats   The claim's county is the county of the loss; the exposure's is the risk's. They differ for about
--           thirty claims at county boundaries; the claimed ratio uses the risk's own county throughout.
--           Contents-only policies (flats) have a buildings sum insured of zero and inflate the claimed ratio
--           only if their claim includes building damage, which the landlord's insurer should carry: excluded.
-- =====================================================================================================================

WITH in_force AS (
    SELECT pr.county,
           COUNT(DISTINCT pr.policy_number)                                    AS homes_in_force,
           SUM(pr.buildings_sum_insured)                                       AS buildings_sum_insured,
           SUM(pr.contents_sum_insured)                                        AS contents_sum_insured,
           SUM(pr.buildings_sum_insured + pr.contents_sum_insured)             AS total_sum_insured
    FROM silver.property_risk AS pr
    JOIN silver.policy AS p
      ON p.policy_number = pr.policy_number
     AND p.term_seq      = pr.term_seq
    WHERE p.line_of_business = 'HHD'
      AND p.inception_date <= DATE '2025-02-03'
      AND p.expiry_date    >  DATE '2025-02-03'
    GROUP BY pr.county
),
storm_claims AS (
    SELECT pr.county,
           c.claim_number,
           f.incurred,
           f.paid_to_date,
           SUM(pr.buildings_sum_insured + pr.contents_sum_insured)              AS claimed_sum_insured
    FROM silver.claim AS c
    JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date   = DATE '2025-09-30'
    JOIN silver.policy AS p
      ON p.policy_number = c.policy_number
     AND p.term_seq      = c.term_seq
    JOIN silver.property_risk AS pr
      ON pr.policy_number = p.policy_number
     AND pr.term_seq      = p.term_seq
    WHERE c.event_code = 'STORM-FENNICK'
      AND c.line_of_business = 'HHD'
      AND pr.buildings_sum_insured > 0
    GROUP BY pr.county, c.claim_number, f.incurred, f.paid_to_date
)
SELECT i.county,
       i.homes_in_force,
       COUNT(s.claim_number)                                                    AS claims,
       ROUND(COUNT(s.claim_number) / i.homes_in_force, 4)                       AS claim_rate,
       ROUND(SUM(s.incurred), 0)                                                AS gross_incurred,
       ROUND(SUM(s.incurred) / NULLIF(SUM(s.claimed_sum_insured), 0), 4)        AS claimed_damage_ratio,
       ROUND(percentile_approx(s.incurred / s.claimed_sum_insured, 0.5), 4)     AS median_claimed_damage_ratio,
       ROUND(percentile_approx(s.incurred / s.claimed_sum_insured, 0.9), 4)     AS p90_claimed_damage_ratio,
       ROUND(1000 * SUM(s.incurred) / i.total_sum_insured, 3)                   AS loss_cost_per_mille,
       ROUND(SUM(s.paid_to_date) / NULLIF(SUM(s.incurred), 0), 4)               AS paid_to_incurred,
       -- each county's share of the storm, to set against the model's county split
       ROUND(SUM(s.incurred) / SUM(SUM(s.incurred)) OVER (), 4)                 AS share_of_storm_loss,
       ROUND(i.total_sum_insured / SUM(i.total_sum_insured) OVER (), 4)         AS share_of_household_sum_insured
FROM in_force AS i
LEFT JOIN storm_claims AS s
  ON s.county = i.county
GROUP BY i.county, i.homes_in_force, i.total_sum_insured
ORDER BY gross_incurred DESC NULLS LAST;
