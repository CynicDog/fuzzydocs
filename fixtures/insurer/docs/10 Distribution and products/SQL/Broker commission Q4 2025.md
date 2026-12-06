---
title: Broker commission Q4 2025
path: 10 Distribution and products/SQL/Broker commission Q4 2025.sql
render: sql
dialect: db2
author: Méabh Corrigan, Distribution Analyst
date: 2026-01-08
audience: Kevin Lally, Head of Distribution
---
-- =====================================================================================================================
-- Broker commission, October to December 2025, by broker and portfolio, against the agreed rates
--
-- Purpose   Commission booked to each broker in the fourth quarter of 2025, by portfolio, with the rate realised
--           (commission over gross written premium) and its difference from the rate agreed in the terms of business.
--           For Kevin Lally's quarterly broker review and the Insurance Distribution Directive conflicts-of-interest
--           file: a realised rate above the agreed rate is commission we did not agree to pay.
-- Author    Méabh Corrigan, Distribution Analyst, for Kevin Lally, Head of Distribution
-- Date      2026-01-08
-- Server    KMPAS01 (Db2), schema PAS
-- Reads     PAS.PREMIUM_TXN, PAS.POLICY_HDR, PAS.BROKER
-- Writes    Nothing
--
-- Rules
--   - Quarter by transaction date (TXN_DT), the date the premium and commission were booked, not the effective date.
--   - All transaction types: new business (NB), renewal (RN), mid-term adjustments (MA) and cancellations (CN).
--     A cancellation books negative premium and claws back commission at the same rate, so the realised rate of a
--     broker with many cancellations should still land on the agreed rate.
--   - Agreed rates by portfolio and branch, from the terms of business agreements (AGREED below). Motor and
--     household are the broker-channel rates; direct business carries no commission.
--   - Tolerance: 0.25 percentage points either way, for rounding on small mid-term adjustments.
--
-- Change log
--   2025-04-09  MC  First version for Q1: commission by broker only.
--   2025-07-08  MC  Portfolio split; agreed rates table; Netherlands commercial at its own rate.
--   2025-10-07  MC  Exceptions list: commission on direct business; broker not active or agreement dated after
--                   the transaction.
--   2026-01-08  MC  Q4 run; rank and share of portfolio premium per broker.
--
-- Caveats   Euro only: Netherlands marine is booked in euro, so no conversion. Profit commission and volume
--           overrides are paid outside the policy system and are not here.
-- =====================================================================================================================

-- 1. Commission by broker and portfolio, realised against agreed
WITH PERIOD (FROM_DT, TO_DT) AS (
    SELECT DATE('2025-10-01'), DATE('2025-12-31') FROM SYSIBM.SYSDUMMY1
),
AGREED (LOB_CD, BR_CD, AGREED_RT) AS (
    SELECT 'MOT', 'IE', DECIMAL(0.0900, 7, 4) FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'HHD', 'IE', DECIMAL(0.1250, 7, 4) FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'COM', 'IE', DECIMAL(0.1500, 7, 4) FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'COM', 'NL', DECIMAL(0.1750, 7, 4) FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'LIA', 'IE', DECIMAL(0.1500, 7, 4) FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'MAR', 'NL', DECIMAL(0.1750, 7, 4) FROM SYSIBM.SYSDUMMY1
),
TXN AS (
    SELECT H.BRKR_CD, H.LOB_CD, H.BR_CD, T.TXN_TYP_CD, T.GWP_AMT, T.COMM_AMT
    FROM PAS.PREMIUM_TXN T
    INNER JOIN PAS.POLICY_HDR H ON H.POL_NO = T.POL_NO AND H.TERM_SEQ = T.TERM_SEQ
    CROSS JOIN PERIOD P
    WHERE T.TXN_DT BETWEEN P.FROM_DT AND P.TO_DT
      AND H.BRKR_CD IS NOT NULL
      AND T.CCY_CD = 'EUR'
),
BY_BROKER AS (
    SELECT X.BRKR_CD, X.LOB_CD, X.BR_CD,
           SUM(X.GWP_AMT)                                                AS GWP,
           SUM(X.COMM_AMT)                                               AS COMMISSION,
           SUM(CASE WHEN X.TXN_TYP_CD = 'CN' THEN X.COMM_AMT ELSE 0 END)  AS CLAWBACK,
           COUNT(*)                                                      AS TRANSACTIONS
    FROM TXN X
    GROUP BY X.BRKR_CD, X.LOB_CD, X.BR_CD
)
SELECT B.BRKR_CD,
       K.BRKR_NM,
       B.LOB_CD                                                          AS PORTFOLIO,
       B.BR_CD,
       B.TRANSACTIONS,
       B.GWP,
       B.COMMISSION,
       B.CLAWBACK,
       DECIMAL(100.0 * B.COMMISSION / NULLIF(B.GWP, 0), 7, 2)            AS REALISED_PCT,
       DECIMAL(100.0 * A.AGREED_RT, 7, 2)                                AS AGREED_PCT,
       DECIMAL(100.0 * (B.COMMISSION / NULLIF(B.GWP, 0) - A.AGREED_RT), 7, 2) AS DIFF_PTS,
       -- what the broker was paid above (or below) the agreed rate on this quarter's premium
       DECIMAL(B.COMMISSION - A.AGREED_RT * B.GWP, 13, 2)                AS EXCESS_COMMISSION,
       RANK() OVER (PARTITION BY B.LOB_CD, B.BR_CD ORDER BY B.GWP DESC)  AS RANK_IN_PORTFOLIO,
       DECIMAL(100.0 * B.GWP / NULLIF(SUM(B.GWP) OVER (PARTITION BY B.LOB_CD, B.BR_CD), 0), 5, 1) AS PCT_OF_PORTFOLIO,
       CASE WHEN A.AGREED_RT IS NULL THEN 'NO AGREED RATE'
            WHEN B.GWP = 0 AND B.COMMISSION <> 0 THEN 'COMMISSION ON NIL PREMIUM'
            WHEN ABS(B.COMMISSION / NULLIF(B.GWP, 0) - A.AGREED_RT) > 0.0025 THEN 'OUTSIDE TOLERANCE'
            ELSE 'OK' END                                                AS CHECK_RESULT
