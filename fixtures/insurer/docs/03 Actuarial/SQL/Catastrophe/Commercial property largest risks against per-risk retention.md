---
title: Commercial property - largest sums insured against the per-risk retention, and their claims
path: 03 Actuarial/SQL/Catastrophe/Commercial property largest risks against per-risk retention.sql
render: sql
dialect: spark
statement: select
author: Rachel Dempsey, Senior Risk Analyst
date: 2025-11-25
audience: Fergal Dunleavy, Head of Reinsurance; Niall Rafferty, Underwriting Manager, Commercial Property
facts:
  - reinsurance.programme.perRisk
---
-- =====================================================================================================================
-- Kestrelmoor lakehouse (KMDW01): commercial property risk profile against the per-risk excess of loss
--
-- Purpose   The largest commercial property risks in force at 30 November 2025 by total sum insured (buildings,
--           contents and business interruption), placed in bands against the per-risk treaty PRX-2025 (€4m
--           excess of €1m), with each risk's claims since 2021. For the 2026 renewal: the risk profile the
--           reinsurers price from, and the list of risks whose sum insured exceeds the treaty's top.
-- Author    Rachel Dempsey, Senior Risk Analyst, for Fergal Dunleavy, Head of Reinsurance
-- Date      2025-11-25
-- Server    KMDW01 (Spark SQL on Delta), risk workspace
-- Reads     silver.property_risk, silver.policy, silver.policy_coverage, silver.claim, silver.claim_financial
--
-- Question  How many risks could produce a loss above the €1m retention, and how many above €5m, where the
--           treaty stops and we are on our own unless facultative cover was bought? Has any risk claimed
--           above the retention since 2021, and how close did the others come?
--
-- Method    - A risk is one location (a property_risk row); its sum insured is buildings plus contents plus the
--             term's business interruption cover (cover code BINT), shared across a term's locations in
--             proportion to their buildings sums insured. Per-risk treaties define a risk the same way.
--           - Sum insured is the possible maximum loss with no estimated maximum loss reduction: we hold no
--             EML surveys in the lakehouse. It overstates the exposure for sprinklered risks, conservatively.
--           - Bands by multiples of the retention: under €1m (net), €1m to €5m (in the treaty), over €5m (above
--             it). Top 50 risks listed with their claims; the band table covers every risk.
--           - Claims are matched on the policy number alone, so every term since 2021 counts (a renewal keeps
--             the number). A claim carries no risk sequence: a multi-location term's claims appear against
--             each of its locations, flagged.
--
-- Change log
--   2024-11-20  RD  First version for the 2025 renewal, buildings sums insured only.
--   2025-11-25  RD  Contents and business interruption; claims since 2021 at the October month end; bands.
--
-- Caveats   Netherlands branch commercial risks are included at their euro sums insured. A term's first loss
--           limit (limit_of_indemnity on the BLDG cover) is ignored here; where it is set, the true exposure is
--           the limit, and the underwriting team keeps that list.
-- =====================================================================================================================

