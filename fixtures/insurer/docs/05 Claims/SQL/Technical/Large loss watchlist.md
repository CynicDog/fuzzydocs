---
title: Large loss watchlist
path: 05 Claims/SQL/Technical/Large loss watchlist.sql
render: sql
dialect: db2
statement: select
author: Gavin Hehir, Technical Claims Analyst, Complex and Large Loss team
date: 2026-01-12
audience: Ronan Tierney, Chief Claims Officer
---
-- =====================================================================================================================
-- Large loss watchlist: incurred, last reserve change, file activity in the last 30 days
--
-- Purpose   The fortnightly watchlist for Ronan's large loss meeting: every open claim with an incurred of
--           EUR 250,000 or more (a team leader's settlement authority, above which the Chief Claims Officer signs),
--           its paid and case reserve, when the reserve last moved and by how much, and whether anyone has written
--           on the file in the last 30 days and who. A large file with no note for 30 days and a reserve untouched
--           for 90 is the one that surprises us at the reserving review; those come first.
-- Author    Gavin Hehir, Technical Claims Analyst, Complex and Large Loss team, for Ronan Tierney
-- Date      2026-01-12
-- Server    KMCLM01 (Db2), schema CLM; HR.EMPLOYEE is the federation nickname over KMHR01 (hr.EMPLOYEE)
-- Reads     CLM.CLAIM, CLM.RESERVE_MVMT, CLM.CLAIM_NOTE, CLM.PAYMENT, HR.EMPLOYEE
-- Writes    Nothing
--
-- Question  Which large open claims are moving, and which have gone quiet?
--
-- Rules
--   - Incurred = paid to date (all payment types) + the current case reserve, indemnity and expenses: the last
--     CLM.RESERVE_MVMT per claim and reserve type (NEW_RSV_AMT is the reserve after the movement, not a delta).
--   - Last reserve change: the latest movement of either type, its date, the step (NEW less PREV) and the
--     reason code; a movement on closure ('CLS') cannot be the last on an open claim and is ignored.
--   - Notes: CLM.CLAIM_NOTE with NOTE_TS in the 30 days to the run date. 'RI ADVICE' notes count as activity;
--     notes keyed by the batch user (AUTHOR_ID not on HR.EMPLOYEE: system diary entries) do not.
--   - Status: 'QUIET' no note in 30 days; 'STALE RESERVE' reserve unchanged for 90 days; both is 'REVIEW NOW'.
--
-- Change log
--   2025-06-16  GH  First version: open claims over EUR 250,000 with paid and reserve.
--   2025-09-08  GH  Last reserve change and its reason; system diary notes excluded via HR.EMPLOYEE.
--   2026-01-12  GH  Run date a parameter for the January meeting; marine claims back in (the Rotterdam fire).
--
-- Caveats   The last note's author is named for follow-up by Ronan; the note text is not shown here and is read on
--           the file. Incurred is gross of reinsurance and of recoveries.
-- =====================================================================================================================

WITH PARM (RUN_DT) AS (
    SELECT DATE('2026-01-12') FROM SYSIBM.SYSDUMMY1
),
PAID AS (
    SELECT P.CLM_NO, SUM(P.PAY_AMT) AS PAID_AMT
    FROM CLM.PAYMENT P
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = P.CLM_NO
    WHERE C.CLM_STAT_CD IN ('OP', 'RO')
    GROUP BY P.CLM_NO
),
RSV_SEQ AS (
    SELECT R.CLM_NO, R.RSV_TYP_CD, R.MVMT_DT, R.PREV_RSV_AMT, R.NEW_RSV_AMT, R.RSN_CD,
           ROW_NUMBER() OVER (PARTITION BY R.CLM_NO, R.RSV_TYP_CD ORDER BY R.MVMT_SEQ DESC)  AS RN_TYPE,
           ROW_NUMBER() OVER (PARTITION BY R.CLM_NO ORDER BY R.MVMT_DT DESC, R.MVMT_SEQ DESC) AS RN_ANY
    FROM CLM.RESERVE_MVMT R
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = R.CLM_NO
    WHERE C.CLM_STAT_CD IN ('OP', 'RO')
      AND R.RSN_CD <> 'CLS'
),
RSV AS (
    SELECT S.CLM_NO,
           SUM(CASE WHEN S.RN_TYPE = 1 THEN S.NEW_RSV_AMT ELSE 0 END)                  AS RSV_AMT,
           MAX(CASE WHEN S.RN_ANY = 1 THEN S.MVMT_DT END)                               AS LAST_MVMT_DT,
           MAX(CASE WHEN S.RN_ANY = 1 THEN S.NEW_RSV_AMT - S.PREV_RSV_AMT END)          AS LAST_STEP_AMT,
           MAX(CASE WHEN S.RN_ANY = 1 THEN S.RSN_CD END)                                AS LAST_RSN_CD
    FROM RSV_SEQ S
    GROUP BY S.CLM_NO
),
NOTES AS (
    SELECT N.CLM_NO, N.NOTE_TS,
           E.FIRST_NAME || ' ' || E.SURNAME                                             AS AUTHOR,
           ROW_NUMBER() OVER (PARTITION BY N.CLM_NO ORDER BY N.NOTE_TS DESC)            AS RN
    FROM CLM.CLAIM_NOTE N
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = N.CLM_NO
    INNER JOIN HR.EMPLOYEE E ON E.EMP_NO = N.AUTHOR_ID       -- staff only: the batch user is not an employee
    CROSS JOIN PARM X
    WHERE C.CLM_STAT_CD IN ('OP', 'RO')
      AND DATE(N.NOTE_TS) > X.RUN_DT - 30 DAYS
),
NOTE_SUM AS (
    SELECT T.CLM_NO, COUNT(*) AS NOTES_30D,
           MAX(T.NOTE_TS) AS LAST_NOTE_TS,
           MAX(CASE WHEN T.RN = 1 THEN T.AUTHOR END) AS LAST_AUTHOR
    FROM NOTES T
    GROUP BY T.CLM_NO
)
SELECT C.CLM_NO,
       C.LOB_CD,
       C.TEAM_CD,
       C.OCRD_DT,
       COALESCE(C.EVENT_CD, '')                                                         AS EVENT_CD,
       COALESCE(P.PAID_AMT, 0)                                                          AS PAID,
       COALESCE(R.RSV_AMT, 0)                                                           AS CASE_RESERVE,
       COALESCE(P.PAID_AMT, 0) + COALESCE(R.RSV_AMT, 0)                                 AS INCURRED,
       R.LAST_MVMT_DT,
       DAYS(X.RUN_DT) - DAYS(R.LAST_MVMT_DT)                                            AS DAYS_SINCE_RESERVE,
       R.LAST_STEP_AMT,
       R.LAST_RSN_CD,
       COALESCE(NS.NOTES_30D, 0)                                                        AS NOTES_30D,
       NS.LAST_AUTHOR,
       CASE WHEN NS.CLM_NO IS NULL AND DAYS(X.RUN_DT) - DAYS(R.LAST_MVMT_DT) > 90 THEN 'REVIEW NOW'
            WHEN NS.CLM_NO IS NULL THEN 'QUIET'
            WHEN DAYS(X.RUN_DT) - DAYS(R.LAST_MVMT_DT) > 90 THEN 'STALE RESERVE'
            ELSE 'ACTIVE' END                                                           AS STATUS
FROM CLM.CLAIM C
CROSS JOIN PARM X
LEFT OUTER JOIN PAID P ON P.CLM_NO = C.CLM_NO
LEFT OUTER JOIN RSV R ON R.CLM_NO = C.CLM_NO
LEFT OUTER JOIN NOTE_SUM NS ON NS.CLM_NO = C.CLM_NO
WHERE C.CLM_STAT_CD IN ('OP', 'RO')
  AND COALESCE(P.PAID_AMT, 0) + COALESCE(R.RSV_AMT, 0) >= 250000
ORDER BY CASE WHEN NS.CLM_NO IS NULL AND DAYS(X.RUN_DT) - DAYS(R.LAST_MVMT_DT) > 90 THEN 0
              WHEN NS.CLM_NO IS NULL THEN 1 ELSE 2 END,
         INCURRED DESC
WITH UR;
