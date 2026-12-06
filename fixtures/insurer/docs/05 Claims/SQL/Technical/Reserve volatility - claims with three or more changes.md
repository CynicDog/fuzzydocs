---
title: Reserve volatility - claims with three or more changes
path: 05 Claims/SQL/Technical/Reserve volatility - claims with three or more changes.sql
render: sql
dialect: db2
statement: select
author: Gavin Hehir, Technical Claims Analyst, Complex and Large Loss team
date: 2025-08-13
audience: Ronan Tierney, Chief Claims Officer; Dr Padraig Lennon, Head of Actuarial Function
---
-- =====================================================================================================================
-- Reserve volatility: claims whose case reserve has moved three or more times
--
-- Purpose   Find the claims whose indemnity or expenses reserve has been changed three or more times after it was
--           first set, and measure the changes: how many went up, how many down, the largest single step, the net
--           drift from the first reserve and how often the direction reversed. Actuarial asked (Padraig, July) whether
--           the motor injury strengthening is case reserves catching up or handlers chasing the claim; this is the
--           claims side of that answer.
-- Author    Gavin Hehir, Technical Claims Analyst, Complex and Large Loss team, for Ronan Tierney
-- Date      2025-08-13
-- Server    KMCLM01 (Db2), schema CLM; HR.EMPLOYEE is the federation nickname over KMHR01 (hr.EMPLOYEE)
-- Reads     CLM.RESERVE_MVMT, CLM.CLAIM, HR.EMPLOYEE
-- Writes    Nothing
--
-- Question  Which claims are being re-reserved repeatedly, in which direction, and by whom?
--
-- Rules
--   - A change is a CLM.RESERVE_MVMT row after the first for its claim and reserve type (MVMT_SEQ order). The first
--     row is the initial reserve; LAG gives the reserve before each change. PREV_RSV_AMT should equal the LAG
--     value; where it does not, the movement was keyed out of sequence and is counted in SEQ_BREAKS.
--   - Closing movements (RSN_CD 'CLS', reserve to nil on closure) are not volatility and are left out.
--   - Reversal: a change in the opposite direction to the change before it (up then down, or down then up).
--   - Self-authorised: AUTH_BY is the claim's own handler and the step is EUR 25,000 or more, the procedure's
--     review trigger; these go to the team leader.
--   - Scope: claims notified from 1 January 2024, all lines; Storm Fennick claims shown but marked.
--
-- Change log
--   2025-07-23  GH  First version: count of movements per claim, indemnity only.
--   2025-08-06  GH  LAG over MVMT_SEQ instead of PREV_RSV_AMT (twelve motor claims had PREV_RSV_AMT keyed as nil).
--   2025-08-13  GH  Expenses reserve added; reversals; self-authorised steps over EUR 25,000 via HR.EMPLOYEE.
--
-- Caveats   A reserve raised on the phone and keyed days later shows as one step; the sequence, not the date, rules.
-- =====================================================================================================================

