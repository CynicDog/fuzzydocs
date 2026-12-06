---
title: Larch against legacy - migrated customers
path: 09 IT and data/Lakehouse/Analytics/Larch against legacy - migrated customers.sql
render: sql
dialect: spark
statement: select
author: Lorcan Hegarty, Strategy and Planning Analyst
date: 2026-01-30
audience: Saoirse Quigley, Programme Director, Project Larch; Tomás Brannock, Chief Information Officer; Kevin Lally, Head of Distribution
---
-- =====================================================================================================================
-- Larch against legacy after migration: premium, claims and retention of the migrated customers
--
-- Purpose   The Larch business case promised that moving a policy to Tessellate changes nothing the customer can
--           see except the documents. The pilot waves (commercial property, then household) have now had a renewal
--           on Larch. For each migrated policy, the last legacy term (from the policy administration system, by the
--           migration cross-reference) against the first term on Larch (from silver.policy): the premium charged,
--           the claims made, and whether the customer is still with us. By wave and reconciliation status, so the
--           programme board can see whether the 'ACCEPTED' differences (premium differences signed off rather than
--           fixed) behave differently from the clean 'MATCHED' ones.
-- Author    Lorcan Hegarty, Strategy and Planning Analyst, for Saoirse Quigley and the Larch programme board
-- Date      2026-01-30
-- Server    KMDW01 (Spark SQL on Delta), read only; larch01 and kmpas01 through their catalogs
-- Reads     larch01.migration.policy_xref, larch01.core.policy, larch01.core.party, kmpas01.PAS.POLICY_HDR,
--           silver.policy, silver.customer, silver.claim
--
-- Question  After migration, did the customer's premium move by more than the rating should explain, did they
--           claim differently, and did they stay?
--
-- Change log
--   2025-10-27  LH  First version: wave 1 commercial property, premium only.
--   2026-01-30  LH  Household wave 2; claims on both terms; customers retained (a live Larch term at 31 December
--                   2025); vulnerable customers counted, at Compliance's request, because every migrated customer
--                   received a new-format schedule and renewal notice.
--
-- Caveats   - silver.policy drops a legacy term once it is migrated (silver_policy load, 2025-09-22), so the last
--             legacy term is read from kmpas01.PAS.POLICY_HDR through the cross-reference, not from silver.
--           - Claims on the legacy term stay keyed to it in silver.claim; they are found by the cross-reference's
--             legacy number and term, not through silver.policy.
--           - ROLLED_BACK migrations are excluded: those policies are back on the legacy system.
--           - The first Larch term is the legacy term sequence plus one (the silver_policy load's numbering).
-- =====================================================================================================================

WITH migrated AS (
    SELECT x.legacy_policy_no, x.legacy_term_seq, x.policy_id, x.recon_status, x.premium_difference,
           date_trunc('MONTH', x.migrated_at)        AS wave_month,
           lp.policy_number                          AS larch_policy_number,
           lp.line_of_business,
           pt.legacy_customer_no,
           h.GWP_AMT                                 AS legacy_gwp,
           h.EXPRY_DT                                AS legacy_expiry
    FROM larch01.migration.policy_xref AS x
    JOIN larch01.core.policy AS lp
      ON lp.policy_id = x.policy_id
    JOIN larch01.core.party AS pt
      ON pt.party_id = lp.policyholder_party_id
    JOIN kmpas01.PAS.POLICY_HDR AS h
      ON h.POL_NO = x.legacy_policy_no
     AND h.TERM_SEQ = x.legacy_term_seq
    WHERE x.recon_status <> 'ROLLED_BACK'
),
larch_term AS (
    -- the first Larch term of each migrated policy, as conformed into silver
    SELECT m.legacy_policy_no, s.gross_written_premium AS larch_gwp, s.expiry_date AS larch_expiry,
           s.customer_id
    FROM migrated AS m
    JOIN silver.policy AS s
      ON s.policy_number = m.larch_policy_number
     AND s.term_seq = m.legacy_term_seq + 1
    WHERE s.source_system = 'LARCH'
),
legacy_claims AS (
    SELECT m.legacy_policy_no, COUNT(c.claim_number) AS claims_legacy_term
    FROM migrated AS m
    JOIN silver.claim AS c
      ON c.policy_number = m.legacy_policy_no
     AND c.term_seq = m.legacy_term_seq
    GROUP BY m.legacy_policy_no
),
larch_claims AS (
    SELECT m.legacy_policy_no, COUNT(c.claim_number) AS claims_larch_term
    FROM migrated AS m
    JOIN silver.claim AS c
      ON c.policy_number = m.larch_policy_number
    JOIN silver.policy AS s
      ON s.policy_number = c.policy_number
     AND s.term_seq = c.term_seq
    WHERE s.source_system = 'LARCH'
    GROUP BY m.legacy_policy_no
)
SELECT m.line_of_business,
       m.wave_month,
       m.recon_status,
       COUNT(*)                                                                    AS policies_migrated,
       COUNT(DISTINCT m.legacy_customer_no)                                        AS customers,
       SUM(CASE WHEN cu.vulnerable_flag THEN 1 ELSE 0 END)                         AS vulnerable_customers,
       SUM(m.legacy_gwp)                                                           AS legacy_gwp,
       SUM(lt.larch_gwp)                                                           AS larch_gwp,
       round(100 * (SUM(lt.larch_gwp) / NULLIF(SUM(CASE WHEN lt.larch_gwp IS NOT NULL THEN m.legacy_gwp END), 0) - 1), 1)
                                                                                   AS premium_change_pct,
       SUM(abs(m.premium_difference))                                              AS recon_differences_abs,
       SUM(CASE WHEN lt.larch_gwp > 1.2 * m.legacy_gwp THEN 1 ELSE 0 END)          AS increases_over_20pct,
       SUM(COALESCE(lc.claims_legacy_term, 0))                                     AS claims_legacy_term,
       SUM(COALESCE(nc.claims_larch_term, 0))                                      AS claims_larch_term,
       SUM(CASE WHEN lt.larch_expiry > DATE'2025-12-31' THEN 1 ELSE 0 END)         AS live_on_larch_at_year_end,
       round(100 * SUM(CASE WHEN lt.larch_expiry > DATE'2025-12-31' THEN 1 ELSE 0 END)
                 / NULLIF(SUM(CASE WHEN m.legacy_expiry <= DATE'2025-12-31' THEN 1 ELSE 0 END), 0), 1)
                                                                                   AS retained_pct
FROM migrated AS m
LEFT JOIN larch_term AS lt     ON lt.legacy_policy_no = m.legacy_policy_no
LEFT JOIN legacy_claims AS lc  ON lc.legacy_policy_no = m.legacy_policy_no
LEFT JOIN larch_claims AS nc   ON nc.legacy_policy_no = m.legacy_policy_no
LEFT JOIN silver.customer AS cu
  ON cu.customer_id = m.legacy_customer_no
GROUP BY m.line_of_business, m.wave_month, m.recon_status
ORDER BY m.line_of_business, m.wave_month, m.recon_status;
