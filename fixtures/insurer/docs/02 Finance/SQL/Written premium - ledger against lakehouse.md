---
title: Written premium by month and portfolio, the ledger against the lakehouse
path: 02 Finance/SQL/Written premium - ledger against lakehouse.sql
render: sql
dialect: tsql
statement: select
author: Ciara Nolan, Financial Reporting Analyst
date: 2025-10-08
audience: Deirdre Folan, Head of Financial Reporting; Shane Mullarkey, Data Governance Lead
facts:
  - grossWrittenPremium.byMonth2025
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: gross written premium by month and portfolio, the general ledger against the
-- lakehouse's premium transactions, January to September 2025
--
-- Purpose   The premium reconciliation between the two places the business reads written premium from: the
--           ledger (account 2100, posted by the policy systems' interfaces) and the lakehouse's conformed premium
--           transactions (silver.premium_transaction, from the legacy system and Larch), which feed the
--           underwriting MI. Run for Q3, as Larch's migration batches moved policies across in the quarter.
-- Author    Ciara Nolan, Financial Reporting Analyst, Financial Reporting (Deirdre Folan's team)
-- Date      2025-10-08
-- Server    KMFIN01 (SQL Server), database KMFIN; the lakehouse read through the linked server KMDW01
-- Reads     gl.journal_line, gl.journal_header, gl.account, KMDW01.spark_catalog.silver.premium_transaction,
--           KMDW01.spark_catalog.silver.policy
-- Question  Does the ledger's written premium agree with the lakehouse's premium transactions, by month, by
--           portfolio and by the system that wrote it?
--
-- Accounting
--   - Ledger written premium: 2100 credits less debits from journals of the policy systems (source_system PAS
--     or LARCH), by fiscal period. Under the premium allocation approach premium written is added to the LRC
--     and released as insurance revenue over coverage (IFRS 17 paragraph 55); it is not revenue itself.
--   - Lakehouse: gross_written_premium by transaction date, all transaction types (new business, renewal,
--     mid-term adjustment, cancellation; cancellations negative). Portfolio is the policy's line of business.
--   - Both exclude the 3% levy and the Insurance Compensation Fund contribution, which the ledger holds on
--     other liabilities and the lakehouse in its own column (shown for information).
--
-- Change log
--   2025-05-07  CN  First version for Q1: totals by month.
--   2025-10-08  CN  By portfolio, and by source system after the Larch migration batches of August.
--
-- Caveats   A transaction keyed on the last day of a month can reach the ledger in the next period if the
--           interface misses its run; such differences reverse the month after and the cumulative column shows
--           it. A policy migrated to Larch keeps its legacy transactions under PAS in both places.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @first_date DATE = DATEFROMPARTS(2025, 1, 1);
DECLARE @last_date  DATE = DATEFROMPARTS(2025, 9, 30);

-- 1. Month by portfolio.
WITH period_spine AS (
    SELECT fiscal_period
    FROM (VALUES ('2025-01'), ('2025-02'), ('2025-03'), ('2025-04'), ('2025-05'), ('2025-06'),
                 ('2025-07'), ('2025-08'), ('2025-09')) AS v (fiscal_period)
), portfolio AS (
    SELECT portfolio_code FROM (VALUES ('MOT'), ('HHD'), ('COM'), ('LIA'), ('MAR')) AS v (portfolio_code)
), ledger AS (
    SELECT jh.fiscal_period, jl.portfolio_code, SUM(jl.credit_amount - jl.debit_amount) AS written_eur
    FROM gl.journal_line AS jl
    JOIN gl.journal_header AS jh ON jh.journal_id = jl.journal_id
    JOIN gl.account AS a ON a.account_code = jl.account_code
    WHERE a.account_code = '2100' AND jh.source_system IN (N'PAS', N'LARCH')
      AND jh.fiscal_period BETWEEN '2025-01' AND '2025-09'
    GROUP BY jh.fiscal_period, jl.portfolio_code
), lakehouse AS (
    SELECT FORMAT(pt.transaction_date, 'yyyy-MM') AS fiscal_period, po.line_of_business,
           SUM(pt.gross_written_premium)                                                      AS written_eur,
           SUM(CASE WHEN pt.transaction_type IN ('NB', 'RN') THEN pt.gross_written_premium ELSE 0 END) AS new_and_renewal_eur,
           SUM(CASE WHEN pt.transaction_type IN ('MA', 'CN') THEN pt.gross_written_premium ELSE 0 END) AS adjustments_eur,
           SUM(pt.levy)                                                                       AS levy_eur
    FROM KMDW01.spark_catalog.silver.premium_transaction AS pt
    JOIN KMDW01.spark_catalog.silver.policy AS po ON po.policy_number = pt.policy_number AND po.term_seq = pt.term_seq
    WHERE pt.transaction_date BETWEEN @first_date AND @last_date
    GROUP BY FORMAT(pt.transaction_date, 'yyyy-MM'), po.line_of_business
)
SELECT s.fiscal_period, pf.portfolio_code,
       ISNULL(g.written_eur, 0) AS ledger_eur,
       ISNULL(l.written_eur, 0) AS lakehouse_eur, l.new_and_renewal_eur, l.adjustments_eur, l.levy_eur,
       ISNULL(g.written_eur, 0) - ISNULL(l.written_eur, 0) AS difference_eur,
       SUM(ISNULL(g.written_eur, 0) - ISNULL(l.written_eur, 0))
           OVER (PARTITION BY pf.portfolio_code ORDER BY s.fiscal_period
                 ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)  AS cumulative_difference_eur,
       CAST((ISNULL(g.written_eur, 0) - ISNULL(l.written_eur, 0)) / NULLIF(l.written_eur, 0) AS DECIMAL(9, 5)) AS difference_pct
FROM period_spine AS s
CROSS JOIN portfolio AS pf
LEFT JOIN ledger AS g ON g.fiscal_period = s.fiscal_period AND g.portfolio_code = pf.portfolio_code
LEFT JOIN lakehouse AS l ON l.fiscal_period = s.fiscal_period AND l.line_of_business = pf.portfolio_code
ORDER BY pf.portfolio_code, s.fiscal_period;

-- 2. Year to date by portfolio and the system that wrote the premium: the Larch migration's check.
WITH ledger_ytd AS (
    SELECT jl.portfolio_code, jh.source_system, SUM(jl.credit_amount - jl.debit_amount) AS written_eur
    FROM gl.journal_line AS jl
    JOIN gl.journal_header AS jh ON jh.journal_id = jl.journal_id
    WHERE jl.account_code = '2100' AND jh.source_system IN (N'PAS', N'LARCH')
      AND jh.fiscal_period BETWEEN '2025-01' AND '2025-09'
    GROUP BY jl.portfolio_code, jh.source_system
), lakehouse_ytd AS (
    SELECT po.line_of_business, po.source_system, SUM(pt.gross_written_premium) AS written_eur,
           COUNT(DISTINCT pt.policy_number) AS policies
    FROM KMDW01.spark_catalog.silver.premium_transaction AS pt
    JOIN KMDW01.spark_catalog.silver.policy AS po ON po.policy_number = pt.policy_number AND po.term_seq = pt.term_seq
    WHERE pt.transaction_date BETWEEN @first_date AND @last_date
    GROUP BY po.line_of_business, po.source_system
)
SELECT COALESCE(g.portfolio_code, l.line_of_business) AS portfolio_code,
       COALESCE(g.source_system, l.source_system)     AS source_system,
       g.written_eur AS ledger_eur, l.written_eur AS lakehouse_eur, l.policies,
       ISNULL(g.written_eur, 0) - ISNULL(l.written_eur, 0) AS difference_eur
FROM ledger_ytd AS g
FULL OUTER JOIN lakehouse_ytd AS l ON l.line_of_business = g.portfolio_code AND l.source_system = g.source_system
ORDER BY portfolio_code, source_system;
