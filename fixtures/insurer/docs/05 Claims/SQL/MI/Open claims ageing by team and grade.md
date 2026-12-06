---
title: Open claims ageing by team and grade
path: 05 Claims/SQL/MI/Open claims ageing by team and grade.sql
render: sql
dialect: db2
statement: select
author: Darren Coughlan, Claims MI Analyst
date: 2025-11-17
audience: Michelle Kearns, Claims Operations Manager
---
-- =====================================================================================================================
-- Open claims ageing by team, handler grade and age band
--
-- Purpose   The monthly ageing table for the Claims Management Committee: open and reopened claims by the new
--           complexity-based team, the grade of the handler who holds them and the age band since notification.
--           Since the Cork teams went live on 3 November the committee wants to see whether old files have landed
--           on junior grades in Fast track, and how many pre-restructuring claims each team leader inherited.
-- Author    Darren Coughlan, Claims MI Analyst, Cork claims centre
-- Date      2025-11-17
-- Server    KMCLM01 (Db2), schema CLM; HR.EMPLOYEE and HR.POSITION are federation nicknames over KMHR01 (hr)
-- Reads     CLM.CLAIM, HR.EMPLOYEE, HR.POSITION
-- Writes    Nothing
--
-- Question  How old is the open book in each team, and is the age sitting with the right grade of handler?
--
-- Rules
--   - Open: CLM_STAT_CD 'OP' or 'RO' (reopened counts as open; its age runs from the original notification).
--   - Age: whole days from RPTD_DT to the as-at date in PARM. Bands 0-30, 31-90, 91-180, 181-365, over a year.
--   - Handler's grade: the HR.POSITION row with the latest VALID_FROM on or before the as-at date. A handler with no
--     position row (agency staff on the storm desk) is shown as grade 'N/K'.
--   - Team leader: the handler's line manager on that position row (MANAGER_EMP_NO), named from HR.EMPLOYEE.
--   - Leavers: a handler whose LEAVE_DATE has passed still holding open claims is flagged; those files need
--     reallocating and are the first thing Michelle asks about.
--
-- Change log
--   2025-06-02  DC  First version: ageing by product team (MOT, HHD, COM) and handler, from a spreadsheet extract.
--   2025-09-15  DC  Grade from HR.POSITION over the KMHR01 nickname instead of the manual grade list.
--   2025-11-17  DC  Teams FST, COR, CLL, LIT after the restructuring; team leader added; leavers flagged.
--
-- Caveats   Names of staff are shown for allocation only; the output stays on the Claims MI drive. Claims still on
--           STM (storm desk closed 30 April) are a coding backlog, shown as their own team until moved.
-- =====================================================================================================================

