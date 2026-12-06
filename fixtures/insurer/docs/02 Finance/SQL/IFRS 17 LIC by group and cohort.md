---
title: IFRS 17 liability for incurred claims by group and cohort, quarter on quarter
path: 02 Finance/SQL/IFRS 17 LIC by group and cohort.sql
render: sql
dialect: tsql
statement: select
author: Ciara Nolan, Financial Reporting Analyst
date: 2025-10-21
audience: Deirdre Folan, Head of Financial Reporting; Dr Padraig Lennon, Head of Actuarial Function
facts:
  - ifrs17.riskAdjustmentConfidenceLevel
  - ifrs17.riskAdjustmentShareOfPv
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: IFRS 17 liability for incurred claims (LIC) by group of contracts and annual cohort,
-- quarter on quarter, with the risk adjustment's share
--
-- Purpose   The review of the quarter's LIC load before the journal to 2200 is posted: each group's present value
--           of future cash flows and risk adjustment against the quarter before, the groups that moved most, and
--           the risk adjustment's share set against the parameter Actuarial gave for the portfolio.
-- Author    Ciara Nolan, Financial Reporting Analyst, Financial Reporting (Deirdre Folan's team)
-- Date      2025-10-21
-- Server    KMFIN01 (SQL Server), database KMFIN
-- Reads     ifrs17.lic_balance, ifrs17.contract_group
-- Question  By group and cohort, how did the LIC move on the quarter, and does the risk adjustment still sit at the
--           share of present value the 75th percentile gives?
--
-- IFRS 17   - Groups are portfolio x annual cohort x profitability (paragraphs 14 to 24); a cohort is the year of
--             issue, not the year of the accident: a 2024 motor policy can carry a 2025 accident, which is why
--             accident_year is summed within the group here and broken out in the second result.
--           - The LIC is the fulfilment cash flows for incurred claims: present value of future cash flows plus
--             the risk adjustment for non-financial risk (paragraph 40(b)), shown apart as paragraph 100 asks.
--           - Risk adjustment share = RA / PV. Actuarial's parameters (MOT 7.5%, HHD 4.5%, COM 6.5%, LIA 10%,
--             MAR 6%) are held below; a group more than half a point off is queried, not corrected here.
--
-- Change log
--   2025-04-24  CN  First version for Q1 2025, after the storm loaded the 2025 household and commercial groups.
--   2025-07-22  CN  Quarter on quarter by LAG over valuation dates instead of two runs pasted side by side.
--   2025-10-21  CN  Q3: accident-year breakout; the RA parameter check.
--
-- Caveats   The 2024 year-end rows were reloaded in March 2025 with the final discount curve; Q4 2024 here is the
--           reloaded figure, not the one in the FY2024 accounts. Groups with no LIC in a quarter are absent.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @valuation_date DATE = DATEFROMPARTS(2025, 9, 30);
DECLARE @from_date      DATE = DATEFROMPARTS(2024, 12, 31);
DECLARE @ra_tolerance   DECIMAL(6, 4) = 0.0050;