WITH risks AS (
    SELECT pr.policy_number, pr.term_seq, pr.risk_seq, pr.county, pr.nace_code, pr.construction_class,
           pr.buildings_sum_insured, pr.contents_sum_insured,
           COUNT(*) OVER (PARTITION BY pr.policy_number, pr.term_seq)                       AS locations_on_term,
           pr.buildings_sum_insured
             / NULLIF(SUM(pr.buildings_sum_insured) OVER (PARTITION BY pr.policy_number, pr.term_seq), 0) AS bi_share
    FROM silver.property_risk AS pr
    JOIN silver.policy AS p
      ON p.policy_number = pr.policy_number
     AND p.term_seq      = pr.term_seq
    WHERE p.line_of_business = 'COM'
      AND p.inception_date <= DATE '2025-11-30'
      AND p.expiry_date    >  DATE '2025-11-30'
),
bi AS (
    SELECT pc.policy_number, pc.term_seq, SUM(pc.sum_insured) AS bi_sum_insured
    FROM silver.policy_coverage AS pc
    JOIN silver.policy AS p
      ON p.policy_number = pc.policy_number
     AND p.term_seq      = pc.term_seq
    WHERE pc.cover_code = 'BINT' AND p.line_of_business = 'COM'
    GROUP BY pc.policy_number, pc.term_seq
),
risk_si AS (
    SELECT r.*,
           r.buildings_sum_insured + r.contents_sum_insured
             + COALESCE(b.bi_sum_insured * r.bi_share, 0)                                   AS total_sum_insured,
           dense_rank() OVER (ORDER BY r.buildings_sum_insured + r.contents_sum_insured
                                       + COALESCE(b.bi_sum_insured * r.bi_share, 0) DESC)    AS si_rank
    FROM risks AS r
    LEFT JOIN bi AS b
      ON b.policy_number = r.policy_number
     AND b.term_seq      = r.term_seq
),
claims AS (
    SELECT c.policy_number,
           COUNT(*)                                                                         AS claims_since_2021,
           MAX(f.incurred)                                                                  AS largest_claim_incurred,
           SUM(CASE WHEN f.incurred > 1000000 THEN 1 ELSE 0 END)                            AS claims_above_retention,
           SUM(greatest(f.incurred - 1000000, 0))                                           AS incurred_above_retention
    FROM silver.claim AS c
    JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date   = DATE '2025-10-31'
    WHERE c.line_of_business = 'COM' AND c.occurrence_date >= DATE '2021-01-01'
    GROUP BY c.policy_number
),
banded AS (
    SELECT x.*,
           CASE WHEN x.total_sum_insured <= 1000000 THEN '1. Up to 1m (retained)'
                WHEN x.total_sum_insured <= 5000000 THEN '2. 1m to 5m (in PRX-2025)'
                ELSE '3. Over 5m (above the treaty)' END                                    AS band
    FROM risk_si AS x
)
-- The top 50 risks with their claims, and on each row its band's totals: the band table is the distinct
-- (band, band_risks, band_sum_insured_m, ...) of this output, which the renewal pack pivots.
SELECT * FROM (
    SELECT k.si_rank,
           k.policy_number,
           k.risk_seq,
           k.county,
           k.nace_code,
           k.construction_class,
           ROUND(k.total_sum_insured, 0)                                                    AS total_sum_insured,
           k.band,
           ROUND(greatest(least(k.total_sum_insured, 5000000) - 1000000, 0), 0)             AS sum_insured_in_layer,
           ROUND(greatest(k.total_sum_insured - 5000000, 0), 0)                             AS sum_insured_above_layer,
           COALESCE(cl.claims_since_2021, 0)                                                AS claims_since_2021,
           ROUND(cl.largest_claim_incurred, 0)                                              AS largest_claim_incurred,
           ROUND(cl.largest_claim_incurred / k.total_sum_insured, 4)                        AS largest_claim_to_sum_insured,
           COALESCE(cl.claims_above_retention, 0)                                           AS claims_above_retention,
           CASE WHEN k.locations_on_term > 1 THEN 'Claims are the whole term''s' ELSE '' END AS claims_note,
           COUNT(*) OVER (PARTITION BY k.band)                                              AS band_risks,
           ROUND(SUM(k.total_sum_insured) OVER (PARTITION BY k.band) / 1e6, 1)              AS band_sum_insured_m,
           ROUND(SUM(greatest(k.total_sum_insured - 5000000, 0)) OVER (PARTITION BY k.band) / 1e6, 1)
                                                                                            AS band_above_layer_m
    FROM banded AS k
    LEFT JOIN claims AS cl
      ON cl.policy_number = k.policy_number
) AS t
WHERE t.si_rank <= 50
ORDER BY t.si_rank, t.policy_number, t.risk_seq;
