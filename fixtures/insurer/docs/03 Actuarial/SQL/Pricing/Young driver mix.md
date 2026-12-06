---
title: Young driver mix
path: 03 Actuarial/SQL/Pricing/Young driver mix.sql
render: sql
dialect: db2
statement: select
author: Tadhg Ó Murchú, Senior Pricing Analyst
date: 2025-04-16
audience: Dr Yusuf Adeyemi, Head of Pricing
---
-- =====================================================================================================================
-- Private motor: policies with a named driver under 25, by month of inception, cover type and vehicle group
--
-- Purpose   The share of the live motor book that names at least one driver under 25 at inception, and how that
--           share has moved since January 2024, for the motor pricing review. The review is asking whether the rise
--           in damage claim frequency is inflation or a younger book: this is the mix half of that question.
-- Question  Is the motor book getting younger, and if so through which door: named drivers added to a parent's
--           policy (where the young driver is not the policyholder) or young policyholders themselves?
-- Author    Tadhg Ó Murchú, Senior Pricing Analyst, for Dr Yusuf Adeyemi, Head of Pricing
-- Date      2025-04-16
-- Server    KMPAS01 (Db2), schema PAS
-- Reads     PAS.MOTOR_DRIVER, PAS.MOTOR_RISK, PAS.POLICY_HDR
--
-- Rules
--   - Age at the term's inception, from MOTOR_DRIVER.BRTH_DT, in whole years. Under 25 is the rating band the
--     review uses; under 21 is split out because the excess on young drivers steps there.
--   - DRVR_SEQ = 1 is the main driver (normally the policyholder); DRVR_SEQ > 1 are named drivers.
--   - A term counts once, however many young drivers it names. Learner permit holders (LIC_TYP_CD = 'LP') are
--     counted apart: they may only drive accompanied and the review treats them as a separate exposure.
--   - Terms incepting 1 January 2024 to 31 March 2025, new business and renewal alike, cancelled terms included
--     (they were on risk for part of the term).
--
-- Change log
--   2024-11-20  TÓM  First version for the 2025 plan: under-25 share by quarter.
--   2025-04-16  TÓM  Monthly; main against named driver; learner permits; vehicle group and cover type.
--
-- Caveats   No driver names, licence numbers or birth dates leave this query: ages are banded inside it.
--           Drivers added mid-term are on the term's MOTOR_DRIVER rows with no date of addition, so a driver added
--           in month 11 counts as if named from inception.
-- =====================================================================================================================

