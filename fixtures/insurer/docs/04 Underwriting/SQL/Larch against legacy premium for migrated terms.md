---
title: Larch against legacy premium for migrated terms
path: 04 Underwriting/SQL/Larch against legacy premium for migrated terms.sql
render: sql
dialect: postgres
statement: select
author: Ultan Brereton, Data Migration Lead, Project Larch
date: 2026-01-20
audience: Aoife Carrabine, Chief Underwriting Officer; Saoirse Quigley, Programme Director, Project Larch
---
-- =====================================================================================================================
-- Project Larch: premium of each migrated term in Tessellate against the same term on the legacy PAS, side by side
--
-- Purpose   The underwriting sign-off of the migrated book asks one thing above all: does every customer pay in
--           Tessellate what they pay on the PAS? The loader writes its own premium_difference on the cross-
--           reference; this query does not trust it. It reads the legacy term from KMPAS01 through the foreign
--           table and sets it beside the Tessellate version that carries the term, premium and levy, and checks the
--           dates, the line and the policyholder while it is there.
-- Question  For each term migrated so far, is the premium (and levy) in Tessellate the premium on the PAS, and where
--           it is not, does the loader's own reconciliation status say so?
-- Author    Ultan Brereton, Data Migration Lead, Project Larch, for Aoife Carrabine, Chief Underwriting Officer, and
--           Saoirse Quigley, Programme Director
-- Date      2026-01-20
-- Server    LARCH01 (PostgreSQL 15), database tessellate; PAS.POLICY_HDR read through postgres_fdw from KMPAS01
-- Reads     migration.policy_xref, core.policy, core.policy_version, core.party, PAS.POLICY_HDR (foreign table)
--
-- Rules
--   - Every cross-reference row except ROLLED_BACK, all lines.
--   - The Tessellate version for a legacy term: the policy's versions whose inception_date is the legacy INCPT_DT,
--     and of those the highest version_no (a mid-term change keyed in Tessellate after migration supersedes the
--     loaded version, and is compared like for like only if the same change was keyed on the PAS).
--   - Tolerance: EUR 1.00 on premium and EUR 0.05 on levy, the same as the household reconciliation.
--   - Silent break: a difference over tolerance on a term the loader marked MATCHED or ACCEPTED.
--   - Policyholder check: core.party.legacy_customer_no of the Tessellate policyholder must be the legacy CUST_NO.
--
-- Change log
--   2025-10-15  UB  First version for mock load 3, household only.
--   2026-01-20  UB  All lines; levy; dates and line; policyholder check; silent breaks; difference bands.
--
-- Caveats   The foreign table reads the PAS live: run it outside the PAS batch window (after 07:00), or the legacy
--           side can move under the query. Currencies are both euro for every migrated line.
-- =====================================================================================================================

