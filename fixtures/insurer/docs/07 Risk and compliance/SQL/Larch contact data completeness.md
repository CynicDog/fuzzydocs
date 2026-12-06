---
title: Larch contact data completeness
path: 07 Risk and compliance/SQL/Larch contact data completeness.sql
render: sql
dialect: postgres
statement: select
author: Cathal Rooney, Data Protection Analyst
date: 2025-12-08
audience: Nuala Freyne, Data Protection Officer; Saoirse Quigley, Programme Director, Project Larch
---
-- =====================================================================================================================
-- Project Larch: customers' contact data after migration, against the legacy customer record
--
-- Purpose   The June breach (BN-2025-0611) was a contact data failure: notices went to the wrong address. The DPO's
--           commitment to the Data Protection Commission included checking that the migration to Tessellate does
--           not create the next one. For every migrated policyholder with a live policy on LARCH01, this compares
--           the current contact record in core.party_contact with the legacy PAS.CUSTOMER record the party came
--           from: which attributes the migration kept, lost, gained or changed. The accuracy principle
--           (GDPR Article 5(1)(d)) is the yardstick: a lost email or Eircode is a renewal notice that cannot be
--           delivered, or worse, is sent to an old address.
-- Author    Cathal Rooney, Data Protection Analyst, Office of the DPO, for Nuala Freyne, Data Protection Officer
-- Date      2025-12-08
-- Server    LARCH01 (PostgreSQL 15), database tessellate; pas.customer is the foreign table over KMPAS01 (db2_fdw,
--           IMPORT FOREIGN SCHEMA "PAS" ... INTO pas, read-only user LARCH_DPO_RO)
-- Reads     core.party, core.party_contact, core.policy, pas.customer (foreign)
-- Writes    Nothing
--
-- Question  For migrated customers, is the contact data in Larch at least as complete and as current as it was in the
--           legacy system, attribute by attribute and portfolio by portfolio?
--
-- Rules     - Migrated policyholder: a core.party with legacy_customer_no, holding a core.policy with status 'LIVE'.
--           - Current contact: the core.party_contact row in force at the as-at date (valid_from on or before,
--             valid_to null or after), the PRIMARY one first, then the latest.
--           - Compared after normalising: email lower case and trimmed; mobile digits only; Eircode and postal code
--             upper case without spaces; address line 1 upper case and trimmed.
--           - Classes: kept (both, equal), changed (both, different), lost (legacy only), gained (Larch only),
--             missing (neither). Lost is the finding; changed is expected where customers moved since cut-over.
--
-- Change log
--   2025-08-25  CR  First version on mock load 1: email and Eircode only.
--   2025-12-08  CR  All five attributes; household and commercial cut-overs; list of customers with anything lost.
--
-- Caveats   The foreign table reads PAS live; run after 18:00. Motor customers are not migrated until 2026.
--           Data protection: personal data of customers is compared inside the query but never returned: the
--           output is counts, and statement 2 lists party and legacy customer numbers with the names of the
--           attributes lost, not their values, for the migration team to re-load. Lawful basis: GDPR Article
--           6(1)(c) and Article 5(1)(d) and (2) (accuracy and accountability).
-- =====================================================================================================================

