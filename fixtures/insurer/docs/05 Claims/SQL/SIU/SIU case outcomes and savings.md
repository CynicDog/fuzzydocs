---
title: SIU case outcomes and savings
path: 05 Claims/SQL/SIU/SIU case outcomes and savings.sql
render: sql
dialect: db2
statement: select
author: Darragh Loughnane, SIU Analyst
date: 2025-06-04
audience: Ciarán Mulready, Head of Special Investigations Unit; Ronan Tierney, Chief Claims Officer
---
-- =====================================================================================================================
-- SIU case outcomes and savings: claims declined, and what was reserved on them before the declinature
--
-- Purpose   The SIU's half-year return to the Claims Management Committee. For each SIU case: its outcome, the
--           claims linked to it, how many were declined, the case reserve standing on them the moment before each
--           declinature (the saving we claim, by the method agreed with Actuarial), the highest reserve they ever
--           carried, and anything paid before the referral reached us (leakage we will not get back without a
--           civil claim). Operation Hawthorn is one of these cases and the largest; the rest are single claims.
-- Author    Darragh Loughnane, SIU Analyst
-- Date      2025-06-04
-- Server    KMCLM01 (Db2), schema CLM
-- Reads     CLM.SIU_CASE, CLM.SIU_LINK, CLM.CLAIM, CLM.RESERVE_MVMT, CLM.PAYMENT
-- Writes    Nothing
--
-- Question  What did each SIU case decide, and how much did declining its claims save?
--
-- Rules
--   - Claims of a case: the distinct claims in CLM.SIU_LINK for the SIU_CASE_ID (a claim appears once per entity
--     it shares; it is counted once).
--   - Declined: the claim has a reserve movement with RSN_CD 'DCL'. Reserved before declinature: PREV_RSV_AMT of
--     each 'DCL' movement (indemnity and expenses), i.e. the reserve the declinature released. Not the claimed
--     amount: what the claimant asked for is often higher and is not a saving we can stand behind.
--   - Peak reserve: the highest NEW_RSV_AMT the claim reached, per type, summed.
--   - Paid before referral: payments dated before the case opened (OPENED_DT); paid after: payments since, which
--     should be nil on a declined claim and are listed by the committee as exceptions.
--   - Outcome codes on SIU_CASE: 'DCL' declined, 'GRD' declined and referred to An Garda Síochána, 'NFA' no further
--     action (claim paid), 'WDN' withdrawn by the claimant; null while the case is open.
--
-- Change log
--   2025-01-13  DL  First version for the 2024 return: cases and outcomes, counts only.
--   2025-04-28  DL  Savings as the reserve released on declinature (PREV_RSV_AMT of 'DCL'), agreed with Actuarial.
--   2025-06-04  DL  Peak reserve; paid before and after referral; Garda referral date shown.
--
-- Caveats   Case names are SIU working names and are not shown outside the committee; no claimant is named here.
-- =====================================================================================================================

