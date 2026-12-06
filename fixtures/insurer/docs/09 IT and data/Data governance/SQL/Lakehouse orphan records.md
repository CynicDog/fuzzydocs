---
title: Lakehouse orphan records
path: 09 IT and data/Data governance/SQL/Lakehouse orphan records.sql
render: sql
dialect: spark
statement: select
author: Shane Mullarkey, Data Governance Lead
date: 2025-12-15
audience: Priya Raghunathan, Senior Data Engineer; Data Governance Forum
---
-- =====================================================================================================================
-- Orphans in the lakehouse: silver rows with no parent, KMDW01
--
-- Purpose   Delta tables carry no foreign keys, so nothing stops silver.policy loading a customer that
--           silver.customer never received, or silver.claim pointing at a policy term the policy load dropped. This
--           is the nightly referential check on the silver layer, one row a relationship, for the data quality
--           dashboard (rules DQ-LH-nn), and the detail of the one that breaks most: claims without their policy term.
-- Author    Shane Mullarkey, Data Governance Lead
-- Date      2025-12-15
-- Server    KMDW01 (Spark SQL on Delta), catalog kmdw01; the source mirrors through the kmclm01 and kmpas01 catalogs
-- Reads     silver.policy, silver.customer, silver.broker, silver.claim, silver.employee, silver.claim_financial,
--           silver.claim_payment, silver.complaint, silver.policy_coverage, silver.premium_transaction,
--           gold.large_claims; kmclm01.CLM.CLAIM, kmpas01.PAS.CUSTOMER (bronze mirrors of the sources)
-- Writes    Nothing
--
-- Question  Which silver rows have lost their parent, in silver itself or in the source they were copied from?
--
-- Rules     - A missing parent is a key not found in the parent table. A null key counts as an orphan, except
--             broker_code on silver.policy, which is null for direct business.
--           - silver.claim to silver.policy on both policy_number and term_seq: a claim must find the term it
--             occurred in, not just the policy.
--           - DQ-LH-11 and 12 look the other way, at the source: a silver claim or customer no longer in the
--             bronze mirror has been deleted or renumbered at source and will never be refreshed.
--
-- Change log
--   2025-05-12  SM  First version: policy to customer and broker, claim to policy.
--   2025-09-08  SM  Claim children (financials, payments, complaints) and handler to silver.employee.
--   2025-12-15  SM  Source-side checks over the bronze catalogs; detail of claims without a term split by cause,
--                   after the Larch household loads started arriving with term_seq restarted at 1.
--
-- Caveats   Run after the 02:30 silver loads finish (the orchestrator's dq_silver task). Counts on gold.large_claims
--           include claims closed since the gold build.
--           Data protection: keys only; silver.customer and silver.employee are pseudonymised already and no
--           contact column (silver.policy.contact_ref) is read. Lawful basis: GDPR Article 6(1)(c) and (f), data
--           quality for Solvency II reporting.
-- =====================================================================================================================

-- 1. One row a relationship
SELECT 'DQ-LH-01' AS rule_id, 'silver.policy -> silver.customer' AS relationship,
       count(*) AS child_rows, count_if(cu.customer_id IS NULL) AS orphans
FROM silver.policy AS p
LEFT JOIN silver.customer AS cu ON cu.customer_id = p.customer_id
UNION ALL
SELECT 'DQ-LH-02', 'silver.policy -> silver.broker (broker business)', count(*), count_if(b.broker_code IS NULL)
FROM silver.policy AS p
LEFT JOIN silver.broker AS b ON b.broker_code = p.broker_code
WHERE p.broker_code IS NOT NULL
UNION ALL
SELECT 'DQ-LH-03', 'silver.claim -> silver.policy (term)', count(*), count_if(p.policy_number IS NULL)
FROM silver.claim AS c
LEFT JOIN silver.policy AS p ON p.policy_number = c.policy_number AND p.term_seq = c.term_seq
UNION ALL
SELECT 'DQ-LH-04', 'silver.claim -> silver.employee (handler)', count(*), count_if(e.employee_id IS NULL)
FROM silver.claim AS c
LEFT JOIN silver.employee AS e ON e.employee_id = c.handler_id
WHERE c.status IN ('OP', 'RO')
UNION ALL
SELECT 'DQ-LH-05', 'silver.claim_financial -> silver.claim', count(*), count_if(c.claim_number IS NULL)
FROM silver.claim_financial AS f
LEFT JOIN silver.claim AS c ON c.claim_number = f.claim_number
UNION ALL
SELECT 'DQ-LH-06', 'silver.claim_payment -> silver.claim', count(*), count_if(c.claim_number IS NULL)
FROM silver.claim_payment AS cp
LEFT JOIN silver.claim AS c ON c.claim_number = cp.claim_number
UNION ALL
SELECT 'DQ-LH-07', 'silver.complaint -> silver.claim (where named)', count(*), count_if(c.claim_number IS NULL)
FROM silver.complaint AS k
LEFT JOIN silver.claim AS c ON c.claim_number = k.claim_number
WHERE k.claim_number IS NOT NULL
UNION ALL
SELECT 'DQ-LH-08', 'silver.complaint -> silver.customer', count(*), count_if(cu.customer_id IS NULL)
FROM silver.complaint AS k
LEFT JOIN silver.customer AS cu ON cu.customer_id = k.customer_id
UNION ALL
SELECT 'DQ-LH-09', 'silver.policy_coverage -> silver.policy', count(*), count_if(p.policy_number IS NULL)
FROM silver.policy_coverage AS pc
LEFT JOIN silver.policy AS p ON p.policy_number = pc.policy_number AND p.term_seq = pc.term_seq
UNION ALL
SELECT 'DQ-LH-10', 'silver.premium_transaction -> silver.policy', count(*), count_if(p.policy_number IS NULL)
FROM silver.premium_transaction AS t
LEFT JOIN silver.policy AS p ON p.policy_number = t.policy_number AND p.term_seq = t.term_seq
UNION ALL
SELECT 'DQ-LH-11', 'silver.claim -> kmclm01.CLM.CLAIM (source)', count(*), count_if(src.CLM_NO IS NULL)
FROM silver.claim AS c
LEFT JOIN kmclm01.CLM.CLAIM AS src ON src.CLM_NO = c.claim_number
UNION ALL
SELECT 'DQ-LH-12', 'silver.customer -> kmpas01.PAS.CUSTOMER (legacy source)', count(*), count_if(src.CUST_NO IS NULL)
FROM silver.customer AS cu
LEFT JOIN kmpas01.PAS.CUSTOMER AS src ON src.CUST_NO = cu.customer_id
WHERE cu.source_system = 'PAS'
UNION ALL
SELECT 'DQ-LH-13', 'gold.large_claims -> silver.claim', count(*), count_if(c.claim_number IS NULL)
FROM gold.large_claims AS lc
LEFT JOIN silver.claim AS c ON c.claim_number = lc.claim_number
ORDER BY rule_id;

-- 2. DQ-LH-03 in detail: claims without their term, by cause, line and source of the policy
WITH orphan AS (
    SELECT c.claim_number, c.policy_number, c.term_seq, c.line_of_business, c.occurrence_date
    FROM silver.claim AS c
    LEFT ANTI JOIN silver.policy AS p ON p.policy_number = c.policy_number AND p.term_seq = c.term_seq
),
terms AS (
    -- one row a policy: a migrated policy has PAS terms and LARCH terms, and is reported as LARCH
    SELECT p.policy_number,
           max(CASE WHEN p.source_system = 'LARCH' THEN 1 ELSE 0 END)                    AS has_larch_term,
           CASE WHEN max(CASE WHEN p.source_system = 'LARCH' THEN 1 ELSE 0 END) = 1 THEN 'LARCH'
                ELSE max(p.source_system) END                                            AS source_system,
           max(p.term_seq)                                                               AS last_term
    FROM silver.policy AS p
    GROUP BY p.policy_number
)
SELECT o.line_of_business,
       coalesce(t.source_system, '(none)')                                          AS policy_source,
       CASE WHEN t.policy_number IS NULL THEN 'policy not in silver'
            WHEN t.has_larch_term = 1 AND o.term_seq > t.last_term THEN 'term_seq beyond Larch terms (restarted at 1)'
            WHEN o.term_seq IS NULL THEN 'claim has no term_seq'
            ELSE 'term missing from the policy load' END                           AS cause,
       count(*)                                                                    AS claims,
       min(o.occurrence_date)                                                      AS earliest_occurrence,
       max(o.occurrence_date)                                                      AS latest_occurrence
FROM orphan AS o
LEFT JOIN terms AS t ON t.policy_number = o.policy_number
GROUP BY o.line_of_business, coalesce(t.source_system, '(none)'),
         CASE WHEN t.policy_number IS NULL THEN 'policy not in silver'
              WHEN t.has_larch_term = 1 AND o.term_seq > t.last_term THEN 'term_seq beyond Larch terms (restarted at 1)'
              WHEN o.term_seq IS NULL THEN 'claim has no term_seq'
              ELSE 'term missing from the policy load' END
ORDER BY claims DESC;