-- 1. Each attribute's fate in migration, by portfolio
WITH contact AS (
    SELECT DISTINCT ON (pc.party_id)
           pc.party_id, pc.email_address, pc.mobile_number, pc.address_line_1, pc.county, pc.postal_code
    FROM core.party_contact AS pc
    WHERE pc.valid_from <= DATE '2025-12-05'
      AND (pc.valid_to IS NULL OR pc.valid_to > DATE '2025-12-05')
    ORDER BY pc.party_id, (pc.contact_type = 'PRIMARY') DESC, pc.valid_from DESC
),
migrated AS (
    SELECT DISTINCT p.party_id, p.legacy_customer_no, pol.line_of_business
    FROM core.party AS p
    JOIN core.policy AS pol ON pol.policyholder_party_id = p.party_id
    WHERE p.legacy_customer_no IS NOT NULL
      AND pol.status = 'LIVE'
),
pair AS (
    SELECT m.party_id, m.legacy_customer_no, m.line_of_business,
           lower(trim(c.email_address))                         AS larch_email,
           lower(trim(lc.email_addr))                           AS legacy_email,
           regexp_replace(c.mobile_number, '[^0-9]', '', 'g')   AS larch_mobile,
           regexp_replace(lc.mbl_no, '[^0-9]', '', 'g')         AS legacy_mobile,
           upper(trim(c.address_line_1))                        AS larch_address,
           upper(trim(lc.addr_ln1))                             AS legacy_address,
           upper(trim(c.county))                                AS larch_county,
           upper(trim(lc.cnty_nm))                              AS legacy_county,
           upper(replace(c.postal_code, ' ', ''))               AS larch_eircode,
           upper(replace(lc.eircode, ' ', ''))                  AS legacy_eircode
    FROM migrated AS m
    JOIN core.party AS p ON p.party_id = m.party_id
    LEFT JOIN contact AS c ON c.party_id = p.party_id
    LEFT JOIN pas.customer AS lc ON lc.cust_no = p.legacy_customer_no
),
attr AS (
    SELECT pr.party_id, pr.legacy_customer_no, pr.line_of_business, v.attribute, v.larch_value, v.legacy_value
    FROM pair AS pr
    CROSS JOIN LATERAL (VALUES ('email',     pr.larch_email,   pr.legacy_email),
                               ('mobile',    pr.larch_mobile,  pr.legacy_mobile),
                               ('address 1', pr.larch_address, pr.legacy_address),
                               ('county',    pr.larch_county,  pr.legacy_county),
                               ('eircode',   pr.larch_eircode, pr.legacy_eircode)) AS v (attribute, larch_value, legacy_value)
)
SELECT a.line_of_business,
       a.attribute,
       count(*)                                                                                   AS customers,
       count(*) FILTER (WHERE nullif(a.larch_value, '') = nullif(a.legacy_value, ''))              AS kept,
       count(*) FILTER (WHERE nullif(a.larch_value, '') <> nullif(a.legacy_value, ''))             AS changed,
       count(*) FILTER (WHERE nullif(a.larch_value, '') IS NULL AND nullif(a.legacy_value, '') IS NOT NULL) AS lost,
       count(*) FILTER (WHERE nullif(a.larch_value, '') IS NOT NULL AND nullif(a.legacy_value, '') IS NULL) AS gained,
       count(*) FILTER (WHERE nullif(a.larch_value, '') IS NULL AND nullif(a.legacy_value, '') IS NULL)     AS missing,
       round(100.0 * count(*) FILTER (WHERE nullif(a.larch_value, '') IS NOT NULL) / count(*), 1) AS larch_complete_pct,
       round(100.0 * count(*) FILTER (WHERE nullif(a.legacy_value, '') IS NOT NULL) / count(*), 1) AS legacy_complete_pct
FROM attr AS a
GROUP BY a.line_of_business, a.attribute
ORDER BY a.line_of_business, a.attribute;

-- 2. Customers with anything lost: identifiers and the names of the attributes, not their values
WITH contact AS (
    SELECT DISTINCT ON (pc.party_id)
           pc.party_id, pc.email_address, pc.mobile_number, pc.address_line_1, pc.postal_code
    FROM core.party_contact AS pc
    WHERE pc.valid_from <= DATE '2025-12-05'
      AND (pc.valid_to IS NULL OR pc.valid_to > DATE '2025-12-05')
    ORDER BY pc.party_id, (pc.contact_type = 'PRIMARY') DESC, pc.valid_from DESC
)
SELECT p.party_id,
       p.legacy_customer_no,
       string_agg(DISTINCT pol.line_of_business, ', ')                                      AS portfolios,
       concat_ws(', ',
                 CASE WHEN c.email_address IS NULL AND lc.email_addr IS NOT NULL THEN 'email' END,
                 CASE WHEN c.mobile_number IS NULL AND lc.mbl_no IS NOT NULL THEN 'mobile' END,
                 CASE WHEN c.address_line_1 IS NULL AND lc.addr_ln1 IS NOT NULL THEN 'address 1' END,
                 CASE WHEN c.postal_code IS NULL AND lc.eircode IS NOT NULL THEN 'eircode' END)  AS attributes_lost,
       CASE WHEN c.party_id IS NULL THEN 'no current contact row' ELSE 'contact row incomplete' END AS problem
FROM core.party AS p
JOIN core.policy AS pol ON pol.policyholder_party_id = p.party_id AND pol.status = 'LIVE'
JOIN pas.customer AS lc ON lc.cust_no = p.legacy_customer_no
LEFT JOIN contact AS c ON c.party_id = p.party_id
WHERE (c.email_address IS NULL AND lc.email_addr IS NOT NULL)
   OR (c.mobile_number IS NULL AND lc.mbl_no IS NOT NULL)
   OR (c.address_line_1 IS NULL AND lc.addr_ln1 IS NOT NULL)
   OR (c.postal_code IS NULL AND lc.eircode IS NOT NULL)
GROUP BY p.party_id, p.legacy_customer_no, c.party_id, c.email_address, c.mobile_number, c.address_line_1,
         c.postal_code, lc.email_addr, lc.mbl_no, lc.addr_ln1, lc.eircode
ORDER BY p.party_id;
