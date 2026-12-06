---
title: Injury claim notes - access review 2025
path: 07 Risk and compliance/SQL/Injury claim notes - access review 2025.sql
render: sql
dialect: db2
statement: select
author: Cathal Rooney, Data Protection Analyst
date: 2026-01-26
audience: Nuala Freyne, Data Protection Officer
---
-- =====================================================================================================================
-- Access to special category data: who wrote notes on injury claims in 2025, by function
--
-- Purpose   Injury claims carry data concerning health (GDPR Article 9): the injuries in CLM.INJURY and, in practice,
--           whatever the handler writes in the claim's notes. The claims access policy limits work on injury claims
--           to Claims (the injury and litigation handlers), the Special Investigations Unit and the legal team in
--           Risk and compliance. Notes are the one trace of access the claims system keeps by person, so this review
--           counts who wrote notes on injury claims in 2025, by the author's function, and lists the authors outside
--           the policy, the leavers and the numbers HR does not know, for the DPO's annual access review.
-- Author    Cathal Rooney, Data Protection Analyst, Office of the DPO, for Nuala Freyne, Data Protection Officer
-- Date      2026-01-26
-- Server    KMCLM01 (Db2), schema CLM; HR.EMPLOYEE and HR.ORG_UNIT are federation nicknames over KMHR01 (hr)
-- Reads     CLM.CLAIM_NOTE (author and date only), CLM.CLAIM, CLM.CLAIMANT, CLM.INJURY (keys only), HR.EMPLOYEE,
--           HR.ORG_UNIT
-- Writes    Nothing
--
-- Question  Who outside the functions the access policy allows has been writing on injury claims, and did anyone
--           write on one after leaving?
--
-- Rules     - Injury claim: a claim with at least one CLM.INJURY row, reached through its claimant (both key
--             columns). Notes dated in 2025.
--           - Allowed functions: 'Claims', and 'Risk, compliance and internal audit' (SIU sits in Claims, legal in
--             Risk and compliance). Anything else, or an author not in HR.EMPLOYEE, is outside the policy.
--           - Relationship to the claim: the author is the claim's handler (HNDLR_ID) or another person.
--
-- Change log
--   2025-02-10  CR  First version for the 2024 review: counts by function only.
--   2026-01-26  CR  2025 review; authors outside the policy listed; leavers and unknown numbers (service accounts
--                   of the document imaging batch) separated; injury claims through CLM.CLAIMANT on both keys.
--
-- Caveats   Reading a claim leaves no trace in CLM tables; the Db2 audit facility's EXECUTE records are the source
--           for reads and are reviewed by IT security separately. A note's author is who saved it, which for
--           dictated notes is the typist.
--           Data protection: this is a data protection control, so it must see who accessed health data: it shows
--           employee numbers (not names; HR resolves them for the DPO on request) and functions. It reads no note
--           text and no injury detail: CLM.INJURY and CLM.CLAIMANT are read for their keys only. Lawful basis:
--           GDPR Articles 5(2), 24 and 32 (accountability and security of processing), Article 6(1)(c).
-- =====================================================================================================================

