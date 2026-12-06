---
title: Claims estate orphan records
path: 09 IT and data/Data governance/SQL/Claims estate orphan records.sql
render: sql
dialect: db2
statement: select
author: Shane Mullarkey, Data Governance Lead
date: 2025-11-10
audience: Michelle Kearns, Claims Operations Manager; claims data owners; Data Governance Forum
---
-- =====================================================================================================================
-- Orphan records across the claims estate: children without their parent, KMCLM01 and the legacy policy system
--
-- Purpose   Referential integrity across the claims database and the systems it points at. Db2 enforces no foreign
--           keys between CLM tables (the 2016 conversion dropped them for load speed) and none can exist across
--           servers, so this is the control: for every declared relationship of the claims estate, the child rows
--           whose parent is missing. One result row a test, for the data quality dashboard (rules DQ-REF-nn), and a
--           detail list for the first test, the one the actuaries care about.
-- Author    Shane Mullarkey, Data Governance Lead
-- Date      2025-11-10
-- Server    KMCLM01 (Db2), schema CLM; PAS.POLICY_HDR and PAS.CUSTOMER are federation nicknames over KMPAS01,
--           HR.EMPLOYEE a nickname over KMHR01 (hr), all in the CLMFED server definition
-- Reads     CLM.CLAIM, CLM.CLAIMANT, CLM.INJURY, CLM.PAYMENT, CLM.RESERVE_MVMT, CLM.RECOVERY, CLM.CLAIM_NOTE,
--           CLM.ADJUSTER_APPT, CLM.SIU_LINK, CLM.SIU_CASE, CLM.COMPLAINT; PAS.POLICY_HDR, PAS.CUSTOMER; HR.EMPLOYEE
-- Writes    Nothing
--
-- Question  Which claims point at no policy term, which payments, claimants and other records point at no claim,
--           and how many of each?
--
-- Rules     - DQ-REF-01: a claim's policy term is the PAS.POLICY_HDR row for its POL_NO whose inception and expiry
--             bracket the occurrence date (inclusive). "Policy unknown" and "no term covers the date" are counted
--             apart in the detail, because the second is usually a mid-term cancellation, not a broken key.
--           - Claims on policies migrated to Larch (household and commercial, 2025) still carry the legacy POL_NO,
--             and the legacy terms stay in PAS, so they are tested the same way.
--           - Every other test: child key not found in its parent; null keys are counted as orphans except on
--             CLM.COMPLAINT.CLM_NO, which is null for complaints not about a claim.
--
-- Change log
--   2025-03-24  SM  First version: DQ-REF-01 to 03 (policy term, payments, claimants) after the storm loads.
--   2025-08-04  SM  Injuries to claimants on both key columns; SIU links; complaints to PAS customers.
--   2025-11-10  SM  Handlers against HR; claims with no claimant (the reverse test); detail list for DQ-REF-01.
--
-- Caveats   Nicknames read KMPAS01 and KMHR01 live: run outside the PAS batch window (01:00 to 04:30).
--           Data protection: keys only (claim, policy, customer and employee numbers); no names, addresses or
--           injury details are read, and the detail list shows claim and policy numbers. Lawful basis: GDPR Article
--           6(1)(c) and (f), the data quality obligations of Solvency II and the accuracy principle (Article
--           5(1)(d)).
-- =====================================================================================================================

-- 1. One row a test
SELECT 'DQ-REF-01' AS RULE_ID, 'CLM.CLAIM -> PAS.POLICY_HDR (term at occurrence)' AS RELATIONSHIP,
       COUNT(*) AS CHILD_ROWS, SUM(CASE WHEN H.POL_NO IS NULL THEN 1 ELSE 0 END) AS ORPHANS
FROM CLM.CLAIM C
LEFT OUTER JOIN PAS.POLICY_HDR H
       ON H.POL_NO = C.POL_NO AND C.OCRD_DT BETWEEN H.INCPT_DT AND H.EXPRY_DT