-- 1. Open claims by team, grade and age band
WITH PARM (AS_AT_DT) AS (
    SELECT DATE('2025-11-14') FROM SYSIBM.SYSDUMMY1
),
OPEN_CLM AS (
    SELECT C.CLM_NO, C.LOB_CD, C.TEAM_CD, C.HNDLR_ID, C.RPTD_DT, C.CLM_STAT_CD,
           DAYS(P.AS_AT_DT) - DAYS(C.RPTD_DT) AS AGE_DAYS
    FROM CLM.CLAIM C
    CROSS JOIN PARM P
    WHERE C.CLM_STAT_CD IN ('OP', 'RO')
      AND C.RPTD_DT <= P.AS_AT_DT
),
CUR_POS AS (
    -- the position in force at the as-at date: latest VALID_FROM not after it
    SELECT PO.EMP_NO, PO.GRADE_CD, PO.JOB_TITLE, PO.MANAGER_EMP_NO,
           ROW_NUMBER() OVER (PARTITION BY PO.EMP_NO ORDER BY PO.VALID_FROM DESC) AS RN
    FROM HR.POSITION PO
    CROSS JOIN PARM P
    WHERE PO.VALID_FROM <= P.AS_AT_DT
),
HANDLER AS (
    SELECT E.EMP_NO,
           COALESCE(CP.GRADE_CD, 'N/K')                         AS GRADE_CD,
           CP.JOB_TITLE,
           TL.FIRST_NAME || ' ' || TL.SURNAME                   AS TEAM_LEADER,
           CASE WHEN E.LEAVE_DATE IS NOT NULL AND E.LEAVE_DATE <= P.AS_AT_DT
                THEN 'Y' ELSE 'N' END                           AS LEAVER_IND
    FROM HR.EMPLOYEE E
    CROSS JOIN PARM P
    LEFT OUTER JOIN CUR_POS CP ON CP.EMP_NO = E.EMP_NO AND CP.RN = 1
    LEFT OUTER JOIN HR.EMPLOYEE TL ON TL.EMP_NO = CP.MANAGER_EMP_NO
),
BANDED AS (
    SELECT O.*,
           COALESCE(H.GRADE_CD, 'N/K')          AS GRADE_CD,
           COALESCE(H.TEAM_LEADER, 'Unassigned') AS TEAM_LEADER,
           COALESCE(H.LEAVER_IND, 'N')          AS LEAVER_IND,
           CASE WHEN O.AGE_DAYS <= 30  THEN '1: 0-30'
                WHEN O.AGE_DAYS <= 90  THEN '2: 31-90'
                WHEN O.AGE_DAYS <= 180 THEN '3: 91-180'
                WHEN O.AGE_DAYS <= 365 THEN '4: 181-365'
                ELSE '5: over 365' END          AS AGE_BAND
    FROM OPEN_CLM O
    LEFT OUTER JOIN HANDLER H ON H.EMP_NO = O.HNDLR_ID
)
SELECT B.TEAM_CD,
       B.GRADE_CD,
       B.AGE_BAND,
       COUNT(*)                                                         AS OPEN_CLAIMS,
       SUM(CASE WHEN B.CLM_STAT_CD = 'RO' THEN 1 ELSE 0 END)            AS REOPENED,
       SUM(CASE WHEN B.LEAVER_IND = 'Y' THEN 1 ELSE 0 END)              AS WITH_LEAVERS,
       SUM(CASE WHEN B.RPTD_DT < DATE('2025-11-03') THEN 1 ELSE 0 END)  AS PRE_RESTRUCTURE,
       DECIMAL(AVG(DOUBLE(B.AGE_DAYS)), 7, 1)                           AS AVG_AGE_DAYS,
       MAX(B.AGE_DAYS)                                                  AS OLDEST_DAYS,
       DECIMAL(100.0 * COUNT(*) / SUM(COUNT(*)) OVER (PARTITION BY B.TEAM_CD), 5, 1) AS PCT_OF_TEAM,
       CASE WHEN B.TEAM_CD = 'FST' AND B.AGE_BAND >= '3' THEN 'REVIEW: OLD FILE ON FAST TRACK'
            WHEN B.TEAM_CD = 'STM' THEN 'RECODE: STORM DESK CLOSED'
            ELSE '' END                                                 AS FLAG
FROM BANDED B
GROUP BY B.TEAM_CD, B.GRADE_CD, B.AGE_BAND
ORDER BY B.TEAM_CD, B.GRADE_CD, B.AGE_BAND
WITH UR;

-- 2. By team leader: what each inherited, with subtotals per team (ROLLUP; GROUPING SETS is not used on this server)
WITH PARM (AS_AT_DT) AS (
    SELECT DATE('2025-11-14') FROM SYSIBM.SYSDUMMY1
),
CUR_POS AS (
    SELECT PO.EMP_NO, PO.MANAGER_EMP_NO,
           ROW_NUMBER() OVER (PARTITION BY PO.EMP_NO ORDER BY PO.VALID_FROM DESC) AS RN
    FROM HR.POSITION PO
    CROSS JOIN PARM P
    WHERE PO.VALID_FROM <= P.AS_AT_DT
)
SELECT C.TEAM_CD,
       COALESCE(TL.FIRST_NAME || ' ' || TL.SURNAME, 'Unassigned')        AS TEAM_LEADER,
       COUNT(*)                                                          AS OPEN_CLAIMS,
       SUM(CASE WHEN DAYS(P.AS_AT_DT) - DAYS(C.RPTD_DT) > 180 THEN 1 ELSE 0 END) AS OVER_180_DAYS,
       COUNT(DISTINCT C.HNDLR_ID)                                        AS HANDLERS
FROM CLM.CLAIM C
CROSS JOIN PARM P
LEFT OUTER JOIN HR.EMPLOYEE E ON E.EMP_NO = C.HNDLR_ID
LEFT OUTER JOIN CUR_POS CP ON CP.EMP_NO = E.EMP_NO AND CP.RN = 1
LEFT OUTER JOIN HR.EMPLOYEE TL ON TL.EMP_NO = CP.MANAGER_EMP_NO
WHERE C.CLM_STAT_CD IN ('OP', 'RO')
GROUP BY ROLLUP (C.TEAM_CD, COALESCE(TL.FIRST_NAME || ' ' || TL.SURNAME, 'Unassigned'))
ORDER BY C.TEAM_CD, OPEN_CLAIMS DESC
WITH UR;
