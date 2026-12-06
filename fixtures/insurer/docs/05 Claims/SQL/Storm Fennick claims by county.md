---
title: Storm Fennick claims by county and team
path: 05 Claims/SQL/Storm Fennick claims by county.sql
render: sql
dialect: db2
author: Darren Coughlan, Claims MI Analyst
date: 2025-03-31
audience: Michelle Kearns, Claims Operations Manager
---
-- =====================================================================================================================
-- Storm Fennick: claims by county and team, as at a date
--
-- Purpose   The storm desk's position on Storm Fennick (EVENT_CD 'STORM-FENNICK') by county and by claims team:
--           claims reported, claims open, paid to date, latest case reserve and incurred, as at the date in PARM.
--           Feeds the quarter-end estimate pack for Michelle Kearns and the loss advice update to Reinsurance.
-- Author    Darren Coughlan, Claims MI Analyst, Cork claims centre
-- Date      2025-03-31
-- Server    KMCLM01 (Db2), schema CLM
-- Reads     CLM.CLAIM, CLM.PAYMENT, CLM.RESERVE_MVMT
-- Writes    Nothing; read-only, run WITH UR against the live claims database outside the 07:00 to 09:00 batch
--
-- Business rules
--   - Reported: notified (RPTD_DT) on or before the as-at date. Only household (HHD) and commercial property (COM)
--     carry the event code; a motor claim tagged STORM-FENNICK is a coding slip and is left out (see statement 3).
--   - Open at the date: not closed, or closed after the date. Reopened claims (RO) count as open.
--   - Paid to date: CLM.PAYMENT with PAY_DT on or before the date, in euro. Loss adjusters' delegated payments
--     reach the register a month late (the February break on the paid reconciliation), so paid is understated.
--   - Case reserve: the last CLM.RESERVE_MVMT per claim and reserve type (indemnity IN, expenses EX) dated on or
--     before the date. Not the sum of movements: NEW_RSV_AMT is the reserve after the movement.
--   - Incurred = paid to date + case reserve on open claims. No IBNR here; that is Actuarial's.
--   - Team: TEAM_CD as it stands today. Claims passed from STM back to the household and commercial teams after the
--     desk closes will move team; the team split is a today view, the county split is not affected.
--
-- Change log
--   2025-02-14  DC  First version for the 14 February estimate: counts and incurred by county only.
--   2025-02-26  DC  Reserve taken as the last movement per reserve type, not the sum of NEW_RSV_AMT (double count).
--   2025-03-12  DC  Added the team split and the duplicate notification check (same policy, same notification day).
--   2025-03-31  DC  As-at date made a parameter (PARM); the work table replaced by CTEs so that the desk can
--                   run it without DGTT rights; claims closed after the date counted as open at the date.
--
-- Caveats   The 312 duplicate records merged by the storm desk are closed with nil reserve and still counted in
--           "reported" here; take them out with the duplicate list (statement 2) before quoting a claim count.
-- =====================================================================================================================

-- 1. By county, with the team split under each county and a grand total (ROLLUP). One row per storm claim is built
--    in CLAIM_POS with its position at the as-at date, then summed.
WITH PARM (AS_AT_DT) AS (
    SELECT DATE('2025-03-31') FROM SYSIBM.SYSDUMMY1
),
STORM AS (
    SELECT C.CLM_NO, C.POL_NO, C.LOB_CD, C.RPTD_DT, C.CLSD_DT, C.CLM_STAT_CD,
           -- the claims system lets the county be blank on phone notifications; keep them visible, do not drop them
           COALESCE(NULLIF(TRIM(C.CNTY_NM), ''), '(not recorded)') AS CNTY_NM,
           COALESCE(C.TEAM_CD, '???') AS TEAM_CD,
           P.AS_AT_DT
    FROM CLM.CLAIM C
    CROSS JOIN PARM P
    WHERE C.EVENT_CD = 'STORM-FENNICK'
      AND C.LOB_CD IN ('HHD', 'COM')
      AND C.BR_CD = 'IE'
      AND C.RPTD_DT <= P.AS_AT_DT
),
PAID AS (
    SELECT S.CLM_NO, SUM(PY.PAY_AMT) AS PAID_AMT
    FROM STORM S
    INNER JOIN CLM.PAYMENT PY
            ON PY.CLM_NO = S.CLM_NO
           AND PY.PAY_DT <= S.AS_AT_DT
    WHERE PY.CCY_CD = 'EUR'
    GROUP BY S.CLM_NO
),
RSV_LAST AS (
    SELECT R.CLM_NO, R.RSV_TYP_CD, R.NEW_RSV_AMT,
           ROW_NUMBER() OVER (PARTITION BY R.CLM_NO, R.RSV_TYP_CD
                              ORDER BY R.MVMT_DT DESC, R.MVMT_SEQ DESC) AS RN
    FROM CLM.RESERVE_MVMT R
    INNER JOIN STORM S ON S.CLM_NO = R.CLM_NO
    WHERE R.MVMT_DT <= S.AS_AT_DT
      AND R.RSV_TYP_CD IN ('IN', 'EX')
),
RSV AS (
    SELECT L.CLM_NO, SUM(L.NEW_RSV_AMT) AS RSV_AMT
    FROM RSV_LAST L
    WHERE L.RN = 1
    GROUP BY L.CLM_NO
),
CLAIM_POS AS (
    SELECT S.CLM_NO, S.LOB_CD, S.CNTY_NM, S.TEAM_CD,
           CASE WHEN S.CLSD_DT IS NULL OR S.CLSD_DT > S.AS_AT_DT OR S.CLM_STAT_CD = 'RO'
                THEN 1 ELSE 0 END AS OPEN_IND,
           COALESCE(PD.PAID_AMT, 0) AS PAID_AMT,
           -- a closed claim can carry a stale reserve if the closing movement was never posted; count it as nil
           CASE WHEN S.CLSD_DT IS NULL OR S.CLSD_DT > S.AS_AT_DT OR S.CLM_STAT_CD = 'RO'
                THEN COALESCE(RV.RSV_AMT, 0) ELSE 0 END AS RSV_AMT
    FROM STORM S
    LEFT OUTER JOIN PAID PD ON PD.CLM_NO = S.CLM_NO
    LEFT OUTER JOIN RSV RV ON RV.CLM_NO = S.CLM_NO
)
SELECT CASE WHEN GROUPING(F.CNTY_NM) = 1 THEN 'ALL COUNTIES' ELSE F.CNTY_NM END AS COUNTY,
       CASE WHEN GROUPING(F.TEAM_CD) = 1 THEN 'ALL' ELSE F.TEAM_CD END        AS TEAM,
       COUNT(*)                                                                 AS REPORTED,
       SUM(F.OPEN_IND)                                                          AS OPEN_CLAIMS,
       SUM(CASE WHEN F.LOB_CD = 'HHD' THEN 1 ELSE 0 END)                        AS HOUSEHOLD,
       SUM(CASE WHEN F.LOB_CD = 'COM' THEN 1 ELSE 0 END)                        AS COMMERCIAL,
       SUM(F.PAID_AMT)                                                          AS PAID_TO_DATE,
       SUM(F.RSV_AMT)                                                           AS CASE_RESERVE,
       SUM(F.PAID_AMT + F.RSV_AMT)                                              AS INCURRED,
       DECIMAL(SUM(F.PAID_AMT + F.RSV_AMT) / NULLIF(COUNT(*), 0), 15, 2)        AS AVG_INCURRED,
       -- share of the county's open claims still with the storm desk: what goes back to BAU when the desk closes
       DECIMAL(100.0 * SUM(CASE WHEN F.TEAM_CD = 'STM' AND F.OPEN_IND = 1 THEN 1 ELSE 0 END)
               / NULLIF(SUM(F.OPEN_IND), 0), 5, 1)                              AS PCT_OPEN_ON_STM