UNION ALL
SELECT 'DQ-REF-02', 'CLM.PAYMENT -> CLM.CLAIM', COUNT(*), SUM(CASE WHEN C.CLM_NO IS NULL THEN 1 ELSE 0 END)
FROM CLM.PAYMENT P
LEFT OUTER JOIN CLM.CLAIM C ON C.CLM_NO = P.CLM_NO
UNION ALL
SELECT 'DQ-REF-03', 'CLM.CLAIMANT -> CLM.CLAIM', COUNT(*), SUM(CASE WHEN C.CLM_NO IS NULL THEN 1 ELSE 0 END)
FROM CLM.CLAIMANT K
LEFT OUTER JOIN CLM.CLAIM C ON C.CLM_NO = K.CLM_NO
UNION ALL
SELECT 'DQ-REF-04', 'CLM.INJURY -> CLM.CLAIMANT', COUNT(*), SUM(CASE WHEN K.CLM_NO IS NULL THEN 1 ELSE 0 END)
FROM CLM.INJURY I
LEFT OUTER JOIN CLM.CLAIMANT K ON K.CLM_NO = I.CLM_NO AND K.CLMT_SEQ = I.CLMT_SEQ
UNION ALL
SELECT 'DQ-REF-05', 'CLM.RESERVE_MVMT -> CLM.CLAIM', COUNT(*), SUM(CASE WHEN C.CLM_NO IS NULL THEN 1 ELSE 0 END)
FROM CLM.RESERVE_MVMT R
LEFT OUTER JOIN CLM.CLAIM C ON C.CLM_NO = R.CLM_NO
UNION ALL
SELECT 'DQ-REF-06', 'CLM.RECOVERY -> CLM.CLAIM', COUNT(*), SUM(CASE WHEN C.CLM_NO IS NULL THEN 1 ELSE 0 END)
FROM CLM.RECOVERY V
LEFT OUTER JOIN CLM.CLAIM C ON C.CLM_NO = V.CLM_NO
UNION ALL
SELECT 'DQ-REF-07', 'CLM.CLAIM_NOTE -> CLM.CLAIM', COUNT(*), SUM(CASE WHEN C.CLM_NO IS NULL THEN 1 ELSE 0 END)
FROM CLM.CLAIM_NOTE N
LEFT OUTER JOIN CLM.CLAIM C ON C.CLM_NO = N.CLM_NO
UNION ALL
SELECT 'DQ-REF-08', 'CLM.ADJUSTER_APPT -> CLM.CLAIM', COUNT(*), SUM(CASE WHEN C.CLM_NO IS NULL THEN 1 ELSE 0 END)
FROM CLM.ADJUSTER_APPT A
LEFT OUTER JOIN CLM.CLAIM C ON C.CLM_NO = A.CLM_NO
UNION ALL
SELECT 'DQ-REF-09', 'CLM.SIU_LINK -> CLM.SIU_CASE', COUNT(*), SUM(CASE WHEN S.SIU_CASE_ID IS NULL THEN 1 ELSE 0 END)
FROM CLM.SIU_LINK L
LEFT OUTER JOIN CLM.SIU_CASE S ON S.SIU_CASE_ID = L.SIU_CASE_ID
UNION ALL
SELECT 'DQ-REF-10', 'CLM.SIU_LINK -> CLM.CLAIM', COUNT(*), SUM(CASE WHEN C.CLM_NO IS NULL THEN 1 ELSE 0 END)
FROM CLM.SIU_LINK L
LEFT OUTER JOIN CLM.CLAIM C ON C.CLM_NO = L.CLM_NO
UNION ALL
SELECT 'DQ-REF-11', 'CLM.COMPLAINT -> CLM.CLAIM (where a claim is named)', COUNT(*),
       SUM(CASE WHEN C.CLM_NO IS NULL THEN 1 ELSE 0 END)
FROM CLM.COMPLAINT M
LEFT OUTER JOIN CLM.CLAIM C ON C.CLM_NO = M.CLM_NO
WHERE M.CLM_NO IS NOT NULL
UNION ALL
SELECT 'DQ-REF-12', 'CLM.COMPLAINT -> PAS.CUSTOMER', COUNT(*), SUM(CASE WHEN U.CUST_NO IS NULL THEN 1 ELSE 0 END)
FROM CLM.COMPLAINT M
LEFT OUTER JOIN PAS.CUSTOMER U ON U.CUST_NO = M.CUST_NO
UNION ALL
SELECT 'DQ-REF-13', 'CLM.CLAIM -> HR.EMPLOYEE (handler)', COUNT(*), SUM(CASE WHEN E.EMP_NO IS NULL THEN 1 ELSE 0 END)
FROM CLM.CLAIM C
LEFT OUTER JOIN HR.EMPLOYEE E ON E.EMP_NO = C.HNDLR_ID
WHERE C.HNDLR_ID IS NOT NULL
UNION ALL
-- the reverse: a claim with no claimant at all cannot be paid or reserved by claimant
SELECT 'DQ-REF-14', 'CLM.CLAIM with no CLM.CLAIMANT', COUNT(*), SUM(CASE WHEN K.CLM_NO IS NULL THEN 1 ELSE 0 END)
FROM CLM.CLAIM C
LEFT OUTER JOIN (SELECT DISTINCT CLM_NO FROM CLM.CLAIMANT) K ON K.CLM_NO = C.CLM_NO
ORDER BY 1
WITH UR;

-- 2. DQ-REF-01 in detail: claims with no policy term at the occurrence date, and whether the policy exists at all
SELECT C.CLM_NO, C.POL_NO, C.LOB_CD, C.OCRD_DT, C.RPTD_DT, C.CLM_STAT_CD, C.TEAM_CD,
       CASE WHEN ANY_TERM.POL_NO IS NULL THEN 'Policy unknown in PAS'
            ELSE 'No term covers the occurrence date' END                    AS PROBLEM,
       ANY_TERM.FIRST_INCPT_DT, ANY_TERM.LAST_EXPRY_DT, ANY_TERM.LAST_CNCL_DT
FROM CLM.CLAIM C
LEFT OUTER JOIN PAS.POLICY_HDR H
       ON H.POL_NO = C.POL_NO AND C.OCRD_DT BETWEEN H.INCPT_DT AND H.EXPRY_DT
LEFT OUTER JOIN (SELECT T.POL_NO, MIN(T.INCPT_DT) AS FIRST_INCPT_DT, MAX(T.EXPRY_DT) AS LAST_EXPRY_DT,
                        MAX(T.CNCL_DT) AS LAST_CNCL_DT
                 FROM PAS.POLICY_HDR T
                 GROUP BY T.POL_NO) ANY_TERM
       ON ANY_TERM.POL_NO = C.POL_NO
WHERE H.POL_NO IS NULL
ORDER BY PROBLEM, C.LOB_CD, C.RPTD_DT DESC
WITH UR;
