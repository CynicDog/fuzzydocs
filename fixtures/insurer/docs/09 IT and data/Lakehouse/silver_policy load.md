---
title: Lakehouse silver_policy load
path: 09 IT and data/Lakehouse/silver_policy load.sql
render: sql
dialect: spark
author: Priya Raghunathan, Senior Data Engineer
date: 2025-11-03
audience: Data engineering team; Shane Mullarkey, Data Governance Lead; Nuala Freyne, Data Protection Officer
---
-- =====================================================================================================================
-- Kestrelmoor lakehouse (KMDW01): silver_policy load
--
-- Purpose   One conformed table of policy terms, silver.policy, while the book sits on two systems: the legacy
--           policy administration system (KMPAS01, Db2) and Project Larch (LARCH01, Tessellate on PostgreSQL). A
--           term that Larch's migration has taken over is read from Larch only; the legacy copy is dropped.
-- Author    Priya Raghunathan, Senior Data Engineer, Data and Analytics
-- Date      2025-11-03
-- Server    KMDW01 (Spark SQL on Delta). Runs nightly at 02:45, after silver_claim.
-- Sources   kmpas01.PAS.POLICY_HDR, kmpas01.PAS.CUSTOMER; larch01.core.policy, larch01.core.policy_version,
--           larch01.core.party, larch01.core.party_contact, larch01.migration.policy_xref
-- Target    silver.policy (INSERT OVERWRITE: a full rebuild, because migrated terms must drop out of the legacy side)
--
-- Change log
--   2024-03-18  PR  First version: legacy policies only.
--   2025-05-12  PR  Larch policies added for the pilot migration (commercial property, wave 1).
--   2025-09-22  PR  Legacy terms dropped where migration.policy_xref records them as moved, except ROLLED_BACK;
--                   before this the wave 2 household terms were counted twice in the GWP dashboard.
--   2025-11-03  PR  Larch term premium summed over its versions (mid-term adjustments are deltas on Larch, while
--                   POLICY_HDR holds the term total); customer_id kept stable across the two systems.
--
-- Caveats   - DATA PROTECTION DEBT (logged with the DPO as DPD-2025-07): the column contact_ref carries the
--             policyholder's email address. It was meant as a contact reference key and was filled with the email
--             in 2023 to feed the renewal mailing; it is personal data under a name that hides it, so the masking
--             policy does not catch it. Until it is renamed email_address and masked in Larch's go-live release,
--             do not add it to any gold table or extract, and do not widen read access on silver.policy.
--           - Larch policy numbers run to 20 characters, the legacy ones to 16; migrated policies keep their
--             15-character legacy number, so the join keys still meet.
--           - county is the policyholder's correspondence county, not the risk's location (see PAS.PROPERTY_RISK).
--           - Premiums exclude the 3% levy and the Insurance Compensation Fund contribution, on both systems.
-- =====================================================================================================================

-- 1. Legacy terms that are still the record: no row for them in the migration cross-reference, or a migration
--    that was rolled back. The xref holds every term migrated, with its reconciliation status.
CREATE OR REPLACE TEMPORARY VIEW legacy_policy AS
SELECT TRIM(h.POL_NO)                     AS policy_number,
       CAST(h.TERM_SEQ AS INT)            AS term_seq,
       'PAS'                              AS source_system,
       UPPER(TRIM(h.LOB_CD))              AS line_of_business,
       TRIM(h.CUST_NO)                    AS customer_id,
       NULLIF(TRIM(h.BRKR_CD), '')        AS broker_code,   -- blank for direct business
       h.INCPT_DT                         AS inception_date,
       COALESCE(h.CNCL_DT, h.EXPRY_DT)    AS expiry_date,   -- a cancelled term ends on its cancellation date
       CAST(h.GWP_AMT AS DECIMAL(15,2))   AS gross_written_premium,
       INITCAP(TRIM(c.CNTY_NM))           AS county,
       LOWER(TRIM(c.EMAIL_ADDR))          AS contact_ref    -- the email: see the data protection debt above
FROM kmpas01.PAS.POLICY_HDR AS h
JOIN kmpas01.PAS.CUSTOMER   AS c ON c.CUST_NO = h.CUST_NO
LEFT ANTI JOIN larch01.migration.policy_xref AS x
       ON x.legacy_policy_no = h.POL_NO AND x.legacy_term_seq = h.TERM_SEQ AND x.recon_status <> 'ROLLED_BACK'
WHERE h.CCY_CD = 'EUR';

