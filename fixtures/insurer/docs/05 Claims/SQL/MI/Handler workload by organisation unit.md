---
title: Handler workload by organisation unit
path: 05 Claims/SQL/MI/Handler workload by organisation unit.sql
render: sql
dialect: db2
statement: select
author: Darren Coughlan, Claims MI Analyst
date: 2026-01-19
audience: Michelle Kearns, Claims Operations Manager; Gráinne Hollis, Chief People Officer
---
-- =====================================================================================================================
-- Handler workload by organisation unit
--
-- Purpose   Two months after the Cork teams went live, Michelle and Gráinne want the workload per handler by HR
--           organisation unit (the units the restructuring created, under the Claims function), not by the claims
--           system's TEAM_CD, so that it can be read against headcount, FTE and absence in the workforce report.
--           Per unit: the handlers, their FTE, open claims, claims allocated and closed in the quarter to
--           31 December 2025, open claims per FTE, absence days in the quarter, and the unit's head and parent unit.
-- Author    Darren Coughlan, Claims MI Analyst, Cork claims centre
-- Date      2026-01-19
-- Server    KMCLM01 (Db2), schema CLM; HR.EMPLOYEE, HR.ORG_UNIT, HR.POSITION and HR.ABSENCE are federation
--           nicknames over KMHR01 (schema hr)
-- Reads     CLM.CLAIM, HR.EMPLOYEE, HR.ORG_UNIT, HR.POSITION, HR.ABSENCE
-- Writes    Nothing
--
-- Question  How much work does each claims unit carry per full-time equivalent handler, with absence taken in?
--
-- Rules
--   - Handlers: employees holding at least one claim (HNDLR_ID) open at 31 December or allocated in the quarter,
--     and not left before 1 October 2025. Their unit is EMPLOYEE.ORG_UNIT_CD today.
--   - FTE: from the position in force at 31 December (latest VALID_FROM on or before it).
--   - Allocated: RPTD_DT in the quarter (allocation happens on notification). Closed: CLSD_DT in the quarter.
--   - Absence: calendar days of HR.ABSENCE overlapping the quarter, all absence types together. Sick leave is
--     health data: only the unit's total days are shown, never a person's, and SICK_REASON is not read.
--   - The unit's parent (PARENT_CD) and its head (HEAD_EMP_NO) are named so that the table reads as the org chart.
--
-- Change log
--   2025-11-24  DC  First version: open claims per handler by TEAM_CD.
--   2025-12-15  DC  By HR organisation unit, with FTE from HR.POSITION.
--   2026-01-19  DC  Quarter to 31 December; absence days; parent unit and unit head.
--
-- Caveats   A handler moved between units in the quarter counts in today's unit with all the quarter's claims.
-- =====================================================================================================================

