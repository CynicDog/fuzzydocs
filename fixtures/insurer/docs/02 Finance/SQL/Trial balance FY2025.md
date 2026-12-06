---
title: Trial balance at 31 December 2025
path: 02 Finance/SQL/Trial balance FY2025.sql
render: sql
dialect: tsql
author: Brian Treacy, Financial Controller
date: 2026-01-09
audience: Deirdre Folan, Head of Financial Reporting; the finance team; external audit
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: trial balance at 31 December 2025, with its checks and the IFRS 17 statement mapping
--
-- Purpose   The year-end trial balance from the general ledger: debits, credits and balance by account, the
--           check that it nets to zero, the check that every journal balances, and the mapping of each account to
--           its line in the IFRS 17 statements (financial position and profit or loss) from which the FY2025
--           accounts are drafted.
-- Author    Brian Treacy, Financial Controller
-- Date      2026-01-09
-- Server    KMFIN01 (SQL Server), database KMFIN
-- Sources   gl.journal_line, gl.journal_header, gl.account
-- Writes    Nothing: #tb only, for the session
--
-- Rules     - Balance sheet accounts (classes Asset, Liability, Equity): every posting to 31 December 2025.
--           - Profit or loss accounts (Income, Expense): the FY2025 periods only, 2025-01 to 2025-12 and the
--             audit adjustment period 2025-13 (dated 31 December). The FY2024 closing journal moved the 2024 result
--             to retained earnings (3200), so 3200 is the opening balance after the dividend.
--           - Balance = debit less credit: assets and expenses positive, liabilities, equity and income negative.
--           - The statement lines are the ones IAS 1 paragraph 82 (as amended by IFRS 17) asks for: insurance
--             revenue, insurance service expenses, income or expenses from reinsurance contracts held, insurance
--             finance income or expenses, and finance income or expenses from reinsurance contracts held. The
--             LRC and LIC (2100, 2200) present together as insurance contract liabilities.
--
-- Change log
--   2025-01-10  BT  First version for the FY2024 close, replacing the ledger's own TB report (it ignored period 13).
--   2025-07-08  BT  Journal balance check added after an unbalanced IFRS 17 interface journal in May.
--   2026-01-09  BT  FY2025: mapping held here and compared with gl.account.ifrs_line, which drifted when 6200
--                   was added for reinsurance finance income.
--
-- Caveats   Run after the LIC journal of 20 January is posted for the final TB; this run of 9 January is the
--           pre-close TB and carries the Q3 LIC.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @period_end DATE    = DATEFROMPARTS(2025, 12, 31);
DECLARE @fy_first   CHAR(7) = '2025-01';
DECLARE @fy_last    CHAR(7) = '2025-13';

-- 1. Postings by account, under the balance sheet and profit or loss rules.
DROP TABLE IF EXISTS #tb;
SELECT a.account_code, a.account_name, a.account_class, a.ifrs_line,
       SUM(jl.debit_amount)                         AS debit_total,
       SUM(jl.credit_amount)                        AS credit_total,
       SUM(jl.debit_amount - jl.credit_amount)      AS balance
INTO #tb
FROM gl.journal_line AS jl
JOIN gl.journal_header AS jh ON jh.journal_id = jl.journal_id
JOIN gl.account AS a ON a.account_code = jl.account_code
WHERE jh.posting_date <= @period_end
  AND (a.account_class IN ('Asset', 'Liability', 'Equity')
       OR jh.fiscal_period BETWEEN @fy_first AND @fy_last)
GROUP BY a.account_code, a.account_name, a.account_class, a.ifrs_line;

-- 2. The trial balance, debit and credit balance columns as the auditors take it.
SELECT account_code, account_name, account_class,
       IIF(balance > 0, balance, 0)   AS debit_balance,
       IIF(balance < 0, -balance, 0)  AS credit_balance
FROM #tb
ORDER BY account_code;