-- 2. Larch terms. A term is the set of versions with one inception date; its premium is the sum of the
--    versions' premiums (new business or renewal, then mid-term deltas), its expiry that of its latest version.
--    The term sequence continues the legacy one for a migrated policy, so that term 4 on Db2 is followed by
--    term 5 on Larch and loaded into the same key space.
CREATE OR REPLACE TEMPORARY VIEW larch_term AS
SELECT v.policy_id, v.inception_date,
       SUM(v.gross_written_premium)                                         AS gross_written_premium,
       max_by(v.expiry_date, v.version_no)                                  AS expiry_date,
       dense_rank() OVER (PARTITION BY v.policy_id ORDER BY v.inception_date) AS larch_term_no
FROM larch01.core.policy_version AS v
WHERE v.currency_code = 'EUR'
GROUP BY v.policy_id, v.inception_date;

-- 3. The policyholder's current correspondence contact: one row a party, the latest still valid. Read
--    into the Larch side at step 4 for county and (regrettably) contact_ref.
CREATE OR REPLACE TEMPORARY VIEW larch_contact AS
SELECT party_id, county, email_address
FROM (SELECT pc.party_id, pc.county, pc.email_address,
             row_number() OVER (PARTITION BY pc.party_id ORDER BY pc.valid_from DESC, pc.party_contact_id DESC) AS rn
      FROM larch01.core.party_contact AS pc
      WHERE pc.contact_type = 'CORRESPOND'
        AND (pc.valid_to IS NULL OR pc.valid_to > current_date())) AS ranked
WHERE rn = 1;

-- 4. Larch policies, conformed to the legacy codes before they go into the union. customer_id is the legacy customer number where Larch
--    carries one, so that a migrated customer keeps one identifier; new
--    Larch parties get an L prefix.
CREATE OR REPLACE TEMPORARY VIEW larch_policy AS
SELECT TRIM(p.policy_number)                                              AS policy_number,
       CAST(COALESCE(mx.first_term_seq, 1) + t.larch_term_no - 1 AS INT)  AS term_seq,
       'LARCH'                                                            AS source_system,
       UPPER(TRIM(p.line_of_business))                                    AS line_of_business,
       COALESCE(TRIM(pt.legacy_customer_no), concat('L', CAST(pt.party_id AS STRING))) AS customer_id,
       p.broker_code,
       t.inception_date,
       t.expiry_date,
       CAST(t.gross_written_premium AS DECIMAL(15,2))                     AS gross_written_premium,
       INITCAP(TRIM(lc.county))                                           AS county,
       LOWER(TRIM(lc.email_address))                                      AS contact_ref
FROM larch01.core.policy AS p
JOIN larch_term          AS t  ON t.policy_id = p.policy_id
JOIN larch01.core.party  AS pt ON pt.party_id = p.policyholder_party_id
LEFT JOIN larch_contact  AS lc ON lc.party_id = pt.party_id
LEFT JOIN (SELECT policy_id, MIN(legacy_term_seq) + 1 AS first_term_seq
           FROM larch01.migration.policy_xref
           WHERE recon_status <> 'ROLLED_BACK'
           GROUP BY policy_id) AS mx ON mx.policy_id = p.policy_id
WHERE p.status NOT IN ('QUOTED', 'DRAFT');    -- quotes are not policies

-- 5. The rebuild, written into silver.policy in one statement so readers never see a half-loaded table.
INSERT OVERWRITE TABLE silver.policy
SELECT policy_number, term_seq, source_system, line_of_business, customer_id, broker_code,
       inception_date, expiry_date, gross_written_premium, county, contact_ref
FROM legacy_policy
UNION ALL
SELECT policy_number, term_seq, source_system, line_of_business, customer_id, broker_code,
       inception_date, expiry_date, gross_written_premium, county, contact_ref
FROM larch_policy;

-- 6. Checks, read by the orchestration: both must return no rows, or the run is marked failed and the
--    previous Delta version is restored. (a) a term on both systems; (b) a migrated term whose premium on Larch
--    differs from the legacy one by more than the reconciliation tolerance of one euro and is not yet resolved.
SELECT policy_number, term_seq, COUNT(*) AS copies, collect_set(source_system) AS systems
FROM silver.policy
GROUP BY policy_number, term_seq
HAVING COUNT(*) > 1;

SELECT x.legacy_policy_no, x.legacy_term_seq, x.recon_status, x.premium_difference, x.migrated_at
FROM larch01.migration.policy_xref AS x
WHERE x.recon_status NOT IN ('MATCHED', 'ACCEPTED', 'ROLLED_BACK')
  AND abs(x.premium_difference) > 1
ORDER BY abs(x.premium_difference) DESC;
