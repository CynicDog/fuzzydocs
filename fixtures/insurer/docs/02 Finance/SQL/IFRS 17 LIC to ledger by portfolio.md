---
title: IFRS 17 LIC against the ledger, account 2200 by portfolio
path: 02 Finance/SQL/IFRS 17 LIC to ledger by portfolio.sql
render: sql
dialect: tsql
statement: select
author: Ciara Nolan, Financial Reporting Analyst
date: 2026-01-21
audience: Brian Treacy, Financial Controller; Deirdre Folan, Head of Financial Reporting
facts:
  - ifrs17.lic.2025
  - balanceSheet.2025.lic
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: the IFRS 17 liability for incurred claims (ifrs17.lic_balance) against the ledger
-- (account 2200) by portfolio, at each quarter end of 2025
--
-- Purpose   The tie-out run after each quarter's LIC journal: the subledger's LIC (present value plus risk
--           adjustment) by portfolio against the 2200 balance by portfolio, at every quarter end, so a difference
--           is caught in the quarter it arises and not at the year end.
-- Author    Ciara Nolan, Financial Reporting Analyst, Financial Reporting (Deirdre Folan's team)
-- Date      2026-01-21
-- Server    KMFIN01 (SQL Server), database KMFIN
-- Reads     ifrs17.lic_balance, ifrs17.contract_group, gl.journal_line, gl.journal_header, gl.account
-- Question  Does the ledger's LIC equal the IFRS 17 subledger's, portfolio by portfolio, at every quarter end?
--
-- Accounting
--   - 2200 carries the gross LIC only. The reinsurers' share is on 1300 (reinsurance contracts held,
--     IFRS 17 paragraph 98, its own reconciliation) and is not netted here.
--   - The ledger is read by fiscal period, up to the quarter's last period (2025-13 for the year end), because
--     the quarter's LIC journal is posted after the quarter end, back to that period.
--   - Balance = credit less debit: the liability positive.
--   - The subledger's portfolio is the contract group's; the ledger's is the journal line's. Both carry the
--     same line of business codes (MOT, HHD, COM, LIA, MAR).
--
-- Change log
--   2025-04-23  CN  First version for Q1 2025: one date, total only.
--   2025-10-15  CN  Every quarter end of the year at once; by portfolio.
--   2026-01-21  CN  Year end: period 13 in Q4; the 20 January journal is in.
--
-- Caveats   A difference in the cents is rounding by group and accident year in the load; anything above €1 is a
--           journal that was not posted or was posted twice. Lines on 2200 without a portfolio (a manual
--           correction keyed without one) show as their own row.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @tolerance DECIMAL(18, 2) = 1.00;

WITH quarter_end AS (
    SELECT CAST(valuation_date AS DATE) AS valuation_date, last_period
    FROM (VALUES ('2025-03-31', '2025-03'), ('2025-06-30', '2025-06'),
                 ('2025-09-30', '2025-09'), ('2025-12-31', '2025-13')) AS v (valuation_date, last_period)
), subledger AS (
    SELECT cg.portfolio_code, lb.valuation_date,
           SUM(lb.pv_future_cash_flows)                       AS pv_future_cash_flows,
           SUM(lb.risk_adjustment)                            AS risk_adjustment,
           SUM(lb.pv_future_cash_flows + lb.risk_adjustment)  AS lic
    FROM ifrs17.lic_balance AS lb
    JOIN ifrs17.contract_group AS cg ON cg.group_id = lb.group_id
    WHERE lb.valuation_date BETWEEN DATEFROMPARTS(2025, 3, 31) AND DATEFROMPARTS(2025, 12, 31)
    GROUP BY cg.portfolio_code, lb.valuation_date
), ledger AS (
    SELECT ISNULL(jl.portfolio_code, '---') AS portfolio_code, q.valuation_date,
           SUM(jl.credit_amount - jl.debit_amount) AS balance_2200,
           MAX(jh.posting_date)                    AS last_posting
    FROM quarter_end AS q
    JOIN gl.journal_header AS jh ON jh.fiscal_period <= q.last_period
    JOIN gl.journal_line AS jl ON jl.journal_id = jh.journal_id
    JOIN gl.account AS a ON a.account_code = jl.account_code
    WHERE a.account_code = '2200'
    GROUP BY ISNULL(jl.portfolio_code, '---'), q.valuation_date
)
SELECT COALESCE(s.valuation_date, g.valuation_date)  AS valuation_date,
       COALESCE(s.portfolio_code, g.portfolio_code)  AS portfolio_code,
       s.pv_future_cash_flows, s.risk_adjustment, s.lic AS lic_subledger,
       g.balance_2200                                AS lic_ledger,
       ISNULL(g.balance_2200, 0) - ISNULL(s.lic, 0)  AS difference,
       g.last_posting,
       CASE WHEN s.lic IS NULL THEN N'Ledger only: manual line or wrong portfolio'
            WHEN g.balance_2200 IS NULL THEN N'Subledger only: journal not posted'
            WHEN ABS(g.balance_2200 - s.lic) <= @tolerance THEN N'Agreed'
            ELSE N'Investigate' END                  AS status
FROM subledger AS s
FULL OUTER JOIN ledger AS g ON g.portfolio_code = s.portfolio_code AND g.valuation_date = s.valuation_date
ORDER BY valuation_date, portfolio_code;

-- The company total by quarter end, the figure on the face of the statement of financial position.
SELECT lb.valuation_date,
       SUM(lb.pv_future_cash_flows + lb.risk_adjustment) AS lic_subledger,
       COUNT(DISTINCT cg.group_id)                       AS groups,
       COUNT(DISTINCT cg.cohort_year)                    AS cohorts
FROM ifrs17.lic_balance AS lb
JOIN ifrs17.contract_group AS cg ON cg.group_id = lb.group_id
WHERE lb.valuation_date BETWEEN DATEFROMPARTS(2025, 3, 31) AND DATEFROMPARTS(2025, 12, 31)
GROUP BY lb.valuation_date
ORDER BY lb.valuation_date;
