---
title: Motor claims by vehicle group and NCD
path: 05 Claims/SQL/MI/Motor claims by vehicle group and NCD.sql
render: sql
dialect: db2
statement: select
author: Cathal Breen, Claims MI Analyst
date: 2025-05-09
audience: Dr Yusuf Adeyemi, Head of Pricing; Michelle Kearns, Claims Operations Manager
---
-- =====================================================================================================================
-- Motor claims by vehicle group and no claims discount years
--
-- Purpose   Claims' contribution to the motor pricing review: frequency and severity of private motor claims by
--           the vehicle group and the no claims discount (NCD) years of the policy term the claim fell in, for
--           losses from 1 April 2024 to 31 March 2025, with the youngest named driver's age band. Pricing has the
--           rating factors; it does not have the claims system's severity by those factors, and Yusuf wants to see
--           whether the repair cost rise since March sits in the higher vehicle groups or across the book.
-- Author    Cathal Breen, Claims MI Analyst, Cork claims centre
-- Date      2025-05-09
-- Server    KMCLM01 (Db2), schema CLM; PAS.POLICY_HDR, PAS.MOTOR_RISK, PAS.MOTOR_DRIVER and PAS.COVER are
--           federation nicknames over KMPAS01 (schema PAS)
-- Reads     CLM.CLAIM, CLM.PAYMENT, CLM.RESERVE_MVMT, PAS.POLICY_HDR, PAS.MOTOR_RISK, PAS.MOTOR_DRIVER, PAS.COVER
-- Writes    Nothing
--
-- Question  How often, and for how much, do motor policies claim by vehicle group and NCD years?
--
-- Rules
--   - The claim's policy term: PAS.POLICY_HDR with the claim's POL_NO and INCPT_DT <= OCRD_DT < EXPRY_DT; the
--     vehicle and the NCD are PAS.MOTOR_RISK for that POL_NO and TERM_SEQ, as rated, not as it is today.
--   - Exposure: vehicle-years of motor terms overlapping the window, by the days of each term inside it / 365.
--   - Incurred: paid (CLM.PAYMENT, all types) plus the last case reserve per reserve type (CLM.RESERVE_MVMT).
--   - NCD bands: 0, 1-2, 3-4, 5-8, 9 and over (the rating engine's own steps). Vehicle groups as held, 01-20.
--   - Youngest driver: the age of the youngest PAS.MOTOR_DRIVER on the term at the occurrence date; claims where it
--     is under 25, and 70 and over, are counted. Dates of birth are read only to count; no driver is listed.
--   - Storm-coded motor claims are a coding slip and are kept: a car under a fallen tree is a motor claim.
--
-- Change log
--   2025-04-15  CB  First version: claim counts by vehicle group from the policy as it is today.
--   2025-04-29  CB  Term found by occurrence date (MOTOR_RISK by POL_NO and TERM_SEQ); exposure from the terms.
--   2025-05-09  CB  Incurred with the case reserve; youngest driver counts; Q1 2025 severity beside the year's;
--                   average excess on the claiming terms (PAS.COVER), since a higher excess suppresses small claims.
--
-- Caveats   Claims in the window are young; incurred will develop, most in the higher groups with injury claims.
-- =====================================================================================================================

WITH PARM (W_START, W_END) AS (
    SELECT DATE('2024-04-01'), DATE('2025-03-31') FROM SYSIBM.SYSDUMMY1
),
TERM_RISK AS (
    SELECT H.POL_NO, H.TERM_SEQ, H.INCPT_DT, H.EXPRY_DT, M.VEH_GRP_CD,
           CASE WHEN M.NCD_YRS = 0 THEN '0' WHEN M.NCD_YRS <= 2 THEN '1-2' WHEN M.NCD_YRS <= 4 THEN '3-4'
                WHEN M.NCD_YRS <= 8 THEN '5-8' ELSE '9+' END                                             AS NCD_BAND,
           DOUBLE(DAYS(CASE WHEN H.EXPRY_DT > X.W_END + 1 DAY THEN X.W_END + 1 DAY ELSE H.EXPRY_DT END)
                - DAYS(CASE WHEN H.INCPT_DT < X.W_START THEN X.W_START ELSE H.INCPT_DT END)) / 365.0   AS VEH_YRS
    FROM PAS.POLICY_HDR H
    INNER JOIN PAS.MOTOR_RISK M ON M.POL_NO = H.POL_NO AND M.TERM_SEQ = H.TERM_SEQ
    CROSS JOIN PARM X
    WHERE H.LOB_CD = 'MOT'
      AND H.INCPT_DT <= X.W_END
      AND H.EXPRY_DT > X.W_START
),
CLAIM_TERM AS (
    SELECT C.CLM_NO, C.OCRD_DT, H.POL_NO, H.TERM_SEQ, M.VEH_GRP_CD,
           CASE WHEN M.NCD_YRS = 0 THEN '0' WHEN M.NCD_YRS <= 2 THEN '1-2' WHEN M.NCD_YRS <= 4 THEN '3-4'
                WHEN M.NCD_YRS <= 8 THEN '5-8' ELSE '9+' END                                             AS NCD_BAND
    FROM CLM.CLAIM C
    INNER JOIN PAS.POLICY_HDR H
            ON H.POL_NO = C.POL_NO
           AND C.OCRD_DT >= H.INCPT_DT
           AND C.OCRD_DT < H.EXPRY_DT
    INNER JOIN PAS.MOTOR_RISK M ON M.POL_NO = H.POL_NO AND M.TERM_SEQ = H.TERM_SEQ
    CROSS JOIN PARM X
    WHERE C.LOB_CD = 'MOT'
      AND C.OCRD_DT BETWEEN X.W_START AND X.W_END
),
YOUNGEST AS (
    SELECT K.CLM_NO,
           MIN(YEAR(K.OCRD_DT - D.BRTH_DT))                                                AS MIN_AGE
    FROM CLAIM_TERM K
    INNER JOIN PAS.MOTOR_DRIVER D ON D.POL_NO = K.POL_NO AND D.TERM_SEQ = K.TERM_SEQ
    GROUP BY K.CLM_NO
),
INCURRED AS (
    SELECT K.CLM_NO,
           COALESCE((SELECT SUM(P.PAY_AMT) FROM CLM.PAYMENT P WHERE P.CLM_NO = K.CLM_NO), 0)
         + COALESCE((SELECT SUM(R.NEW_RSV_AMT) FROM CLM.RESERVE_MVMT R
                     WHERE R.CLM_NO = K.CLM_NO
                       AND R.MVMT_SEQ = (SELECT MAX(R2.MVMT_SEQ) FROM CLM.RESERVE_MVMT R2
                                         WHERE R2.CLM_NO = R.CLM_NO AND R2.RSV_TYP_CD = R.RSV_TYP_CD)), 0) AS INC_AMT
    FROM CLAIM_TERM K
),
TERM_XS AS (
    -- the highest excess on the term's covers: the own damage excess, compulsory plus voluntary
    SELECT H.POL_NO, H.TERM_SEQ, MAX(CV.XS_AMT) AS MAX_XS
    FROM PAS.COVER CV
    INNER JOIN PAS.POLICY_HDR H ON H.POL_NO = CV.POL_NO AND H.TERM_SEQ = CV.TERM_SEQ
    WHERE H.LOB_CD = 'MOT'
    GROUP BY H.POL_NO, H.TERM_SEQ
),
EXPOSURE AS (
    SELECT T.VEH_GRP_CD, T.NCD_BAND, SUM(T.VEH_YRS) AS VEH_YRS
    FROM TERM_RISK T
    GROUP BY T.VEH_GRP_CD, T.NCD_BAND
),
CLAIMS AS (
    SELECT K.VEH_GRP_CD, K.NCD_BAND,
           COUNT(*)                                                                         AS CLAIMS,
           SUM(I.INC_AMT)                                                                   AS INCURRED,
           AVG(CASE WHEN K.OCRD_DT >= DATE('2025-01-01') THEN I.INC_AMT END)                AS SEV_Q1_2025,
           SUM(CASE WHEN Y.MIN_AGE < 25 THEN 1 ELSE 0 END)                                  AS DRV_UNDER_25,
           SUM(CASE WHEN Y.MIN_AGE >= 70 THEN 1 ELSE 0 END)                                 AS DRV_70_PLUS,
           AVG(XS.MAX_XS)                                                                   AS AVG_EXCESS
    FROM CLAIM_TERM K
    INNER JOIN INCURRED I ON I.CLM_NO = K.CLM_NO
    LEFT OUTER JOIN YOUNGEST Y ON Y.CLM_NO = K.CLM_NO
    LEFT OUTER JOIN TERM_XS XS ON XS.POL_NO = K.POL_NO AND XS.TERM_SEQ = K.TERM_SEQ
    GROUP BY K.VEH_GRP_CD, K.NCD_BAND
)
SELECT E.VEH_GRP_CD,
       E.NCD_BAND,
       DECIMAL(E.VEH_YRS, 11, 1)                                                     AS VEHICLE_YEARS,
       COALESCE(K.CLAIMS, 0)                                                         AS CLAIMS,
       DECIMAL(100.0 * COALESCE(K.CLAIMS, 0) / NULLIF(E.VEH_YRS, 0), 7, 2)           AS FREQUENCY_PCT,
       DECIMAL(K.INCURRED / NULLIF(K.CLAIMS, 0), 11, 0)                              AS SEVERITY,
       DECIMAL(K.SEV_Q1_2025, 11, 0)                                                 AS SEVERITY_Q1_2025,
       DECIMAL(COALESCE(K.INCURRED, 0) / NULLIF(E.VEH_YRS, 0), 11, 0)                AS BURNING_COST,
       K.DRV_UNDER_25,
       K.DRV_70_PLUS,
       DECIMAL(K.AVG_EXCESS, 9, 0)                                                   AS AVG_EXCESS_ON_CLAIMS
FROM EXPOSURE E
LEFT OUTER JOIN CLAIMS K ON K.VEH_GRP_CD = E.VEH_GRP_CD AND K.NCD_BAND = E.NCD_BAND
ORDER BY E.VEH_GRP_CD, E.NCD_BAND
WITH UR;
