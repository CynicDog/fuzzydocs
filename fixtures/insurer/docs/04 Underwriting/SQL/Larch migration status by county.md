---
title: Larch migration status by county
path: 04 Underwriting/SQL/Larch migration status by county.sql
render: sql
dialect: postgres
statement: select
author: Ultan Brereton, Data Migration Lead, Project Larch
date: 2025-11-26
audience: Aoife Carrabine, Chief Underwriting Officer
---
-- =====================================================================================================================
-- Project Larch: property policies migrated, reconciled and in exception, by county of the insured building
--
-- Purpose   Aoife Carrabine signs off each migrated book for underwriting before go-live. For property she wants it
--           by county, because the storm counties carry the referral rules and the catastrophe exposure: a policy
--           stuck in exception in Clare matters more than one in Longford. This gives, per county, the terms the
--           migration has loaded, how many reconciled, how many are in exception, and the buildings sum insured on
--           each, plus the loaded buildings that cannot be placed (no county or no coordinates).
-- Question  Is the property book ready for underwriting sign-off county by county, and where do the exceptions
--           sit against the exposure that matters?
-- Author    Ultan Brereton, Data Migration Lead, Project Larch, for Aoife Carrabine, Chief Underwriting Officer
-- Date      2025-11-26
-- Server    LARCH01 (PostgreSQL 15), database tessellate; PAS.PROPERTY_RISK read through postgres_fdw from KMPAS01
-- Reads     migration.policy_xref, core.policy, core.policy_version, core.insured_property,
--           PAS.PROPERTY_RISK (foreign table)
--
-- Rules
--   - Property lines only: core.policy.line_of_business IN ('HHD', 'COM').
--   - Status from the loader's recon_status: MATCHED, TOLERANCE and ACCEPTED are reconciled; BREAK and REJECTED
--     are exceptions; PENDING is loaded and not yet reconciled; ROLLED_BACK terms are left out (they are back on
--     the PAS alone).
--   - County is the insured_property county of the policy's latest version, trimmed and upper cased; a policy
--     with several buildings counts in each building's county, its sums insured split accordingly.
--   - Storm counties: Galway, Mayo, Clare, Kerry, Cork, Limerick, Sligo (underwriting guidelines v2.1).
--   - Unplaceable: county null, or latitude or longitude null (the catastrophe model cannot use the building).
--
-- Change log
--   2025-09-26  UB  First version after mock load 2: counts by recon_status and county.
--   2025-11-26  UB  Commercial added after mock load 3; sums insured; storm counties; unplaceable buildings; county
--                   against the legacy PROPERTY_RISK county.
--
-- Caveats   Counts are of buildings within migrated terms, not of policies, in query 1. A county that differs from
--           the PAS is not necessarily wrong in Tessellate: the migration took the Eircode lookup's county where the
--           PAS held a free-text one.
-- =====================================================================================================================

WITH latest AS (
    SELECT DISTINCT ON (pv.policy_id) pv.policy_id, pv.policy_version_id
    FROM core.policy_version pv
    ORDER BY pv.policy_id, pv.version_no DESC
),
migrated AS (
    SELECT x.legacy_policy_no, x.legacy_term_seq, x.recon_status, p.policy_id, p.line_of_business, l.policy_version_id,
           CASE WHEN x.recon_status IN ('MATCHED', 'TOLERANCE', 'ACCEPTED') THEN 'RECONCILED'
                WHEN x.recon_status IN ('BREAK', 'REJECTED') THEN 'EXCEPTION'
                ELSE 'PENDING' END                                                                  AS state
    FROM migration.policy_xref x
    JOIN core.policy p      ON p.policy_id = x.policy_id
    JOIN latest l           ON l.policy_id = p.policy_id
    WHERE p.line_of_business IN ('HHD', 'COM')
      AND x.recon_status <> 'ROLLED_BACK'
),
building AS (
    SELECT m.*, ip.insured_property_id,
           coalesce(upper(trim(ip.county)), '(NONE)')                                               AS county,
           coalesce(ip.buildings_sum_insured, 0)                                                    AS bldg_si,
           (ip.county IS NULL OR ip.latitude IS NULL OR ip.longitude IS NULL)                       AS unplaceable,
           count(*) OVER (PARTITION BY m.policy_id)                                                 AS buildings_on_policy
    FROM migrated m
    JOIN core.policy_version pv     ON pv.policy_version_id = m.policy_version_id
    JOIN core.insured_property ip   ON ip.policy_version_id = pv.policy_version_id
)
-- 1. By county: buildings loaded, reconciled, in exception, pending; sums insured; storm counties first
SELECT b.county,
       b.county IN ('GALWAY', 'MAYO', 'CLARE', 'KERRY', 'CORK', 'LIMERICK', 'SLIGO')                AS storm_county,
       count(*)                                                                                     AS buildings,
       count(DISTINCT b.policy_id)                                                                  AS policies,
       count(*) FILTER (WHERE b.state = 'RECONCILED')                                               AS reconciled,
       count(*) FILTER (WHERE b.state = 'EXCEPTION')                                                AS exceptions,
       count(*) FILTER (WHERE b.state = 'PENDING')                                                  AS pending,
       count(*) FILTER (WHERE b.unplaceable)                                                        AS unplaceable,
       sum(b.bldg_si)                                                                               AS buildings_si,
       sum(b.bldg_si) FILTER (WHERE b.state = 'EXCEPTION')                                          AS exception_si,
       round(100.0 * count(*) FILTER (WHERE b.state = 'RECONCILED') / count(*), 1)                  AS reconciled_pct,
       sum(count(*) FILTER (WHERE b.state = 'EXCEPTION')) OVER (ORDER BY count(*) FILTER (WHERE b.state = 'EXCEPTION') DESC
                                                                ROWS UNBOUNDED PRECEDING)           AS cumulative_exceptions
FROM building b
GROUP BY b.county
ORDER BY storm_county DESC, exception_si DESC NULLS LAST;

-- 2. By line and state, with the storm counties' share of each
SELECT b.line_of_business, b.state,
       count(DISTINCT b.policy_id)                                                                  AS policies,
       count(*)                                                                                     AS buildings,
       sum(b.bldg_si)                                                                               AS buildings_si,
       round(100.0 * sum(b.bldg_si) FILTER (WHERE b.county IN ('GALWAY', 'MAYO', 'CLARE', 'KERRY', 'CORK',
                                                               'LIMERICK', 'SLIGO'))
             / nullif(sum(b.bldg_si), 0), 1)                                                        AS storm_county_si_pct
FROM building b
GROUP BY ROLLUP (b.line_of_business, b.state)
ORDER BY b.line_of_business NULLS LAST, b.state NULLS LAST;

-- 3. County in Tessellate against county on the PAS, single-building terms only (where the building is unambiguous)
SELECT upper(trim(r.CNTY_NM)) AS pas_county, b.county AS larch_county, count(*) AS buildings
FROM building b
JOIN PAS.PROPERTY_RISK r
  ON r.POL_NO = b.legacy_policy_no
 AND r.TERM_SEQ = b.legacy_term_seq
WHERE b.buildings_on_policy = 1
  AND r.RISK_SEQ = 1
  AND upper(trim(r.CNTY_NM)) IS DISTINCT FROM b.county
GROUP BY upper(trim(r.CNTY_NM)), b.county
ORDER BY buildings DESC;