WITH PARM (Q_START, Q_END) AS (
    SELECT DATE('2025-10-01'), DATE('2025-12-31') FROM SYSIBM.SYSDUMMY1
),
WORK AS (
    SELECT C.HNDLR_ID,
           SUM(CASE WHEN C.RPTD_DT <= X.Q_END AND (C.CLSD_DT IS NULL OR C.CLSD_DT > X.Q_END) THEN 1 ELSE 0 END) AS OPEN_AT_END,
           SUM(CASE WHEN C.RPTD_DT BETWEEN X.Q_START AND X.Q_END THEN 1 ELSE 0 END)                       AS ALLOCATED,
           SUM(CASE WHEN C.CLSD_DT BETWEEN X.Q_START AND X.Q_END THEN 1 ELSE 0 END)                       AS CLOSED
    FROM CLM.CLAIM C
    CROSS JOIN PARM X
    WHERE C.HNDLR_ID IS NOT NULL
    GROUP BY C.HNDLR_ID
    HAVING SUM(CASE WHEN C.RPTD_DT <= X.Q_END AND (C.CLSD_DT IS NULL OR C.CLSD_DT > X.Q_END) THEN 1 ELSE 0 END) > 0
        OR SUM(CASE WHEN C.RPTD_DT BETWEEN X.Q_START AND X.Q_END THEN 1 ELSE 0 END) > 0
),
FTE_NOW AS (
    SELECT PO.EMP_NO, PO.FTE,
           ROW_NUMBER() OVER (PARTITION BY PO.EMP_NO ORDER BY PO.VALID_FROM DESC) AS RN
    FROM HR.POSITION PO
    CROSS JOIN PARM X
    WHERE PO.VALID_FROM <= X.Q_END
),
ABSENT AS (
    -- days of each absence falling inside the quarter; summed per unit below, never shown per person
    SELECT A.EMP_NO,
           SUM(DAYS(CASE WHEN COALESCE(A.END_DATE, X.Q_END) > X.Q_END THEN X.Q_END ELSE COALESCE(A.END_DATE, X.Q_END) END)
             - DAYS(CASE WHEN A.START_DATE < X.Q_START THEN X.Q_START ELSE A.START_DATE END) + 1) AS ABS_DAYS
    FROM HR.ABSENCE A
    CROSS JOIN PARM X
    WHERE A.START_DATE <= X.Q_END
      AND COALESCE(A.END_DATE, X.Q_END) >= X.Q_START
    GROUP BY A.EMP_NO
),
HANDLER AS (
    SELECT E.EMP_NO, E.ORG_UNIT_CD, W.OPEN_AT_END, W.ALLOCATED, W.CLOSED,
           COALESCE(F.FTE, 1.000)          AS FTE,
           COALESCE(AB.ABS_DAYS, 0)        AS ABS_DAYS
    FROM WORK W
    INNER JOIN HR.EMPLOYEE E ON E.EMP_NO = W.HNDLR_ID
    CROSS JOIN PARM X
    LEFT OUTER JOIN FTE_NOW F ON F.EMP_NO = E.EMP_NO AND F.RN = 1
    LEFT OUTER JOIN ABSENT AB ON AB.EMP_NO = E.EMP_NO
    WHERE (E.LEAVE_DATE IS NULL OR E.LEAVE_DATE >= X.Q_START)
)
SELECT OU.ORG_UNIT_CD,
       OU.ORG_UNIT_NAME,
       PU.ORG_UNIT_NAME                                                        AS PARENT_UNIT,
       HD.FIRST_NAME || ' ' || HD.SURNAME                                      AS UNIT_HEAD,
       COUNT(*)                                                                AS HANDLERS,
       DECIMAL(SUM(H.FTE), 7, 2)                                               AS FTE,
       SUM(H.OPEN_AT_END)                                                      AS OPEN_AT_31_DEC,
       SUM(H.ALLOCATED)                                                        AS ALLOCATED_Q4,
       SUM(H.CLOSED)                                                           AS CLOSED_Q4,
       DECIMAL(SUM(H.OPEN_AT_END) / NULLIF(SUM(H.FTE), 0), 7, 1)               AS OPEN_PER_FTE,
       DECIMAL(SUM(H.CLOSED) / NULLIF(SUM(H.ALLOCATED), 0), 5, 2)              AS CLOSED_TO_ALLOCATED,
       SUM(H.ABS_DAYS)                                                         AS ABSENCE_DAYS_Q4,
       DECIMAL(SUM(H.ABS_DAYS) / NULLIF(SUM(H.FTE), 0), 7, 1)                  AS ABSENCE_DAYS_PER_FTE,
       RANK() OVER (ORDER BY SUM(H.OPEN_AT_END) / NULLIF(SUM(H.FTE), 0) DESC) AS LOAD_RANK
FROM HANDLER H
INNER JOIN HR.ORG_UNIT OU ON OU.ORG_UNIT_CD = H.ORG_UNIT_CD
LEFT OUTER JOIN HR.ORG_UNIT PU ON PU.ORG_UNIT_CD = OU.PARENT_CD
LEFT OUTER JOIN HR.EMPLOYEE HD ON HD.EMP_NO = OU.HEAD_EMP_NO
GROUP BY OU.ORG_UNIT_CD, OU.ORG_UNIT_NAME, PU.ORG_UNIT_NAME, HD.FIRST_NAME, HD.SURNAME
ORDER BY LOAD_RANK
WITH UR;