WITH CASE_CLAIM AS (
    SELECT DISTINCT L.SIU_CASE_ID, C.CLM_NO, C.LOB_CD, C.CLM_STAT_CD
    FROM CLM.SIU_LINK L
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = L.CLM_NO
),
RSV AS (
    SELECT R.CLM_NO,
           MAX(CASE WHEN R.RSN_CD = 'DCL' THEN 1 ELSE 0 END)                       AS DECLINED,
           MIN(CASE WHEN R.RSN_CD = 'DCL' THEN R.MVMT_DT END)                      AS DCL_DT,
           SUM(CASE WHEN R.RSN_CD = 'DCL' THEN R.PREV_RSV_AMT ELSE 0 END)          AS RSV_BEFORE_DCL
    FROM CLM.RESERVE_MVMT R
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = R.CLM_NO
    WHERE C.SIU_REF_IND = 'Y'
    GROUP BY R.CLM_NO
),
PEAK AS (
    SELECT P.CLM_NO, SUM(P.PEAK_RSV) AS PEAK_RSV
    FROM (SELECT R.CLM_NO, R.RSV_TYP_CD, MAX(R.NEW_RSV_AMT) AS PEAK_RSV
          FROM CLM.RESERVE_MVMT R
          INNER JOIN CLM.CLAIM C ON C.CLM_NO = R.CLM_NO
          WHERE C.SIU_REF_IND = 'Y'
          GROUP BY R.CLM_NO, R.RSV_TYP_CD) P
    GROUP BY P.CLM_NO
),
PAID AS (
    SELECT K.SIU_CASE_ID, K.CLM_NO,
           SUM(CASE WHEN PY.PAY_DT < S.OPENED_DT THEN PY.PAY_AMT ELSE 0 END)       AS PAID_BEFORE,
           SUM(CASE WHEN PY.PAY_DT >= S.OPENED_DT THEN PY.PAY_AMT ELSE 0 END)      AS PAID_AFTER
    FROM CASE_CLAIM K
    INNER JOIN CLM.SIU_CASE S ON S.SIU_CASE_ID = K.SIU_CASE_ID
    INNER JOIN CLM.PAYMENT PY ON PY.CLM_NO = K.CLM_NO
    GROUP BY K.SIU_CASE_ID, K.CLM_NO
)
SELECT S.SIU_CASE_ID,
       S.OPENED_DT,
       S.CLOSED_DT,
       CASE S.OUTCOME_CD WHEN 'DCL' THEN 'Declined'
                         WHEN 'GRD' THEN 'Declined, referred to Garda'
                         WHEN 'NFA' THEN 'No further action'
                         WHEN 'WDN' THEN 'Withdrawn'
                         ELSE 'Open' END                                           AS OUTCOME,
       S.GARDA_REF_DT,
       COUNT(*)                                                                    AS CLAIMS,
       COUNT(DISTINCT K.LOB_CD)                                                    AS LINES,
       SUM(COALESCE(R.DECLINED, 0))                                                AS CLAIMS_DECLINED,
       SUM(COALESCE(R.RSV_BEFORE_DCL, 0))                                          AS RESERVE_RELEASED_ON_DECLINATURE,
       SUM(COALESCE(PK.PEAK_RSV, 0))                                               AS PEAK_RESERVE,
       SUM(COALESCE(PD.PAID_BEFORE, 0))                                            AS PAID_BEFORE_REFERRAL,
       SUM(COALESCE(PD.PAID_AFTER, 0))                                             AS PAID_AFTER_REFERRAL,
       MAX(DAYS(R.DCL_DT) - DAYS(S.OPENED_DT))                                     AS DAYS_OPEN_TO_LAST_DECLINATURE,
       SUM(CASE WHEN R.DECLINED = 1 AND PD.PAID_AFTER > 0 THEN 1 ELSE 0 END)       AS DECLINED_BUT_PAID_AFTER,
       DECIMAL(100.0 * SUM(COALESCE(R.RSV_BEFORE_DCL, 0))
               / NULLIF(SUM(SUM(COALESCE(R.RSV_BEFORE_DCL, 0))) OVER (), 0), 5, 1) AS PCT_OF_ALL_SAVINGS
FROM CLM.SIU_CASE S
INNER JOIN CASE_CLAIM K ON K.SIU_CASE_ID = S.SIU_CASE_ID
LEFT OUTER JOIN RSV R ON R.CLM_NO = K.CLM_NO
LEFT OUTER JOIN PEAK PK ON PK.CLM_NO = K.CLM_NO
LEFT OUTER JOIN PAID PD ON PD.SIU_CASE_ID = K.SIU_CASE_ID AND PD.CLM_NO = K.CLM_NO
GROUP BY S.SIU_CASE_ID, S.OPENED_DT, S.CLOSED_DT, S.OUTCOME_CD, S.GARDA_REF_DT
ORDER BY RESERVE_RELEASED_ON_DECLINATURE DESC
WITH UR;
