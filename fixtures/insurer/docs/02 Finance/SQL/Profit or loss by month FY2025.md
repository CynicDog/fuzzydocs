---
title: Profit or loss by month and statement line, FY2025
path: 02 Finance/SQL/Profit or loss by month FY2025.sql
render: sql
dialect: tsql
statement: select
author: Brian Treacy, Financial Controller
date: 2026-01-14
audience: Declan Moynihan, Chief Financial Officer; Deirdre Folan, Head of Financial Reporting
facts:
  - profitOrLoss.2025
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: profit or loss by month and statement line, FY2025
--
-- Purpose   The monthly profit or loss from the general ledger, on the lines IAS 1 paragraph 82 (as amended by
--           IFRS 17) asks for, with the year to date, and the month's insurance service result and combined ratio.
--           It feeds the monthly management pack and the CFO's report to the Board.
-- Author    Brian Treacy, Financial Controller
-- Date      2026-01-14
-- Server    KMFIN01 (SQL Server), database KMFIN
-- Reads     gl.journal_line, gl.journal_header, gl.account
-- Question  What did each statement line contribute in each month of 2025, and where did the year to date stand
--           at each month end?
--
-- Accounting
--   - Profit or loss accounts are 4000 to 8000 (classes Income and Expense). Months by fiscal_period, not by
--     posting_date: a journal posted on 6 January to 2025-12 belongs to December. Period 2025-13 holds the
--     audit adjustments, dated 31 December, and is shown as its own column.
--   - Signs as presented: income positive, expenses negative (credit less debit throughout).
--   - Insurance revenue under the premium allocation approach is the expected premium receipts allocated by
--     the passage of time (IFRS 17 B126), so it moves smoothly; claims carry Storm Fennick in February and March.
--   - Income or expenses from reinsurance contracts held (5500 allocation of reinsurance premiums, 5600 amounts
--     recovered) are presented apart from insurance service expenses (IFRS 17 paragraphs 82 and 86).
--   - Combined ratio as the pack defines it: insurance service expenses less the net reinsurance result, over
--     insurance revenue.
--
-- Change log
--   2025-02-11  BT  First version for the January 2025 pack, replacing the ledger's own P&L report.
--   2025-04-09  BT  Storm Fennick: reinsurance shown as premium allocation and recoveries for the Board.
--   2026-01-14  BT  Period 13 shown on its own; year to date by window, not a second pass.
--
-- Caveats   The LIC is revalued at quarter ends (the IFRS 17 load), so claims incurred in the other months carry
--           paid and case movements only: read claims by quarter. 7000 and 8000 carry no portfolio.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @fy_first CHAR(7) = '2025-01';
DECLARE @fy_last  CHAR(7) = '2025-13';