-- 1. Each group at each quarter end since the 2024 year end, with its change on the quarter before.
WITH ra_parameter AS (
    SELECT portfolio_code, ra_share_of_pv
    FROM (VALUES ('MOT', 0.0750), ('HHD', 0.0450), ('COM', 0.0650), ('LIA', 0.1000), ('MAR', 0.0600))
         AS v (portfolio_code, ra_share_of_pv)
), by_group AS (
    SELECT cg.portfolio_code, cg.group_id, cg.cohort_year, cg.onerous_flag, lb.valuation_date,
           SUM(lb.pv_future_cash_flows)                             AS pv_future_cash_flows,
           SUM(lb.risk_adjustment)                                  AS risk_adjustment,
           SUM(lb.pv_future_cash_flows + lb.risk_adjustment)        AS lic,
           COUNT(DISTINCT lb.accident_year)                         AS accident_years,
           MAX(lb.discount_rate)                                    AS discount_rate
    FROM ifrs17.lic_balance AS lb
    JOIN ifrs17.contract_group AS cg ON cg.group_id = lb.group_id
    WHERE lb.valuation_date BETWEEN @from_date AND @valuation_date
      AND cg.measurement_model = 'PAA'
    GROUP BY cg.portfolio_code, cg.group_id, cg.cohort_year, cg.onerous_flag, lb.valuation_date
), with_prior AS (
    SELECT b.portfolio_code, b.group_id, b.cohort_year, b.onerous_flag, b.valuation_date, b.pv_future_cash_flows,
           b.risk_adjustment, b.lic, b.accident_years, b.discount_rate,
           LAG(b.lic) OVER (PARTITION BY b.group_id ORDER BY b.valuation_date)                    AS prior_lic,
           LAG(b.risk_adjustment) OVER (PARTITION BY b.group_id ORDER BY b.valuation_date)        AS prior_risk_adjustment
    FROM by_group AS b
)
SELECT w.portfolio_code, w.group_id, w.cohort_year, w.valuation_date, w.accident_years,
       w.pv_future_cash_flows, w.risk_adjustment, w.lic, w.prior_lic,
       w.lic - ISNULL(w.prior_lic, 0)                                                   AS lic_change,
       CAST((w.lic - w.prior_lic) / NULLIF(w.prior_lic, 0) AS DECIMAL(9, 4))             AS lic_change_pct,
       CAST(w.risk_adjustment / NULLIF(w.pv_future_cash_flows, 0) AS DECIMAL(6, 4))     AS ra_share_of_pv,
       CAST(w.risk_adjustment / NULLIF(w.lic, 0) AS DECIMAL(6, 4))                      AS ra_share_of_lic,
       p.ra_share_of_pv                                                                 AS ra_parameter,
       CASE WHEN ABS(w.risk_adjustment / NULLIF(w.pv_future_cash_flows, 0) - p.ra_share_of_pv) > @ra_tolerance
            THEN N'Query with Actuarial' ELSE N'' END                                   AS ra_check,
       DENSE_RANK() OVER (PARTITION BY w.valuation_date ORDER BY ABS(w.lic - ISNULL(w.prior_lic, 0)) DESC) AS mover_rank
FROM with_prior AS w
LEFT JOIN ra_parameter AS p ON p.portfolio_code = w.portfolio_code
ORDER BY w.valuation_date DESC, mover_rank, w.group_id;

-- 2. The quarter against the one before, by cohort and accident year: where in the book the movement sits.
WITH quarter_pair AS (
    SELECT cg.portfolio_code, cg.cohort_year, lb.accident_year,
           SUM(CASE WHEN lb.valuation_date = @valuation_date
                    THEN lb.pv_future_cash_flows + lb.risk_adjustment ELSE 0 END)              AS lic_this_quarter,
           SUM(CASE WHEN lb.valuation_date = EOMONTH(@valuation_date, -3)
                    THEN lb.pv_future_cash_flows + lb.risk_adjustment ELSE 0 END)              AS lic_last_quarter,
           SUM(CASE WHEN lb.valuation_date = @valuation_date THEN lb.risk_adjustment ELSE 0 END) AS ra_this_quarter
    FROM ifrs17.lic_balance AS lb
    JOIN ifrs17.contract_group AS cg ON cg.group_id = lb.group_id
    WHERE lb.valuation_date IN (@valuation_date, EOMONTH(@valuation_date, -3))
    GROUP BY cg.portfolio_code, cg.cohort_year, lb.accident_year
)
SELECT portfolio_code, cohort_year, accident_year, lic_last_quarter, lic_this_quarter,
       lic_this_quarter - lic_last_quarter AS change,
       CAST(ra_this_quarter / NULLIF(lic_this_quarter, 0) AS DECIMAL(6, 4)) AS ra_share_of_lic,
       SUM(lic_this_quarter - lic_last_quarter) OVER (PARTITION BY portfolio_code)  AS portfolio_change,
       CASE WHEN accident_year > cohort_year THEN N'Later accident on an earlier cohort' ELSE N'' END AS note
FROM quarter_pair
ORDER BY portfolio_code, cohort_year, accident_year;
