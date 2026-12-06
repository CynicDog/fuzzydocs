---
title: Complaints timeliness 2025
path: 07 Risk and compliance/SQL/Complaints timeliness 2025.sql
render: sql
dialect: db2
author: Róisín Kehoe, Compliance Analyst
date: 2025-12-01
audience: Eimear Gaskin, Head of Compliance
---
-- =====================================================================================================================
-- Complaints timeliness, 2025: acknowledgement and final response against the Consumer Protection Code
--
-- Purpose   For every complaint received in 2025 (CLM.COMPLAINT), test the two deadlines the Consumer Protection
--           Code 2012 sets for complaints: acknowledge in writing within 5 business days of receipt, and resolve
--           within 40 business days (else tell the complainant why, when to expect resolution, and of the right to go
--           to the Financial Services and Pensions Ombudsman). Result by category and month of receipt, with the
--           share breaching each deadline. For the 2026 compliance monitoring plan and the Audit Committee.
-- Author    Róisín Kehoe, Compliance Analyst, for Eimear Gaskin, Head of Compliance
-- Date      2025-12-01
-- Server    KMCLM01 (Db2), schema CLM
-- Reads     CLM.COMPLAINT; SYSIBM.SYSDUMMY1 to seed the calendar
-- Writes    Nothing
--
-- Rules
--   - Business day: Monday to Friday, not an Irish public holiday. Good Friday is not a public holiday and counts
--     as a business day (Eimear's ruling, March 2025). Holidays are typed in below; 2026 is there because a
--     complaint received in December runs its 40 days into February.
--   - The clock starts the business day after receipt. The receiving day is the last business day on or before
--     RCVD_DT, so a complaint received on a Saturday counts from the Monday, as one received on the Friday does.
--   - Breach: the date is after the due date, or there is no date and the due date has passed (as at the run date).
--     A complaint with no date whose due date is still ahead is "pending" and is left out of the share.
--   - Category as recorded; the June breach complaints were recategorised to "Data protection: misdirected
--     renewal notice" in the register and appear under that name.
--
-- Change log
--   2025-04-03  RK  First version for Q1: calendar days (5 and 40), not business days. Withdrawn.
--   2025-04-10  RK  Business-day calendar from a recursive CTE with the 2025 public holidays.
--   2025-09-15  RK  Pending complaints excluded from the breach share; acknowledgement dated before receipt flagged.
--   2025-12-01  RK  2026 holidays added; category and month subtotals (ROLLUP) for the monitoring plan.
--
-- Caveats   ACK_DT is the date the letter was generated, not posted. Complaints acknowledged by phone and closed the
--           same day (the "resolved within 5 days" route) carry ACK_DT = FINAL_RSP_DT and pass both tests.
-- =====================================================================================================================

WITH CAL (D) AS (
    -- one row a day, 1 January 2025 to 31 March 2026 (Db2 recursive CTE)
    SELECT DATE('2025-01-01') FROM SYSIBM.SYSDUMMY1
    UNION ALL
    SELECT C.D + 1 DAY FROM CAL C WHERE C.D < DATE('2026-03-31')
),
HOLIDAY (D, HOLIDAY_NM) AS (
    SELECT DATE('2025-01-01'), 'New Year''s Day'  FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT DATE('2025-02-03'), 'St Brigid''s Day' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT DATE('2025-03-17'), 'St Patrick''s Day' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT DATE('2025-04-21'), 'Easter Monday'    FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT DATE('2025-05-05'), 'May bank holiday' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT DATE('2025-06-02'), 'June bank holiday' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT DATE('2025-08-04'), 'August bank holiday' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT DATE('2025-10-27'), 'October bank holiday' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT DATE('2025-12-25'), 'Christmas Day'    FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT DATE('2025-12-26'), 'St Stephen''s Day' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT DATE('2026-01-01'), 'New Year''s Day'  FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT DATE('2026-02-02'), 'St Brigid''s Day' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT DATE('2026-03-17'), 'St Patrick''s Day' FROM SYSIBM.SYSDUMMY1
),
BDAY AS (
    -- business days numbered in order: due date = receiving day's number + 5 (or + 40)
    SELECT C.D, ROW_NUMBER() OVER (ORDER BY C.D) AS BD_NO
    FROM CAL C
    WHERE DAYOFWEEK_ISO(C.D) <= 5
      AND NOT EXISTS (SELECT 1 FROM HOLIDAY H WHERE H.D = C.D)
),
CMP AS (
    SELECT K.CMPLT_REF, K.RCVD_DT, K.ACK_DT, K.FINAL_RSP_DT, K.LOB_CD,
           COALESCE(NULLIF(TRIM(K.CATEGORY), ''), '(uncategorised)') AS CATEGORY,
           VARCHAR_FORMAT(K.RCVD_DT, 'YYYY-MM') AS RCVD_MTH,
           -- the receiving day: the last business day on or before receipt (a weekend receipt takes Friday's
           -- number, so its day 1 is the Monday after)
           (SELECT MAX(B.BD_NO) FROM BDAY B WHERE B.D <= K.RCVD_DT) AS START_BD
    FROM CLM.COMPLAINT K
    WHERE K.RCVD_DT BETWEEN DATE('2025-01-01') AND DATE('2025-12-31')
),
DUE AS (
    SELECT M.*,
           (SELECT B.D FROM BDAY B WHERE B.BD_NO = M.START_BD + 5)  AS ACK_DUE_DT,
           (SELECT B.D FROM BDAY B WHERE B.BD_NO = M.START_BD + 40) AS FINAL_DUE_DT
    FROM CMP M
),
TESTED AS (
    SELECT U.*,
           CASE WHEN U.ACK_DT IS NOT NULL AND U.ACK_DT > U.ACK_DUE_DT THEN 'BREACH'
                WHEN U.ACK_DT IS NULL AND U.ACK_DUE_DT < CURRENT DATE THEN 'BREACH'
                WHEN U.ACK_DT IS NULL THEN 'PENDING'
                ELSE 'MET' END AS ACK_RESULT,
           CASE WHEN U.FINAL_RSP_DT IS NOT NULL AND U.FINAL_RSP_DT > U.FINAL_DUE_DT THEN 'BREACH'
                WHEN U.FINAL_RSP_DT IS NULL AND U.FINAL_DUE_DT < CURRENT DATE THEN 'BREACH'
                WHEN U.FINAL_RSP_DT IS NULL THEN 'PENDING'
                ELSE 'MET' END AS FINAL_RESULT,
           -- data quality: an acknowledgement before receipt, or a final response before acknowledgement
           CASE WHEN U.ACK_DT < U.RCVD_DT OR U.FINAL_RSP_DT < U.ACK_DT THEN 1 ELSE 0 END AS DQ_FLAG
    FROM DUE U
)
SELECT CASE WHEN GROUPING(T.CATEGORY) = 1 THEN 'ALL CATEGORIES' ELSE T.CATEGORY END   AS CATEGORY,
       CASE WHEN GROUPING(T.RCVD_MTH) = 1 THEN 'YEAR' ELSE T.RCVD_MTH END             AS MONTH_RECEIVED,
       COUNT(*)                                                                      AS RECEIVED,
       SUM(CASE WHEN T.ACK_RESULT <> 'PENDING' THEN 1 ELSE 0 END)                    AS ACK_TESTED,
       SUM(CASE WHEN T.ACK_RESULT = 'BREACH' THEN 1 ELSE 0 END)                      AS ACK_BREACHES,
       DECIMAL(100.0 * SUM(CASE WHEN T.ACK_RESULT = 'BREACH' THEN 1 ELSE 0 END)
               / NULLIF(SUM(CASE WHEN T.ACK_RESULT <> 'PENDING' THEN 1 ELSE 0 END), 0), 5, 1) AS ACK_BREACH_PCT,
       SUM(CASE WHEN T.FINAL_RESULT <> 'PENDING' THEN 1 ELSE 0 END)                  AS FINAL_TESTED,
       SUM(CASE WHEN T.FINAL_RESULT = 'BREACH' THEN 1 ELSE 0 END)                    AS FINAL_BREACHES,
       DECIMAL(100.0 * SUM(CASE WHEN T.FINAL_RESULT = 'BREACH' THEN 1 ELSE 0 END)
               / NULLIF(SUM(CASE WHEN T.FINAL_RESULT <> 'PENDING' THEN 1 ELSE 0 END), 0), 5, 1) AS FINAL_BREACH_PCT,
       SUM(CASE WHEN T.FINAL_RESULT = 'PENDING' THEN 1 ELSE 0 END)                   AS STILL_OPEN,
       SUM(T.DQ_FLAG)                                                                AS DATE_ERRORS
FROM TESTED T
GROUP BY ROLLUP (T.CATEGORY, T.RCVD_MTH)
ORDER BY GROUPING(T.CATEGORY), T.CATEGORY, GROUPING(T.RCVD_MTH), T.RCVD_MTH
WITH UR;
