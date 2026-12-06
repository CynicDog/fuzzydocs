---
title: Household excess choice and premium
path: 03 Actuarial/SQL/Pricing/Household excess choice and premium.sql
render: sql
dialect: db2
statement: select
author: Sinéad Hurley, Pricing Analyst, Household
date: 2025-12-03
audience: Dr Yusuf Adeyemi, Head of Pricing
---
-- =====================================================================================================================
-- Household: the excess customers choose on buildings and contents, and the premium they pay for it, 2025
--
-- Purpose   Kestrelmoor Home carries a EUR 250 standard excess; customers may choose a higher voluntary excess for a
--           lower premium. This query shows which excess levels household customers chose on the terms written in
--           2025, the premium rate per EUR 1,000 sum insured at each level, and whether the choice moved after
--           Storm Fennick, for the 2026 household rating review.
-- Question  Is the discount for a higher excess doing what it should (a lower rate, chosen by customers who can
--           carry it), or has it become a way to buy a cheaper price in the storm and flood areas where the
--           excess will be hit first?
-- Author    Sinéad Hurley, Pricing Analyst, Household, for Dr Yusuf Adeyemi, Head of Pricing
-- Date      2025-12-03
-- Server    KMPAS01 (Db2), schema PAS
-- Reads     PAS.COVER, PAS.POLICY_HDR, PAS.PROPERTY_RISK
--
-- Rules
--   - Household terms (LOB_CD = 'HHD') incepting 1 January to 30 November 2025, new business and renewal.
--   - The excess is the buildings cover's (CVR_CD = 'BLDG'), or the contents cover's ('CNTS') where the customer
--     insures contents only. Excess bands: 250 (standard), 251 to 500, 501 to 1,000, over 1,000; under 250 is an
--     error (the wording has no lower excess) and is listed.
--   - Rate per EUR 1,000: the cover's PREM_AMT over its SI_AMT, times 1,000.
--   - Storm and flood areas: the seven Storm Fennick counties, or a risk in flood zone A.
--   - Before and after: terms incepting before 1 March 2025 against those from 1 March, when the post-storm
--     renewal notices began to go out.
--
-- Change log
--   2025-06-18  SH  First version: excess bands by count, buildings only.
--   2025-12-03  SH  Contents-only terms; rate per EUR 1,000; storm and flood areas; before and after March.
--
-- Caveats   Escape of water (EUR 500) and subsidence (EUR 1,000) excesses are fixed by the wording and are not on
--           COVER.XS_AMT, which holds the chosen general excess only. Household terms migrated to Tessellate in
--           the mock loads are still read from the PAS.
-- =====================================================================================================================