FROM BY_BROKER B
INNER JOIN PAS.BROKER K ON K.BRKR_CD = B.BRKR_CD
LEFT OUTER JOIN AGREED A ON A.LOB_CD = B.LOB_CD AND A.BR_CD = B.BR_CD
ORDER BY CASE WHEN A.AGREED_RT IS NULL OR ABS(B.COMMISSION / NULLIF(B.GWP, 0) - A.AGREED_RT) > 0.0025 THEN 0 ELSE 1 END,
         B.LOB_CD, B.BR_CD, B.GWP DESC
WITH UR;

-- 2. Transaction-level exceptions: commission on direct business, or paid to a broker that was not active or whose
--    terms of business agreement started after the transaction
SELECT T.TXN_ID, T.POL_NO, T.TERM_SEQ, T.TXN_TYP_CD, T.TXN_DT, H.LOB_CD, H.CHNL_CD,
       H.BRKR_CD, K.BRKR_STAT_CD, K.TOBA_DT, T.GWP_AMT, T.COMM_AMT,
       CASE WHEN H.BRKR_CD IS NULL THEN 'COMMISSION ON DIRECT BUSINESS'
            WHEN K.BRKR_CD IS NULL THEN 'BROKER NOT ON FILE'
            WHEN K.BRKR_STAT_CD <> 'A' THEN 'BROKER NOT ACTIVE'
            WHEN K.TOBA_DT > T.TXN_DT THEN 'BEFORE TERMS OF BUSINESS'
            ELSE 'SIGN OF COMMISSION DIFFERS FROM PREMIUM' END AS EXCEPTION
FROM PAS.PREMIUM_TXN T
INNER JOIN PAS.POLICY_HDR H ON H.POL_NO = T.POL_NO AND H.TERM_SEQ = T.TERM_SEQ
LEFT OUTER JOIN PAS.BROKER K ON K.BRKR_CD = H.BRKR_CD
WHERE T.TXN_DT BETWEEN DATE('2025-10-01') AND DATE('2025-12-31')
  AND T.COMM_AMT <> 0
  AND (H.BRKR_CD IS NULL
       OR K.BRKR_CD IS NULL
       OR K.BRKR_STAT_CD <> 'A'
       OR K.TOBA_DT > T.TXN_DT
       OR (T.GWP_AMT > 0 AND T.COMM_AMT < 0)
       OR (T.GWP_AMT < 0 AND T.COMM_AMT > 0))
ORDER BY T.TXN_DT, T.TXN_ID
WITH UR;
