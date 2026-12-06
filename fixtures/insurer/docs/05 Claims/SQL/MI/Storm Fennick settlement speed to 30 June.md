---
title: Storm Fennick settlement speed to 30 June
path: 05 Claims/SQL/MI/Storm Fennick settlement speed to 30 June.sql
render: sql
dialect: db2
statement: select
author: Darren Coughlan, Claims MI Analyst
date: 2025-07-02
audience: Michelle Kearns, Claims Operations Manager
---
-- =====================================================================================================================
-- Storm Fennick: settlement speed by county and team, to 30 June 2025
--
-- Purpose   For the Storm Fennick post-event review: how fast did we settle, county by county and team by team, in
--           the five months to 30 June? Days from notification to first payment, to last payment and to closure,
--           the share closed within 30, 60 and 90 days, and what was still open at 30 June. Michelle wants to know
--           whether the west (Mayo, Galway, Sligo, where the adjusters reached last) waited longer than Cork and
--           Kerry, and whether the storm desk was faster than claims left with the business-as-usual teams.
-- Author    Darren Coughlan, Claims MI Analyst, Cork claims centre
-- Date      2025-07-02
-- Server    KMCLM01 (Db2), schema CLM
-- Reads     CLM.CLAIM, CLM.PAYMENT
-- Writes    Nothing
--
-- Question  How quickly were Storm Fennick claims paid and closed by county and team, as at 30 June 2025?
--
-- Rules
--   - Storm claims: EVENT_CD 'STORM-FENNICK', household and commercial property only (a motor claim with the code
--     is a coding slip, as in the storm county report).
--   - As at 30 June 2025: payments with PAY_DT on or before it; closed if CLSD_DT on or before it. A claim closed
--     and reopened since is counted as closed at 30 June if it was.
--   - Days are calendar days from RPTD_DT. A payment dated before notification (an emergency payment keyed the
--     next day) counts as day 0.
--   - Team: TEAM_CD as recorded at 30 June; the desk (STM) closed on 30 April and its open claims went back to
--     the core team, so STM's open count at 30 June should be nil and is a check.
--   - Counties with under 20 claims (outside the storm's track) are grouped as 'OTHER'.
--
-- Change log
--   2025-04-30  DC  First version at the storm desk's close: days to first payment by county.
--   2025-06-09  DC  Days to closure and the 30/60/90 shares; team split.
--   2025-07-02  DC  Fixed at 30 June for the post-event review; payments after the date excluded; small counties grouped.
--
-- Caveats   Loss adjusters' delegated payments reach CLM.PAYMENT up to a month late; first payment is understated
--           in speed for the claims they settled.
-- =====================================================================================================================

WITH PARM (AS_AT_DT) AS (
    SELECT DATE('2025-06-30') FROM SYSIBM.SYSDUMMY1
),
STORM AS (
    SELECT C.CLM_NO, C.LOB_CD, C.TEAM_CD, C.RPTD_DT, C.CNTY_NM,
           CASE WHEN C.CLSD_DT <= X.AS_AT_DT THEN C.CLSD_DT END                          AS CLSD_AT_DT,
           COUNT(*) OVER (PARTITION BY C.CNTY_NM)                                         AS CNTY_CLAIMS
    FROM CLM.CLAIM C
    CROSS JOIN PARM X
    WHERE C.EVENT_CD = 'STORM-FENNICK'
      AND C.LOB_CD IN ('HHD', 'COM')
      AND C.RPTD_DT <= X.AS_AT_DT
),
PAY AS (
    SELECT P.CLM_NO,
           MIN(P.PAY_DT)  AS FIRST_PAY_DT,
           MAX(P.PAY_DT)  AS LAST_PAY_DT,
           SUM(P.PAY_AMT) AS PAID_AMT,
           COUNT(*)       AS PAYMENTS
    FROM CLM.PAYMENT P
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = P.CLM_NO
    CROSS JOIN PARM X
    WHERE C.EVENT_CD = 'STORM-FENNICK'
      AND P.PAY_DT <= X.AS_AT_DT
    GROUP BY P.CLM_NO
),
SPEED AS (
    SELECT S.CLM_NO, S.LOB_CD, S.TEAM_CD,
           CASE WHEN S.CNTY_CLAIMS < 20 THEN 'OTHER' ELSE S.CNTY_NM END                   AS COUNTY,
           CASE WHEN P.FIRST_PAY_DT < S.RPTD_DT THEN 0
                ELSE DAYS(P.FIRST_PAY_DT) - DAYS(S.RPTD_DT) END                            AS D_FIRST_PAY,
           DAYS(P.LAST_PAY_DT) - DAYS(S.RPTD_DT)                                           AS D_LAST_PAY,
           DAYS(S.CLSD_AT_DT) - DAYS(S.RPTD_DT)                                            AS D_CLOSE,
           COALESCE(P.PAID_AMT, 0)                                                         AS PAID_AMT,
           COALESCE(P.PAYMENTS, 0)                                                         AS PAYMENTS
    FROM STORM S
    LEFT OUTER JOIN PAY P ON P.CLM_NO = S.CLM_NO
)
SELECT K.COUNTY,
       K.TEAM_CD,
       COUNT(*)                                                                          AS CLAIMS,
       SUM(K.PAID_AMT)                                                                   AS PAID_TO_30_JUNE,
       DECIMAL(AVG(DOUBLE(K.D_FIRST_PAY)), 7, 1)                                         AS AVG_DAYS_FIRST_PAY,
       DECIMAL(AVG(DOUBLE(K.D_LAST_PAY)), 7, 1)                                          AS AVG_DAYS_LAST_PAY,
       DECIMAL(AVG(DOUBLE(K.D_CLOSE)), 7, 1)                                             AS AVG_DAYS_TO_CLOSE,
       DECIMAL(100.0 * SUM(CASE WHEN K.D_CLOSE <= 30 THEN 1 ELSE 0 END) / COUNT(*), 5, 1) AS PCT_CLOSED_30,
       DECIMAL(100.0 * SUM(CASE WHEN K.D_CLOSE <= 60 THEN 1 ELSE 0 END) / COUNT(*), 5, 1) AS PCT_CLOSED_60,
       DECIMAL(100.0 * SUM(CASE WHEN K.D_CLOSE <= 90 THEN 1 ELSE 0 END) / COUNT(*), 5, 1) AS PCT_CLOSED_90,
       SUM(CASE WHEN K.D_CLOSE IS NULL THEN 1 ELSE 0 END)                                AS OPEN_AT_30_JUNE,
       DECIMAL(AVG(DOUBLE(K.PAYMENTS)), 5, 1)                                            AS PAYMENTS_PER_CLAIM
FROM SPEED K
-- county subtotals and the storm total come from ROLLUP: the row with a null TEAM_CD is the county's
GROUP BY ROLLUP (K.COUNTY, K.TEAM_CD)
ORDER BY K.COUNTY, K.TEAM_CD
WITH UR;
