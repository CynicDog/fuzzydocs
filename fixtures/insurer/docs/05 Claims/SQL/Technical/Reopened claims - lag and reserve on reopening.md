---
title: Reopened claims - lag and reserve on reopening
path: 05 Claims/SQL/Technical/Reopened claims - lag and reserve on reopening.sql
render: sql
dialect: db2
statement: select
author: Gavin Hehir, Technical Claims Analyst, Complex and Large Loss team
date: 2025-11-04
audience: Michelle Kearns, Claims Operations Manager; Ronan Tierney, Chief Claims Officer
---
-- =====================================================================================================================
-- Reopened claims: what reopened, how long after closing, and the reserve put up on reopening
--
-- Purpose   Reopenings have risen since the storm: claims closed on a cash settlement come back when the roof leaks
--           again, and motor claims come back when a third party's solicitor writes. The quality assurance checklist
--           asks whether files are closed too early; this gives the evidence. For each reopening in 2025: the line,
--           cause, team, how many days after it closed, and the reserve set when it reopened; then the same summed
--           by line and lag band.
-- Author    Gavin Hehir, Technical Claims Analyst, Complex and Large Loss team
-- Date      2025-11-04
-- Server    KMCLM01 (Db2), schema CLM
-- Reads     CLM.CLAIM, CLM.RESERVE_MVMT
-- Writes    Nothing
--
-- Question  Which claims reopen, how soon after closing, and for how much?
--
-- Rules
--   - Closure and reopening are read from the reserve movements, not from CLSD_DT (which is overwritten when a
--     claim closes a second time). Reason codes: 'CLS' closure (reserve to nil), 'ROP' reopening.
--   - A reopening is a movement with RSN_CD 'ROP', or any movement raising a reserve from nil whose previous
--     movement on the claim was a closure. Its lag is the days since that closing movement.
--   - Reserve on reopening: the reserves set on the reopening date, indemnity and expenses together.
--   - A claim reopened twice gives two rows; REOPEN_NO counts them.
--   - Lag bands: within 30 days ('PREMATURE CLOSE?'), 31-90, 91-365, over a year.
--
-- Change log
--   2025-08-04  GH  First version: claims at status RO with their CLSD_DT.
--   2025-09-22  GH  Read from reserve movements (CLSD_DT overwritten on second closure); repeat reopenings.
--   2025-11-04  GH  Cause and team added; statement 2 summary by line and lag band for the committee.
--
-- Caveats   A claim reopened with no reserve (correspondence only) is not seen; it does not move the reserve.
-- =====================================================================================================================

-- 1. Each reopening in 2025
WITH SEQ AS (
    SELECT R.CLM_NO, R.MVMT_SEQ, R.MVMT_DT, R.RSV_TYP_CD, R.RSN_CD, R.PREV_RSV_AMT, R.NEW_RSV_AMT,
           LAG(R.RSN_CD)  OVER (PARTITION BY R.CLM_NO ORDER BY R.MVMT_SEQ)  AS PRIOR_RSN_CD,
           LAG(R.MVMT_DT) OVER (PARTITION BY R.CLM_NO ORDER BY R.MVMT_SEQ)  AS PRIOR_MVMT_DT
    FROM CLM.RESERVE_MVMT R
),
REOPEN AS (
    SELECT S.CLM_NO, S.MVMT_DT AS REOPEN_DT, MAX(S.PRIOR_MVMT_DT) AS CLOSED_DT
    FROM SEQ S
    WHERE S.RSN_CD = 'ROP'
       OR (S.PRIOR_RSN_CD = 'CLS' AND S.PREV_RSV_AMT = 0 AND S.NEW_RSV_AMT > 0)
    GROUP BY S.CLM_NO, S.MVMT_DT
),
REOPEN_RSV AS (
    SELECT O.CLM_NO, O.REOPEN_DT, O.CLOSED_DT,
           SUM(R.NEW_RSV_AMT)                                                      AS RSV_ON_REOPEN,
           SUM(CASE WHEN R.RSV_TYP_CD = 'IN' THEN R.NEW_RSV_AMT ELSE 0 END)        AS RSV_IN,
           SUM(CASE WHEN R.RSV_TYP_CD = 'EX' THEN R.NEW_RSV_AMT ELSE 0 END)        AS RSV_EX
    FROM REOPEN O
    INNER JOIN CLM.RESERVE_MVMT R ON R.CLM_NO = O.CLM_NO AND R.MVMT_DT = O.REOPEN_DT
    GROUP BY O.CLM_NO, O.REOPEN_DT, O.CLOSED_DT
)
SELECT C.CLM_NO,
       C.LOB_CD,
       C.CAUSE_CD,
       C.TEAM_CD,
       COALESCE(C.EVENT_CD, '')                                                     AS EVENT_CD,
       X.CLOSED_DT,
       X.REOPEN_DT,
       DAYS(X.REOPEN_DT) - DAYS(X.CLOSED_DT)                                        AS DAYS_CLOSED,
       ROW_NUMBER() OVER (PARTITION BY C.CLM_NO ORDER BY X.REOPEN_DT)               AS REOPEN_NO,
       X.RSV_IN,
       X.RSV_EX,
       X.RSV_ON_REOPEN,
       C.CLM_STAT_CD                                                                AS STATUS_NOW,
       CASE WHEN DAYS(X.REOPEN_DT) - DAYS(X.CLOSED_DT) <= 30 THEN 'PREMATURE CLOSE?'
            ELSE '' END                                                             AS QA_FLAG
