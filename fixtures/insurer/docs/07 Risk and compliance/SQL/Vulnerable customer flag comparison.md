---
title: Vulnerable customer flag comparison
path: 07 Risk and compliance/SQL/Vulnerable customer flag comparison.sql
render: sql
dialect: db2
statement: select
author: Róisín Kehoe, Compliance Analyst
date: 2025-10-27
audience: Eimear Gaskin, Head of Compliance; Michelle Kearns, Claims Operations Manager
---
-- =====================================================================================================================
-- Vulnerable customers: the flag on the customer, on the claimant and in the lakehouse, compared
--
-- Purpose   The Consumer Protection Code expects us to identify vulnerable customers and act on it. We record the fact
--           in three places that do not talk to each other: PAS.CUSTOMER.VULN_IND (set by customer service at sale
--           or renewal), CLM.CLAIMANT.VULN_IND (set by the claims handler at first notification), and the lakehouse's
--           silver.customer.vulnerable_flag (conformed nightly from PAS and Larch, used by the complaints and
--           customer outcome reporting). This test compares the three for policyholders who claim, so that a
--           customer known to be vulnerable in one place is treated as such in the others.
-- Author    Róisín Kehoe, Compliance Analyst, for Eimear Gaskin, Head of Compliance
-- Date      2025-10-27
-- Server    KMCLM01 (Db2), schema CLM; PAS.POLICY_HDR and PAS.CUSTOMER are nicknames over KMPAS01, SILVER.CUSTOMER
--           a nickname over the lakehouse KMDW01 (ODBC wrapper to the Spark Thrift server; BOOLEAN arrives as
--           SMALLINT 1 or 0)
-- Reads     CLM.CLAIMANT, CLM.CLAIM, PAS.POLICY_HDR, PAS.CUSTOMER, SILVER.CUSTOMER
-- Writes    Nothing
--
-- Question  For policyholders who have claimed since 2024, do the customer record, the claimant record and the
--           lakehouse agree on whether the person is vulnerable, and where they disagree, is the claim still open?
--
-- Rules     - Policyholder claimant: CLMT_ROLE_CD 'PH'. Third-party claimants ('TP') have no customer record; their
--             flags are counted in statement 1 for scale only.
--           - The claim's customer: the PAS.POLICY_HDR term for the claim's POL_NO whose dates bracket the
--             occurrence, then its CUST_NO. Claims with no such term are left out (see the orphan records test).
--           - A flag is 'Y' when set, 'N' when set to N, '?' when null or the record is missing.
--           - Claims notified from 1 January 2024.
--
-- Change log
--   2025-05-26  RK  First version: customer against claimant only.
--   2025-10-27  RK  Lakehouse flag added over the SILVER nickname; open claims listed for the claims team leads.
--
-- Caveats   Larch customers (household and commercial migrated in 2025) carry their flag in core.party, which this
--           does not read; for them PAS.CUSTOMER may be stale, and the lakehouse flag is the better guide.
--           Data protection: a vulnerability flag can reveal health or circumstances, so the output shows claim
--           and customer numbers and the three flags only, no names, contact details or reasons. The list goes to
--           the claims team leads to correct the records. Lawful basis: GDPR Article 6(1)(c), the Code's
--           requirements on vulnerable customers; where the flag reflects health, Article 9(2)(g) and section 51 of
--           the Data Protection Act 2018 as set out in the record of processing.
-- =====================================================================================================================

