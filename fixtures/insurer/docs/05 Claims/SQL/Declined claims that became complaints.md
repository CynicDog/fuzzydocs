---
title: Declined claims that became complaints
path: 05 Claims/SQL/Declined claims that became complaints.sql
render: sql
dialect: db2
statement: select
author: Michelle Kearns, Claims Operations Manager
date: 2025-10-20
audience: Ronan Tierney, Chief Claims Officer; Eimear Gaskin, Head of Compliance
---
-- =====================================================================================================================
-- Declined claims that became complaints, and how the complaints ended
--
-- Purpose   Every declinature is reviewed by a team leader before it issues, yet "Claims: declined" is a steady
--           share of the complaints register. Before the new procedure takes effect on 3 November I want to know,
--           by line and by the ground we declined on, how many declinatures in 2025 drew a complaint, how quickly,
--           how the complaint ended, and whether we paid after all. An upheld complaint on a declinature is a wrong
--           declinature: those are the files for the quality assurance team.
-- Author    Michelle Kearns, Claims Operations Manager, Cork claims centre
-- Date      2025-10-20
-- Server    KMCLM01 (Db2), schema CLM; PAS.CUSTOMER is the federation nickname over KMPAS01 (PAS.CUSTOMER)
-- Reads     CLM.CLAIM, CLM.COMPLAINT, CLM.RESERVE_MVMT, CLM.PAYMENT, PAS.CUSTOMER
-- Writes    Nothing
--
-- Question  Which declined claims turned into complaints, and were we right to decline them?
--
-- Rules
--   - A declinature: a reserve movement with RSN_CD 'DCL' (reserve released on declinature) dated in 2025, on a
--     claim that is now closed or was closed then. Its date is the declinature date. Fraud declinatures on SIU
--     cases are 'DCL' too and are shown apart (SIU_REF_IND 'Y'): their complaints go to the SIU, not to QA.
--   - The complaint: CLM.COMPLAINT on the same claim, received on or after the declinature date. Outcome as
--     recorded: 'Upheld', 'Partially upheld', 'Not upheld'; null while open.
--   - Final response inside 40 business days: taken as 56 calendar days, the register's own convention.
--   - Paid after complaint: any positive indemnity payment dated after the complaint was received.
--   - Vulnerable complainant: the policyholder's VULN_IND on PAS.CUSTOMER (the complainant is the customer).
--
-- Change log
--   2025-07-14  MK  First version: complaints in category 'Claims: declined' with their claims.
--   2025-09-01  MK  Driven from declinatures, not complaint category (a third were logged as 'amount offered').
--   2025-10-20  MK  Paid after complaint; vulnerable complainants; SIU declinatures split out.
--
-- Caveats   A complaint made by phone and logged late may be dated after a payment it caused; read those on file.
-- =====================================================================================================================

