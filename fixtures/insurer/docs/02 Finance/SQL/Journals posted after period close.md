---
title: Journals posted after a period's close, FY2025
path: 02 Finance/SQL/Journals posted after period close.sql
render: sql
dialect: tsql
statement: select
author: Brian Treacy, Financial Controller
date: 2026-02-03
audience: Deirdre Folan, Head of Financial Reporting; Colm Ashby, Head of Internal Audit
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: journals posted to a period after that period was closed, FY2025
--
-- Purpose   The close discipline report for the Audit Committee's year-end pack: every journal whose posting date
--           falls after the close date of the fiscal period it was posted to, grouped by source system and by the
--           preparer's description, with how late, how large and what it touched.
-- Author    Brian Treacy, Financial Controller
-- Date      2026-02-03
-- Server    KMFIN01 (SQL Server), database KMFIN
-- Reads     gl.journal_header, gl.journal_line, gl.account
-- Question  Which journals reached a closed period, from which system and for what stated reason, and did any
--           of them move profit or loss after the month's figures had gone to the Board?
--
-- Rules     - Close dates are the finance calendar's: working day 5 for months, working day 8 for quarter ends
--             (the IFRS 17 load runs in between), 23 January 2026 for December and 27 February 2026 for the audit
--             adjustment period 2025-13. Bank holidays are taken out by hand in the calendar below.
--           - Late = posting_date after the close date. The ledger allows it because the period lock is opened
--             for interface reruns; that is the control gap this report measures.
--           - P&L impact = credit less debit on Income and Expense accounts: a late journal with none only
--             reclassified the balance sheet, which matters less to the reported result.
--           - Descriptions are grouped as the preparer typed them, trimmed and upper-cased, so that "Accrual
--             reversal" and "ACCRUAL REVERSAL " fall together.
--
-- Change log
--   2025-05-14  BT  First version, Q1 2025, after the Storm Fennick reserve journals reached March on 14 April.
--   2025-10-16  BT  Calendar to 2025-13; P&L impact column; grouped by description as well as source.
--   2026-02-03  BT  Year end: December closes on 23 January, after the LIC journal of 20 January.
--
-- Caveats   A rerun of an interface (CLM, IFRS17) after the close posts the whole day again with its reversal; the
--           pair nets to nil and shows here twice. Read the net amount before the count.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @fy_first CHAR(7) = '2025-01';
DECLARE @fy_last  CHAR(7) = '2025-13';

-- 1. Late journals, one row each, with the lines summed and the accounts touched.
WITH close_calendar AS (
    SELECT fiscal_period, CAST(close_date AS DATE) AS close_date
    FROM (VALUES ('2025-01', '2025-02-07'), ('2025-02', '2025-03-07'), ('2025-03', '2025-04-10'),
                 ('2025-04', '2025-05-08'), ('2025-05', '2025-06-09'), ('2025-06', '2025-07-10'),
                 ('2025-07', '2025-08-08'), ('2025-08', '2025-09-05'), ('2025-09', '2025-10-10'),
                 ('2025-10', '2025-11-07'), ('2025-11', '2025-12-05'), ('2025-12', '2026-01-23'),
                 ('2025-13', '2026-02-27')) AS v (fiscal_period, close_date)
), late AS (
    SELECT jh.journal_id, jh.fiscal_period, jh.posting_date, cc.close_date,
           ISNULL(jh.source_system, N'MANUAL')                       AS source_system,
           UPPER(LTRIM(RTRIM(jh.description)))                       AS description_key,
           DATEDIFF(DAY, cc.close_date, jh.posting_date)             AS days_late,
           COUNT(*)                                                  AS lines,
           SUM(jl.debit_amount)                                      AS debits,
           SUM(CASE WHEN a.account_class IN (N'Income', N'Expense')
                    THEN jl.credit_amount - jl.debit_amount ELSE 0 END) AS pnl_impact,
           MIN(a.account_code)                                       AS first_account,
           MAX(a.account_code)                                       AS last_account
    FROM gl.journal_header AS jh
    JOIN close_calendar AS cc ON cc.fiscal_period = jh.fiscal_period
    JOIN gl.journal_line AS jl ON jl.journal_id = jh.journal_id
    JOIN gl.account AS a ON a.account_code = jl.account_code
    WHERE jh.fiscal_period BETWEEN @fy_first AND @fy_last
      AND jh.posting_date > cc.close_date
    GROUP BY jh.journal_id, jh.fiscal_period, jh.posting_date, cc.close_date, jh.source_system, jh.description
)
SELECT source_system, description_key,
       COUNT(*)                                                      AS journals,
       SUM(lines)                                                    AS lines,
       MIN(fiscal_period)                                            AS first_period,
       MAX(fiscal_period)                                            AS last_period,
       MAX(days_late)                                                AS most_days_late,
       CAST(AVG(CAST(days_late AS DECIMAL(9, 2))) AS DECIMAL(9, 1))  AS average_days_late,
       SUM(debits)                                                   AS gross_debits,
       SUM(pnl_impact)                                               AS pnl_impact,
       SUM(CASE WHEN pnl_impact <> 0 THEN 1 ELSE 0 END)              AS journals_moving_pnl,
       STRING_AGG(CAST(journal_id AS VARCHAR(20)), ', ') WITHIN GROUP (ORDER BY journal_id) AS journal_ids
FROM late
GROUP BY ROLLUP (source_system, description_key)
ORDER BY GROUPING(source_system), source_system, GROUPING(description_key), SUM(debits) DESC;

-- 2. The same by period: how many journals each close let through, and what share of the period's journals.
WITH close_calendar AS (
    SELECT fiscal_period, CAST(close_date AS DATE) AS close_date
    FROM (VALUES ('2025-01', '2025-02-07'), ('2025-02', '2025-03-07'), ('2025-03', '2025-04-10'),
                 ('2025-04', '2025-05-08'), ('2025-05', '2025-06-09'), ('2025-06', '2025-07-10'),
                 ('2025-07', '2025-08-08'), ('2025-08', '2025-09-05'), ('2025-09', '2025-10-10'),
                 ('2025-10', '2025-11-07'), ('2025-11', '2025-12-05'), ('2025-12', '2026-01-23'),
                 ('2025-13', '2026-02-27')) AS v (fiscal_period, close_date)
)
SELECT jh.fiscal_period, cc.close_date,
       COUNT(DISTINCT jh.journal_id)                                                        AS journals,
       COUNT(DISTINCT CASE WHEN jh.posting_date > cc.close_date THEN jh.journal_id END)     AS late_journals,
       CAST(COUNT(DISTINCT CASE WHEN jh.posting_date > cc.close_date THEN jh.journal_id END) * 1.0
            / NULLIF(COUNT(DISTINCT jh.journal_id), 0) AS DECIMAL(6, 4))                    AS late_share,
       SUM(CASE WHEN jh.posting_date > cc.close_date THEN jl.debit_amount ELSE 0 END)       AS late_debits
FROM gl.journal_header AS jh
JOIN gl.journal_line AS jl ON jl.journal_id = jh.journal_id
JOIN close_calendar AS cc ON cc.fiscal_period = jh.fiscal_period
GROUP BY jh.fiscal_period, cc.close_date
ORDER BY jh.fiscal_period;
