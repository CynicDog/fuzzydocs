---
title: Larch duplicate party candidates
path: 10 Distribution and products/SQL/Larch duplicate party candidates.sql
render: sql
dialect: postgres
statement: select
author: Caoimhe Nestor, Customer Data Steward
date: 2025-06-04
audience: Shane Mullarkey, Data Governance Lead; Ultan Brereton, Data Migration Lead, Project Larch
---
-- =====================================================================================================================
-- Tessellate (Project Larch): duplicate party candidates, same name and date of birth under different party ids
--
-- Purpose   Before the household customers are migrated, find the people Tessellate already holds twice: two
--           party rows with the same given name, family name and date of birth. Each pair gets a strength from what
--           else they share (postal code, email, legacy customer number) so the customer data team can merge the
--           strong ones in bulk and review the rest. One customer under two parties means two renewal notices, two
--           marketing consents and, for the breach work, two people where there is one.
-- Question  How many of our individual customers exist more than once in Tessellate, and which pairs are safe to
--           merge without a human looking at them?
-- Author    Caoimhe Nestor, Customer Data Steward, for Shane Mullarkey, Data Governance Lead, and Ultan Brereton
-- Date      2025-06-04
-- Server    LARCH01 (PostgreSQL 15), database tessellate; PAS.CUSTOMER read through postgres_fdw from KMPAS01
-- Reads     core.party, core.party_contact, PAS.CUSTOMER (foreign table)
--
-- Rules
--   - Individuals only (party_type = 'INDIVIDUAL'); organisations are matched on LEI and are another script.
--   - Name match: lower case, fadas folded (á to a and so on), apostrophes, hyphens and spaces removed, so
--     "Ó Briain" and "O'Briain" match. Date of birth must be equal and not null.
--   - Strength, from contacts valid today (valid_to null or in the future):
--       STRONG    same postal code, or same email address
--       LEGACY    both carry the same legacy_customer_no (a migration double-load, not a real duplicate)
--       WEAK      name and date of birth only
--   - legacy_customer_no is checked against PAS.CUSTOMER: a number that no longer resolves on the PAS is reported.
--
-- Change log
--   2025-03-12  CN  First version: exact name and date of birth.
--   2025-06-04  CN  Name folding; strength from contacts; legacy number double-loads; legacy number check.
--
-- Caveats   Names and dates of birth are compared but not selected: the output is party ids and the match strength
--           only. Twins with the same name do not exist in practice; parent and child with the same name differ
--           on date of birth, so they are not candidates.
-- =====================================================================================================================

WITH person AS (
    SELECT p.party_id, p.date_of_birth, p.legacy_customer_no, p.created_at,
           translate(regexp_replace(lower(p.given_name),  '[\s''-]', '', 'g'), 'áéíóú', 'aeiou')  AS given_key,
           translate(regexp_replace(lower(p.family_name), '[\s''-]', '', 'g'), 'áéíóú', 'aeiou')  AS family_key
    FROM core.party p
    WHERE p.party_type = 'INDIVIDUAL'
      AND p.date_of_birth IS NOT NULL
),
contact AS (
    SELECT pc.party_id,
           upper(replace(pc.postal_code, ' ', ''))                                                AS postal_key,
           lower(pc.email_address)                                                                AS email_key
    FROM core.party_contact pc
    JOIN core.party p ON p.party_id = pc.party_id
    WHERE p.party_type = 'INDIVIDUAL'
      AND (pc.valid_to IS NULL OR pc.valid_to > current_date)
),
pair AS (
    SELECT a.party_id AS party_id_a, b.party_id AS party_id_b,
           a.legacy_customer_no AS legacy_a, b.legacy_customer_no AS legacy_b,
           greatest(a.created_at, b.created_at)::date                                             AS later_created
    FROM person a
    JOIN person b
      ON b.date_of_birth = a.date_of_birth
     AND b.given_key = a.given_key
     AND b.family_key = a.family_key
     AND b.party_id > a.party_id
),
scored AS (
    SELECT pr.*,
           EXISTS (SELECT 1 FROM contact ca JOIN contact cb ON cb.postal_key = ca.postal_key
                    WHERE ca.party_id = pr.party_id_a AND cb.party_id = pr.party_id_b
                      AND ca.postal_key IS NOT NULL)                                              AS same_postcode,
           EXISTS (SELECT 1 FROM contact ca JOIN contact cb ON cb.email_key = ca.email_key
                    WHERE ca.party_id = pr.party_id_a AND cb.party_id = pr.party_id_b
                      AND ca.email_key IS NOT NULL)                                               AS same_email,
           CASE WHEN pr.legacy_a IS NOT NULL AND pr.legacy_a = pr.legacy_b THEN 'LEGACY'
                WHEN pr.legacy_a IS NOT NULL AND pr.legacy_b IS NOT NULL THEN 'TWO LEGACY CUSTOMERS'
                WHEN coalesce(pr.legacy_a, pr.legacy_b) IS NOT NULL THEN 'ONE LEGACY'
                ELSE 'LARCH ONLY' END                                                             AS legacy_shape
    FROM pair pr
),
graded AS (
    SELECT s.*,
           CASE WHEN s.legacy_shape = 'LEGACY' THEN 'LEGACY'
                WHEN s.same_postcode OR s.same_email THEN 'STRONG'
                ELSE 'WEAK' END                                                                   AS strength
    FROM scored s
)
-- 1. Summary: pairs by strength and by where the two records came from
SELECT g.strength, g.legacy_shape,
       count(*)                                                                                   AS pairs,
       count(*) FILTER (WHERE g.same_postcode)                                                    AS same_postcode,
       count(*) FILTER (WHERE g.same_email)                                                       AS same_email,
       count(*) FILTER (WHERE g.later_created >= date '2025-01-01')                               AS second_record_in_2025,
       round(100.0 * count(*) / sum(count(*)) OVER (), 1)                                         AS pct_of_pairs
FROM graded g
GROUP BY ROLLUP (g.strength, g.legacy_shape)
ORDER BY g.strength NULLS LAST, g.legacy_shape NULLS LAST;

-- 2. The merge list: ids only, the older party kept as the survivor
SELECT g.party_id_a AS survivor_party_id, g.party_id_b AS merge_party_id, g.strength, g.legacy_shape,
       g.legacy_a, g.legacy_b,
       (ca.CUST_NO IS NOT NULL OR g.legacy_a IS NULL)                                             AS legacy_a_resolves,
       (cb.CUST_NO IS NOT NULL OR g.legacy_b IS NULL)                                             AS legacy_b_resolves
FROM graded g
JOIN core.party pa ON pa.party_id = g.party_id_a
JOIN core.party pb ON pb.party_id = g.party_id_b
LEFT JOIN PAS.CUSTOMER ca ON ca.CUST_NO = pa.legacy_customer_no
LEFT JOIN PAS.CUSTOMER cb ON cb.CUST_NO = pb.legacy_customer_no
WHERE g.strength IN ('STRONG', 'LEGACY')
ORDER BY g.strength, g.party_id_a;
