---
title: IFRS 17 LRC and loss component by group, onerous indicators
path: 02 Finance/SQL/IFRS 17 LRC and loss component by group.sql
render: sql
dialect: tsql
statement: select
author: Ciara Nolan, Financial Reporting Analyst
date: 2025-08-12
audience: Deirdre Folan, Head of Financial Reporting; Dr Padraig Lennon, Head of Actuarial Function
facts:
  - motorRateIncrease
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: IFRS 17 liability for remaining coverage (LRC) and loss component by group of
-- contracts, set against the onerous flag and the group's incurred claims
--
-- Purpose   The half-year onerous review. Under the premium allocation approach a group is presumed not onerous
--           unless facts and circumstances say otherwise (IFRS 17 paragraph 18); motor claims inflation since
--           March is such a fact. This lists each group's LRC, loss component and deferred acquisition cash
--           flows, the flag on the group, and the indicators that say the flag and the balances disagree.
-- Author    Ciara Nolan, Financial Reporting Analyst, Financial Reporting (Deirdre Folan's team)
-- Date      2025-08-12
-- Server    KMFIN01 (SQL Server), database KMFIN
-- Reads     ifrs17.lrc_balance, ifrs17.contract_group, ifrs17.lic_balance
-- Question  Which groups carry a loss component, is each of them flagged onerous, and which unflagged groups
--           show the signs of becoming so?
--
-- IFRS 17   - Loss component: where the fulfilment cash flows for the remaining coverage exceed the LRC's
--             carrying amount, the excess is a loss in profit or loss and a loss component of the LRC
--             (paragraphs 57 and 58). It is held in its own column and reversed as the coverage runs off.
--           - Kestrelmoor defers acquisition cash flows and amortises them over coverage (59(a) not taken), so
--             deferred_acquisition reduces the LRC; a deferral larger than a fifth of the LRC is looked at.
--           - The flag is set by the group (paragraph 16 assessment at initial recognition, reassessed); the
--             balances come from the quarterly LRC run. They are maintained apart, which is why they can disagree.
--
-- Indicators  A  loss component with the group not flagged onerous: the flag is wrong or the run is.
--             B  flagged onerous with no loss component: released too early, or never booked.
--             C  loss component up on the quarter: the loss is growing, not running off.
--             D  incurred claims (LIC) of the cohort above its LRC excluding the loss component: claims are
--                outrunning the premium still to be earned, the first sign for motor 2025.
--
-- Change log
--   2025-05-06  CN  First version for Q1 2025: indicators A and B only.
--   2025-08-12  CN  H1 2025: indicators C and D after the motor pricing review; deferral share added.
--
-- Caveats   Indicator D compares a cohort's LIC with its unexpired premium, a rough test; the onerous decision
--           itself rests on Actuarial's expected combined ratio for the remaining coverage, not on this query.
--           The rate increase of 1 July reaches the 2025 motor cohort only as policies renew.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @valuation_date DATE = DATEFROMPARTS(2025, 6, 30);
DECLARE @prior_date     DATE = EOMONTH(@valuation_date, -3);

WITH lic_by_group AS (
    SELECT lb.group_id, lb.valuation_date,
           SUM(lb.pv_future_cash_flows + lb.risk_adjustment) AS lic
    FROM ifrs17.lic_balance AS lb
    WHERE lb.valuation_date IN (@valuation_date, @prior_date)
    GROUP BY lb.group_id, lb.valuation_date
), lrc AS (
    SELECT cg.portfolio_code, cg.group_id, cg.cohort_year, cg.measurement_model, cg.onerous_flag,
           lr.valuation_date, lr.lrc_excl_loss_component,
           ISNULL(lr.loss_component, 0)                    AS loss_component,
           ISNULL(lr.deferred_acquisition, 0)              AS deferred_acquisition,
           ISNULL(lg.lic, 0)                               AS lic,
           LAG(ISNULL(lr.loss_component, 0)) OVER (PARTITION BY lr.group_id ORDER BY lr.valuation_date) AS prior_loss_component
    FROM ifrs17.lrc_balance AS lr
    JOIN ifrs17.contract_group AS cg ON cg.group_id = lr.group_id
    LEFT JOIN lic_by_group AS lg ON lg.group_id = lr.group_id AND lg.valuation_date = lr.valuation_date
    WHERE lr.valuation_date IN (@valuation_date, @prior_date)
)
SELECT portfolio_code, group_id, cohort_year, measurement_model, onerous_flag,
       lrc_excl_loss_component, loss_component,
       lrc_excl_loss_component + loss_component                                          AS lrc_total,
       CAST(loss_component / NULLIF(lrc_excl_loss_component + loss_component, 0) AS DECIMAL(6, 4)) AS loss_component_share,
       deferred_acquisition,
       CAST(deferred_acquisition / NULLIF(lrc_excl_loss_component, 0) AS DECIMAL(6, 4))  AS deferral_share,
       loss_component - ISNULL(prior_loss_component, 0)                                  AS loss_component_change,
       lic,
       CONCAT_WS(N' ',
           CASE WHEN loss_component > 0 AND onerous_flag = 0 THEN N'A' END,
           CASE WHEN onerous_flag = 1 AND loss_component = 0 THEN N'B' END,
           CASE WHEN loss_component > ISNULL(prior_loss_component, 0) AND prior_loss_component IS NOT NULL THEN N'C' END,
           CASE WHEN onerous_flag = 0 AND lic > lrc_excl_loss_component AND lrc_excl_loss_component > 0 THEN N'D' END) AS indicators,
       CASE WHEN measurement_model <> 'PAA' THEN N'Not PAA: outside this review' ELSE N'' END AS model_note
FROM lrc
WHERE valuation_date = @valuation_date
ORDER BY CASE WHEN loss_component > 0 OR onerous_flag = 1 THEN 0 ELSE 1 END, portfolio_code, cohort_year, group_id;

-- Totals by portfolio for the paragraph 100 reconciliation's loss component column.
SELECT cg.portfolio_code,
       SUM(CASE WHEN lr.valuation_date = @prior_date THEN ISNULL(lr.loss_component, 0) ELSE 0 END)      AS loss_component_opening,
       SUM(CASE WHEN lr.valuation_date = @valuation_date THEN ISNULL(lr.loss_component, 0) ELSE 0 END)  AS loss_component_closing,
       SUM(CASE WHEN lr.valuation_date = @valuation_date THEN lr.lrc_excl_loss_component ELSE 0 END)    AS lrc_excl_loss_component,
       SUM(CASE WHEN lr.valuation_date = @valuation_date AND cg.onerous_flag = 1 THEN 1 ELSE 0 END)     AS onerous_groups
FROM ifrs17.contract_group AS cg
JOIN ifrs17.lrc_balance AS lr ON lr.group_id = cg.group_id
WHERE lr.valuation_date IN (@valuation_date, @prior_date)
GROUP BY ROLLUP (cg.portfolio_code)
ORDER BY GROUPING(cg.portfolio_code), cg.portfolio_code;
