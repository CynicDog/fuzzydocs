---
title: Insurance levy and ICF by month 2025
path: 04 Underwriting/SQL/Insurance levy and ICF by month 2025.sql
render: sql
dialect: db2
statement: select
author: Lorcan Fahy, Underwriting Operations Analyst
date: 2026-01-09
audience: Brian Treacy, Financial Controller
---
-- =====================================================================================================================
-- Insurance levy and Insurance Compensation Fund contribution on Irish risks, by month of 2025
--
-- Purpose   The policy system's side of the 2025 levy returns: the 3% insurance levy on Irish non-life premium
--           and the contribution to the Insurance Compensation Fund, collected from policyholders as premium is
--           written, by month and line of business, for Brian Treacy to agree to the general ledger before the
--           returns are filed; with the transactions whose levy is not 3% of their premium, and the terms whose
--           header totals do not agree with their transactions.
-- Question  How much levy and ICF contribution did we charge Irish policyholders in each month of 2025, and does
--           every euro of it follow the premium it was charged on?
-- Author    Lorcan Fahy, Underwriting Operations Analyst, for Brian Treacy, Financial Controller
-- Date      2026-01-09
-- Server    KMPAS01 (Db2), schema PAS
-- Reads     PAS.PREMIUM_TXN, PAS.POLICY_HDR
--
-- Rules
--   - Irish risks: the term's branch is IE (BR_CD = 'IE'). Netherlands branch business pays Dutch insurance
--     premium tax, accounted for in Rotterdam, and is left out, as is any marine cargo (not levied).
--   - Month by transaction date (TXN_DT): levy is due on premium written, so a cancellation's negative levy reduces
--     the month in which the cancellation is booked, not the month the term started.
--   - Levy check: |LEVY_AMT - 3% of GWP_AMT| over EUR 0.05 on a transaction is an exception (rounding is to the
--     cent on each transaction, so honest differences are a cent or two).
--   - ICF is shown at the rate realised (ICF over GWP): it should be flat across lines and months; a month that
--     moves is a rating table problem, not a rate change.
--
-- Change log
--   2025-04-10  LF  First version for Q1: levy by month only.
--   2025-10-08  LF  ICF; by line; levy exception list.
--   2026-01-09  LF  Full year with ROLLUP; header against transaction totals for terms starting in 2025.
--
-- Caveats   Household business migrated to Tessellate keeps its levy in the PAS until go-live, so the PAS is the whole
--           of 2025. The ledger books levy on the same transaction date, so differences to the ledger are timing at
--           month end only if the nightly feed failed.
-- =====================================================================================================================

WITH IRISH AS (
    SELECT T.TXN_ID, T.POL_NO, T.TERM_SEQ, T.TXN_TYP_CD, T.TXN_DT, T.GWP_AMT, T.LEVY_AMT, T.ICF_AMT,
           H.LOB_CD,
           VARCHAR_FORMAT(T.TXN_DT, 'YYYY-MM')                                                    AS TXN_MONTH
    FROM PAS.PREMIUM_TXN T
    INNER JOIN PAS.POLICY_HDR H ON H.POL_NO = T.POL_NO AND H.TERM_SEQ = T.TERM_SEQ
    WHERE H.BR_CD = 'IE'
      AND H.LOB_CD <> 'MAR'
      AND T.CCY_CD = 'EUR'
      AND T.TXN_DT BETWEEN DATE('2025-01-01') AND DATE('2025-12-31')
)
-- 1. Levy and ICF by month and line, with month and year totals
SELECT COALESCE(I.TXN_MONTH, '2025')                                                              AS MONTH,
       COALESCE(I.LOB_CD, 'ALL')                                                                   AS PORTFOLIO,
       COUNT(*)                                                                                    AS TRANSACTIONS,
       SUM(I.GWP_AMT)                                                                              AS GWP,
       SUM(I.LEVY_AMT)                                                                             AS LEVY,
       SUM(I.ICF_AMT)                                                                              AS ICF,
       SUM(I.LEVY_AMT + I.ICF_AMT)                                                                 AS DUE_TOTAL,
       DECIMAL(100.0 * SUM(I.LEVY_AMT) / NULLIF(SUM(I.GWP_AMT), 0), 7, 3)                          AS LEVY_RATE_PCT,
       DECIMAL(100.0 * SUM(I.ICF_AMT) / NULLIF(SUM(I.GWP_AMT), 0), 7, 3)                           AS ICF_RATE_PCT,
       SUM(CASE WHEN I.TXN_TYP_CD = 'CN' THEN I.LEVY_AMT ELSE 0 END)                               AS LEVY_RETURNED_ON_CANCELS,
       SUM(CASE WHEN ABS(I.LEVY_AMT - 0.03 * I.GWP_AMT) > 0.05 THEN 1 ELSE 0 END)                  AS LEVY_EXCEPTIONS
FROM IRISH I
GROUP BY ROLLUP (I.TXN_MONTH, I.LOB_CD)
ORDER BY I.TXN_MONTH, I.LOB_CD
WITH UR;

-- 2. Transactions whose levy is not 3% of their premium
SELECT I.TXN_ID, I.POL_NO, I.TERM_SEQ, I.LOB_CD, I.TXN_TYP_CD, I.TXN_DT, I.GWP_AMT, I.LEVY_AMT,
       DECIMAL(0.03 * I.GWP_AMT, 13, 2)                                                            AS LEVY_EXPECTED,
       I.LEVY_AMT - DECIMAL(0.03 * I.GWP_AMT, 13, 2)                                               AS DIFFERENCE
FROM IRISH I
WHERE ABS(I.LEVY_AMT - 0.03 * I.GWP_AMT) > 0.05
ORDER BY ABS(I.LEVY_AMT - 0.03 * I.GWP_AMT) DESC
WITH UR;

-- 3. Terms starting in 2025 whose header levy and ICF do not agree with the sum of their transactions
SELECT H.POL_NO, H.TERM_SEQ, H.LOB_CD, H.INCPT_DT, H.POL_STAT_CD,
       H.GWP_AMT  AS HDR_GWP,  SUM(T.GWP_AMT)  AS TXN_GWP,
       H.LEVY_AMT AS HDR_LEVY, SUM(T.LEVY_AMT) AS TXN_LEVY,
       H.ICF_AMT  AS HDR_ICF,  SUM(T.ICF_AMT)  AS TXN_ICF
FROM PAS.POLICY_HDR H
INNER JOIN PAS.PREMIUM_TXN T ON T.POL_NO = H.POL_NO AND T.TERM_SEQ = H.TERM_SEQ
WHERE H.BR_CD = 'IE'
  AND H.LOB_CD <> 'MAR'
  AND H.INCPT_DT BETWEEN DATE('2025-01-01') AND DATE('2025-12-31')
GROUP BY H.POL_NO, H.TERM_SEQ, H.LOB_CD, H.INCPT_DT, H.POL_STAT_CD, H.GWP_AMT, H.LEVY_AMT, H.ICF_AMT
HAVING ABS(H.LEVY_AMT - SUM(T.LEVY_AMT)) > 0.05
    OR ABS(H.ICF_AMT - SUM(T.ICF_AMT)) > 0.05
ORDER BY ABS(H.LEVY_AMT - SUM(T.LEVY_AMT)) + ABS(H.ICF_AMT - SUM(T.ICF_AMT)) DESC
WITH UR;
