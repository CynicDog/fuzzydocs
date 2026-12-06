---
title: Household migration reconciliation
path: 09 IT and data/Project Larch/SQL/Household migration reconciliation.sql
render: sql
dialect: postgres
author: Ultan Brereton, Data Migration Lead, Project Larch
date: 2025-09-19
audience: Saoirse Quigley, Programme Director, Project Larch
---
-- =====================================================================================================================
-- Project Larch: household policy migration reconciliation, mock load 2
--
-- Purpose   Reconcile the household policies loaded into Tessellate (LARCH01) against the legacy cross-reference
--           written by the migration tool: how many migrated, which carry a premium difference above tolerance,
--           which are missing coverages, by reconciliation status. A summary for the weekly migration board and an
--           exception list for the cleansing team.
-- Author    Ultan Brereton, Data Migration Lead, for Saoirse Quigley, Programme Director
-- Date      2025-09-19
-- Server    LARCH01 (PostgreSQL 15), database tessellate
-- Reads     migration.policy_xref, core.policy, core.policy_version, core.coverage
-- Writes    pg_temp.recon_hhd (temporary, this session)
--
-- Rules
--   - Household only: core.policy.line_of_business = 'HHD'. Motor runs from its own script (different covers).
--   - The migrated version is the latest version_no of the policy: the migration loads the current term as one
--     version, so more than one version on a migrated policy is itself an exception.
--   - Premium: premium_difference on the cross-reference is legacy GWP less loaded GWP, written by the loader. It is
--     re-derived here as well, as the version premium less the sum of its coverage premiums, because a policy can
--     reconcile at header level and still have its premium spread across the wrong covers.
--   - Tolerance: EUR 1.00 a policy, the same as the rating parity tolerance per quote; rounding of the legacy
--     levy split accounts for differences up to a few cent.
--   - Coverages: every household version must carry the liability cover (HH_LIAB) and at least one of buildings
--     (HH_BLDG) or contents (HH_CNTS). A version with no coverage rows at all is the commonest failure in mock load 1.
--
-- Change log
--   2025-07-25  UB  Mock load 1: counts by recon_status only.
--   2025-08-29  UB  Coverage checks; temporary table with ON CONFLICT so that a rerun refreshes rather than doubles.
--   2025-09-19  UB  Mock load 2: re-derived coverage premium difference; daily load progress from generate_series.
--
-- Caveats   recon_status is the loader's own verdict ('MATCHED', 'TOLERANCE', 'BREAK', 'PENDING', 'REJECTED'); this
--           script does not overwrite it, it tests it. Expect 'MATCHED' rows with exceptions: those are the findings.
-- =====================================================================================================================

CREATE TEMP TABLE IF NOT EXISTS recon_hhd (
    legacy_policy_no     varchar(16)   NOT NULL,
    legacy_term_seq      smallint      NOT NULL,
    policy_id            bigint,
    recon_status         varchar(12),
    migrated_on          date,
    versions             integer,
    version_premium      numeric(15,2),
    coverage_premium     numeric(15,2),
    xref_difference      numeric(13,2),
    has_liability        boolean,
    has_buildings_or_contents boolean,
    coverage_rows        integer,
    PRIMARY KEY (legacy_policy_no, legacy_term_seq)
);

WITH latest AS (
    SELECT DISTINCT ON (pv.policy_id)
           pv.policy_id, pv.policy_version_id, pv.gross_written_premium,
           count(*) OVER (PARTITION BY pv.policy_id) AS versions
    FROM core.policy_version pv
    ORDER BY pv.policy_id, pv.version_no DESC
),
cover AS (
    SELECT c.policy_version_id,
           count(*)                                                       AS coverage_rows,
           coalesce(sum(c.premium), 0)                                    AS coverage_premium,
           count(*) FILTER (WHERE c.coverage_code = 'HH_LIAB') > 0        AS has_liability,
           count(*) FILTER (WHERE c.coverage_code IN ('HH_BLDG', 'HH_CNTS')) > 0 AS has_bc
    FROM core.coverage c
    GROUP BY c.policy_version_id
)
INSERT INTO recon_hhd
SELECT x.legacy_policy_no, x.legacy_term_seq, x.policy_id, x.recon_status,
       x.migrated_at::date,
       coalesce(l.versions, 0)::integer,
       l.gross_written_premium,
       cv.coverage_premium,
       x.premium_difference,
       coalesce(cv.has_liability, false),
       coalesce(cv.has_bc, false),
       coalesce(cv.coverage_rows, 0)::integer