WITH larch_term AS (
    -- one Tessellate version per legacy term: the one starting when the legacy term started, latest first
    SELECT DISTINCT ON (x.legacy_policy_no, x.legacy_term_seq)
           x.legacy_policy_no, x.legacy_term_seq, x.recon_status, x.premium_difference, x.policy_id,
           p.line_of_business, p.policyholder_party_id,
           pv.version_no, pv.inception_date, pv.expiry_date, pv.gross_written_premium, pv.levy_amount,
           h.GWP_AMT, h.LEVY_AMT, h.INCPT_DT, h.EXPRY_DT, h.LOB_CD, h.CUST_NO
    FROM migration.policy_xref x
    JOIN core.policy p          ON p.policy_id = x.policy_id
    JOIN core.policy_version pv ON pv.policy_id = p.policy_id
    JOIN PAS.POLICY_HDR h       ON h.POL_NO = x.legacy_policy_no AND h.TERM_SEQ = x.legacy_term_seq
    WHERE x.recon_status <> 'ROLLED_BACK'
    ORDER BY x.legacy_policy_no, x.legacy_term_seq,
             (pv.inception_date = h.INCPT_DT) DESC NULLS LAST, pv.version_no DESC
),
side_by_side AS (
    SELECT t.legacy_policy_no, t.legacy_term_seq, t.policy_id, t.recon_status, t.line_of_business,
           t.GWP_AMT                                                                               AS pas_premium,
           t.gross_written_premium                                                                 AS larch_premium,
           t.gross_written_premium - t.GWP_AMT                                                     AS premium_diff,
           t.premium_difference                                                                    AS loader_diff,
           t.LEVY_AMT                                                                              AS pas_levy,
           t.levy_amount                                                                           AS larch_levy,
           (t.inception_date = t.INCPT_DT AND t.expiry_date = t.EXPRY_DT)                          AS dates_agree,
           (t.line_of_business = t.LOB_CD)                                                         AS line_agrees,
           (pa.legacy_customer_no = t.CUST_NO)                                                     AS holder_agrees
    FROM larch_term t
    JOIN core.party pa    ON pa.party_id = t.policyholder_party_id
),
judged AS (
    SELECT s.*,
           abs(s.premium_diff) > 1.00                                                              AS premium_break,
           abs(coalesce(s.larch_levy, 0) - coalesce(s.pas_levy, 0)) > 0.05                        AS levy_break,
           CASE WHEN abs(s.premium_diff) <= 1.00 THEN '0 within tolerance'
                WHEN abs(s.premium_diff) <= 10 THEN '1 up to 10'
                WHEN abs(s.premium_diff) <= 100 THEN '2 up to 100'
                ELSE '3 over 100' END                                                              AS diff_band
    FROM side_by_side s
)
-- 1. By line and the loader's status: premium on each side, breaks found here, silent breaks
SELECT j.line_of_business, j.recon_status,
       count(*)                                                                                    AS terms,
       sum(j.pas_premium)                                                                          AS pas_premium,
       sum(j.larch_premium)                                                                        AS larch_premium,
       sum(j.premium_diff)                                                                         AS net_difference,
       count(*) FILTER (WHERE j.premium_break)                                                     AS premium_breaks,
       count(*) FILTER (WHERE j.levy_break)                                                        AS levy_breaks,
       count(*) FILTER (WHERE j.premium_break AND j.recon_status IN ('MATCHED', 'ACCEPTED'))       AS silent_breaks,
       count(*) FILTER (WHERE abs(j.premium_diff + coalesce(j.loader_diff, 0)) > 0.01)             AS loader_diff_disagrees,
       count(*) FILTER (WHERE NOT j.dates_agree OR NOT j.line_agrees OR NOT j.holder_agrees)       AS other_mismatches
FROM judged j
GROUP BY ROLLUP (j.line_of_business, j.recon_status)
ORDER BY j.line_of_business NULLS LAST, j.recon_status NULLS LAST;

-- 2. Distribution of the premium differences by line, larger than tolerance in either direction
SELECT j.line_of_business, j.diff_band,
       count(*) FILTER (WHERE j.premium_diff > 0)                                                  AS larch_higher,
       count(*) FILTER (WHERE j.premium_diff < 0)                                                  AS larch_lower,
       sum(abs(j.premium_diff))                                                                    AS absolute_difference
FROM judged j
GROUP BY j.line_of_business, j.diff_band
ORDER BY j.line_of_business, j.diff_band;

-- 3. The terms for the cleansing team, silent breaks first, then largest difference
SELECT j.legacy_policy_no, j.legacy_term_seq, j.policy_id, j.line_of_business, j.recon_status,
       j.pas_premium, j.larch_premium, j.premium_diff, j.loader_diff, j.pas_levy, j.larch_levy,
       j.dates_agree, j.line_agrees, j.holder_agrees
FROM judged j
WHERE j.premium_break OR j.levy_break OR NOT j.dates_agree OR NOT j.line_agrees OR NOT j.holder_agrees
ORDER BY (j.premium_break AND j.recon_status IN ('MATCHED', 'ACCEPTED')) DESC, abs(j.premium_diff) DESC
LIMIT 2000;
