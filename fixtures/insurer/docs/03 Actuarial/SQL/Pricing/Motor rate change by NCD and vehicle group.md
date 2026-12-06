---
title: Motor rate change by NCD and vehicle group
path: 03 Actuarial/SQL/Pricing/Motor rate change by NCD and vehicle group.sql
render: sql
dialect: db2
statement: select
author: Róisín Haughey, Pricing Analyst
date: 2025-10-14
audience: Dr Yusuf Adeyemi, Head of Pricing
---
-- =====================================================================================================================
-- Private motor: written premium by no claims discount and vehicle group, before and after the 1 July 2025 rate change
--
-- Purpose   The rate monitor for the motor rate increase effective 1 July 2025: average written premium per vehicle
--           for new business and renewals effective in the three months before and the three months after the change,
--           by NCD band and vehicle group band, with each cell's share of the book, so that the achieved rate change
--           can be split into rate and mix. For Dr Yusuf Adeyemi's report to the Underwriting Committee.
-- Question  Did the book get the rate the review asked for, or did the mix move under us (more high-NCD drivers,
--           fewer high vehicle groups) so that the average premium says one thing and the rate another?
-- Author    Róisín Haughey, Pricing Analyst, for Dr Yusuf Adeyemi, Head of Pricing
-- Date      2025-10-14
-- Server    KMPAS01 (Db2), schema PAS
-- Reads     PAS.PREMIUM_TXN, PAS.POLICY_HDR, PAS.MOTOR_RISK
--
-- Rules
--   - Periods by the transaction's effective date (EFF_DT): BEFORE is 1 April to 30 June 2025, AFTER is 1 July to
--     30 September 2025. Three months each side, so the seasonal mix of renewals is comparable.
--   - New business (NB) and renewal (RN) transactions only: mid-term adjustments carry pro-rata premium and would
--     drag the average down; cancellations are not prices.
--   - Premium is the transaction's GWP_AMT, before levy. One transaction a vehicle: the PAS motor term has one
--     MOTOR_RISK row.
--   - NCD bands: 0, 1-2, 3-4, 5-8, 9 or more years. Vehicle groups (VEH_GRP_CD '01' to '20') banded in fives.
--   - The like-for-like change holds each cell's AFTER mix at its BEFORE weight (a Laspeyres index on the cells);
--     the difference between it and the raw change in average premium is mix.
--
-- Change log
--   2025-08-06  RH  First version: July against June, NCD only.
--   2025-10-14  RH  Three months each side; vehicle group bands; mix-adjusted change; direct and broker split.
--
-- Caveats   Renewals effective in July were invited in June at the new rates, so AFTER is clean of the old rate.
--           The PAS is the system of record for motor; Tessellate mock-load copies are not read here. Cells under
--           30 vehicles a side are marked THIN and should not be quoted on their own.
-- =====================================================================================================================

