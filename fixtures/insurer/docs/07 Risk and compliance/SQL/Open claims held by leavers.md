---
title: Open claims held by leavers
path: 07 Risk and compliance/SQL/Open claims held by leavers.sql
render: sql
dialect: db2
statement: select
author: Róisín Kehoe, Compliance Analyst
date: 2026-01-12
audience: Eimear Gaskin, Head of Compliance; Michelle Kearns, Claims Operations Manager
---
-- =====================================================================================================================
-- Claims handled by staff who have since left: open claims whose handler's employment has ended
--
-- Purpose   A compliance monitoring test from the 2026 plan (claims handling, theme 3): an open claim whose handler
--           has left has nobody keeping the claimant updated, which the Consumer Protection Code requires at set
--           intervals, and nobody watching its reserve. After the Cork restructuring (nine voluntary redundancies,
--           last days in November and December) the risk is higher than usual. The test lists those claims with
--           their last activity, and, separately, any activity recorded under a leaver's number after their last
--           day, which would mean their system access outlived their employment.
-- Author    Róisín Kehoe, Compliance Analyst, for Eimear Gaskin, Head of Compliance
-- Date      2026-01-12
-- Server    KMCLM01 (Db2), schema CLM; HR.EMPLOYEE and HR.ORG_UNIT are federation nicknames over KMHR01 (hr)
-- Reads     CLM.CLAIM, CLM.CLAIM_NOTE, CLM.RESERVE_MVMT, CLM.PAYMENT, CLM.COMPLAINT, HR.EMPLOYEE, HR.ORG_UNIT
-- Writes    Nothing
--
-- Question  Which open claims are still allocated to someone who has left, how long since anyone touched them, and
--           has anything been done under a leaver's number since they left?
--
-- Rules     - Open: CLM_STAT_CD 'OP' or 'RO'. Leaver: HR.EMPLOYEE.LEAVE_DATE before the as-at date in PARM.
--           - Activity: a note, a reserve movement or a payment on the claim. Days since activity are calendar days
--             to the as-at date; over 20 business days (taken as 28 calendar days) is flagged, the Code's update
--             interval for claims as the claims procedure applies it.
--           - Activity after leaving: a note authored (AUTHOR_ID) or a reserve movement authorised (AUTH_BY) under
--             the leaver's employee number on a date after LEAVE_DATE. Any row is an access-control exception for IT
--             security, whatever the claim's status.
--
-- Change log
--   2025-07-07  RK  First version for the Q2 claims review: claims allocated to leavers, count only.
--   2025-10-20  RK  Last activity per claim; open complaints on the claim flagged.
--   2026-01-12  RK  Activity after leaving (statement 2), after the restructuring leavers; as-at date in PARM.
--
-- Caveats   HR.EMPLOYEE is read live over federation; a leaver keyed late in HR will not show until it is keyed.
--           Data protection: employee numbers are shown, not names (pseudonymous outside HR; Claims Operations
--           resolve them). Only LEAVE_DATE and the unit are read from HR. No claimant personal data is read: claim
--           numbers only. Lawful basis: GDPR Article 6(1)(c) (the Code's claims handling requirements) and 6(1)(f)
--           (security of processing, Article 32).
-- =====================================================================================================================

-- 1. Open claims allocated to leavers, with last activity
WITH PARM (AS_AT_DT) AS (
    SELECT DATE('2026-01-09') FROM SYSIBM.SYSDUMMY1
),
HELD AS (
    SELECT C.CLM_NO, C.LOB_CD, C.TEAM_CD, C.HNDLR_ID, C.RPTD_DT, C.CLM_STAT_CD,
           E.LEAVE_DATE, COALESCE(O.FUNCTION_NAME, 'Unassigned') AS HANDLER_FUNCTION
    FROM CLM.CLAIM C
    CROSS JOIN PARM P
    INNER JOIN HR.EMPLOYEE E ON E.EMP_NO = C.HNDLR_ID
    LEFT OUTER JOIN HR.ORG_UNIT O ON O.ORG_UNIT_CD = E.ORG_UNIT_CD
    WHERE C.CLM_STAT_CD IN ('OP', 'RO')
      AND E.LEAVE_DATE < P.AS_AT_DT
),
ACTIVITY AS (
    SELECT N.CLM_NO, DATE(N.NOTE_TS) AS ACT_DT, 'note' AS ACT_TYPE FROM CLM.CLAIM_NOTE N
    UNION ALL
    SELECT R.CLM_NO, R.MVMT_DT, 'reserve' FROM CLM.RESERVE_MVMT R
    UNION ALL
    SELECT Y.CLM_NO, Y.PAY_DT, 'payment' FROM CLM.PAYMENT Y
),
LAST_ACT AS (
    SELECT H.CLM_NO, MAX(A.ACT_DT) AS LAST_ACT_DT,
           SUM(CASE WHEN A.ACT_DT > H.LEAVE_DATE THEN 1 ELSE 0 END) AS ACTS_SINCE_LEAVING
    FROM HELD H
    LEFT OUTER JOIN ACTIVITY A ON A.CLM_NO = H.CLM_NO
    GROUP BY H.CLM_NO
),
OPEN_COMPLAINT AS (
    SELECT K.CLM_NO, COUNT(*) AS OPEN_COMPLAINTS
    FROM CLM.COMPLAINT K
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = K.CLM_NO
    WHERE K.FINAL_RSP_DT IS NULL
    GROUP BY K.CLM_NO
)
SELECT H.CLM_NO, H.LOB_CD, H.TEAM_CD, H.CLM_STAT_CD, H.HNDLR_ID, H.HANDLER_FUNCTION, H.LEAVE_DATE,
       DAYS(P.AS_AT_DT) - DAYS(H.LEAVE_DATE)                            AS DAYS_SINCE_HANDLER_LEFT,
       L.LAST_ACT_DT,
       DAYS(P.AS_AT_DT) - DAYS(COALESCE(L.LAST_ACT_DT, H.RPTD_DT))      AS DAYS_SINCE_ACTIVITY,
       L.ACTS_SINCE_LEAVING,
       COALESCE(K.OPEN_COMPLAINTS, 0)                                   AS OPEN_COMPLAINTS,
       CASE WHEN COALESCE(K.OPEN_COMPLAINTS, 0) > 0 THEN 'A: open complaint, no handler'
            WHEN DAYS(P.AS_AT_DT) - DAYS(COALESCE(L.LAST_ACT_DT, H.RPTD_DT)) > 28 THEN 'B: no activity for 20 business days'
            WHEN L.ACTS_SINCE_LEAVING = 0 THEN 'C: untouched since handler left'
            ELSE 'D: worked by others, not reallocated' END            AS PRIORITY
FROM HELD H
CROSS JOIN PARM P
INNER JOIN LAST_ACT L ON L.CLM_NO = H.CLM_NO
LEFT OUTER JOIN OPEN_COMPLAINT K ON K.CLM_NO = H.CLM_NO
ORDER BY PRIORITY, DAYS_SINCE_ACTIVITY DESC
WITH UR;

-- 2. Activity under a leaver's number after their last day (all claims, open or closed)
SELECT 'note' AS ACTIVITY, N.AUTHOR_ID AS EMP_NO, COALESCE(O.FUNCTION_NAME, 'Unassigned') AS FUNCTION_NAME,
       E.LEAVE_DATE, COUNT(*) AS ROWS_AFTER_LEAVING, COUNT(DISTINCT N.CLM_NO) AS CLAIMS,
       MIN(DATE(N.NOTE_TS)) AS FIRST_AFTER, MAX(DATE(N.NOTE_TS)) AS LAST_AFTER
FROM CLM.CLAIM_NOTE N
INNER JOIN HR.EMPLOYEE E ON E.EMP_NO = N.AUTHOR_ID
LEFT OUTER JOIN HR.ORG_UNIT O ON O.ORG_UNIT_CD = E.ORG_UNIT_CD
WHERE DATE(N.NOTE_TS) > E.LEAVE_DATE
GROUP BY N.AUTHOR_ID, O.FUNCTION_NAME, E.LEAVE_DATE
UNION ALL
SELECT 'reserve', R.AUTH_BY, COALESCE(O.FUNCTION_NAME, 'Unassigned'),
       E.LEAVE_DATE, COUNT(*), COUNT(DISTINCT R.CLM_NO), MIN(R.MVMT_DT), MAX(R.MVMT_DT)
FROM CLM.RESERVE_MVMT R
INNER JOIN HR.EMPLOYEE E ON E.EMP_NO = R.AUTH_BY
LEFT OUTER JOIN HR.ORG_UNIT O ON O.ORG_UNIT_CD = E.ORG_UNIT_CD
WHERE R.MVMT_DT > E.LEAVE_DATE
GROUP BY R.AUTH_BY, O.FUNCTION_NAME, E.LEAVE_DATE
ORDER BY 5 DESC
WITH UR;
