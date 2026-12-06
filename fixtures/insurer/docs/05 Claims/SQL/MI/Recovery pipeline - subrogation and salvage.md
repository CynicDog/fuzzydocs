---
title: Recovery pipeline - subrogation and salvage
path: 05 Claims/SQL/MI/Recovery pipeline - subrogation and salvage.sql
render: sql
dialect: db2
statement: select
author: Sinéad Mulcahy, Claims MI Analyst
date: 2025-10-06
audience: Michelle Kearns, Claims Operations Manager; Brian Treacy, Financial Controller
---
-- =====================================================================================================================
-- Recovery pipeline: subrogation and salvage, expected against received, by line and age
--
-- Purpose   The quarterly recovery pipeline for the Claims Management Committee and for Finance's recoveries
--           receivable. For each line and recovery type: what we expect to recover, what has come in, what is still
--           outstanding and how old it is, and the recoveries still open on claims we have closed (nobody chases
--           those). Finance books only received recoveries; the outstanding column is for the committee, not the
--           ledger.
-- Author    Sinéad Mulcahy, Claims MI Analyst, Cork claims centre
-- Date      2025-10-06
-- Server    KMCLM01 (Db2), schema CLM
-- Reads     CLM.RECOVERY, CLM.CLAIM, CLM.PAYMENT
-- Writes    Nothing
--
-- Question  How much of what we expect to recover have we received, and where is the rest getting old?
--
-- Rules
--   - Recovery type RCVY_TYP_CD: 'SU' subrogation (against a third party or their insurer), 'SV' salvage (sale of
--     a written-off vehicle or damaged stock). Any other code is shown as 'OTHER' and should not exist.
--   - Outstanding: EXPCTD_AMT less RCVD_AMT where RCVD_DT is null or the amount received is short; a recovery
--     received in part stays outstanding for the balance.
--   - Age: months since the claim was notified (the recovery has no date of its own until it is received). Bands:
--     under 6 months, 6-12, 12-24, over 24. Over 24 months is the write-off review pile.
--   - Paid on the claim: CLM.PAYMENT, so the recovery rate can be read against what we paid out.
--   - The Rotterdam container fire subrogation (marine, against the shipper) is a single large item and is shown in
--     statement 2 by itself; it would otherwise swamp the marine line.
--
-- Change log
--   2025-04-07  SM  First version: expected and received by line.
--   2025-07-07  SM  Age bands; closed claims with recoveries outstanding.
--   2025-10-06  SM  Paid on the claim for the recovery rate; Rotterdam fire split out (claim KM-MAR-2025-000204).
--
-- Caveats   EXPCTD_AMT is the handler's estimate at the time; it is rarely updated when a third party disputes it.
-- =====================================================================================================================

