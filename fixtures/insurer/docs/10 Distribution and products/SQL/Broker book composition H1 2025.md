---
title: Broker book composition H1 2025
path: 10 Distribution and products/SQL/Broker book composition H1 2025.sql
render: sql
dialect: db2
statement: select
author: Méabh Corrigan, Distribution Analyst
date: 2025-07-09
audience: Kevin Lally, Head of Distribution
---
-- =====================================================================================================================
-- Broker book composition at 30 June 2025: policies, premium and covers by broker and line of business
--
-- Purpose   The half-year view of each broker's in-force book with us: how many policies, how much written premium,
--           which covers they place and how that cover mix differs from the line as a whole. For Kevin Lally's
--           mid-year broker reviews and the target market checks of the product oversight and governance file
--           (Insurance Distribution Directive): a broker whose household book is contents-only is selling to a
--           market the product was not designed around.
-- Question  Who are our biggest brokers in each line, how concentrated is the book on them, and is any broker's
--           cover mix far enough from the line's to need a conversation?
-- Author    Méabh Corrigan, Distribution Analyst, for Kevin Lally, Head of Distribution
-- Date      2025-07-09
-- Server    KMPAS01 (Db2), schema PAS
-- Reads     PAS.BROKER, PAS.POLICY_HDR, PAS.COVER
--
-- Rules
--   - In force at 30 June 2025: INCPT_DT <= 2025-06-30 < EXPRY_DT, not cancelled by then. Broker business only
--     (BRKR_CD not null); direct is the comparison line in query 1.
--   - Premium is the term's GWP_AMT (annual written premium, levy excluded), in euro; NL branch terms are euro too.
--   - Cover mix: the share of a line's cover premium (COVER.PREM_AMT) by cover code. A broker is flagged where any
--     cover's share of its premium differs from the line's by more than 15 points and it has 50 or more policies
--     in the line (below that a mix is noise).
--   - Brokers not active (BRKR_STAT_CD <> 'A') still show, flagged: their book runs off at renewal.
--
-- Change log
--   2025-01-15  MC  First version: policy counts and premium by broker at year end 2024.
--   2025-07-09  MC  Covers and cover mix against the line; concentration (cumulative share); inactive brokers.
--
-- Caveats   Household terms migrated to Tessellate are still counted here from the PAS until go-live.
--           Commission is in the quarterly commission script, not here.
-- =====================================================================================================================

WITH IN_FORCE AS (
    SELECT H.POL_NO, H.TERM_SEQ, H.LOB_CD, H.BR_CD, H.GWP_AMT,
           COALESCE(H.BRKR_CD, 'DIRECT')                                                    AS BRKR_CD
    FROM PAS.POLICY_HDR H
    WHERE H.INCPT_DT <= DATE('2025-06-30')
      AND H.EXPRY_DT > DATE('2025-06-30')
      AND (H.CNCL_DT IS NULL OR H.CNCL_DT > DATE('2025-06-30'))
),
TERM_COVERS AS (
    SELECT F.POL_NO, F.TERM_SEQ, COUNT(C.CVR_CD)                                            AS COVERS
    FROM IN_FORCE F
    LEFT OUTER JOIN PAS.COVER C ON C.POL_NO = F.POL_NO AND C.TERM_SEQ = F.TERM_SEQ
    GROUP BY F.POL_NO, F.TERM_SEQ
),
BOOK AS (
    SELECT F.BRKR_CD, F.LOB_CD, F.BR_CD,
           COUNT(*)                                                                         AS POLICIES,
           SUM(F.GWP_AMT)                                                                   AS GWP,
           SUM(T.COVERS)                                                                    AS COVERS
    FROM IN_FORCE F
    INNER JOIN TERM_COVERS T ON T.POL_NO = F.POL_NO AND T.TERM_SEQ = F.TERM_SEQ
    GROUP BY F.BRKR_CD, F.LOB_CD, F.BR_CD
)
-- 1. Each broker's book by line, its share of the line, rank and cumulative share (the concentration curve)
SELECT B.LOB_CD, B.BR_CD, B.BRKR_CD,
       COALESCE(K.BRKR_NM, '(direct)')                                                      AS BROKER,
       K.BRKR_STAT_CD,
       B.POLICIES, B.GWP, B.COVERS,
       DECIMAL(1.0 * B.COVERS / NULLIF(B.POLICIES, 0), 5, 2)                                AS COVERS_PER_POLICY,
       DECIMAL(B.GWP / NULLIF(B.POLICIES, 0), 11, 2)                                        AS AVG_PREMIUM,
       DECIMAL(100.0 * B.GWP / SUM(B.GWP) OVER (PARTITION BY B.LOB_CD, B.BR_CD), 5, 1)       AS SHARE_OF_LINE_PCT,
       RANK() OVER (PARTITION BY B.LOB_CD, B.BR_CD ORDER BY B.GWP DESC)                     AS RANK_IN_LINE,
       DECIMAL(100.0 * SUM(B.GWP) OVER (PARTITION BY B.LOB_CD, B.BR_CD ORDER BY B.GWP DESC
                                        ROWS UNBOUNDED PRECEDING)
               / SUM(B.GWP) OVER (PARTITION BY B.LOB_CD, B.BR_CD), 5, 1)                    AS CUMULATIVE_SHARE_PCT,
       CASE WHEN K.BRKR_CD IS NOT NULL AND K.BRKR_STAT_CD <> 'A' THEN 'NOT ACTIVE: RUN-OFF'
            WHEN K.BRKR_CD IS NOT NULL AND K.TOBA_DT > DATE('2025-06-30') THEN 'TOBA DATED AFTER'
            ELSE '' END                                                                     AS NOTE