WITH DECLINED AS (
    SELECT C.CLM_NO, MIN(R.MVMT_DT) AS DCL_DT
    FROM CLM.RESERVE_MVMT R
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = R.CLM_NO
    WHERE R.RSN_CD = 'DCL'
      AND R.MVMT_DT BETWEEN DATE('2025-01-01') AND DATE('2025-09-30')
    GROUP BY C.CLM_NO
),
COMPLAINED AS (
    SELECT D.CLM_NO, D.DCL_DT, K.CMPLT_REF, K.RCVD_DT, K.FINAL_RSP_DT, K.OUTCOME_CD, K.CATEGORY, K.CUST_NO,
           ROW_NUMBER() OVER (PARTITION BY D.CLM_NO ORDER BY K.RCVD_DT) AS RN
    FROM DECLINED D
    INNER JOIN CLM.COMPLAINT K ON K.CLM_NO = D.CLM_NO
    WHERE K.RCVD_DT >= D.DCL_DT
),
PAID_AFTER AS (
    SELECT Q.CLM_NO, SUM(P.PAY_AMT) AS PAID_AFTER_AMT
    FROM COMPLAINED Q
    INNER JOIN CLM.PAYMENT P ON P.CLM_NO = Q.CLM_NO
    WHERE Q.RN = 1
      AND P.PAY_DT > Q.RCVD_DT
      AND P.PAY_TYP_CD = 'IN'
      AND P.PAY_AMT > 0
    GROUP BY Q.CLM_NO
),
CASES AS (
    SELECT C.CLM_NO, C.LOB_CD,
           CASE WHEN C.SIU_REF_IND = 'Y' THEN 'SIU' ELSE 'COVER' END                       AS DCL_GROUND,
           D.DCL_DT, Q.CMPLT_REF, Q.RCVD_DT, Q.FINAL_RSP_DT,
           COALESCE(Q.OUTCOME_CD, CASE WHEN Q.CMPLT_REF IS NOT NULL THEN 'Open' END)        AS OUTCOME,
           CASE WHEN Q.CMPLT_REF IS NOT NULL THEN DAYS(Q.RCVD_DT) - DAYS(D.DCL_DT) END     AS DAYS_TO_COMPLAIN,
           CASE WHEN Q.FINAL_RSP_DT IS NOT NULL
                THEN DAYS(Q.FINAL_RSP_DT) - DAYS(Q.RCVD_DT) END                           AS DAYS_TO_RESPOND,
           COALESCE(PA.PAID_AFTER_AMT, 0)                                                  AS PAID_AFTER_AMT,
           CASE WHEN CU.VULN_IND = 'Y' THEN 1 ELSE 0 END                                   AS VULNERABLE
    FROM DECLINED D
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = D.CLM_NO
    LEFT OUTER JOIN COMPLAINED Q ON Q.CLM_NO = D.CLM_NO AND Q.RN = 1
    LEFT OUTER JOIN PAS.CUSTOMER CU ON CU.CUST_NO = Q.CUST_NO
    LEFT OUTER JOIN PAID_AFTER PA ON PA.CLM_NO = D.CLM_NO
)
SELECT X.LOB_CD,
       X.DCL_GROUND,
       COUNT(*)                                                                         AS DECLINATURES,
       COUNT(X.CMPLT_REF)                                                               AS COMPLAINTS,
       DECIMAL(100.0 * COUNT(X.CMPLT_REF) / COUNT(*), 5, 1)                             AS PCT_COMPLAINED,
       SUM(CASE WHEN X.OUTCOME = 'Upheld' THEN 1 ELSE 0 END)                            AS UPHELD,
       SUM(CASE WHEN X.OUTCOME = 'Partially upheld' THEN 1 ELSE 0 END)                  AS PARTLY_UPHELD,
       SUM(CASE WHEN X.OUTCOME = 'Not upheld' THEN 1 ELSE 0 END)                        AS NOT_UPHELD,
       SUM(CASE WHEN X.OUTCOME = 'Open' THEN 1 ELSE 0 END)                              AS STILL_OPEN,
       DECIMAL(AVG(DOUBLE(X.DAYS_TO_COMPLAIN)), 7, 1)                                   AS AVG_DAYS_TO_COMPLAIN,
       SUM(CASE WHEN X.DAYS_TO_RESPOND > 56 THEN 1 ELSE 0 END)                          AS RESPONSE_OVER_40_BUS_DAYS,
       SUM(CASE WHEN X.PAID_AFTER_AMT > 0 THEN 1 ELSE 0 END)                            AS PAID_AFTER_COMPLAINT,
       SUM(X.PAID_AFTER_AMT)                                                            AS PAID_AFTER_AMT,
       SUM(CASE WHEN X.CMPLT_REF IS NOT NULL THEN X.VULNERABLE ELSE 0 END)              AS VULNERABLE_COMPLAINANTS
FROM CASES X
GROUP BY X.LOB_CD, X.DCL_GROUND
ORDER BY X.DCL_GROUND, X.LOB_CD
WITH UR;