FROM CLAIM_POS F
GROUP BY ROLLUP (F.CNTY_NM, F.TEAM_CD)
ORDER BY GROUPING(F.CNTY_NM), F.CNTY_NM, GROUPING(F.TEAM_CD) DESC, F.TEAM_CD
WITH UR;

-- 2. Duplicate notification check: the same policy notified more than once on the same day. The storm desk opened
--    a claim for each call, broker email and adjuster report in the first weeks; both copies can carry the event
--    default reserve. Listed for the desk to merge, worst (reserve on more than one copy) first.
WITH RSV_NOW AS (
    SELECT R.CLM_NO, R.NEW_RSV_AMT,
           ROW_NUMBER() OVER (PARTITION BY R.CLM_NO, R.RSV_TYP_CD
                              ORDER BY R.MVMT_DT DESC, R.MVMT_SEQ DESC) AS RN
    FROM CLM.RESERVE_MVMT R
    WHERE R.MVMT_DT <= DATE('2025-03-31')
),
STORM_RSV AS (
    SELECT C.CLM_NO, C.POL_NO, C.RPTD_DT, C.CLM_STAT_CD,
           COALESCE(SUM(N.NEW_RSV_AMT), 0) AS RSV_AMT
    FROM CLM.CLAIM C
    LEFT OUTER JOIN RSV_NOW N ON N.CLM_NO = C.CLM_NO AND N.RN = 1
    WHERE C.EVENT_CD = 'STORM-FENNICK'
      AND C.POL_NO IS NOT NULL
      AND C.RPTD_DT <= DATE('2025-03-31')
    GROUP BY C.CLM_NO, C.POL_NO, C.RPTD_DT, C.CLM_STAT_CD
)
SELECT D.POL_NO, D.RPTD_DT,
       COUNT(*)                                            AS N_CLAIMS,
       SUM(CASE WHEN D.RSV_AMT > 0 THEN 1 ELSE 0 END)      AS N_WITH_RESERVE,
       MIN(D.CLM_NO)                                       AS FIRST_CLM_NO,
       MAX(D.CLM_NO)                                       AS LAST_CLM_NO,
       LISTAGG(D.CLM_STAT_CD, '/')                         AS STATUSES,
       -- the reserve the duplicates add on top of the one claim that should stand
       SUM(D.RSV_AMT) - MAX(D.RSV_AMT)                     AS RSV_ON_COPIES
FROM STORM_RSV D
GROUP BY D.POL_NO, D.RPTD_DT
HAVING COUNT(*) > 1
ORDER BY CASE WHEN SUM(CASE WHEN D.RSV_AMT > 0 THEN 1 ELSE 0 END) > 1 THEN 0 ELSE 1 END,
         SUM(D.RSV_AMT) - MAX(D.RSV_AMT) DESC, D.POL_NO
FETCH FIRST 500 ROWS ONLY;

-- 3. Coding check: claims carrying the event code outside property, or occurring outside the storm's two days
SELECT C.CLM_NO, C.LOB_CD, C.OCRD_DT, C.RPTD_DT, C.TEAM_CD, C.CLM_STAT_CD
FROM CLM.CLAIM C
WHERE C.EVENT_CD = 'STORM-FENNICK'
  AND (C.LOB_CD NOT IN ('HHD', 'COM')
       OR C.OCRD_DT NOT BETWEEN DATE('2025-02-03') AND DATE('2025-02-04'))
ORDER BY C.RPTD_DT, C.CLM_NO
WITH UR;
