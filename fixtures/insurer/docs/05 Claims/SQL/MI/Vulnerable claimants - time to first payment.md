---
title: Vulnerable claimants - time to first payment
path: 05 Claims/SQL/MI/Vulnerable claimants - time to first payment.sql
render: sql
dialect: db2
statement: select
author: Sinéad Mulcahy, Claims MI Analyst
date: 2025-12-01
audience: Michelle Kearns, Claims Operations Manager; Eimear Gaskin, Head of Compliance
---
-- =====================================================================================================================
-- Vulnerable claimants: time from notification to first payment, against other claimants
--
-- Purpose   Compliance's 2026 monitoring plan tests whether claimants flagged as vulnerable are treated at least as
--           well as everyone else. The handling procedure promises adaptations (interim payments for emergency
--           accommodation or essential repairs among them); this measures the outcome that matters most to a
--           claimant in difficulty: how long until money arrives. By line and quarter of notification in 2025, for
--           claims with a vulnerable claimant against claims without.
-- Author    Sinéad Mulcahy, Claims MI Analyst, Cork claims centre
-- Date      2025-12-01
-- Server    KMCLM01 (Db2), schema CLM
-- Reads     CLM.CLAIMANT, CLM.CLAIM, CLM.PAYMENT
-- Writes    Nothing
--
-- Question  Do claims with a vulnerable claimant get their first payment sooner, later or the same as the rest?
--
-- Rules
--   - A claim is VULNERABLE when any of its claimants carries VULN_IND 'Y' (the flag the handler sets under the
--     Consumer Protection Code's vulnerable customer provisions). Otherwise OTHER.
--   - First payment: the earliest CLM.PAYMENT with a positive PAY_AMT, any payment type except 'EX' (fees to
--     adjusters and solicitors are not money to the claimant).
--   - Days: PAY_DT less RPTD_DT. Bands 0-7, 8-14, 15-30, 31-60, over 60. Claims with no payment yet are counted as
--     unpaid, with the days they have waited so far in WAITING_DAYS_AVG; closed unpaid claims (declined, withdrawn,
--     nil) are left out of the waiting figure.
--   - Storm Fennick claims are shown separately: the storm desk's own interim payment rule applied to all of them.
--
-- Change log
--   2025-08-11  SM  First version for Compliance's Q2 test: average days to first payment, vulnerable or not.
--   2025-10-13  SM  Bands and the 14-day share; storm claims split out.
--   2025-12-01  SM  Unpaid open claims and their waiting time; fees excluded from first payment.
--
-- Caveats   The flag is only as good as the handler's recording; a claim flagged late looks slow. Counts only: no claim
--           or claimant is listed, and the reason for a vulnerability is not held here or anywhere in CLM.
-- =====================================================================================================================

WITH PARM (AS_AT_DT) AS (
    SELECT DATE('2025-11-30') FROM SYSIBM.SYSDUMMY1
),
FLAG AS (
    SELECT CL.CLM_NO,
           MAX(CASE WHEN CL.VULN_IND = 'Y' THEN 1 ELSE 0 END) AS IS_VULN
    FROM CLM.CLAIMANT CL
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = CL.CLM_NO
    WHERE C.RPTD_DT BETWEEN DATE('2025-01-01') AND DATE('2025-11-30')
    GROUP BY CL.CLM_NO
),
FIRST_PAY AS (
    SELECT P.CLM_NO, MIN(P.PAY_DT) AS FIRST_PAY_DT
    FROM CLM.PAYMENT P
    CROSS JOIN PARM X
    WHERE P.PAY_AMT > 0
      AND P.PAY_TYP_CD <> 'EX'
      AND P.PAY_DT <= X.AS_AT_DT
    GROUP BY P.CLM_NO
),
CLAIM_DAYS AS (
    SELECT C.CLM_NO, C.LOB_CD, C.CLM_STAT_CD,
           'Q' || CHAR(QUARTER(C.RPTD_DT))                                              AS RPTD_QTR,
           CASE WHEN C.EVENT_CD = 'STORM-FENNICK' THEN 'STORM' ELSE 'BAU' END           AS BOOK,
           CASE WHEN COALESCE(F.IS_VULN, 0) = 1 THEN 'VULNERABLE' ELSE 'OTHER' END      AS GROUP_NM,
           CASE WHEN FP.FIRST_PAY_DT IS NOT NULL
                THEN DAYS(FP.FIRST_PAY_DT) - DAYS(C.RPTD_DT) END                        AS DAYS_TO_PAY,
           CASE WHEN FP.FIRST_PAY_DT IS NULL AND C.CLM_STAT_CD <> 'CL'
                THEN DAYS(X.AS_AT_DT) - DAYS(C.RPTD_DT) END                             AS DAYS_WAITING
    FROM CLM.CLAIM C
    CROSS JOIN PARM X
    INNER JOIN FLAG F ON F.CLM_NO = C.CLM_NO
    LEFT OUTER JOIN FIRST_PAY FP ON FP.CLM_NO = C.CLM_NO
)
SELECT D.LOB_CD,
       D.BOOK,
       D.RPTD_QTR,
       D.GROUP_NM,
       COUNT(*)                                                                        AS CLAIMS,
       COUNT(D.DAYS_TO_PAY)                                                            AS PAID,
       DECIMAL(AVG(DOUBLE(D.DAYS_TO_PAY)), 7, 1)                                       AS AVG_DAYS_TO_PAY,
       SUM(CASE WHEN D.DAYS_TO_PAY <= 7 THEN 1 ELSE 0 END)                             AS D_0_7,
       SUM(CASE WHEN D.DAYS_TO_PAY BETWEEN 8 AND 14 THEN 1 ELSE 0 END)                 AS D_8_14,
       SUM(CASE WHEN D.DAYS_TO_PAY BETWEEN 15 AND 30 THEN 1 ELSE 0 END)                AS D_15_30,
       SUM(CASE WHEN D.DAYS_TO_PAY BETWEEN 31 AND 60 THEN 1 ELSE 0 END)                AS D_31_60,
       SUM(CASE WHEN D.DAYS_TO_PAY > 60 THEN 1 ELSE 0 END)                             AS D_OVER_60,
       DECIMAL(100.0 * SUM(CASE WHEN D.DAYS_TO_PAY <= 14 THEN 1 ELSE 0 END)
               / NULLIF(COUNT(D.DAYS_TO_PAY), 0), 5, 1)                                AS PCT_PAID_IN_14_DAYS,
       COUNT(D.DAYS_WAITING)                                                           AS OPEN_UNPAID,
       DECIMAL(AVG(DOUBLE(D.DAYS_WAITING)), 7, 1)                                      AS WAITING_DAYS_AVG,
       -- the gap to the slower of the two groups in the same line, book and quarter: 0 for the slower, negative for the faster
       DECIMAL(AVG(DOUBLE(D.DAYS_TO_PAY))
               - MAX(AVG(DOUBLE(D.DAYS_TO_PAY))) OVER (PARTITION BY D.LOB_CD, D.BOOK, D.RPTD_QTR), 7, 1) AS GAP_TO_SLOWEST
FROM CLAIM_DAYS D
GROUP BY D.LOB_CD, D.BOOK, D.RPTD_QTR, D.GROUP_NM
ORDER BY D.LOB_CD, D.BOOK, D.RPTD_QTR, D.GROUP_NM DESC
WITH UR;
