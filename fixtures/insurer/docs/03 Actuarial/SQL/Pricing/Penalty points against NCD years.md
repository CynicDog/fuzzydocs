---
title: Penalty points against NCD years
path: 03 Actuarial/SQL/Pricing/Penalty points against NCD years.sql
render: sql
dialect: db2
statement: select
author: Róisín Haughey, Pricing Analyst
date: 2025-03-26
audience: Dr Yusuf Adeyemi, Head of Pricing
---
-- =====================================================================================================================
-- Private motor: drivers' penalty points against the vehicle's no claims discount years
--
-- Purpose   A cross-tabulation of penalty points held by the drivers on live motor terms against the claims-free
--           years (NCD) of the vehicle, for the motor pricing review's factor work: penalty points are a rating
--           factor today only for the main driver; the review asks whether to rate named drivers' points too, and
--           whether points carry information NCD does not already hold.
-- Question  Do drivers with penalty points sit mostly in the low NCD bands (so the two factors overlap and NCD is
--           already charging for them), or are there many high-NCD vehicles with a pointed driver on them?
-- Author    Róisín Haughey, Pricing Analyst, for Dr Yusuf Adeyemi, Head of Pricing
-- Date      2025-03-26
-- Server    KMPAS01 (Db2), schema PAS
-- Reads     PAS.MOTOR_DRIVER, PAS.MOTOR_RISK, PAS.POLICY_HDR
--
-- Rules
--   - Live private motor terms on 1 March 2025, Irish branch (all motor is Irish), not cancelled by then.
--   - NCD is the vehicle's (MOTOR_RISK.NCD_YRS), earned by the policyholder; penalty points are each driver's
--     (MOTOR_DRIVER.PNLTY_PTS) as declared at inception or last adjustment.
--   - Points bands: 0, 1-2, 3-5, 6-8, 9 or more (12 in three years is disqualification, so 9+ is a referral).
--   - Main driver is DRVR_SEQ = 1; the "worst driver" view takes the most points of any driver on the term.
--   - The correlation is Pearson's on the driver rows: a value near nil says the factors are close to independent.
--
-- Change log
--   2024-10-02  RH  First version: main driver's points by NCD band.
--   2025-03-26  RH  Named drivers; worst driver per vehicle; correlation; licence type split.
--
-- Caveats   Points are self-declared and verified only at claim; foreign licence holders (LIC_TYP_CD 'EU', 'IN')
--           show 0 points more often than Irish licence holders, which is under-declaration, not better driving.
-- =====================================================================================================================

