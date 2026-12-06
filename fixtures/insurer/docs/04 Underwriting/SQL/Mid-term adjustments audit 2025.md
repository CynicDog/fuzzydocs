---
title: Mid-term adjustments audit 2025
path: 04 Underwriting/SQL/Mid-term adjustments audit 2025.sql
render: sql
dialect: db2
statement: select
author: Gavin Tuohy, Underwriting Quality Assurance Analyst
date: 2025-10-02
audience: Aoife Carrabine, Chief Underwriting Officer
---
-- =====================================================================================================================
-- Mid-term adjustments, January to September 2025: premium changes by kind and size, and the ones to look at
--
-- Purpose   The quarterly underwriting quality assurance sample of mid-term adjustments (MAs): how many, how large,
--           of which kind, by line and channel, and the exceptions that go to file review: backdated changes,
--           large return premiums, adjustments reversed within days, adjustments on cancelled or expired terms,
--           and levy that does not follow the premium.
-- Question  Are mid-term adjustments being used for what they are for (a change in the risk), or are some of them
--           discounts or corrections by another name?
-- Author    Gavin Tuohy, Underwriting Quality Assurance Analyst, for Aoife Carrabine, Chief Underwriting Officer
-- Date      2025-10-02
-- Server    KMPAS01 (Db2), schema PAS
-- Reads     PAS.PREMIUM_TXN, PAS.POLICY_HDR
--
-- Rules
--   - MAs are TXN_TYP_CD = 'MA', booked (TXN_DT) 1 January to 30 September 2025.
--   - The PAS holds no reason code on an adjustment (the reason is in the endorsement wording), so the kind is read
--     from the transaction itself:
--       AT INCEPTION   effective within 14 days of inception: usually a correction of the proposal
--       BACKDATED      effective more than 30 days before it was booked
--       REVERSAL       the opposite sign of the term's previous MA, within 7 days and within EUR 5 of its size
--       ADDITIONAL / RETURN  otherwise, by the sign of the premium
--   - Size bands on the absolute premium: under EUR 25, 25 to 100, 100 to 500, 500 to 2,500, 2,500 and over.
--   - Levy check, Irish risks only: an MA's levy should be 3% of its premium within EUR 0.05.
--
-- Change log
--   2025-04-03  GT  First version for Q1: MAs by line and sign.
--   2025-07-02  GT  Size bands; backdated and at-inception kinds; exceptions list.
--   2025-10-02  GT  Reversals (LAG over the term's MAs); levy check; adjustments after cancellation or expiry.
--
-- Caveats   A reversal pair is two transactions that net to about nil: both are kept in the counts, so the
--           volume of MAs overstates the number of real changes by twice the number of reversals.
-- =====================================================================================================================

WITH MA AS (
    SELECT T.TXN_ID, T.POL_NO, T.TERM_SEQ, T.TXN_DT, T.EFF_DT, T.GWP_AMT, T.LEVY_AMT,
           H.LOB_CD, H.CHNL_CD, H.BR_CD, H.INCPT_DT, H.EXPRY_DT, H.CNCL_DT, H.GWP_AMT              AS TERM_GWP,
           LAG(T.GWP_AMT) OVER (PARTITION BY T.POL_NO, T.TERM_SEQ ORDER BY T.TXN_DT, T.TXN_ID)    AS PREV_GWP,
           LAG(T.TXN_DT)  OVER (PARTITION BY T.POL_NO, T.TERM_SEQ ORDER BY T.TXN_DT, T.TXN_ID)    AS PREV_TXN_DT,
           COUNT(*) OVER (PARTITION BY T.POL_NO, T.TERM_SEQ)                                       AS MAS_ON_TERM
    FROM PAS.PREMIUM_TXN T
    INNER JOIN PAS.POLICY_HDR H ON H.POL_NO = T.POL_NO AND H.TERM_SEQ = T.TERM_SEQ
    WHERE T.TXN_TYP_CD = 'MA'
      AND T.TXN_DT BETWEEN DATE('2025-01-01') AND DATE('2025-09-30')
),
CLASSED AS (
    SELECT M.*,
           CASE WHEN M.PREV_GWP IS NOT NULL
                     AND SIGN(M.PREV_GWP) = -SIGN(M.GWP_AMT)
                     AND ABS(M.PREV_GWP + M.GWP_AMT) <= 5
                     AND DAYS(M.TXN_DT) - DAYS(M.PREV_TXN_DT) <= 7              THEN 'REVERSAL'
                WHEN DAYS(M.EFF_DT) - DAYS(M.INCPT_DT) <= 14                    THEN 'AT INCEPTION'
                WHEN DAYS(M.TXN_DT) - DAYS(M.EFF_DT) > 30                       THEN 'BACKDATED'
                WHEN M.GWP_AMT >= 0                                             THEN 'ADDITIONAL'
                ELSE 'RETURN' END                                                                  AS KIND,
           CASE WHEN ABS(M.GWP_AMT) < 25 THEN '1 UNDER 25'
                WHEN ABS(M.GWP_AMT) < 100 THEN '2 25-100'
                WHEN ABS(M.GWP_AMT) < 500 THEN '3 100-500'
                WHEN ABS(M.GWP_AMT) < 2500 THEN '4 500-2500'
                ELSE '5 2500+' END                                                                 AS SIZE_BAND
    FROM MA M
)
-- 1. Kind by size band and line: count, net and gross movement, and the adjustment as a share of term premium
SELECT C.LOB_CD, C.KIND, C.SIZE_BAND,
       COUNT(*)                                                                                    AS ADJUSTMENTS,
       COUNT(DISTINCT C.POL_NO)                                                                    AS POLICIES,
       SUM(C.GWP_AMT)                                                                              AS NET_PREMIUM,
       SUM(ABS(C.GWP_AMT))                                                                         AS GROSS_MOVEMENT,
       DECIMAL(AVG(100.0 * C.GWP_AMT / NULLIF(C.TERM_GWP, 0)), 7, 1)                              AS AVG_PCT_OF_TERM_PREMIUM,
       DECIMAL(100.0 * COUNT(*) / SUM(COUNT(*)) OVER (PARTITION BY C.LOB_CD), 5, 1)                AS PCT_OF_LINE_MAS,
       SUM(CASE WHEN C.CHNL_CD = 'BR' THEN 1 ELSE 0 END)                                           AS VIA_BROKER
FROM CLASSED C
GROUP BY ROLLUP (C.LOB_CD, C.KIND, C.SIZE_BAND)
ORDER BY C.LOB_CD, C.KIND, C.SIZE_BAND
WITH UR;

-- 2. Exceptions for file review, largest first
SELECT C.TXN_ID, C.POL_NO, C.TERM_SEQ, C.LOB_CD, C.CHNL_CD, C.TXN_DT, C.EFF_DT, C.GWP_AMT, C.LEVY_AMT,
       C.KIND, C.MAS_ON_TERM,
       CASE WHEN C.CNCL_DT IS NOT NULL AND C.EFF_DT > C.CNCL_DT THEN 'EFFECTIVE AFTER CANCELLATION'
            WHEN C.EFF_DT >= C.EXPRY_DT THEN 'EFFECTIVE AFTER EXPIRY'
            WHEN C.BR_CD = 'IE' AND ABS(C.LEVY_AMT - 0.03 * C.GWP_AMT) > 0.05 THEN 'LEVY DOES NOT FOLLOW PREMIUM'
            WHEN C.GWP_AMT <= -2500 THEN 'LARGE RETURN PREMIUM'
            WHEN C.KIND = 'BACKDATED' AND C.GWP_AMT < 0 THEN 'BACKDATED RETURN'
            WHEN C.MAS_ON_TERM >= 4 THEN 'FOUR OR MORE MAS ON ONE TERM'
            ELSE 'REVERSAL' END                                                                    AS FINDING
FROM CLASSED C
WHERE (C.CNCL_DT IS NOT NULL AND C.EFF_DT > C.CNCL_DT)
   OR C.EFF_DT >= C.EXPRY_DT
   OR (C.BR_CD = 'IE' AND ABS(C.LEVY_AMT - 0.03 * C.GWP_AMT) > 0.05)
   OR C.GWP_AMT <= -2500
   OR (C.KIND = 'BACKDATED' AND C.GWP_AMT < 0)
   OR C.MAS_ON_TERM >= 4
   OR C.KIND = 'REVERSAL'
ORDER BY ABS(C.GWP_AMT) DESC
WITH UR;
