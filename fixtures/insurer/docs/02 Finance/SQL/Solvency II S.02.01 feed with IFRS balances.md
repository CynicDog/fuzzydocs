---
title: Solvency II S.02.01.02 feed with the IFRS balance each row starts from
path: 02 Finance/SQL/Solvency II S.02.01 feed with IFRS balances.sql
render: sql
dialect: tsql
statement: select
author: Aisling Grennan, Regulatory Reporting Analyst
date: 2026-03-17
audience: Deirdre Folan, Head of Financial Reporting; Dr Padraig Lennon, Head of Actuarial Function
facts:
  - solvency.2025.balanceSheet
  - balanceSheet.2025
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: the S.02.01.02 balance sheet feed (sii.qrt_s0201) listed with the IFRS ledger balance
-- each row starts from, and the valuation adjustment between them, 31 December 2025
--
-- Purpose   The SFCR's "valuation for solvency purposes" section explains, class by class, how the Solvency II
--           value differs from the financial statements. This lists every row of the feed beside its IFRS
--           balance from the ledger and the difference, which is the starting point of that explanation and of
--           the reconciliation the auditors of the SFCR ask for.
-- Author    Aisling Grennan, Regulatory Reporting Analyst, Financial Reporting (Deirdre Folan's team)
-- Date      2026-03-17
-- Server    KMFIN01 (SQL Server), database KMFIN
-- Reads     sii.qrt_s0201, gl.journal_line, gl.journal_header, gl.account
-- Question  For each S.02.01.02 row, what is the IFRS balance it is built from, and how large is the valuation
--           adjustment to the Solvency II value?
--
-- Mapping   Row to ledger accounts (column C0010 Solvency II value, thousands of euro):
--             R0030 1500 intangibles: nil under Solvency II unless separable with an active market
--                   (Delegated Regulation (EU) 2015/35, Article 12), so the whole balance is an adjustment
--             R0060 1600   R0070 1100 and 1150   R0130 1100   R0180 1150   R0410 1000   R0420 1800
--             R0140 and R0150 split 1100 between government and corporate bonds; the ledger holds one
--                   account, so the IFRS column is left empty for them and R0130 carries the comparison
--             R0270 to R0290 1300 reinsurance contract assets (IFRS 17) against the reinsurance recoverables
--             R0510, R0520 2100 and 2200 (IFRS 17 LRC and LIC) against the technical provisions; R0540 and
--                   R0550 (best estimate, risk margin) have no ledger counterpart
--             R0810 2700 lease liabilities   R0880 2600   R0780 deferred tax: no ledger account (nil in IFRS)
--             R0500, R0900, R1000 totals: all Asset accounts, all Liability accounts, and their difference
--           Ledger balances at 31 December 2025 after period 13, signs: assets debit less credit, liabilities
--           credit less debit, both positive.
--
-- Change log
--   2025-03-18  AG  First version for the FY2024 SFCR.
--   2026-03-17  AG  FY2025: intangibles grown with Project Larch capitalisation; R0140 and R0150 left unmapped.
--
-- Caveats   The technical provisions differ from the IFRS 17 liabilities by more than measurement: Solvency II
--           best estimate counts future premiums within contract boundaries, IFRS 17 under the premium allocation
--           approach does not. The adjustment here is a total, not an analysis.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @reporting_date DATE = DATEFROMPARTS(2025, 12, 31);

WITH row_map AS (
    SELECT row_code, account_code
    FROM (VALUES ('R0030', '1500'), ('R0060', '1600'), ('R0070', '1100'), ('R0070', '1150'), ('R0130', '1100'),
                 ('R0180', '1150'), ('R0270', '1300'), ('R0280', '1300'), ('R0290', '1300'), ('R0410', '1000'),
                 ('R0420', '1800'), ('R0510', '2100'), ('R0510', '2200'), ('R0520', '2100'), ('R0520', '2200'),
                 ('R0810', '2700'), ('R0880', '2600')) AS v (row_code, account_code)
), balance AS (
    SELECT a.account_code, a.account_name, a.account_class,
           SUM(CASE WHEN a.account_class = N'Asset' THEN jl.debit_amount - jl.credit_amount
                    ELSE jl.credit_amount - jl.debit_amount END) AS balance_eur
    FROM gl.journal_line AS jl
    JOIN gl.journal_header AS jh ON jh.journal_id = jl.journal_id
    JOIN gl.account AS a ON a.account_code = jl.account_code
    WHERE jh.fiscal_period <= '2025-13'
      AND a.account_class IN (N'Asset', N'Liability')
    GROUP BY a.account_code, a.account_name, a.account_class
), ifrs_by_row AS (
    SELECT m.row_code, SUM(b.balance_eur) AS ifrs_eur,
           STRING_AGG(b.account_code, N' + ') WITHIN GROUP (ORDER BY b.account_code) AS accounts
    FROM row_map AS m
    JOIN balance AS b ON b.account_code = m.account_code
    GROUP BY m.row_code
    UNION ALL
    SELECT 'R0500', SUM(balance_eur), N'all Asset accounts' FROM balance WHERE account_class = N'Asset'
    UNION ALL
    SELECT 'R0900', SUM(balance_eur), N'all Liability accounts' FROM balance WHERE account_class = N'Liability'
    UNION ALL
    SELECT 'R1000', SUM(CASE WHEN account_class = N'Asset' THEN balance_eur ELSE -balance_eur END), N'R0500 less R0900'
    FROM balance
)
SELECT s.row_code, s.solvency_ii_value_eur_k,
       ib.accounts,
       CAST(ROUND(ib.ifrs_eur / 1000.0, 0) AS DECIMAL(18, 0))                              AS ifrs_value_eur_k,
       s.solvency_ii_value_eur_k - CAST(ROUND(ib.ifrs_eur / 1000.0, 0) AS DECIMAL(18, 0))  AS valuation_adjustment_eur_k,
       CASE
           WHEN s.row_code = 'R0030'                    THEN N'Intangibles at nil (Article 12)'
           WHEN s.row_code IN ('R0270', 'R0280', 'R0290') THEN N'Recoverables on SII basis, counterparty default adjusted'
           WHEN s.row_code IN ('R0510', 'R0520')        THEN N'Best estimate plus risk margin against IFRS 17 LRC and LIC'
           WHEN s.row_code IN ('R0540', 'R0550')        THEN N'No IFRS counterpart'
           WHEN s.row_code = 'R0780'                    THEN N'Deferred tax on the valuation differences'
           WHEN s.row_code IN ('R0140', 'R0150')        THEN N'Split of 1100 by holding, compared at R0130'
           WHEN ib.row_code IS NULL                     THEN N'Not mapped'
           ELSE N'Same basis: fair value or carrying amount' END                           AS basis
FROM sii.qrt_s0201 AS s
LEFT JOIN ifrs_by_row AS ib ON ib.row_code = s.row_code
WHERE s.reporting_date = @reporting_date
ORDER BY s.row_code;

-- The template's totals hold: excess of assets over liabilities (R1000) = total assets less total liabilities.
SELECT a.solvency_ii_value_eur_k AS total_assets_k, l.solvency_ii_value_eur_k AS total_liabilities_k,
       e.solvency_ii_value_eur_k AS excess_k,
       a.solvency_ii_value_eur_k - l.solvency_ii_value_eur_k - e.solvency_ii_value_eur_k AS difference_k
FROM sii.qrt_s0201 AS a
JOIN sii.qrt_s0201 AS l ON l.reporting_date = a.reporting_date AND l.row_code = 'R0900'
JOIN sii.qrt_s0201 AS e ON e.reporting_date = a.reporting_date AND e.row_code = 'R1000'
WHERE a.reporting_date = @reporting_date AND a.row_code = 'R0500';