-- 1. Notes on injury claims in 2025 by the author's function
WITH INJURY_CLAIM AS (
    SELECT DISTINCT K.CLM_NO
    FROM CLM.CLAIMANT K
    INNER JOIN CLM.INJURY I ON I.CLM_NO = K.CLM_NO AND I.CLMT_SEQ = K.CLMT_SEQ
),
NOTE_2025 AS (
    SELECT N.CLM_NO, N.NOTE_SEQ, N.AUTHOR_ID, DATE(N.NOTE_TS) AS NOTE_DT, C.HNDLR_ID, C.LOB_CD
    FROM CLM.CLAIM_NOTE N
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = N.CLM_NO
    INNER JOIN INJURY_CLAIM IC ON IC.CLM_NO = C.CLM_NO
    WHERE N.NOTE_TS >= TIMESTAMP('2025-01-01-00.00.00')
      AND N.NOTE_TS <  TIMESTAMP('2026-01-01-00.00.00')
),
AUTHORED AS (
    SELECT T.*, E.EMP_NO AS HR_EMP_NO, E.LEAVE_DATE,
           COALESCE(O.FUNCTION_NAME, CASE WHEN E.EMP_NO IS NULL THEN '(not in HR)' ELSE 'Unassigned' END) AS FUNCTION_NAME
    FROM NOTE_2025 T
    LEFT OUTER JOIN HR.EMPLOYEE E ON E.EMP_NO = T.AUTHOR_ID
    LEFT OUTER JOIN HR.ORG_UNIT O ON O.ORG_UNIT_CD = E.ORG_UNIT_CD
)
SELECT A.FUNCTION_NAME,
       CASE WHEN A.FUNCTION_NAME IN ('Claims', 'Risk, compliance and internal audit') THEN 'allowed'
            ELSE 'outside policy' END                                          AS ACCESS_POLICY,
       COUNT(*)                                                                AS NOTES,
       COUNT(DISTINCT A.AUTHOR_ID)                                             AS AUTHORS,
       COUNT(DISTINCT A.CLM_NO)                                                AS INJURY_CLAIMS,
       SUM(CASE WHEN A.AUTHOR_ID = A.HNDLR_ID THEN 1 ELSE 0 END)               AS BY_THE_HANDLER,
       SUM(CASE WHEN A.AUTHOR_ID <> A.HNDLR_ID OR A.HNDLR_ID IS NULL THEN 1 ELSE 0 END) AS BY_OTHERS,
       SUM(CASE WHEN A.NOTE_DT > A.LEAVE_DATE THEN 1 ELSE 0 END)               AS AFTER_AUTHOR_LEFT
FROM AUTHORED A
GROUP BY A.FUNCTION_NAME
ORDER BY ACCESS_POLICY DESC, NOTES DESC
WITH UR;

-- 2. Authors for the DPO to follow up: outside the policy, not in HR, or writing after their last day
WITH INJURY_CLAIM AS (
    SELECT DISTINCT K.CLM_NO
    FROM CLM.CLAIMANT K
    INNER JOIN CLM.INJURY I ON I.CLM_NO = K.CLM_NO AND I.CLMT_SEQ = K.CLMT_SEQ
)
SELECT N.AUTHOR_ID,
       COALESCE(O.FUNCTION_NAME, CASE WHEN E.EMP_NO IS NULL THEN '(not in HR)' ELSE 'Unassigned' END) AS FUNCTION_NAME,
       E.LEAVE_DATE,
       COUNT(*)                                                                AS NOTES,
       COUNT(DISTINCT N.CLM_NO)                                                AS INJURY_CLAIMS,
       MIN(DATE(N.NOTE_TS))                                                    AS FIRST_NOTE,
       MAX(DATE(N.NOTE_TS))                                                    AS LAST_NOTE,
       CASE WHEN E.EMP_NO IS NULL THEN 'Number not in HR: service account or keying error'
            WHEN MAX(DATE(N.NOTE_TS)) > E.LEAVE_DATE THEN 'Wrote after leaving: access not removed'
            ELSE 'Function outside the access policy' END                      AS FOLLOW_UP
FROM CLM.CLAIM_NOTE N
INNER JOIN CLM.CLAIM C ON C.CLM_NO = N.CLM_NO
INNER JOIN INJURY_CLAIM IC ON IC.CLM_NO = C.CLM_NO
LEFT OUTER JOIN HR.EMPLOYEE E ON E.EMP_NO = N.AUTHOR_ID
LEFT OUTER JOIN HR.ORG_UNIT O ON O.ORG_UNIT_CD = E.ORG_UNIT_CD
WHERE N.NOTE_TS >= TIMESTAMP('2025-01-01-00.00.00')
  AND N.NOTE_TS <  TIMESTAMP('2026-01-01-00.00.00')
GROUP BY N.AUTHOR_ID, E.EMP_NO, O.FUNCTION_NAME, E.LEAVE_DATE
HAVING E.EMP_NO IS NULL
    OR MAX(DATE(N.NOTE_TS)) > E.LEAVE_DATE
    OR COALESCE(O.FUNCTION_NAME, 'Unassigned') NOT IN ('Claims', 'Risk, compliance and internal audit')
ORDER BY FOLLOW_UP, NOTES DESC
WITH UR;
