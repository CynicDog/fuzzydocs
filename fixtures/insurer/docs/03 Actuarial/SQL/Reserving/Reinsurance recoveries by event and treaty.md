---
title: Reinsurance recoveries by event and treaty against gross incurred
path: 03 Actuarial/SQL/Reserving/Reinsurance recoveries by event and treaty.sql
render: sql
dialect: spark
statement: select
author: Hannah Brophy, Actuarial Analyst
date: 2025-12-17
audience: Dr Padraig Lennon, Head of Actuarial Function; Fergal Dunleavy, Head of Reinsurance
facts:
  - reinsurance.programme
  - events.stormFennick.catastropheLayers
  - events.rotterdamContainerFire
---
-- =====================================================================================================================
-- Kestrelmoor lakehouse (KMDW01): reinsurance recoveries by event and treaty layer against gross incurred
--
-- Purpose   The gross-to-net bridge for the year-end reserving review: for each treaty and layer of the 2025
--           programme, recoveries advised and collected, set against the gross incurred of the claims or event
--           they are recovered on, and the layer's limit used. Net reserves in the reserving report are gross
--           less these recoveries plus the reinsurers' share of IBNR.
-- Author    Hannah Brophy, Actuarial Analyst, for Dr Padraig Lennon, Head of Actuarial Function
-- Date      2025-12-17
-- Server    KMDW01 (Spark SQL on Delta), actuarial workspace; treaty terms from KMFIN01 through the kmfin01
--           catalog
-- Reads     silver.ri_recovery, silver.claim, silver.claim_financial (2025-11-30 month end), kmfin01.ri.treaty
--
-- Question  Does every recovery we count in net reserves rest on a gross loss that supports it? Storm Fennick's
--           catastrophe recovery is advised on the event, so its test is the event's gross incurred less the
--           retention; per-claim treaties (motor, liability, per risk, marine quota share) are tested claim by
--           claim. A recovery larger than gross over the attachment is an error in one or the other.
--
-- Method    - Event recoveries (claim_number null, event_code set) are compared with the sum of the event's
--             claims' incurred: recoverable = min(limit, max(0, gross - attachment)) for each layer.
--           - Claim recoveries are compared with the claim's own incurred over the attachment; for the marine
--             quota share (no attachment) with the ceded share of its incurred.
--           - Collected over advised is the cash position Finance chases; the uncollected balance is a credit
--             risk exposure for the Risk function by reinsurer, which this query does not split.
--
-- Change log
--   2025-04-09  HB  First version for the Storm Fennick loss advice (catastrophe layers only).
--   2025-09-02  HB  Per-claim treaties added; the Rotterdam container fire under the marine quota share.
--   2025-12-17  HB  Treaty terms read from kmfin01.ri.treaty instead of a typed-in table; November valuation.
--
-- Caveats   The catastrophe layers' gross is all event claims on household and commercial property, before any
--           per-risk recovery on the same claims (none on Storm Fennick). Advised recoveries on a claim lag its
--           incurred by up to a month: a few motor claims will show a shortfall that is timing, not error.
-- =====================================================================================================================

WITH event_gross AS (
    SELECT c.event_code,
           COUNT(*)                                                                 AS event_claims,
           SUM(f.incurred)                                                          AS gross_incurred,
           SUM(f.paid_to_date)                                                      AS gross_paid
    FROM silver.claim AS c
    JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date   = DATE '2025-11-30'
    WHERE c.event_code IS NOT NULL
    GROUP BY c.event_code
),
recoveries AS (
    SELECT r.treaty_id,
           r.layer_no,
           t.treaty_type,
           t.attachment_eur,
           t.limit_eur,
           r.event_code,
           r.claim_number,
           r.recovery_eur,
           r.collected_eur,
           f.incurred                                                               AS claim_incurred,
           c.line_of_business
    FROM silver.ri_recovery AS r
    JOIN kmfin01.ri.treaty AS t
      ON t.treaty_id = r.treaty_id
     AND t.layer_no  = r.layer_no
    LEFT JOIN silver.claim AS c
      ON c.claim_number = r.claim_number
    LEFT JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date   = DATE '2025-11-30'
    WHERE r.advised_date <= DATE '2025-11-30'
)
SELECT x.treaty_id,
       x.layer_no,
       x.treaty_type,
       COALESCE(x.event_code, 'Per claim')                                          AS event_or_claims,
       COUNT(x.claim_number)                                                        AS claims_recovered_on,
       ROUND(COALESCE(MAX(g.gross_incurred), SUM(x.claim_incurred)), 0)              AS gross_incurred,
       ROUND(SUM(x.recovery_eur), 0)                                                AS recovery_advised,
       ROUND(SUM(x.collected_eur), 0)                                               AS recovery_collected,
       ROUND(SUM(x.recovery_eur) - SUM(x.collected_eur), 0)                         AS uncollected,
       ROUND(SUM(x.recovery_eur) / NULLIF(COALESCE(MAX(g.gross_incurred), SUM(x.claim_incurred)), 0), 4)
                                                                                    AS recovery_to_gross,
       ROUND(SUM(x.recovery_eur) / NULLIF(MAX(x.limit_eur), 0), 4)                  AS limit_used,
       -- the recovery the gross supports: for an event, its layer of the event's gross; per claim, the sum of
       -- each claim's layer (computed claim by claim before summing)
       ROUND(CASE WHEN x.claim_number IS NULL
                  THEN least(MAX(x.limit_eur), greatest(0, MAX(g.gross_incurred) - MAX(x.attachment_eur)))
                  END, 0)                                                           AS event_recovery_supported,
       ROUND(SUM(CASE WHEN x.treaty_id = 'MQS-2025' THEN 0.4 * x.claim_incurred
                      WHEN x.claim_number IS NOT NULL
                      THEN least(x.limit_eur, greatest(0, x.claim_incurred - x.attachment_eur)) END), 0)
                                                                                    AS claim_recovery_supported
FROM recoveries AS x
LEFT JOIN event_gross AS g
  ON g.event_code = x.event_code
 AND x.claim_number IS NULL
GROUP BY x.treaty_id, x.layer_no, x.treaty_type, COALESCE(x.event_code, 'Per claim'), x.claim_number IS NULL
ORDER BY x.treaty_id, x.layer_no, event_or_claims;