-- 1. Each statement line by period, with the year to date and the chart's own mapping as a check.
WITH movement AS (
    SELECT jh.fiscal_period, a.account_code, a.ifrs_line,
           SUM(jl.credit_amount - jl.debit_amount) AS amount
    FROM gl.journal_line AS jl
    JOIN gl.journal_header AS jh ON jh.journal_id = jl.journal_id
    JOIN gl.account AS a ON a.account_code = jl.account_code
    WHERE jh.fiscal_period BETWEEN @fy_first AND @fy_last
      AND a.account_class IN (N'Income', N'Expense')
    GROUP BY jh.fiscal_period, a.account_code, a.ifrs_line
), mapped AS (
    SELECT m.fiscal_period, m.account_code, m.ifrs_line, m.amount,
           CASE
               WHEN m.account_code = '4000'                  THEN N'Insurance revenue'
               WHEN m.account_code BETWEEN '5000' AND '5399' THEN N'Insurance service expenses'
               WHEN m.account_code IN ('5500', '5600')       THEN N'Income or expenses from reinsurance contracts held'
               WHEN m.account_code = '6000'                  THEN N'Net investment income'
               WHEN m.account_code = '6100'                  THEN N'Insurance finance income or expenses'
               WHEN m.account_code = '6200'                  THEN N'Finance income or expenses from reinsurance contracts held'
               WHEN m.account_code = '7000'                  THEN N'Other operating expenses'
               WHEN m.account_code = '8000'                  THEN N'Income tax'
               ELSE N'UNMAPPED' END AS statement_line,
           CASE
               WHEN m.account_code BETWEEN '4000' AND '5699' THEN 1     -- insurance service result
               WHEN m.account_code BETWEEN '6000' AND '6299' THEN 2     -- net financial result
               WHEN m.account_code = '7000'                  THEN 3
               ELSE 4 END AS sort_key
    FROM movement AS m
)
SELECT fiscal_period, sort_key, statement_line,
       SUM(amount) AS amount,
       SUM(SUM(amount)) OVER (PARTITION BY statement_line ORDER BY fiscal_period
                              ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS year_to_date,
       SUM(CASE WHEN ISNULL(ifrs_line, N'') <> statement_line THEN 1 ELSE 0 END) AS chart_differences
FROM mapped
GROUP BY fiscal_period, sort_key, statement_line
ORDER BY fiscal_period, sort_key, statement_line;

-- 2. The pack's grid: the month's results and its combined ratio, period 13 included as its own row.
WITH monthly AS (
    SELECT jh.fiscal_period,
           SUM(CASE WHEN a.account_code = '4000' THEN jl.credit_amount - jl.debit_amount ELSE 0 END)                  AS insurance_revenue,
           SUM(CASE WHEN a.account_code BETWEEN '5000' AND '5399' THEN jl.credit_amount - jl.debit_amount ELSE 0 END) AS insurance_service_expenses,
           SUM(CASE WHEN a.account_code = '5000' THEN jl.credit_amount - jl.debit_amount ELSE 0 END)                  AS of_which_claims_incurred,
           SUM(CASE WHEN a.account_code IN ('5500', '5600') THEN jl.credit_amount - jl.debit_amount ELSE 0 END)       AS net_reinsurance_result,
           SUM(CASE WHEN a.account_code BETWEEN '6000' AND '6299' THEN jl.credit_amount - jl.debit_amount ELSE 0 END) AS net_financial_result,
           SUM(CASE WHEN a.account_code = '7000' THEN jl.credit_amount - jl.debit_amount ELSE 0 END)                  AS other_operating_expenses,
           SUM(CASE WHEN a.account_code = '8000' THEN jl.credit_amount - jl.debit_amount ELSE 0 END)                  AS income_tax
    FROM gl.journal_header AS jh
    JOIN gl.journal_line AS jl ON jl.journal_id = jh.journal_id
    JOIN gl.account AS a ON a.account_code = jl.account_code
    WHERE jh.fiscal_period BETWEEN @fy_first AND @fy_last
      AND a.account_class IN (N'Income', N'Expense')
    GROUP BY jh.fiscal_period
)
SELECT fiscal_period, insurance_revenue, insurance_service_expenses, of_which_claims_incurred, net_reinsurance_result,
       insurance_revenue + insurance_service_expenses + net_reinsurance_result                      AS insurance_service_result,
       net_financial_result,
       insurance_revenue + insurance_service_expenses + net_reinsurance_result
           + net_financial_result + other_operating_expenses                                        AS profit_before_tax,
       income_tax,
       CAST(-(insurance_service_expenses + net_reinsurance_result) / NULLIF(insurance_revenue, 0) AS DECIMAL(7, 4)) AS combined_ratio,
       CAST(-SUM(insurance_service_expenses + net_reinsurance_result) OVER (ORDER BY fiscal_period)
            / NULLIF(SUM(insurance_revenue) OVER (ORDER BY fiscal_period), 0) AS DECIMAL(7, 4))     AS combined_ratio_ytd
FROM monthly
ORDER BY fiscal_period;