FROM BOOK B
LEFT OUTER JOIN PAS.BROKER K ON K.BRKR_CD = B.BRKR_CD
ORDER BY B.LOB_CD, B.BR_CD, RANK_IN_LINE
WITH UR;

-- 2. Cover mix: each broker's share of cover premium by cover code against the line's, outliers only
SELECT M.LOB_CD, M.BRKR_CD, K.BRKR_NM, M.CVR_CD, M.POLICIES,
       DECIMAL(100.0 * M.BROKER_SHARE, 5, 1)                                                AS BROKER_SHARE_PCT,
       DECIMAL(100.0 * M.LINE_SHARE, 5, 1)                                                  AS LINE_SHARE_PCT,
       DECIMAL(100.0 * (M.BROKER_SHARE - M.LINE_SHARE), 6, 1)                               AS DIFF_PTS
FROM (
    SELECT H.LOB_CD, H.BRKR_CD, C.CVR_CD,
           COUNT(DISTINCT H.POL_NO)                                                         AS POLICIES,
           SUM(C.PREM_AMT) / SUM(SUM(C.PREM_AMT)) OVER (PARTITION BY H.LOB_CD, H.BRKR_CD)   AS BROKER_SHARE,
           SUM(SUM(C.PREM_AMT)) OVER (PARTITION BY H.LOB_CD, C.CVR_CD)
             / SUM(SUM(C.PREM_AMT)) OVER (PARTITION BY H.LOB_CD)                            AS LINE_SHARE
    FROM PAS.POLICY_HDR H
    INNER JOIN PAS.COVER C ON C.POL_NO = H.POL_NO AND C.TERM_SEQ = H.TERM_SEQ
    WHERE H.INCPT_DT <= DATE('2025-06-30')
      AND H.EXPRY_DT > DATE('2025-06-30')
      AND (H.CNCL_DT IS NULL OR H.CNCL_DT > DATE('2025-06-30'))
      AND H.BRKR_CD IS NOT NULL
    GROUP BY H.LOB_CD, H.BRKR_CD, C.CVR_CD
) M
INNER JOIN PAS.BROKER K ON K.BRKR_CD = M.BRKR_CD
WHERE ABS(M.BROKER_SHARE - M.LINE_SHARE) > 0.15
  AND M.BRKR_CD IN (SELECT H2.BRKR_CD FROM PAS.POLICY_HDR H2
                     WHERE H2.LOB_CD = M.LOB_CD AND H2.EXPRY_DT > DATE('2025-06-30')
                       AND H2.INCPT_DT <= DATE('2025-06-30')
                     GROUP BY H2.BRKR_CD HAVING COUNT(*) >= 50)
ORDER BY M.LOB_CD, ABS(M.BROKER_SHARE - M.LINE_SHARE) DESC
WITH UR;