-- 3. Checks. (a) The TB nets to zero; (b) every journal of the year balances; (c) no line on an account missing
--    from the chart (the join above would drop it silently).
DECLARE @net DECIMAL(18, 2) = (SELECT SUM(balance) FROM #tb);
IF ABS(@net) >= 0.01
    THROW 50301, 'Trial balance does not net to zero at 31 December 2025', 1;

SELECT jh.journal_id, jh.posting_date, jh.fiscal_period, jh.source_system, jh.description,
       SUM(jl.debit_amount) AS debits, SUM(jl.credit_amount) AS credits
FROM gl.journal_header AS jh
JOIN gl.journal_line AS jl ON jl.journal_id = jh.journal_id
WHERE jh.fiscal_period BETWEEN @fy_first AND @fy_last
GROUP BY jh.journal_id, jh.posting_date, jh.fiscal_period, jh.source_system, jh.description
HAVING SUM(jl.debit_amount) <> SUM(jl.credit_amount);

SELECT jl.account_code, COUNT(*) AS lines, SUM(jl.debit_amount - jl.credit_amount) AS amount
FROM gl.journal_line AS jl
LEFT JOIN gl.account AS a ON a.account_code = jl.account_code
WHERE a.account_code IS NULL
GROUP BY jl.account_code;

-- 4. IFRS 17 statement mapping. The mapping is held here, by account range, and compared with the chart's
--    ifrs_line: a difference is either a chart error or a new account, and both need a decision before the
--    accounts are drafted. Signs flipped so that the statements read as they are presented.
WITH mapped AS (
    SELECT t.account_code, t.account_name, t.ifrs_line, t.balance, m.statement, m.statement_line, m.sort_key
    FROM #tb AS t
    CROSS APPLY (SELECT
        CASE WHEN t.account_code < '4000' THEN 'Financial position' ELSE 'Profit or loss' END AS statement,
        CASE
            WHEN t.account_code = '1000'                  THEN 'Cash and cash equivalents'
            WHEN t.account_code IN ('1100', '1150')       THEN 'Financial investments'
            WHEN t.account_code = '1300'                  THEN 'Reinsurance contract assets'
            WHEN t.account_code = '1500'                  THEN 'Intangible assets'
            WHEN t.account_code = '1600'                  THEN 'Property, equipment and right-of-use assets'
            WHEN t.account_code = '1800'                  THEN 'Other assets'
            WHEN t.account_code IN ('2100', '2200')       THEN 'Insurance contract liabilities'
            WHEN t.account_code IN ('2600', '2700')       THEN 'Other liabilities, including leases'
            WHEN t.account_code BETWEEN '3000' AND '3999' THEN 'Equity'
            WHEN t.account_code = '4000'                  THEN 'Insurance revenue'
            WHEN t.account_code BETWEEN '5000' AND '5399' THEN 'Insurance service expenses'
            WHEN t.account_code IN ('5500', '5600')       THEN 'Income or expenses from reinsurance contracts held'
            WHEN t.account_code = '6000'                  THEN 'Net investment income'
            WHEN t.account_code = '6100'                  THEN 'Insurance finance income or expenses'
            WHEN t.account_code = '6200'                  THEN 'Finance income or expenses from reinsurance contracts held'
            WHEN t.account_code = '7000'                  THEN 'Other operating expenses'
            WHEN t.account_code = '8000'                  THEN 'Income tax'
            ELSE 'UNMAPPED' END AS statement_line,
        LEFT(t.account_code, 2) AS sort_key) AS m
)
SELECT statement, statement_line,
       SUM(CASE WHEN statement = 'Financial position' AND account_code < '2000' THEN balance ELSE -balance END) AS amount,
       STRING_AGG(account_code, ', ') WITHIN GROUP (ORDER BY account_code) AS accounts,
       SUM(CASE WHEN ISNULL(ifrs_line, '') <> statement_line THEN 1 ELSE 0 END) AS chart_differences
FROM mapped
GROUP BY ROLLUP (statement, statement_line)
ORDER BY statement, MIN(sort_key), statement_line;

-- 5. The two results the CFO looks at first: the insurance service result and profit before tax.
SELECT -SUM(CASE WHEN account_code BETWEEN '4000' AND '5399' THEN balance ELSE 0 END)                  AS insurance_service_result,
       -SUM(CASE WHEN account_code IN ('5500', '5600') THEN balance ELSE 0 END)                         AS net_reinsurance_result,
       -SUM(CASE WHEN account_code BETWEEN '6000' AND '6299' THEN balance ELSE 0 END)                   AS net_financial_result,
       -SUM(CASE WHEN account_code BETWEEN '4000' AND '7999' THEN balance ELSE 0 END)                   AS profit_before_tax
FROM #tb;
