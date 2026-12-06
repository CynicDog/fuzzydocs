---
title: Manual journals review, FY2025
path: 02 Finance/SQL/Manual journals review FY2025.sql
render: sql
dialect: tsql
statement: select
author: Brian Treacy, Financial Controller
date: 2026-01-26
audience: Declan Moynihan, Chief Financial Officer; the external auditors
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: manual journals of FY2025 above the review threshold, with their lines and accounts
-- and the risk characteristics the auditors test
--
-- Purpose   The year-end population of manual journals for the CFO's review and the external auditors' journal
--           entry testing: every journal not posted by a source system interface whose debits reach the
--           threshold, line by line with its accounts, each flagged for the characteristics that make a journal
--           worth a second look. The second result is the same population summed by account.
-- Author    Brian Treacy, Financial Controller
-- Date      2026-01-26
-- Server    KMFIN01 (SQL Server), database KMFIN
-- Reads     gl.journal_header, gl.journal_line, gl.account
-- Question  Which manual journals of FY2025 above €100,000 touched which accounts, and which of them carry the
--           marks of a journal that needs support: period 13, a weekend, round sums, the insurance liabilities,
--           equity, or a description that says correction?
--
-- Rules     - Manual: source_system empty, NULL or MANUAL. Interfaces (PAS, LARCH, CLM, IFRS17, RI, INV, AP,
--             PAYROLL) are reconciled elsewhere and are out of this population.
--           - Threshold on the journal's total debits, not on a line: a large journal of small lines is in.
--           - Flags: P13 audit adjustment period; WKD posted on a Saturday or Sunday (by day count from
--             1 January 1900, a Monday, so the server's DATEFIRST does not matter); RND every line a multiple of
--             €1,000; TP touches 2100, 2200 or 1300 (estimates under IFRS 17, the most judgemental balances);
--             EQ touches equity (3000 to 3999), which only the year-end closing journal should; TXT a description
--             with correct, reclass, reverse or adjust in it; UNB debits not equal to credits.
--
-- Change log
--   2025-01-27  BT  First version for the FY2024 audit, threshold €250,000.
--   2025-07-29  BT  Half year: threshold down to €100,000 at the Audit Committee's request; TP and EQ flags.
--   2026-01-26  BT  FY2025: weekend test independent of DATEFIRST; account summary added.
--
-- Caveats   Storm Fennick's early reserve journals were keyed by hand in February before the claims interface
--           caught up; they will show with TP and are supported by the storm desk's advice.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @threshold DECIMAL(18, 2) = 100000.00;
DECLARE @fy_first  CHAR(7)        = '2025-01';
DECLARE @fy_last   CHAR(7)        = '2025-13';

-- 1. The population, line by line, with the journal's flags.
WITH manual_journal AS (
    SELECT jh.journal_id, jh.posting_date, jh.fiscal_period, jh.description,
           SUM(jl.debit_amount)                                                        AS journal_debits,
           SUM(jl.credit_amount)                                                       AS journal_credits,
           COUNT(*)                                                                    AS lines,
           MIN(CASE WHEN (jl.debit_amount + jl.credit_amount) % 1000 = 0 THEN 1 ELSE 0 END) AS all_round,
           MAX(CASE WHEN a.account_code IN ('1300', '2100', '2200') THEN 1 ELSE 0 END)  AS touches_tp,
           MAX(CASE WHEN a.account_code BETWEEN '3000' AND '3999' THEN 1 ELSE 0 END)    AS touches_equity
    FROM gl.journal_header AS jh
    JOIN gl.journal_line AS jl ON jl.journal_id = jh.journal_id
    JOIN gl.account AS a ON a.account_code = jl.account_code
    WHERE jh.fiscal_period BETWEEN @fy_first AND @fy_last
      AND (jh.source_system IS NULL OR LTRIM(RTRIM(jh.source_system)) IN (N'', N'MANUAL'))
    GROUP BY jh.journal_id, jh.posting_date, jh.fiscal_period, jh.description
    HAVING SUM(jl.debit_amount) >= @threshold
), flagged AS (
    SELECT mj.journal_id, mj.posting_date, mj.fiscal_period, mj.description, mj.journal_debits, mj.lines,
           CONCAT_WS(N' ',
               CASE WHEN mj.fiscal_period = '2025-13' THEN N'P13' END,
               CASE WHEN DATEDIFF(DAY, '19000101', mj.posting_date) % 7 >= 5 THEN N'WKD' END,
               CASE WHEN mj.all_round = 1 THEN N'RND' END,
               CASE WHEN mj.touches_tp = 1 THEN N'TP' END,
               CASE WHEN mj.touches_equity = 1 THEN N'EQ' END,
               CASE WHEN mj.description LIKE N'%correct%' OR mj.description LIKE N'%reclass%'
                      OR mj.description LIKE N'%revers%' OR mj.description LIKE N'%adjust%' THEN N'TXT' END,
               CASE WHEN mj.journal_debits <> mj.journal_credits THEN N'UNB' END) AS flags
    FROM manual_journal AS mj
)
SELECT f.journal_id, f.posting_date, f.fiscal_period, f.description, f.journal_debits, f.flags,
       jl.line_no, a.account_code, a.account_name, a.account_class, jl.portfolio_code,
       jl.debit_amount, jl.credit_amount, jl.currency_code,
       CASE WHEN a.account_class IN (N'Income', N'Expense') THEN jl.credit_amount - jl.debit_amount ELSE 0 END AS pnl_effect
FROM flagged AS f
JOIN gl.journal_line AS jl ON jl.journal_id = f.journal_id
JOIN gl.account AS a ON a.account_code = jl.account_code
ORDER BY LEN(f.flags) DESC, f.journal_debits DESC, f.journal_id, jl.line_no;

-- 2. By account: how much of each account's year came through manual journals of any size.
SELECT a.account_code, a.account_name, a.account_class,
       COUNT(DISTINCT CASE WHEN m.is_manual = 1 THEN jl.journal_id END)                     AS manual_journals,
       SUM(CASE WHEN m.is_manual = 1 THEN jl.debit_amount + jl.credit_amount ELSE 0 END)     AS manual_turnover,
       SUM(jl.debit_amount + jl.credit_amount)                                              AS total_turnover,
       CAST(SUM(CASE WHEN m.is_manual = 1 THEN jl.debit_amount + jl.credit_amount ELSE 0 END)
            / NULLIF(SUM(jl.debit_amount + jl.credit_amount), 0) AS DECIMAL(6, 4))          AS manual_share
FROM gl.journal_line AS jl
JOIN (SELECT jh.journal_id,
             CASE WHEN jh.source_system IS NULL OR LTRIM(RTRIM(jh.source_system)) IN (N'', N'MANUAL') THEN 1 ELSE 0 END AS is_manual
      FROM gl.journal_header AS jh
      WHERE jh.fiscal_period BETWEEN @fy_first AND @fy_last) AS m ON m.journal_id = jl.journal_id
JOIN gl.account AS a ON a.account_code = jl.account_code
GROUP BY a.account_code, a.account_name, a.account_class
HAVING SUM(CASE WHEN m.is_manual = 1 THEN 1 ELSE 0 END) > 0
ORDER BY manual_share DESC, a.account_code;