WITH WRITTEN AS (
    SELECT T.POL_NO, T.TERM_SEQ, T.TXN_TYP_CD, T.GWP_AMT,
           CASE WHEN T.EFF_DT < DATE('2025-07-01') THEN 'BEFORE' ELSE 'AFTER' END       AS PERIOD,
           CASE WHEN H.CHNL_CD = 'BR' THEN 'BROKER' ELSE 'DIRECT' END                  AS CHANNEL,
           CASE WHEN M.NCD_YRS IS NULL OR M.NCD_YRS = 0 THEN '0'
                WHEN M.NCD_YRS <= 2 THEN '1-2'
                WHEN M.NCD_YRS <= 4 THEN '3-4'
                WHEN M.NCD_YRS <= 8 THEN '5-8'
                ELSE '9+' END                                                          AS NCD_BAND,
           CASE WHEN M.VEH_GRP_CD <= '05' THEN '01-05'
                WHEN M.VEH_GRP_CD <= '10' THEN '06-10'
                WHEN M.VEH_GRP_CD <= '15' THEN '11-15'
                ELSE '16-20' END                                                       AS VEH_GRP_BAND,
           M.CVR_TYP_CD
    FROM PAS.PREMIUM_TXN T
    INNER JOIN PAS.POLICY_HDR H ON H.POL_NO = T.POL_NO AND H.TERM_SEQ = T.TERM_SEQ
    INNER JOIN PAS.MOTOR_RISK M ON M.POL_NO = H.POL_NO AND M.TERM_SEQ = H.TERM_SEQ
    WHERE H.LOB_CD = 'MOT'
      AND T.TXN_TYP_CD IN ('NB', 'RN')
      AND T.EFF_DT BETWEEN DATE('2025-04-01') AND DATE('2025-09-30')
),
CELL AS (
    SELECT W.NCD_BAND, W.VEH_GRP_BAND,
           SUM(CASE WHEN W.PERIOD = 'BEFORE' THEN 1 ELSE 0 END)                         AS N_BEFORE,
           SUM(CASE WHEN W.PERIOD = 'AFTER' THEN 1 ELSE 0 END)                          AS N_AFTER,
           SUM(CASE WHEN W.PERIOD = 'BEFORE' THEN W.GWP_AMT ELSE 0 END)                 AS GWP_BEFORE,
           SUM(CASE WHEN W.PERIOD = 'AFTER' THEN W.GWP_AMT ELSE 0 END)                  AS GWP_AFTER
    FROM WRITTEN W
    GROUP BY W.NCD_BAND, W.VEH_GRP_BAND
),
CELL_AVG AS (
    SELECT C.*,
           C.GWP_BEFORE / NULLIF(C.N_BEFORE, 0)                                         AS AVG_BEFORE,
           C.GWP_AFTER / NULLIF(C.N_AFTER, 0)                                           AS AVG_AFTER,
           1.0 * C.N_BEFORE / NULLIF(SUM(C.N_BEFORE) OVER (), 0)                        AS MIX_BEFORE,
           1.0 * C.N_AFTER / NULLIF(SUM(C.N_AFTER) OVER (), 0)                          AS MIX_AFTER
    FROM CELL C
)
-- 1. The grid: average premium each side, change, and the mix each side
SELECT A.NCD_BAND, A.VEH_GRP_BAND,
       A.N_BEFORE, A.N_AFTER,
       DECIMAL(A.AVG_BEFORE, 11, 2)                                                    AS AVG_PREMIUM_BEFORE,
       DECIMAL(A.AVG_AFTER, 11, 2)                                                     AS AVG_PREMIUM_AFTER,
       DECIMAL(100.0 * (A.AVG_AFTER / NULLIF(A.AVG_BEFORE, 0) - 1), 6, 1)               AS CHANGE_PCT,
       DECIMAL(100.0 * A.MIX_BEFORE, 5, 1)                                             AS MIX_BEFORE_PCT,
       DECIMAL(100.0 * A.MIX_AFTER, 5, 1)                                              AS MIX_AFTER_PCT,
       -- the cell's contribution to the like-for-like change, at BEFORE weights
       DECIMAL(100.0 * A.MIX_BEFORE * (A.AVG_AFTER - A.AVG_BEFORE)
               / NULLIF(SUM(A.MIX_BEFORE * A.AVG_BEFORE) OVER (), 0), 7, 2)             AS CONTRIBUTION_PTS,
       CASE WHEN A.N_BEFORE < 30 OR A.N_AFTER < 30 THEN 'THIN' ELSE '' END              AS CREDIBILITY
FROM CELL_AVG A
ORDER BY A.NCD_BAND, A.VEH_GRP_BAND
WITH UR;

-- 2. The book in one line each side and channel: raw change in average premium against the like-for-like change
SELECT W.CHANNEL,
       SUM(CASE WHEN W.PERIOD = 'BEFORE' THEN 1 ELSE 0 END)                             AS VEHICLES_BEFORE,
       SUM(CASE WHEN W.PERIOD = 'AFTER' THEN 1 ELSE 0 END)                              AS VEHICLES_AFTER,
       DECIMAL(SUM(CASE WHEN W.PERIOD = 'BEFORE' THEN W.GWP_AMT ELSE 0 END)
               / NULLIF(SUM(CASE WHEN W.PERIOD = 'BEFORE' THEN 1 ELSE 0 END), 0), 11, 2) AS AVG_BEFORE,
       DECIMAL(SUM(CASE WHEN W.PERIOD = 'AFTER' THEN W.GWP_AMT ELSE 0 END)
               / NULLIF(SUM(CASE WHEN W.PERIOD = 'AFTER' THEN 1 ELSE 0 END), 0), 11, 2)  AS AVG_AFTER,
       SUM(CASE WHEN W.PERIOD = 'AFTER' AND W.CVR_TYP_CD = 'CMP' THEN 1 ELSE 0 END)     AS COMPREHENSIVE_AFTER,
       SUM(CASE WHEN W.PERIOD = 'AFTER' AND W.TXN_TYP_CD = 'NB' THEN 1 ELSE 0 END)      AS NEW_BUSINESS_AFTER
FROM WRITTEN W
GROUP BY ROLLUP (W.CHANNEL)
ORDER BY W.CHANNEL
WITH UR;
