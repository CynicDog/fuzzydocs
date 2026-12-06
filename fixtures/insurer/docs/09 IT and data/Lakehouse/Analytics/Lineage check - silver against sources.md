---
title: Lineage check - silver against sources
path: 09 IT and data/Lakehouse/Analytics/Lineage check - silver against sources.sql
render: sql
dialect: spark
statement: select
author: Rachel Dempsey, Risk Analyst
date: 2026-01-09
audience: Shane Mullarkey, Data Governance Lead; Marieke van Dalen, Chief Risk Officer; Dr Padraig Lennon, Head of Actuarial Function
---
-- =====================================================================================================================
-- Lineage check at the 2025 year end: silver counts against their source systems
--
-- Purpose   The Solvency II data quality assessment (Delegated Regulation (EU) 2015/35, Article 19, and the
--           Actuarial Function's data report) needs evidence that the lakehouse tables the year-end figures come
--           from are complete and accurate copies of the systems of record. This reconciles each silver table to
--           its source by the copy relationship the data catalogue declares: claims to the claims system, legacy
--           policy terms and customers to the policy administration system, brokers to the broker master,
--           employees to HR. One row per table: rows on both sides, rows on one side only, and rows whose key
--           attributes differ.
-- Author    Rachel Dempsey, Risk Analyst, Risk Management Function, for Shane Mullarkey's data quality report
-- Date      2026-01-09
-- Server    KMDW01 (Spark SQL on Delta), read only; sources through the kmclm01, kmpas01 and kmhr01 catalogs
--           (bronze mirrors landed nightly)
-- Reads     silver.claim, silver.policy, silver.customer, silver.broker, silver.employee;
--           kmclm01.CLM.CLAIM, kmpas01.PAS.POLICY_HDR, kmpas01.PAS.CUSTOMER, kmpas01.PAS.BROKER, kmhr01.hr.EMPLOYEE
--
-- Question  Is every source row in silver once, is nothing in silver that the source does not hold, and do the
--           attributes the year-end figures depend on (line, status, premium, dates) agree?
--
-- Change log
--   2025-06-27  RD  First version for the half-year data quality report: claims and policies, counts only.
--   2025-10-01  RD  Attribute checks: claim line and status, policy premium and inception; customers and brokers.
--   2026-01-09  RD  Year-end run; employees (pseudonymised copy); Larch-sourced silver rows set aside as expected.
--
-- Caveats   - Policy terms and customers that Larch has taken over are in silver but not (or no longer) the record in
--             PAS: silver rows with source_system 'LARCH' are excluded, and PAS terms migrated (and so dropped from
--             silver by design) are counted as 'source only' and explained in the Larch reconciliation.
--           - Claim status is compared after silver's mapping (OP, CL, RO to OPEN, CLOSED, REOPENED).
--           - Premium tolerance one euro; a non-euro term in PAS is not loaded and shows as source only.
-- =====================================================================================================================

SELECT 'silver.claim <- kmclm01.CLM.CLAIM'                                   AS lineage,
       SUM(CASE WHEN s.claim_number IS NOT NULL AND k.CLM_NO IS NOT NULL THEN 1 ELSE 0 END) AS on_both,
       SUM(CASE WHEN s.claim_number IS NULL THEN 1 ELSE 0 END)               AS source_only,
       SUM(CASE WHEN k.CLM_NO IS NULL THEN 1 ELSE 0 END)                     AS silver_only,
       SUM(CASE WHEN s.claim_number IS NOT NULL AND k.CLM_NO IS NOT NULL
                 AND (s.policy_number <> k.POL_NO
                      OR s.occurrence_date <> k.OCRD_DT
                      OR s.status <> CASE k.CLM_STAT_CD WHEN 'OP' THEN 'OPEN' WHEN 'CL' THEN 'CLOSED'
                                                        WHEN 'RO' THEN 'REOPENED' END) THEN 1 ELSE 0 END) AS attribute_mismatch
FROM silver.claim AS s
FULL OUTER JOIN kmclm01.CLM.CLAIM AS k
  ON s.claim_number = k.CLM_NO

UNION ALL

SELECT 'silver.policy <- kmpas01.PAS.POLICY_HDR',
       SUM(CASE WHEN s.policy_number IS NOT NULL AND h.POL_NO IS NOT NULL THEN 1 ELSE 0 END),
       SUM(CASE WHEN s.policy_number IS NULL THEN 1 ELSE 0 END),
       SUM(CASE WHEN h.POL_NO IS NULL THEN 1 ELSE 0 END),
       SUM(CASE WHEN s.policy_number IS NOT NULL AND h.POL_NO IS NOT NULL
                 AND (abs(s.gross_written_premium - h.GWP_AMT) > 1
                      OR s.inception_date <> h.INCPT_DT
                      OR s.line_of_business <> h.LOB_CD
                      OR s.customer_id <> h.CUST_NO) THEN 1 ELSE 0 END)
FROM (SELECT p.policy_number, p.term_seq, p.gross_written_premium, p.inception_date, p.line_of_business, p.customer_id
      FROM silver.policy AS p
      WHERE p.source_system = 'PAS') AS s
FULL OUTER JOIN kmpas01.PAS.POLICY_HDR AS h
  ON s.policy_number = h.POL_NO
 AND s.term_seq = h.TERM_SEQ

UNION ALL

SELECT 'silver.customer <- kmpas01.PAS.CUSTOMER',
       SUM(CASE WHEN s.customer_id IS NOT NULL AND c.CUST_NO IS NOT NULL THEN 1 ELSE 0 END),
       SUM(CASE WHEN s.customer_id IS NULL THEN 1 ELSE 0 END),
       SUM(CASE WHEN c.CUST_NO IS NULL THEN 1 ELSE 0 END),
       SUM(CASE WHEN s.customer_id IS NOT NULL AND c.CUST_NO IS NOT NULL
                 AND (s.county <> c.CNTY_NM
                      OR s.party_type <> c.CUST_TYP_CD
                      OR s.birth_year <> year(c.BRTH_DT)) THEN 1 ELSE 0 END)
FROM (SELECT cu.customer_id, cu.county, cu.party_type, cu.birth_year
      FROM silver.customer AS cu
      WHERE cu.source_system = 'PAS') AS s
FULL OUTER JOIN kmpas01.PAS.CUSTOMER AS c
  ON s.customer_id = c.CUST_NO

UNION ALL

SELECT 'silver.broker <- kmpas01.PAS.BROKER',
       SUM(CASE WHEN s.broker_code IS NOT NULL AND b.BRKR_CD IS NOT NULL THEN 1 ELSE 0 END),
       SUM(CASE WHEN s.broker_code IS NULL THEN 1 ELSE 0 END),
       SUM(CASE WHEN b.BRKR_CD IS NULL THEN 1 ELSE 0 END),
       SUM(CASE WHEN s.broker_code IS NOT NULL AND b.BRKR_CD IS NOT NULL
                 AND (s.regulator_ref <> b.CBI_REF OR s.agreement_start <> b.TOBA_DT) THEN 1 ELSE 0 END)
FROM silver.broker AS s
FULL OUTER JOIN kmpas01.PAS.BROKER AS b
  ON s.broker_code = b.BRKR_CD

UNION ALL

-- employees: the copy is pseudonymised, so only the key and the dates are compared
SELECT 'silver.employee <- kmhr01.hr.EMPLOYEE',
       SUM(CASE WHEN s.employee_id IS NOT NULL AND e.EMP_NO IS NOT NULL THEN 1 ELSE 0 END),
       SUM(CASE WHEN s.employee_id IS NULL THEN 1 ELSE 0 END),
       SUM(CASE WHEN e.EMP_NO IS NULL THEN 1 ELSE 0 END),
       SUM(CASE WHEN s.employee_id IS NOT NULL AND e.EMP_NO IS NOT NULL
                 AND (s.hire_date <> e.HIRE_DATE
                      OR COALESCE(s.termination_date, DATE'9999-12-31') <> COALESCE(e.LEAVE_DATE, DATE'9999-12-31'))
                THEN 1 ELSE 0 END)
FROM silver.employee AS s
FULL OUTER JOIN kmhr01.hr.EMPLOYEE AS e
  ON s.employee_id = e.EMP_NO
ORDER BY 1;
