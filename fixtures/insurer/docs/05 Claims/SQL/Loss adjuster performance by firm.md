---
title: Loss adjuster performance by firm
path: 05 Claims/SQL/Loss adjuster performance by firm.sql
render: sql
dialect: db2
statement: select
author: Michelle Kearns, Claims Operations Manager
date: 2025-06-12
audience: Ronan Tierney, Chief Claims Officer
---
-- =====================================================================================================================
-- Loss adjuster performance by firm: appointment to report, fees per claim, duplicate instructions
--
-- Purpose   The panel review ahead of the adjusters' contract renewals in July. For each firm: how many claims we
--           instructed, how long from appointment to the first report, how many reports came inside the panel
--           agreement's 14 days, what we paid in fees per claim and against the indemnity paid on those claims, and
--           how often a second firm was sent to the same claim (the Storm Fennick duplicates). Storm and business as
--           usual are shown apart: the firms were stretched in February and I do not want to mark them on that alone.
-- Author    Michelle Kearns, Claims Operations Manager, Cork claims centre
-- Date      2025-06-12
-- Server    KMCLM01 (Db2), schema CLM
-- Reads     CLM.ADJUSTER_APPT, CLM.CLAIM, CLM.PAYMENT
-- Writes    Nothing
--
-- Question  Which adjusting firms report on time and at a fair cost, in the storm and outside it?
--
-- Rules
--   - Appointments made 1 July 2024 to 31 May 2025. A firm name is compared upper-cased and trimmed: the register
--     holds "Harrow & Keel Loss Adjusters Ltd" and "HARROW & KEEL LOSS ADJUSTERS LTD" as two firms otherwise.
--   - Report time: calendar days APPT_DT to RPT_DT. No report yet: counted as outstanding, and as late once the
--     appointment is more than 14 days old at the run date.
--   - Fee per claim: FEE_AMT summed per firm and claim. Indemnity is CLM.PAYMENT with PAY_TYP_CD 'IN' (fees and
--     other expenses are 'EX' and are not indemnity).
--   - Duplicate instruction: a claim with appointments of two or more firms within 30 days of each other.
--
-- Change log
--   2025-03-20  MK  First version for the storm desk: open appointments by firm, from the desk's tracker.
--   2025-05-02  MK  Moved onto CLM.ADJUSTER_APPT; fees per claim; storm and other split.
--   2025-06-12  MK  Fee as a share of indemnity; duplicate instructions; firm names normalised.
--
-- Caveats   A fee invoice keyed after the report is dated with the appointment; fees by month are not reliable.
-- =====================================================================================================================

WITH APPT AS (
    SELECT A.APPT_ID, A.CLM_NO, UPPER(TRIM(A.FIRM_NM)) AS FIRM, A.APPT_DT, A.RPT_DT, COALESCE(A.FEE_AMT, 0) AS FEE_AMT,
           CASE WHEN C.EVENT_CD = 'STORM-FENNICK' THEN 'STORM' ELSE 'BAU' END                 AS BOOK,
           C.LOB_CD,
           CASE WHEN A.RPT_DT IS NOT NULL THEN DAYS(A.RPT_DT) - DAYS(A.APPT_DT) END          AS DAYS_TO_REPORT,
           LAG(A.APPT_DT) OVER (PARTITION BY A.CLM_NO ORDER BY A.APPT_DT, A.APPT_ID)          AS PRIOR_APPT_DT,
           LAG(UPPER(TRIM(A.FIRM_NM))) OVER (PARTITION BY A.CLM_NO ORDER BY A.APPT_DT, A.APPT_ID) AS PRIOR_FIRM
    FROM CLM.ADJUSTER_APPT A
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = A.CLM_NO
    WHERE A.APPT_DT BETWEEN DATE('2024-07-01') AND DATE('2025-05-31')
),
INDEMNITY AS (
    SELECT P.CLM_NO, SUM(P.PAY_AMT) AS PAID_IN
    FROM CLM.PAYMENT P
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = P.CLM_NO
    WHERE P.PAY_TYP_CD = 'IN'
      -- EXISTS, not a join to the appointments: a join would repeat a payment once per appointment
      AND EXISTS (SELECT 1 FROM CLM.ADJUSTER_APPT A WHERE A.CLM_NO = C.CLM_NO)
    GROUP BY P.CLM_NO
),
FIRM_CLAIM AS (
    -- one row per firm and claim, so that a claim reinstructed to the same firm is not counted twice
    SELECT X.FIRM, X.BOOK, X.CLM_NO,
           SUM(X.FEE_AMT)                                                                    AS FEES,
           MIN(X.DAYS_TO_REPORT)                                                             AS DAYS_TO_REPORT,
           MAX(CASE WHEN X.RPT_DT IS NULL AND DAYS(CURRENT DATE) - DAYS(X.APPT_DT) > 14 THEN 1 ELSE 0 END) AS LATE_OPEN,
           MAX(CASE WHEN X.RPT_DT IS NULL THEN 1 ELSE 0 END)                                 AS NO_REPORT,
           MAX(CASE WHEN X.PRIOR_FIRM IS NOT NULL AND X.PRIOR_FIRM <> X.FIRM
                     AND DAYS(X.APPT_DT) - DAYS(X.PRIOR_APPT_DT) <= 30 THEN 1 ELSE 0 END)   AS DUPLICATE
    FROM APPT X
    GROUP BY X.FIRM, X.BOOK, X.CLM_NO
)
SELECT F.FIRM,
       F.BOOK,
       COUNT(*)                                                                        AS CLAIMS,
       DECIMAL(AVG(DOUBLE(F.DAYS_TO_REPORT)), 7, 1)                                    AS AVG_DAYS_TO_REPORT,
       MAX(F.DAYS_TO_REPORT)                                                           AS MAX_DAYS_TO_REPORT,
       DECIMAL(100.0 * SUM(CASE WHEN F.DAYS_TO_REPORT <= 14 THEN 1 ELSE 0 END)
               / NULLIF(COUNT(F.DAYS_TO_REPORT), 0), 5, 1)                             AS PCT_IN_14_DAYS,
       SUM(F.NO_REPORT)                                                                AS OUTSTANDING,
       SUM(F.LATE_OPEN)                                                                AS OUTSTANDING_LATE,
       SUM(F.FEES)                                                                     AS FEES,
       DECIMAL(SUM(F.FEES) / COUNT(*), 11, 2)                                          AS FEE_PER_CLAIM,
       DECIMAL(100.0 * SUM(F.FEES) / NULLIF(SUM(COALESCE(I.PAID_IN, 0)), 0), 5, 1)     AS FEES_PCT_OF_INDEMNITY,
       SUM(F.DUPLICATE)                                                                AS DUPLICATE_INSTRUCTIONS,
       RANK() OVER (PARTITION BY F.BOOK ORDER BY AVG(DOUBLE(F.DAYS_TO_REPORT)))        AS SPEED_RANK
FROM FIRM_CLAIM F
LEFT OUTER JOIN INDEMNITY I ON I.CLM_NO = F.CLM_NO
GROUP BY F.FIRM, F.BOOK
HAVING COUNT(*) >= 5          -- a firm with a handful of instructions is not marked on them
ORDER BY F.BOOK, SPEED_RANK
WITH UR;
