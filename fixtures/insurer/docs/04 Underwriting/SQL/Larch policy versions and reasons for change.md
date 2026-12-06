---
title: Larch policy versions and reasons for change
path: 04 Underwriting/SQL/Larch policy versions and reasons for change.sql
render: sql
dialect: postgres
statement: select
author: Clodagh Mernagh, Underwriting Assistant, Commercial Property
date: 2025-12-09
audience: Niall Rafferty, Underwriting Manager, Commercial Property
---
-- =====================================================================================================================
-- Tessellate (Project Larch): policies by number of versions, and the reasons each version was made
--
-- Purpose   In the user acceptance round of November 2025 the underwriters keyed real mid-term changes into
--           Tessellate alongside the PAS. Niall asked how Tessellate is recording them: how many versions a policy
--           collects, for which reasons, how far the premium and the covers move between versions, and which
--           policies carry patterns the underwriting rules do not expect (a change after cancellation, a version
--           with no premium change and no cover change, many changes in one term).
-- Question  When an underwriter changes a policy in Tessellate, does the version history say what happened, or
--           does it fill with versions that change nothing?
-- Author    Clodagh Mernagh, Underwriting Assistant, for Niall Rafferty, Underwriting Manager, Commercial Property
-- Date      2025-12-09
-- Server    LARCH01 (PostgreSQL 15), database tessellate
-- Reads     core.policy, core.policy_version, core.coverage
--
-- Rules
--   - All lines, all statuses except quotes and drafts (status NOT IN ('QUOTED', 'DRAFT')): a quote's versions are
--     re-quotes, not changes.
--   - Reasons as Tessellate writes transaction_reason: NEW_BUSINESS, RENEWAL, MTA, CANCELLATION, REINSTATEMENT,
--     and MIGRATION for a term loaded from the PAS. Anything else is shown as it is.
--   - Versions in version_no order; the change of a version is its premium and cover count against the version
--     before it (LAG over the policy's versions).
--   - "Empty" version: an MTA with no premium change, the same number of covers and the same total sum insured.
--
-- Change log
--   2025-10-01  CM  First version: count of versions by line.
--   2025-12-09  CM  Reasons path per policy; premium and cover movement per version; empty versions; MTA after a
--                   cancellation.
--
-- Caveats   Tessellate holds UAT and migrated data side by side until go-live; policy numbers starting 'KM-' were
--           migrated from the PAS, others were created in Tessellate.
-- =====================================================================================================================

WITH version_cover AS (
    SELECT c.policy_version_id, count(*) AS covers, coalesce(sum(c.sum_insured), 0) AS total_si
    FROM core.coverage c
    GROUP BY c.policy_version_id
),
versions AS (
    SELECT p.policy_id, p.line_of_business, p.status, p.policy_number,
           pv.version_no, pv.transaction_reason, pv.effective_date, pv.gross_written_premium,
           coalesce(vc.covers, 0)                                                                 AS covers,
           coalesce(vc.total_si, 0)                                                               AS total_si,
           pv.gross_written_premium
             - lag(pv.gross_written_premium) OVER w                                               AS premium_change,
           coalesce(vc.covers, 0) - lag(coalesce(vc.covers, 0)) OVER w                            AS cover_change,
           coalesce(vc.total_si, 0) - lag(coalesce(vc.total_si, 0)) OVER w                        AS si_change,
           bool_or(pv.transaction_reason = 'CANCELLATION') OVER (w ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING)
                                                                                                  AS after_cancellation
    FROM core.policy p
    JOIN core.policy_version pv      ON pv.policy_id = p.policy_id
    LEFT JOIN version_cover vc       ON vc.policy_version_id = pv.policy_version_id
    WHERE p.status NOT IN ('QUOTED', 'DRAFT')
    WINDOW w AS (PARTITION BY p.policy_id ORDER BY pv.version_no)
),
per_policy AS (
    SELECT v.policy_id, v.line_of_business, v.status,
           v.policy_number LIKE 'KM-%'                                                            AS migrated,
           count(*)                                                                               AS versions,
           count(*) FILTER (WHERE v.transaction_reason = 'MTA')                                   AS mtas,
           count(*) FILTER (WHERE v.transaction_reason = 'MTA' AND v.premium_change = 0
                              AND v.cover_change = 0 AND v.si_change = 0)                         AS empty_mtas,
           count(*) FILTER (WHERE v.after_cancellation AND v.transaction_reason <> 'REINSTATEMENT') AS changes_after_cancel,
           string_agg(v.transaction_reason, ' > ' ORDER BY v.version_no)                          AS reason_path,
           max(v.gross_written_premium) FILTER (WHERE v.version_no = 1)                           AS first_premium,
           (array_agg(v.gross_written_premium ORDER BY v.version_no DESC))[1]                     AS latest_premium
    FROM versions v
    GROUP BY v.policy_id, v.line_of_business, v.status, v.policy_number
)
-- 1. Policies by line and number of versions, with the empty and after-cancellation versions they carry
SELECT pp.line_of_business, pp.migrated,
       CASE WHEN pp.versions >= 6 THEN '6+' ELSE pp.versions::text END                            AS versions,
       count(*)                                                                                   AS policies,
       sum(pp.mtas)                                                                               AS mtas,
       sum(pp.empty_mtas)                                                                         AS empty_mtas,
       sum(pp.changes_after_cancel)                                                               AS changes_after_cancel,
       round(avg(100.0 * (pp.latest_premium / nullif(pp.first_premium, 0) - 1)), 1)               AS avg_premium_move_pct,
       round(100.0 * count(*) / sum(count(*)) OVER (PARTITION BY pp.line_of_business), 1)         AS pct_of_line
FROM per_policy pp
GROUP BY pp.line_of_business, pp.migrated, CASE WHEN pp.versions >= 6 THEN '6+' ELSE pp.versions::text END
ORDER BY pp.line_of_business, pp.migrated, 3;

-- 2. The commonest reason paths, by line: what a policy's life looks like in Tessellate
SELECT pp.line_of_business, pp.reason_path, count(*) AS policies,
       rank() OVER (PARTITION BY pp.line_of_business ORDER BY count(*) DESC) AS rank_in_line
FROM per_policy pp
GROUP BY pp.line_of_business, pp.reason_path
ORDER BY pp.line_of_business, rank_in_line
LIMIT 60;

-- 3. Versions by reason: premium and cover movement, and how many changed nothing
SELECT v.line_of_business, v.transaction_reason,
       count(*)                                                                                   AS versions,
       count(*) FILTER (WHERE v.premium_change > 0)                                               AS premium_up,
       count(*) FILTER (WHERE v.premium_change < 0)                                               AS premium_down,
       count(*) FILTER (WHERE v.premium_change = 0 AND v.cover_change = 0 AND v.si_change = 0)    AS no_change,
       sum(v.premium_change)                                                                      AS net_premium_change,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY abs(v.premium_change))                         AS median_abs_change
FROM versions v
WHERE v.version_no > 1
GROUP BY v.line_of_business, v.transaction_reason
ORDER BY v.line_of_business, versions DESC;