FROM migration.policy_xref x
LEFT JOIN core.policy p   ON p.policy_id = x.policy_id
LEFT JOIN latest l        ON l.policy_id = x.policy_id
LEFT JOIN cover cv        ON cv.policy_version_id = l.policy_version_id
WHERE x.legacy_policy_no LIKE 'KM-HHD-%'
  AND (p.policy_id IS NULL OR p.line_of_business = 'HHD')
ON CONFLICT (legacy_policy_no, legacy_term_seq) DO UPDATE
   SET policy_id = EXCLUDED.policy_id, recon_status = EXCLUDED.recon_status, migrated_on = EXCLUDED.migrated_on,
       versions = EXCLUDED.versions, version_premium = EXCLUDED.version_premium,
       coverage_premium = EXCLUDED.coverage_premium, xref_difference = EXCLUDED.xref_difference,
       has_liability = EXCLUDED.has_liability, has_buildings_or_contents = EXCLUDED.has_buildings_or_contents,
       coverage_rows = EXCLUDED.coverage_rows;

-- 1. Summary by the loader's reconciliation status
SELECT coalesce(r.recon_status, '(none)')                                         AS recon_status,
       count(*)                                                                    AS policies,
       count(*) FILTER (WHERE r.policy_id IS NOT NULL)                             AS migrated,
       count(*) FILTER (WHERE abs(coalesce(r.xref_difference, 0)) > 1.00)          AS premium_diff_over_tolerance,
       sum(r.xref_difference) FILTER (WHERE abs(coalesce(r.xref_difference, 0)) > 1.00) AS premium_diff_total,
       count(*) FILTER (WHERE abs(r.version_premium - r.coverage_premium) > 1.00)  AS cover_split_breaks,
       count(*) FILTER (WHERE r.coverage_rows = 0 AND r.policy_id IS NOT NULL)     AS no_coverages,
       count(*) FILTER (WHERE r.coverage_rows > 0 AND NOT (r.has_liability AND r.has_buildings_or_contents))
                                                                                   AS missing_coverages,
       count(*) FILTER (WHERE r.versions > 1)                                      AS extra_versions,
       round(100.0 * count(*) / sum(count(*)) OVER (), 1)::numeric(5,1)            AS pct_of_book
FROM recon_hhd r
GROUP BY ROLLUP (r.recon_status)
ORDER BY r.recon_status NULLS LAST;

-- 2. Load progress by day of the mock load window, including days on which nothing loaded
SELECT d::date                                                   AS load_day,
       count(r.legacy_policy_no)                                 AS loaded,
       sum(count(r.legacy_policy_no)) OVER (ORDER BY d)          AS cumulative
FROM generate_series('2025-09-08'::date, '2025-09-18'::date, interval '1 day') AS d
LEFT JOIN recon_hhd r ON r.migrated_on = d::date
GROUP BY d
ORDER BY d;

-- 3. Exception list for the cleansing team, worst first
SELECT r.legacy_policy_no, r.legacy_term_seq, r.policy_id, r.recon_status,
       r.version_premium, r.coverage_premium, r.xref_difference,
       concat_ws('; ',
           CASE WHEN r.policy_id IS NULL THEN 'not loaded' END,
           CASE WHEN abs(coalesce(r.xref_difference, 0)) > 1.00 THEN 'premium differs from legacy' END,
           CASE WHEN abs(r.version_premium - r.coverage_premium) > 1.00 THEN 'cover premiums do not add up' END,
           CASE WHEN r.policy_id IS NOT NULL AND r.coverage_rows = 0 THEN 'no coverages' END,
           CASE WHEN r.coverage_rows > 0 AND NOT r.has_liability THEN 'liability cover missing' END,
           CASE WHEN r.coverage_rows > 0 AND NOT r.has_buildings_or_contents THEN 'no buildings or contents' END,
           CASE WHEN r.versions > 1 THEN 'more than one version' END,
           CASE WHEN r.recon_status = 'MATCHED' THEN 'loader says MATCHED' END) AS findings
FROM recon_hhd r
WHERE r.policy_id IS NULL
   OR abs(coalesce(r.xref_difference, 0)) > 1.00
   OR abs(r.version_premium - r.coverage_premium) > 1.00
   OR r.coverage_rows = 0
   OR NOT (r.has_liability AND r.has_buildings_or_contents)
   OR r.versions > 1
ORDER BY (r.policy_id IS NULL) DESC, abs(coalesce(r.xref_difference, 0)) DESC, r.legacy_policy_no
LIMIT 2000;