WITH LIVE AS (
    SELECT H.POL_NO, H.TERM_SEQ
    FROM PAS.POLICY_HDR H
    WHERE H.LOB_CD = 'MOT'
      AND H.INCPT_DT <= DATE('2025-03-01')
      AND H.EXPRY_DT > DATE('2025-03-01')
      AND (H.CNCL_DT IS NULL OR H.CNCL_DT > DATE('2025-03-01'))
),
DRIVER AS (
    SELECT D.POL_NO, D.TERM_SEQ, D.DRVR_SEQ, D.LIC_TYP_CD,
           COALESCE(D.PNLTY_PTS, 0)                                                              AS PTS,
           COALESCE(M.NCD_YRS, 0)                                                                AS NCD,
           MAX(COALESCE(D.PNLTY_PTS, 0)) OVER (PARTITION BY D.POL_NO, D.TERM_SEQ)                AS WORST_PTS_ON_TERM
    FROM PAS.MOTOR_DRIVER D
    INNER JOIN LIVE L         ON L.POL_NO = D.POL_NO AND L.TERM_SEQ = D.TERM_SEQ
    INNER JOIN PAS.MOTOR_RISK M ON M.POL_NO = D.POL_NO AND M.TERM_SEQ = D.TERM_SEQ
),
BANDED AS (
    SELECT X.*,
           CASE WHEN X.PTS = 0 THEN '0' WHEN X.PTS <= 2 THEN '1-2' WHEN X.PTS <= 5 THEN '3-5'
                WHEN X.PTS <= 8 THEN '6-8' ELSE '9+' END                                         AS PTS_BAND,
           CASE WHEN X.NCD = 0 THEN '0' WHEN X.NCD <= 2 THEN '1-2' WHEN X.NCD <= 4 THEN '3-4'
                WHEN X.NCD <= 8 THEN '5-8' ELSE '9+' END                                         AS NCD_BAND,
           CASE WHEN X.DRVR_SEQ = 1 THEN 'MAIN' ELSE 'NAMED' END                                 AS ROLE
    FROM DRIVER X
)
-- 1. Cross-tab: drivers by points band and NCD band, main and named apart, with the row share across NCD
SELECT B.ROLE, B.PTS_BAND,
       SUM(CASE WHEN B.NCD_BAND = '0'   THEN 1 ELSE 0 END)                                       AS NCD_0,
       SUM(CASE WHEN B.NCD_BAND = '1-2' THEN 1 ELSE 0 END)                                       AS NCD_1_2,
       SUM(CASE WHEN B.NCD_BAND = '3-4' THEN 1 ELSE 0 END)                                       AS NCD_3_4,
       SUM(CASE WHEN B.NCD_BAND = '5-8' THEN 1 ELSE 0 END)                                       AS NCD_5_8,
       SUM(CASE WHEN B.NCD_BAND = '9+'  THEN 1 ELSE 0 END)                                       AS NCD_9_PLUS,
       COUNT(*)                                                                                  AS DRIVERS,
       DECIMAL(100.0 * SUM(CASE WHEN B.NCD >= 5 THEN 1 ELSE 0 END) / COUNT(*), 5, 1)              AS PCT_ON_NCD_5_PLUS,
       DECIMAL(AVG(1.0 * B.NCD), 5, 2)                                                           AS AVG_NCD
FROM BANDED B
GROUP BY B.ROLE, B.PTS_BAND
ORDER BY B.ROLE, B.PTS_BAND
WITH UR;

-- 2. Overlap of the two factors: correlation of points and NCD, by role and licence type
SELECT B.ROLE, B.LIC_TYP_CD,
       COUNT(*)                                                                                  AS DRIVERS,
       SUM(CASE WHEN B.PTS > 0 THEN 1 ELSE 0 END)                                                AS WITH_POINTS,
       DECIMAL(100.0 * SUM(CASE WHEN B.PTS > 0 THEN 1 ELSE 0 END) / COUNT(*), 5, 1)               AS WITH_POINTS_PCT,
       DECIMAL(CORR(1.0 * B.PTS, 1.0 * B.NCD), 6, 3)                                             AS CORR_POINTS_NCD
FROM BANDED B
GROUP BY B.ROLE, B.LIC_TYP_CD
ORDER BY B.ROLE, DRIVERS DESC
WITH UR;

-- 3. Vehicles on NCD 5 or more whose worst driver holds 3 or more points, and the main driver is clean: the
--    exposure the main-driver-only factor does not price
SELECT COUNT(DISTINCT B.POL_NO)                                                                  AS VEHICLES,
       SUM(CASE WHEN B.ROLE = 'NAMED' AND B.PTS >= 3 THEN 1 ELSE 0 END)                          AS POINTED_NAMED_DRIVERS,
       DECIMAL(AVG(CASE WHEN B.ROLE = 'NAMED' AND B.PTS >= 3 THEN 1.0 * B.PTS END), 5, 2)        AS AVG_POINTS_OF_THEM
FROM BANDED B
WHERE B.NCD >= 5
  AND B.WORST_PTS_ON_TERM >= 3
  AND NOT EXISTS (SELECT 1 FROM PAS.MOTOR_DRIVER D1
                   WHERE D1.POL_NO = B.POL_NO AND D1.TERM_SEQ = B.TERM_SEQ
                     AND D1.DRVR_SEQ = 1 AND COALESCE(D1.PNLTY_PTS, 0) >= 3)
WITH UR;
