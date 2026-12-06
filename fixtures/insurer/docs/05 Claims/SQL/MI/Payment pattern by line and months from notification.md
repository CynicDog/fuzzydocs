---
title: Payment pattern by line and months from notification
path: 05 Claims/SQL/MI/Payment pattern by line and months from notification.sql
render: sql
dialect: db2
statement: select
author: Sinéad Mulcahy, Claims MI Analyst
date: 2025-07-21
audience: Michelle Kearns, Claims Operations Manager; Dr Padraig Lennon, Head of Actuarial Function
---
-- =====================================================================================================================
-- Payment pattern by line of business and months from notification
--
-- Purpose   How quickly each line pays once a claim is notified: the share of the money paid in each month after
--           notification, and the cumulative share, for the notification cohorts 2023 and 2024. Actuarial's
--           pattern runs on accident date from the lakehouse; this one runs on notification, which is what claims
--           operations controls, and lets Michelle see whether the motor slowdown since March is ours or the market's.
-- Author    Sinéad Mulcahy, Claims MI Analyst, Cork claims centre
-- Date      2025-07-21
-- Server    KMCLM01 (Db2), schema CLM
-- Reads     CLM.PAYMENT, CLM.CLAIM
-- Writes    Nothing
--
-- Question  Of every euro a line pays on a claim, how much is out within 3, 6, 12 and 24 months of notification?
--
-- Rules
--   - Development month: calendar months from the month of RPTD_DT to the month of PAY_DT (0 = paid in the month
--     notified). Months beyond 36 are grouped as 36.
--   - Payments are net of reversals: a stopped or returned SEPA payment is re-keyed as a negative PAY_AMT on the
--     same claim, so the sums are what actually left the bank.
--   - Euro only: the Netherlands branch's marine claims pay in EUR too, but a few cargo claims settle in USD and are
--     left out (CCY_CD <> 'EUR'); marine is shown for completeness, not relied on.
--   - Cohorts 2023 and 2024 only: 2025 notifications are too young to have a pattern. Storm Fennick is 2025, so the
--     household pattern is not distorted by it.
--
-- Change log
--   2025-04-14  SM  First version: paid by line and calendar year of payment.
--   2025-06-30  SM  Development months from notification; cumulative share by window function.
--   2025-07-21  SM  Negative re-keyed payments netted; development capped at 36; statement 2 for first payment lag.
--
-- Caveats   A claim with no payment (declined, nil settlement) is not in statement 1; it is in statement 2's count.
-- =====================================================================================================================

-- 1. Paid by line, cohort and development month, with the cumulative share of the cohort's paid to date
WITH PAID AS (
    SELECT C.LOB_CD,
           YEAR(C.RPTD_DT)                                                           AS RPTD_YR,
           CASE WHEN (YEAR(P.PAY_DT) * 12 + MONTH(P.PAY_DT)) - (YEAR(C.RPTD_DT) * 12 + MONTH(C.RPTD_DT)) > 36
                THEN 36
                ELSE (YEAR(P.PAY_DT) * 12 + MONTH(P.PAY_DT)) - (YEAR(C.RPTD_DT) * 12 + MONTH(C.RPTD_DT))
           END                                                                       AS DEV_MTH,
           P.PAY_AMT
    FROM CLM.PAYMENT P
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = P.CLM_NO
    WHERE C.RPTD_DT BETWEEN DATE('2023-01-01') AND DATE('2024-12-31')
      AND P.CCY_CD = 'EUR'
      AND P.PAY_DT >= C.RPTD_DT - 7 DAYS      -- emergency payments on the day of a phoned-in claim keyed the day before
),
BY_MONTH AS (
    SELECT D.LOB_CD, D.RPTD_YR, D.DEV_MTH, SUM(D.PAY_AMT) AS PAID_AMT
    FROM PAID D
    GROUP BY D.LOB_CD, D.RPTD_YR, D.DEV_MTH
)
SELECT B.LOB_CD,
       B.RPTD_YR,
       B.DEV_MTH,
       B.PAID_AMT,
       SUM(B.PAID_AMT) OVER (PARTITION BY B.LOB_CD, B.RPTD_YR ORDER BY B.DEV_MTH
                             ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)       AS CUM_PAID_AMT,
       DECIMAL(100.0 * SUM(B.PAID_AMT) OVER (PARTITION BY B.LOB_CD, B.RPTD_YR ORDER BY B.DEV_MTH
                                             ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)
               / NULLIF(SUM(B.PAID_AMT) OVER (PARTITION BY B.LOB_CD, B.RPTD_YR), 0), 5, 1) AS CUM_PCT,
       CASE WHEN B.DEV_MTH IN (3, 6, 12, 24) THEN 'MILESTONE' ELSE '' END            AS MARK
FROM BY_MONTH B
ORDER BY B.LOB_CD, B.RPTD_YR, B.DEV_MTH
WITH UR;

-- 2. Notification to first payment, by line and cohort: claims paid, mean and longest wait, share paid in 30 days
WITH FIRST_PAY AS (
    SELECT P.CLM_NO, MIN(P.PAY_DT) AS FIRST_PAY_DT
    FROM CLM.PAYMENT P
    WHERE P.PAY_AMT > 0
    GROUP BY P.CLM_NO
)
SELECT C.LOB_CD,
       YEAR(C.RPTD_DT)                                                          AS RPTD_YR,
       COUNT(*)                                                                 AS CLAIMS,
       COUNT(F.CLM_NO)                                                          AS CLAIMS_PAID,
       DECIMAL(AVG(DOUBLE(DAYS(F.FIRST_PAY_DT) - DAYS(C.RPTD_DT))), 7, 1)       AS AVG_DAYS_TO_FIRST_PAY,
       MAX(DAYS(F.FIRST_PAY_DT) - DAYS(C.RPTD_DT))                              AS MAX_DAYS_TO_FIRST_PAY,
       DECIMAL(100.0 * SUM(CASE WHEN DAYS(F.FIRST_PAY_DT) - DAYS(C.RPTD_DT) <= 30 THEN 1 ELSE 0 END)
               / NULLIF(COUNT(F.CLM_NO), 0), 5, 1)                              AS PCT_PAID_IN_30_DAYS
FROM CLM.CLAIM C
LEFT OUTER JOIN FIRST_PAY F ON F.CLM_NO = C.CLM_NO
WHERE C.RPTD_DT BETWEEN DATE('2023-01-01') AND DATE('2024-12-31')
GROUP BY C.LOB_CD, YEAR(C.RPTD_DT)
ORDER BY C.LOB_CD, RPTD_YR
WITH UR;