-- 1. Pipeline by line, recovery type and age band
WITH PARM (AS_AT_DT) AS (
    SELECT DATE('2025-09-30') FROM SYSIBM.SYSDUMMY1
),
RCV AS (
    SELECT R.RCVY_ID, R.CLM_NO, C.LOB_CD, C.CLM_STAT_CD, C.RPTD_DT,
           CASE R.RCVY_TYP_CD WHEN 'SU' THEN 'SUBROGATION' WHEN 'SV' THEN 'SALVAGE' ELSE 'OTHER' END     AS RCVY_TYPE,
           COALESCE(R.EXPCTD_AMT, 0)                                                                     AS EXPECTED,
           CASE WHEN R.RCVD_DT <= P.AS_AT_DT THEN COALESCE(R.RCVD_AMT, 0) ELSE 0 END                     AS RECEIVED,
           (YEAR(P.AS_AT_DT) * 12 + MONTH(P.AS_AT_DT)) - (YEAR(C.RPTD_DT) * 12 + MONTH(C.RPTD_DT))       AS AGE_MTHS
    FROM CLM.RECOVERY R
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = R.CLM_NO
    CROSS JOIN PARM P
    WHERE C.RPTD_DT <= P.AS_AT_DT
      AND R.CLM_NO <> 'KM-MAR-2025-000204'
),
PAID AS (
    SELECT PY.CLM_NO, SUM(PY.PAY_AMT) AS PAID_AMT
    FROM CLM.PAYMENT PY
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = PY.CLM_NO
    WHERE EXISTS (SELECT 1 FROM CLM.RECOVERY R WHERE R.CLM_NO = C.CLM_NO)
    GROUP BY PY.CLM_NO
),
BANDED AS (
    SELECT X.RCVY_ID, X.CLM_NO, X.LOB_CD, X.CLM_STAT_CD, X.RCVY_TYPE, X.EXPECTED, X.RECEIVED,
           CASE WHEN X.EXPECTED > X.RECEIVED THEN X.EXPECTED - X.RECEIVED ELSE 0 END AS OUTSTANDING,
           -- a claim with two recoveries (salvage and subrogation on one motor total loss) counts its paid once
           ROW_NUMBER() OVER (PARTITION BY X.CLM_NO ORDER BY X.RCVY_ID)               AS RN,
           CASE WHEN X.AGE_MTHS < 6 THEN '1: under 6m'
                WHEN X.AGE_MTHS < 12 THEN '2: 6-12m'
                WHEN X.AGE_MTHS < 24 THEN '3: 12-24m'
                ELSE '4: over 24m' END                                          AS AGE_BAND
    FROM RCV X
)
SELECT B.LOB_CD,
       B.RCVY_TYPE,
       B.AGE_BAND,
       COUNT(*)                                                                AS RECOVERIES,
       SUM(B.EXPECTED)                                                         AS EXPECTED,
       SUM(B.RECEIVED)                                                         AS RECEIVED,
       SUM(B.OUTSTANDING)                                                      AS OUTSTANDING,
       DECIMAL(100.0 * SUM(B.RECEIVED) / NULLIF(SUM(B.EXPECTED), 0), 5, 1)     AS PCT_RECEIVED,
       SUM(CASE WHEN B.CLM_STAT_CD = 'CL' AND B.OUTSTANDING > 0 THEN B.OUTSTANDING ELSE 0 END) AS OUTSTANDING_ON_CLOSED,
       DECIMAL(100.0 * SUM(B.RECEIVED) / NULLIF(SUM(CASE WHEN B.RN = 1 THEN COALESCE(PD.PAID_AMT, 0) ELSE 0 END), 0), 5, 1) AS RECOVERY_RATE_ON_PAID,
       DECIMAL(100.0 * SUM(B.OUTSTANDING) / SUM(SUM(B.OUTSTANDING)) OVER (PARTITION BY B.LOB_CD), 5, 1) AS PCT_OF_LINE_OUTSTANDING
FROM BANDED B
LEFT OUTER JOIN PAID PD ON PD.CLM_NO = B.CLM_NO
GROUP BY B.LOB_CD, B.RCVY_TYPE, B.AGE_BAND
ORDER BY B.LOB_CD, B.RCVY_TYPE, B.AGE_BAND
WITH UR;

-- 2. The Rotterdam container fire subrogation, by itself
SELECT R.CLM_NO, R.RCVY_TYP_CD, R.RCVY_FROM_NM, R.EXPCTD_AMT, R.RCVD_AMT, R.RCVD_DT,
       C.OCRD_DT, C.CLM_STAT_CD, C.EVENT_CD,
       (SELECT SUM(PY.PAY_AMT) FROM CLM.PAYMENT PY WHERE PY.CLM_NO = C.CLM_NO) AS PAID_GROSS
FROM CLM.RECOVERY R
INNER JOIN CLM.CLAIM C ON C.CLM_NO = R.CLM_NO
WHERE C.CLM_NO = 'KM-MAR-2025-000204'
WITH UR;