WITH DRIVER_AGE AS (
    SELECT D.POL_NO, D.TERM_SEQ, D.DRVR_SEQ, D.LIC_TYP_CD,
           YEAR(H.INCPT_DT - D.BRTH_DT)                                                AS AGE_AT_INCEPTION
    FROM PAS.MOTOR_DRIVER D
    INNER JOIN PAS.POLICY_HDR H ON H.POL_NO = D.POL_NO AND H.TERM_SEQ = D.TERM_SEQ
    WHERE H.LOB_CD = 'MOT'
      AND H.INCPT_DT BETWEEN DATE('2024-01-01') AND DATE('2025-03-31')
),
TERM_FLAGS AS (
    -- one row a term: what kinds of young driver it names
    SELECT A.POL_NO, A.TERM_SEQ,
           COUNT(*)                                                                    AS DRIVERS,
           MAX(CASE WHEN A.AGE_AT_INCEPTION < 25 THEN 1 ELSE 0 END)                    AS ANY_UNDER_25,
           MAX(CASE WHEN A.AGE_AT_INCEPTION < 21 THEN 1 ELSE 0 END)                    AS ANY_UNDER_21,
           MAX(CASE WHEN A.AGE_AT_INCEPTION < 25 AND A.DRVR_SEQ = 1 THEN 1 ELSE 0 END)  AS MAIN_UNDER_25,
           MAX(CASE WHEN A.AGE_AT_INCEPTION < 25 AND A.DRVR_SEQ > 1 THEN 1 ELSE 0 END)  AS NAMED_UNDER_25,
           MAX(CASE WHEN A.AGE_AT_INCEPTION < 25 AND A.LIC_TYP_CD = 'LP' THEN 1 ELSE 0 END) AS LEARNER_UNDER_25,
           MIN(A.AGE_AT_INCEPTION)                                                     AS YOUNGEST
    FROM DRIVER_AGE A
    GROUP BY A.POL_NO, A.TERM_SEQ
),
BOOK AS (
    SELECT H.POL_NO, H.TERM_SEQ, H.GWP_AMT,
           VARCHAR_FORMAT(H.INCPT_DT, 'YYYY-MM')                                        AS INCEPTION_MONTH,
           M.CVR_TYP_CD,
           CASE WHEN M.VEH_GRP_CD <= '10' THEN '01-10' ELSE '11-20' END                 AS VEH_GRP_BAND,
           F.DRIVERS, F.ANY_UNDER_25, F.ANY_UNDER_21, F.MAIN_UNDER_25, F.NAMED_UNDER_25, F.LEARNER_UNDER_25
    FROM PAS.POLICY_HDR H
    INNER JOIN PAS.MOTOR_RISK M ON M.POL_NO = H.POL_NO AND M.TERM_SEQ = H.TERM_SEQ
    INNER JOIN TERM_FLAGS F     ON F.POL_NO = H.POL_NO AND F.TERM_SEQ = H.TERM_SEQ
    WHERE H.LOB_CD = 'MOT'
)
-- 1. Month by month: share of terms with a driver under 25, by door, with a three-month moving share
SELECT B.INCEPTION_MONTH,
       COUNT(*)                                                                        AS TERMS,
       SUM(B.ANY_UNDER_25)                                                             AS WITH_UNDER_25,
       SUM(B.MAIN_UNDER_25)                                                            AS MAIN_DRIVER_UNDER_25,
       SUM(B.NAMED_UNDER_25)                                                           AS NAMED_DRIVER_UNDER_25,
       SUM(B.ANY_UNDER_21)                                                             AS WITH_UNDER_21,
       SUM(B.LEARNER_UNDER_25)                                                         AS LEARNER_UNDER_25,
       DECIMAL(100.0 * SUM(B.ANY_UNDER_25) / COUNT(*), 5, 1)                           AS UNDER_25_PCT,
       DECIMAL(100.0 * SUM(SUM(B.ANY_UNDER_25)) OVER (ORDER BY B.INCEPTION_MONTH ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)
               / SUM(COUNT(*)) OVER (ORDER BY B.INCEPTION_MONTH ROWS BETWEEN 2 PRECEDING AND CURRENT ROW), 5, 1)
                                                                                       AS UNDER_25_PCT_3M,
       DECIMAL(AVG(CASE WHEN B.ANY_UNDER_25 = 1 THEN B.GWP_AMT END), 11, 2)             AS AVG_GWP_WITH_YOUNG,
       DECIMAL(AVG(CASE WHEN B.ANY_UNDER_25 = 0 THEN B.GWP_AMT END), 11, 2)             AS AVG_GWP_WITHOUT
FROM BOOK B
GROUP BY B.INCEPTION_MONTH
ORDER BY B.INCEPTION_MONTH
WITH UR;

-- 2. Where the young drivers sit: cover type and vehicle group, terms incepting in the first quarter of 2025
SELECT B.CVR_TYP_CD, B.VEH_GRP_BAND,
       COUNT(*)                                                                        AS TERMS,
       SUM(B.ANY_UNDER_25)                                                             AS WITH_UNDER_25,
       DECIMAL(100.0 * SUM(B.ANY_UNDER_25) / COUNT(*), 5, 1)                           AS UNDER_25_PCT,
       DECIMAL(100.0 * SUM(B.ANY_UNDER_25) / NULLIF(SUM(SUM(B.ANY_UNDER_25)) OVER (), 0), 5, 1) AS SHARE_OF_YOUNG_PCT,
       DECIMAL(AVG(1.0 * B.DRIVERS), 4, 2)                                             AS AVG_DRIVERS
FROM BOOK B
WHERE B.INCEPTION_MONTH >= '2025-01'
GROUP BY B.CVR_TYP_CD, B.VEH_GRP_BAND
ORDER BY UNDER_25_PCT DESC
WITH UR;