FROM REOPEN_RSV X
INNER JOIN CLM.CLAIM C ON C.CLM_NO = X.CLM_NO
WHERE X.REOPEN_DT BETWEEN DATE('2025-01-01') AND DATE('2025-10-31')
ORDER BY X.REOPEN_DT DESC, C.CLM_NO
WITH UR;

-- 2. Reopenings in 2025 by line and lag band
WITH SEQ AS (
    SELECT R.CLM_NO, R.MVMT_DT, R.RSN_CD, R.PREV_RSV_AMT, R.NEW_RSV_AMT,
           LAG(R.RSN_CD)  OVER (PARTITION BY R.CLM_NO ORDER BY R.MVMT_SEQ) AS PRIOR_RSN_CD,
           LAG(R.MVMT_DT) OVER (PARTITION BY R.CLM_NO ORDER BY R.MVMT_SEQ) AS PRIOR_MVMT_DT
    FROM CLM.RESERVE_MVMT R
)
SELECT C.LOB_CD,
       CASE WHEN DAYS(S.MVMT_DT) - DAYS(S.PRIOR_MVMT_DT) <= 30  THEN '1: within 30 days'
            WHEN DAYS(S.MVMT_DT) - DAYS(S.PRIOR_MVMT_DT) <= 90  THEN '2: 31-90 days'
            WHEN DAYS(S.MVMT_DT) - DAYS(S.PRIOR_MVMT_DT) <= 365 THEN '3: 91-365 days'
            ELSE '4: over a year' END                                    AS LAG_BAND,
       COUNT(DISTINCT C.CLM_NO)                                          AS CLAIMS,
       SUM(S.NEW_RSV_AMT)                                                AS RESERVE_ON_REOPEN,
       DECIMAL(AVG(S.NEW_RSV_AMT), 15, 0)                                AS AVG_MOVEMENT
FROM SEQ S
INNER JOIN CLM.CLAIM C ON C.CLM_NO = S.CLM_NO
WHERE (S.RSN_CD = 'ROP' OR (S.PRIOR_RSN_CD = 'CLS' AND S.PREV_RSV_AMT = 0 AND S.NEW_RSV_AMT > 0))
  AND S.MVMT_DT BETWEEN DATE('2025-01-01') AND DATE('2025-10-31')
GROUP BY C.LOB_CD,
       CASE WHEN DAYS(S.MVMT_DT) - DAYS(S.PRIOR_MVMT_DT) <= 30  THEN '1: within 30 days'
            WHEN DAYS(S.MVMT_DT) - DAYS(S.PRIOR_MVMT_DT) <= 90  THEN '2: 31-90 days'
            WHEN DAYS(S.MVMT_DT) - DAYS(S.PRIOR_MVMT_DT) <= 365 THEN '3: 91-365 days'
            ELSE '4: over a year' END
ORDER BY C.LOB_CD, LAG_BAND
WITH UR;
