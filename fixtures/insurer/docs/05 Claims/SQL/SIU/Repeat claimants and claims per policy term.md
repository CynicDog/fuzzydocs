---
title: Repeat claimants and claims per policy term
path: 05 Claims/SQL/SIU/Repeat claimants and claims per policy term.sql
render: sql
dialect: db2
statement: select
author: Darragh Loughnane, SIU Analyst
date: 2025-05-28
audience: Ciarán Mulready, Head of Special Investigations Unit
---
-- =====================================================================================================================
-- Repeat claimants and claims per policy term
--
-- Purpose   After Operation Hawthorn Ciarán asked for a standing view of policyholders who claim again and again.
--           Statement 1 gives the baseline: how many policy terms carry 0, 1, 2 or 3+ claims, by line, so that a
--           "frequent" claimant is judged against the book and not against a feeling. Statement 2 lists the
--           customers with three or more claims in 36 months across all their policies, with the broker who placed
--           them, for the SIU's monthly triage.
-- Author    Darragh Loughnane, SIU Analyst
-- Date      2025-05-28
-- Server    KMCLM01 (Db2), schema CLM; PAS.POLICY_HDR, PAS.CUSTOMER, PAS.BROKER and PAS.PREMIUM_TXN are federation
--           nicknames over KMPAS01 (schema PAS)
-- Reads     CLM.CLAIM, PAS.POLICY_HDR, PAS.CUSTOMER, PAS.BROKER, PAS.PREMIUM_TXN
-- Writes    Nothing
--
-- Question  How many claims does a policy term normally carry, and which customers claim well above that?
--
-- Rules
--   - A claim's policy term: the PAS.POLICY_HDR row with the claim's POL_NO whose INCPT_DT <= OCRD_DT < EXPRY_DT.
--     A claim that falls in no term (occurrence after a cancellation, or keyed against the wrong policy) is
--     counted in statement 1's UNMATCHED row and investigated separately.
--   - Terms in scope for statement 1: incepted 1 January 2023 to 31 May 2024, so every term has run its full year.
--   - The customer is POLICY_HDR.CUST_NO of the term; one customer may hold motor and household policies.
--   - Statement 2 counts claims occurring in the 36 months to the run date, excluding Storm Fennick: a storm claim
--     is not a behaviour.
--
-- Change log
--   2025-04-30  DL  First version: claims per policy number, ignoring terms.
--   2025-05-14  DL  Matched to the term by occurrence date (a five-year customer looked like a repeat claimant).
--   2025-05-28  DL  Baseline distribution by line; broker added at Ciarán's request; storm claims excluded;
--                   claims on terms later cancelled (PAS.PREMIUM_TXN 'CN'), as the Hawthorn policies were.
--
-- Caveats   Statement 2 identifies customers by number only; names and addresses are looked up in the policy system
--           case by case, and only for customers the SIU opens a case on. A list is a reason to look, not a finding.
-- =====================================================================================================================

-- 1. Policy terms by number of claims, by line
WITH TERM AS (
    SELECT H.POL_NO, H.TERM_SEQ, H.LOB_CD, H.INCPT_DT, H.EXPRY_DT
    FROM PAS.POLICY_HDR H
    WHERE H.INCPT_DT BETWEEN DATE('2023-01-01') AND DATE('2024-05-31')
),
CLAIMS_ON_TERM AS (
    SELECT T.POL_NO, T.TERM_SEQ, T.LOB_CD, COUNT(C.CLM_NO) AS N_CLAIMS
    FROM TERM T
    LEFT OUTER JOIN CLM.CLAIM C
           ON C.POL_NO = T.POL_NO
          AND C.OCRD_DT >= T.INCPT_DT
          AND C.OCRD_DT < T.EXPRY_DT
    GROUP BY T.POL_NO, T.TERM_SEQ, T.LOB_CD
)
SELECT K.LOB_CD,
       CASE WHEN K.N_CLAIMS >= 3 THEN '3+' ELSE CHAR(K.N_CLAIMS) END                   AS CLAIMS_ON_TERM,
       COUNT(*)                                                                         AS TERMS,
       DECIMAL(100.0 * COUNT(*) / SUM(COUNT(*)) OVER (PARTITION BY K.LOB_CD), 5, 1)    AS PCT_OF_TERMS