WITH TERM AS (
    SELECT H.POL_NO, H.TERM_SEQ, H.CHNL_CD,
           CASE WHEN H.INCPT_DT < DATE('2025-03-01') THEN 'BEFORE MARCH' ELSE 'FROM MARCH' END     AS PERIOD
    FROM PAS.POLICY_HDR H
    WHERE H.LOB_CD = 'HHD'
      AND H.INCPT_DT BETWEEN DATE('2025-01-01') AND DATE('2025-11-30')
),
MAIN_COVER AS (
    -- the buildings cover, or the contents cover on a contents-only term
    SELECT C.POL_NO, C.TERM_SEQ, C.CVR_CD, C.SI_AMT, C.XS_AMT, C.PREM_AMT,
           ROW_NUMBER() OVER (PARTITION BY C.POL_NO, C.TERM_SEQ
                              ORDER BY CASE C.CVR_CD WHEN 'BLDG' THEN 1 ELSE 2 END)               AS PICK
    FROM PAS.COVER C
    INNER JOIN TERM T ON T.POL_NO = C.POL_NO AND T.TERM_SEQ = C.TERM_SEQ
    WHERE C.CVR_CD IN ('BLDG', 'CNTS')
),
RISK_AREA AS (
    SELECT R.POL_NO, R.TERM_SEQ,
           MAX(CASE WHEN UPPER(TRIM(R.CNTY_NM)) IN ('GALWAY', 'MAYO', 'CLARE', 'KERRY', 'CORK', 'LIMERICK', 'SLIGO')
                      OR TRIM(R.FLOOD_ZN_CD) = 'A' THEN 1 ELSE 0 END)                             AS STORM_OR_FLOOD
    FROM PAS.PROPERTY_RISK R
    INNER JOIN PAS.POLICY_HDR H ON H.POL_NO = R.POL_NO AND H.TERM_SEQ = R.TERM_SEQ
    WHERE H.LOB_CD = 'HHD'
    GROUP BY R.POL_NO, R.TERM_SEQ
),
CHOSEN AS (
    SELECT T.POL_NO, T.TERM_SEQ, T.PERIOD, T.CHNL_CD, M.CVR_CD, M.SI_AMT, M.XS_AMT, M.PREM_AMT,
           CASE WHEN A.STORM_OR_FLOOD = 1 THEN 'STORM OR FLOOD AREA' ELSE 'ELSEWHERE' END            AS AREA,
           CASE WHEN M.XS_AMT < 250 THEN '0 UNDER 250'
                WHEN M.XS_AMT = 250 THEN '1 250 STANDARD'
                WHEN M.XS_AMT <= 500 THEN '2 251-500'
                WHEN M.XS_AMT <= 1000 THEN '3 501-1000'
                ELSE '4 OVER 1000' END                                                            AS XS_BAND
    FROM TERM T
    INNER JOIN MAIN_COVER M ON M.POL_NO = T.POL_NO AND M.TERM_SEQ = T.TERM_SEQ AND M.PICK = 1
    LEFT OUTER JOIN RISK_AREA A ON A.POL_NO = T.POL_NO AND A.TERM_SEQ = T.TERM_SEQ
)
-- 1. Excess chosen, by area and period: terms, share of the cell, rate per EUR 1,000 and its discount to standard
SELECT X.AREA, X.PERIOD, X.XS_BAND,
       COUNT(*)                                                                                   AS TERMS,
       DECIMAL(100.0 * COUNT(*) / SUM(COUNT(*)) OVER (PARTITION BY X.AREA, X.PERIOD), 5, 1)        AS PCT_OF_CELL,
       DECIMAL(AVG(X.PREM_AMT), 11, 2)                                                            AS AVG_COVER_PREMIUM,
       DECIMAL(1000.0 * SUM(X.PREM_AMT) / NULLIF(SUM(X.SI_AMT), 0), 9, 4)                         AS RATE_PER_1000,
       DECIMAL(100.0 * (SUM(X.PREM_AMT) / NULLIF(SUM(X.SI_AMT), 0)
               / NULLIF(MAX(SUM(CASE WHEN X.XS_BAND = '1 250 STANDARD' THEN X.PREM_AMT END)
                            / NULLIF(SUM(CASE WHEN X.XS_BAND = '1 250 STANDARD' THEN X.SI_AMT END), 0))
                        OVER (PARTITION BY X.AREA, X.PERIOD), 0) - 1), 6, 1)                      AS RATE_VS_STANDARD_PCT,
       SUM(CASE WHEN X.CVR_CD = 'CNTS' THEN 1 ELSE 0 END)                                         AS CONTENTS_ONLY
FROM CHOSEN X
GROUP BY X.AREA, X.PERIOD, X.XS_BAND
ORDER BY X.AREA, X.PERIOD, X.XS_BAND
WITH UR;

-- 2. Excesses below the wording's standard: errors to correct on the schedule
SELECT X.POL_NO, X.TERM_SEQ, X.CVR_CD, X.XS_AMT, X.CHNL_CD, X.PERIOD
FROM CHOSEN X
WHERE X.XS_BAND = '0 UNDER 250'
ORDER BY X.XS_AMT, X.POL_NO
WITH UR;
