---
title: Larch direct debit mandate coverage
path: 10 Distribution and products/SQL/Larch direct debit mandate coverage.sql
render: sql
dialect: postgres
statement: select
author: Peadar Lyne, Billing and Collections Analyst
date: 2025-10-21
audience: Kevin Lally, Head of Distribution; Saoirse Quigley, Programme Director, Project Larch
---
-- =====================================================================================================================
-- Tessellate (Project Larch): instalment policyholders without an active SEPA direct debit mandate
--
-- Purpose   Customers who pay by monthly instalments need an active SEPA direct debit mandate in Tessellate before
--           the first collection run after go-live; a policyholder whose only mandate is cancelled, suspended or
--           lapsed will miss a collection, fall into arrears and, under the non-payment process, may lose cover.
--           This finds them, by line and by why the mandate is not active, for the customer contact campaign
--           that Kevin Lally's team runs before the collection cut-over.
-- Question  How many of our instalment customers in Tessellate would not be collected from today, and why?
-- Author    Peadar Lyne, Billing and Collections Analyst, for Kevin Lally, Head of Distribution, and Saoirse Quigley
-- Date      2025-10-21
-- Server    LARCH01 (PostgreSQL 15), database tessellate; PAS.BROKER read through postgres_fdw from KMPAS01
-- Reads     core.policy, core.party, billing.direct_debit_mandate, PAS.BROKER (foreign table)
--
-- Rules
--   - In-force policies (status = 'IN_FORCE'), direct business only (broker_code null): a broker collects its own
--     clients' premium and pays us net of commission, so a broker's client has no mandate with us.
--   - The payment plan is held in the billing engine's account table, which is not replicated to the reporting
--     schema yet; until it is, a policyholder is an instalment payer if they have ever signed a mandate with us.
--     Policyholders with no mandate at all are counted (annual payers by card, or a mandate never captured)
--     but cannot be split here.
--   - Active: a mandate with status 'ACTIVE'. A mandate unused for 36 months lapses under the SEPA scheme rules:
--     an ACTIVE mandate signed more than 36 months ago is flagged for a collection check, not counted as missing.
--   - The latest mandate (by signed_date) gives the reason a policyholder has no active one.
--
-- Change log
--   2025-08-27  PL  First version: policyholders with no ACTIVE mandate.
--   2025-10-21  PL  Direct only; latest mandate's status as the reason; 36-month check; brokers' clients with a
--                   mandate held by us.
--
-- Caveats   No bank account numbers are selected; the campaign tool takes party ids. Parties merged in the duplicate
--           party work keep their mandates on the survivor, so run this after the weekly merge.
-- =====================================================================================================================

WITH holder AS (
    SELECT DISTINCT p.policyholder_party_id AS party_id, p.line_of_business
    FROM core.policy p
    JOIN core.party pa ON pa.party_id = p.policyholder_party_id
    WHERE p.status = 'IN_FORCE'
      AND p.broker_code IS NULL
),
mandate AS (
    SELECT m.party_id, m.status, m.signed_date,
           row_number() OVER (PARTITION BY m.party_id ORDER BY m.signed_date DESC, m.mandate_reference) AS recency,
           bool_or(m.status = 'ACTIVE') OVER (PARTITION BY m.party_id)                             AS has_active,
           count(*) OVER (PARTITION BY m.party_id)                                                 AS mandates
    FROM billing.direct_debit_mandate m
    JOIN core.party pa ON pa.party_id = m.party_id
),
latest AS (
    SELECT * FROM mandate WHERE recency = 1
),
classed AS (
    SELECT h.party_id, h.line_of_business, l.status AS latest_status, l.signed_date AS latest_signed, l.mandates,
           CASE WHEN l.party_id IS NULL THEN 'NO MANDATE EVER'
                WHEN l.has_active AND l.signed_date < current_date - interval '36 months' THEN 'ACTIVE, CHECK USE'
                WHEN l.has_active THEN 'ACTIVE'
                ELSE 'NOT ACTIVE: ' || l.status END                                                AS position
    FROM holder h
    LEFT JOIN latest l ON l.party_id = h.party_id
)
-- 1. Direct in-force policyholders by line and mandate position
SELECT c.line_of_business, c.position,
       count(*)                                                                                    AS policyholders,
       round(100.0 * count(*) / sum(count(*)) OVER (PARTITION BY c.line_of_business), 1)           AS pct_of_line,
       CASE WHEN c.position <> 'NO MANDATE EVER' THEN
           round(100.0 * count(*) / nullif(sum(count(*)) FILTER (WHERE c.position <> 'NO MANDATE EVER')
                                               OVER (PARTITION BY c.line_of_business), 0), 1) END  AS pct_of_instalment_payers,
       min(c.latest_signed)                                                                        AS oldest_latest_mandate
FROM classed c
GROUP BY c.line_of_business, c.position
ORDER BY c.line_of_business, c.position;

-- 2. The contact list: instalment payers with no active mandate, ids only, most recently lost first
SELECT c.party_id, c.line_of_business, c.latest_status, c.latest_signed, c.mandates,
       current_date - c.latest_signed                                                              AS days_since_signed
FROM classed c
WHERE c.position LIKE 'NOT ACTIVE%'
ORDER BY c.latest_signed DESC, c.party_id;

-- 3. Brokers' clients for whom we hold an active mandate: we should not be collecting from them
SELECT b.BRKR_CD, b.BRKR_NM, p.line_of_business,
       count(DISTINCT p.policyholder_party_id)                                                     AS clients_with_our_mandate
FROM core.policy p
JOIN PAS.BROKER b                    ON b.BRKR_CD = p.broker_code
JOIN core.party pa                   ON pa.party_id = p.policyholder_party_id
JOIN billing.direct_debit_mandate m  ON m.party_id = pa.party_id AND m.status = 'ACTIVE'
WHERE p.status = 'IN_FORCE'
GROUP BY b.BRKR_CD, b.BRKR_NM, p.line_of_business
ORDER BY clients_with_our_mandate DESC;