-- 1. Agreement of the three flags, for policyholder and third-party claimants
WITH CLAIMED AS (
    SELECT K.CLM_NO, K.CLMT_SEQ, K.CLMT_ROLE_CD, C.CLM_STAT_CD, H.CUST_NO,
           COALESCE(K.VULN_IND, '?')                                            AS CLAIMANT_FLAG,
           COALESCE(U.VULN_IND, '?')                                            AS CUSTOMER_FLAG,
           CASE WHEN S.VULNERABLE_FLAG = 1 THEN 'Y' WHEN S.VULNERABLE_FLAG = 0 THEN 'N' ELSE '?' END AS LAKEHOUSE_FLAG
    FROM CLM.CLAIMANT K
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = K.CLM_NO
    LEFT OUTER JOIN PAS.POLICY_HDR H
           ON H.POL_NO = C.POL_NO AND C.OCRD_DT BETWEEN H.INCPT_DT AND H.EXPRY_DT
    LEFT OUTER JOIN PAS.CUSTOMER U ON U.CUST_NO = H.CUST_NO AND K.CLMT_ROLE_CD = 'PH'
    LEFT OUTER JOIN SILVER.CUSTOMER S ON S.CUSTOMER_ID = U.CUST_NO
    WHERE C.RPTD_DT >= DATE('2024-01-01')
)
SELECT CASE WHEN D.CLMT_ROLE_CD = 'PH' THEN 'Policyholder' ELSE 'Third party' END AS CLAIMANT_TYPE,
       D.CUSTOMER_FLAG, D.CLAIMANT_FLAG, D.LAKEHOUSE_FLAG,
       CASE WHEN D.CLMT_ROLE_CD <> 'PH' THEN 'n/a'
            WHEN D.CUSTOMER_FLAG = D.CLAIMANT_FLAG AND D.CLAIMANT_FLAG = D.LAKEHOUSE_FLAG THEN 'agree'
            WHEN 'Y' IN (D.CUSTOMER_FLAG, D.CLAIMANT_FLAG, D.LAKEHOUSE_FLAG) THEN 'disagree: vulnerable somewhere'
            ELSE 'disagree: unknown somewhere' END                                AS AGREEMENT,
       COUNT(*)                                                                    AS CLAIMANTS,
       SUM(CASE WHEN D.CLM_STAT_CD IN ('OP', 'RO') THEN 1 ELSE 0 END)              AS ON_OPEN_CLAIMS,
       COUNT(DISTINCT D.CUST_NO)                                                   AS CUSTOMERS
FROM CLAIMED D
GROUP BY D.CLMT_ROLE_CD, D.CUSTOMER_FLAG, D.CLAIMANT_FLAG, D.LAKEHOUSE_FLAG
ORDER BY CLAIMANT_TYPE, AGREEMENT, CLAIMANTS DESC
WITH UR;

-- 2. Open claims where a policyholder is vulnerable in one record and not in another: for the team leads
SELECT C.CLM_NO, C.TEAM_CD, C.LOB_CD, C.RPTD_DT, H.CUST_NO,
       COALESCE(U.VULN_IND, '?')                                                   AS CUSTOMER_FLAG,
       COALESCE(K.VULN_IND, '?')                                                   AS CLAIMANT_FLAG,
       CASE WHEN S.VULNERABLE_FLAG = 1 THEN 'Y' WHEN S.VULNERABLE_FLAG = 0 THEN 'N' ELSE '?' END AS LAKEHOUSE_FLAG,
       S.SOURCE_SYSTEM                                                             AS LAKEHOUSE_SOURCE,
       CASE WHEN COALESCE(K.VULN_IND, '?') <> 'Y' THEN 'Set the claimant flag and review contact plan'
            ELSE 'Tell customer service: customer record not flagged' END          AS ACTION
FROM CLM.CLAIMANT K
INNER JOIN CLM.CLAIM C ON C.CLM_NO = K.CLM_NO
INNER JOIN PAS.POLICY_HDR H
        ON H.POL_NO = C.POL_NO AND C.OCRD_DT BETWEEN H.INCPT_DT AND H.EXPRY_DT
INNER JOIN PAS.CUSTOMER U ON U.CUST_NO = H.CUST_NO
LEFT OUTER JOIN SILVER.CUSTOMER S ON S.CUSTOMER_ID = U.CUST_NO
WHERE K.CLMT_ROLE_CD = 'PH'
  AND C.CLM_STAT_CD IN ('OP', 'RO')
  AND (COALESCE(U.VULN_IND, 'N') = 'Y' OR COALESCE(K.VULN_IND, 'N') = 'Y' OR S.VULNERABLE_FLAG = 1)
  AND NOT (COALESCE(U.VULN_IND, 'N') = 'Y' AND COALESCE(K.VULN_IND, 'N') = 'Y' AND S.VULNERABLE_FLAG = 1)
ORDER BY C.TEAM_CD, C.RPTD_DT
WITH UR;
