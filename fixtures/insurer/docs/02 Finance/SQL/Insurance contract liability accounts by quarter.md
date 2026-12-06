---
title: Insurance contract liability accounts, balance by quarter
path: 02 Finance/SQL/Insurance contract liability accounts by quarter.sql
render: sql
dialect: tsql
statement: select
author: Ciara Nolan, Financial Reporting Analyst
date: 2025-11-04
audience: Deirdre Folan, Head of Financial Reporting
facts:
  - balanceSheet.2024.lrc
  - balanceSheet.2024.lic
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: insurance contract liability accounts, balance at each quarter end of 2025
--
-- Purpose   The trend of the ledger balances behind "insurance contract liabilities" (2100 LRC, 2200 LIC) and the
--           reinsurance contract assets set against them (1300), quarter by quarter from the 2024 closing
--           balance, with each quarter's movement and its split by portfolio. Used for the analytical review of
--           the Q3 management accounts and as the frame for the paragraph 100 reconciliation at the year end.
-- Author    Ciara Nolan, Financial Reporting Analyst, Financial Reporting (Deirdre Folan's team)
-- Date      2025-11-04
-- Server    KMFIN01 (SQL Server), database KMFIN
-- Reads     gl.journal_line, gl.journal_header, gl.account
-- Question  How did the LRC, the LIC and the reinsurance asset move from quarter to quarter in 2025, and which
--           portfolios drove the LIC?
--
-- Accounting
--   - Balances are cumulative from the first posting; the quarter is the fiscal period's quarter, so period 13
--     counts in Q4. Liabilities are shown positive (credit less debit), the asset positive (debit less credit).
--   - The LRC under the premium allocation approach rises with premiums written and falls as revenue is
--     earned and acquisition cash flows are deferred against it (IFRS 17 paragraph 55); the LIC rises with
--     claims incurred and falls with claims paid. Storm Fennick put the LIC up in Q1 and paid it down by Q3.
--   - 1300 is shown net, as IFRS 17 paragraph 78 presents reinsurance contracts held: assets and liabilities
--     of reinsurance are not offset against the insurance contract liabilities.
--
-- Change log
--   2025-07-15  CN  First version, Q2 2025, for the half-year review.
--   2025-11-04  CN  Q3: portfolio split of 2200 with quarter-on-quarter change; 2024 closing as the Q0 row.
--
-- Caveats   The LIC is revalued only at quarter ends (the IFRS 17 load, posted about working day 6), so the
--           quarter's balance is reliable only once that journal is in. Lines with no portfolio (the LIC
--           discount unwind posted at company level until June) show as portfolio '---'.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @first_period CHAR(7) = '2025-01';
DECLARE @last_period  CHAR(7) = '2025-13';

-- 1. Balance by account and quarter: the 2024 closing as Q0, then each quarter's movement and closing balance.
WITH movement AS (
    SELECT a.account_code, a.account_name,
           CASE WHEN jh.fiscal_period < @first_period THEN 0
                WHEN jh.fiscal_period = '2025-13'     THEN 4
                ELSE (CAST(RIGHT(jh.fiscal_period, 2) AS INT) + 2) / 3 END AS fiscal_quarter,
           SUM(CASE WHEN a.account_class = N'Asset' THEN jl.debit_amount - jl.credit_amount
                    ELSE jl.credit_amount - jl.debit_amount END) AS amount
    FROM gl.journal_line AS jl
    JOIN gl.journal_header AS jh ON jh.journal_id = jl.journal_id
    JOIN gl.account AS a ON a.account_code = jl.account_code
    WHERE a.account_code IN ('1300', '2100', '2200')
      AND jh.fiscal_period <= @last_period
    GROUP BY a.account_code, a.account_name,
             CASE WHEN jh.fiscal_period < @first_period THEN 0
                  WHEN jh.fiscal_period = '2025-13'     THEN 4
                  ELSE (CAST(RIGHT(jh.fiscal_period, 2) AS INT) + 2) / 3 END
)
SELECT account_code, account_name, fiscal_quarter,
       CASE fiscal_quarter WHEN 0 THEN N'2024 closing' ELSE CONCAT(N'2025 Q', fiscal_quarter) END AS label,
       IIF(fiscal_quarter = 0, NULL, amount)                                                AS movement,
       SUM(amount) OVER (PARTITION BY account_code ORDER BY fiscal_quarter
                         ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)                  AS closing_balance,
       CAST(amount / NULLIF(SUM(amount) OVER (PARTITION BY account_code ORDER BY fiscal_quarter
                         ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0) AS DECIMAL(7, 4)) AS movement_on_opening
FROM movement
ORDER BY account_code, fiscal_quarter;

-- 2. The LIC (2200) by portfolio and quarter, with the change on the quarter before and each portfolio's share.
WITH lic AS (
    SELECT ISNULL(jl.portfolio_code, '---') AS portfolio_code,
           CASE WHEN jh.fiscal_period < @first_period THEN 0
                WHEN jh.fiscal_period = '2025-13'     THEN 4
                ELSE (CAST(RIGHT(jh.fiscal_period, 2) AS INT) + 2) / 3 END AS fiscal_quarter,
           SUM(jl.credit_amount - jl.debit_amount) AS amount
    FROM gl.journal_line AS jl
    JOIN gl.journal_header AS jh ON jh.journal_id = jl.journal_id
    JOIN gl.account AS a ON a.account_code = jl.account_code
    WHERE a.account_code = '2200' AND jh.fiscal_period <= @last_period
    GROUP BY ISNULL(jl.portfolio_code, '---'),
             CASE WHEN jh.fiscal_period < @first_period THEN 0
                  WHEN jh.fiscal_period = '2025-13'     THEN 4
                  ELSE (CAST(RIGHT(jh.fiscal_period, 2) AS INT) + 2) / 3 END
), balance AS (
    SELECT portfolio_code, fiscal_quarter,
           SUM(amount) OVER (PARTITION BY portfolio_code ORDER BY fiscal_quarter
                             ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS closing_balance
    FROM lic
)
SELECT portfolio_code, fiscal_quarter, closing_balance,
       closing_balance - LAG(closing_balance) OVER (PARTITION BY portfolio_code ORDER BY fiscal_quarter) AS change_on_quarter,
       CAST(closing_balance / NULLIF(SUM(closing_balance) OVER (PARTITION BY fiscal_quarter), 0) AS DECIMAL(6, 4)) AS share_of_lic
FROM balance
ORDER BY fiscal_quarter, portfolio_code;