FROM CLAIMS_ON_TERM K
GROUP BY K.LOB_CD, CASE WHEN K.N_CLAIMS >= 3 THEN '3+' ELSE CHAR(K.N_CLAIMS) END
UNION ALL
SELECT C.LOB_CD, 'UNMATCHED', COUNT(*), DECIMAL(NULL, 5, 1)
FROM CLM.CLAIM C
WHERE C.OCRD_DT >= DATE('2023-01-01')
  AND NOT EXISTS (SELECT 1 FROM PAS.POLICY_HDR H
                  WHERE H.POL_NO = C.POL_NO AND C.OCRD_DT >= H.INCPT_DT AND C.OCRD_DT < H.EXPRY_DT)
GROUP BY C.LOB_CD
ORDER BY 1, 2
WITH UR;

-- 2. Customers with three or more non-storm claims in 36 months, across all their policies
WITH CLAIM_TERM AS (
    SELECT C.CLM_NO, C.LOB_CD, C.OCRD_DT, C.SIU_REF_IND, H.POL_NO, H.TERM_SEQ, H.CUST_NO, H.BRKR_CD, H.CHNL_CD
    FROM CLM.CLAIM C
    INNER JOIN PAS.POLICY_HDR H
            ON H.POL_NO = C.POL_NO
           AND C.OCRD_DT >= H.INCPT_DT
           AND C.OCRD_DT < H.EXPRY_DT
    WHERE C.OCRD_DT >= CURRENT DATE - 36 MONTHS
      AND COALESCE(C.EVENT_CD, '') <> 'STORM-FENNICK'
),
CANCELLED AS (
    -- terms with a cancellation transaction: cancelled by us after a claim, or by the customer before renewal
    SELECT DISTINCT H.POL_NO, H.TERM_SEQ
    FROM PAS.PREMIUM_TXN X
    INNER JOIN PAS.POLICY_HDR H ON H.POL_NO = X.POL_NO AND H.TERM_SEQ = X.TERM_SEQ
    WHERE X.TXN_TYP_CD = 'CN'
),
RANKED AS (
    SELECT T.CLM_NO, T.LOB_CD, T.OCRD_DT, T.SIU_REF_IND, T.POL_NO, T.TERM_SEQ, T.CUST_NO, T.BRKR_CD, T.CHNL_CD,
           COUNT(*) OVER (PARTITION BY T.CUST_NO)                                         AS N_CLAIMS,
           DAYS(T.OCRD_DT) - DAYS(LAG(T.OCRD_DT) OVER (PARTITION BY T.CUST_NO ORDER BY T.OCRD_DT)) AS DAYS_SINCE_LAST
    FROM CLAIM_TERM T
)
SELECT R.CUST_NO,
       CU.CNTY_NM,
       CU.CUST_TYP_CD,
       MAX(R.N_CLAIMS)                                                AS CLAIMS_36M,
       COUNT(DISTINCT R.LOB_CD)                                       AS LINES_CLAIMED,
       MIN(R.DAYS_SINCE_LAST)                                         AS SHORTEST_GAP_DAYS,
       SUM(CASE WHEN R.SIU_REF_IND = 'Y' THEN 1 ELSE 0 END)           AS ALREADY_REFERRED,
       MAX(COALESCE(B.BRKR_NM, 'Direct'))                             AS BROKER,
       COUNT(DISTINCT CASE WHEN X.POL_NO IS NOT NULL THEN R.CLM_NO END) AS CLAIMS_ON_CANCELLED_TERMS,
       MIN(R.OCRD_DT)                                                 AS FIRST_LOSS,
       MAX(R.OCRD_DT)                                                 AS LAST_LOSS
FROM RANKED R
INNER JOIN PAS.CUSTOMER CU ON CU.CUST_NO = R.CUST_NO
LEFT OUTER JOIN PAS.BROKER B ON B.BRKR_CD = R.BRKR_CD
LEFT OUTER JOIN CANCELLED X ON X.POL_NO = R.POL_NO AND X.TERM_SEQ = R.TERM_SEQ
WHERE R.N_CLAIMS >= 3
GROUP BY R.CUST_NO, CU.CNTY_NM, CU.CUST_TYP_CD
ORDER BY CLAIMS_36M DESC, SHORTEST_GAP_DAYS
WITH UR;