WITH MVMT AS (
    SELECT R.CLM_NO, R.RSV_TYP_CD, R.MVMT_SEQ, R.MVMT_DT, R.RSN_CD, R.AUTH_BY,
           R.PREV_RSV_AMT, R.NEW_RSV_AMT,
           LAG(R.NEW_RSV_AMT) OVER (PARTITION BY R.CLM_NO, R.RSV_TYP_CD ORDER BY R.MVMT_SEQ)     AS LAG_RSV_AMT,
           ROW_NUMBER() OVER (PARTITION BY R.CLM_NO, R.RSV_TYP_CD ORDER BY R.MVMT_SEQ)           AS STEP_NO
    FROM CLM.RESERVE_MVMT R
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = R.CLM_NO
    WHERE C.RPTD_DT >= DATE('2024-01-01')
),
STEP AS (
    SELECT M.CLM_NO, M.RSV_TYP_CD, M.MVMT_SEQ, M.MVMT_DT, M.RSN_CD, M.AUTH_BY,
           M.PREV_RSV_AMT, M.NEW_RSV_AMT, M.LAG_RSV_AMT,
           M.NEW_RSV_AMT - M.LAG_RSV_AMT                                         AS STEP_AMT,
           SIGN(M.NEW_RSV_AMT - M.LAG_RSV_AMT)                                   AS STEP_DIR,
           LAG(SIGN(M.NEW_RSV_AMT - M.LAG_RSV_AMT)) OVER (PARTITION BY M.CLM_NO, M.RSV_TYP_CD
                                                          ORDER BY M.MVMT_SEQ)  AS PRIOR_DIR
    FROM MVMT M
    WHERE M.STEP_NO > 1
      AND M.RSN_CD <> 'CLS'
),
SELF_AUTH AS (
    -- steps of EUR 25,000 or more authorised by the claim's own handler
    SELECT S.CLM_NO, COUNT(*) AS SELF_AUTH_STEPS
    FROM STEP S
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = S.CLM_NO
    INNER JOIN HR.EMPLOYEE E ON E.EMP_NO = S.AUTH_BY
    WHERE ABS(S.STEP_AMT) >= 25000
      AND E.EMP_NO = C.HNDLR_ID
    GROUP BY S.CLM_NO
),
VOLATILE AS (
    SELECT S.CLM_NO,
           COUNT(*)                                                               AS CHANGES,
           SUM(CASE WHEN S.STEP_DIR > 0 THEN 1 ELSE 0 END)                        AS UPS,
           SUM(CASE WHEN S.STEP_DIR < 0 THEN 1 ELSE 0 END)                        AS DOWNS,
           SUM(CASE WHEN S.PRIOR_DIR IS NOT NULL AND S.STEP_DIR <> 0
                     AND S.STEP_DIR = -S.PRIOR_DIR THEN 1 ELSE 0 END)             AS REVERSALS,
           SUM(CASE WHEN S.PREV_RSV_AMT <> S.LAG_RSV_AMT THEN 1 ELSE 0 END)       AS SEQ_BREAKS,
           MAX(ABS(S.STEP_AMT))                                                   AS LARGEST_STEP,
           SUM(S.STEP_AMT)                                                        AS NET_DRIFT,
           SUM(CASE WHEN S.RSV_TYP_CD = 'IN' THEN 1 ELSE 0 END)                   AS IN_CHANGES,
           SUM(CASE WHEN S.RSV_TYP_CD = 'EX' THEN 1 ELSE 0 END)                   AS EX_CHANGES,
           COUNT(DISTINCT S.AUTH_BY)                                              AS AUTHORISERS,
           MIN(S.MVMT_DT)                                                         AS FIRST_CHANGE_DT,
           MAX(S.MVMT_DT)                                                         AS LAST_CHANGE_DT
    FROM STEP S
    GROUP BY S.CLM_NO
    HAVING COUNT(*) >= 3
)
SELECT V.CLM_NO,
       C.LOB_CD,
       C.TEAM_CD,
       C.CLM_STAT_CD,
       CASE WHEN C.EVENT_CD = 'STORM-FENNICK' THEN 'STORM' ELSE '' END               AS EVENT,
       V.CHANGES, V.UPS, V.DOWNS, V.REVERSALS, V.SEQ_BREAKS,
       V.LARGEST_STEP,
       V.NET_DRIFT,
       CASE WHEN V.DOWNS = 0 THEN 'CREEPING UP'
            WHEN V.UPS = 0 THEN 'RELEASING'
            WHEN V.REVERSALS >= 2 THEN 'OSCILLATING'
            ELSE 'MIXED' END                                                        AS PATTERN,
       COALESCE(SA.SELF_AUTH_STEPS, 0)                                              AS SELF_AUTH_STEPS,
       V.AUTHORISERS,
       DAYS(V.LAST_CHANGE_DT) - DAYS(V.FIRST_CHANGE_DT)                             AS DAYS_ACTIVE,
       RANK() OVER (PARTITION BY C.LOB_CD ORDER BY V.CHANGES DESC, V.LARGEST_STEP DESC) AS RANK_IN_LINE
FROM VOLATILE V
INNER JOIN CLM.CLAIM C ON C.CLM_NO = V.CLM_NO
LEFT OUTER JOIN SELF_AUTH SA ON SA.CLM_NO = V.CLM_NO
ORDER BY C.LOB_CD, RANK_IN_LINE
WITH UR;
