---
title: Solvency II S.05.01.02 feed, 31 December 2025
path: 02 Finance/SQL/Solvency II S.05.01 feed 2025.sql
render: sql
dialect: tsql
author: Aisling Grennan, Regulatory Reporting Analyst
date: 2026-03-10
audience: Deirdre Folan, Head of Financial Reporting; Dr Padraig Lennon, Head of Actuarial Function
facts:
  - premiumsClaimsExpensesByLob.2025.motorVehicleLiabilityShareOfMotorPremium
  - premiumsClaimsExpensesByLob.2025.motorVehicleLiabilityShareOfMotorClaims
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: Solvency II template S.05.01.02 (premiums, claims and expenses by line of business),
-- feed for the annual QRTs and the SFCR at 31 December 2025
--
-- Purpose   Fill sii.qrt_s0501 for the reporting date from the general ledger (written and earned premium, claims
--           incurred, expenses) and the reinsurance ledger (reinsurers' share), by Solvency II line of business,
--           in thousands of euro (Implementing Regulation (EU) 2023/895), direct business only.
-- Author    Aisling Grennan, Regulatory Reporting Analyst, Financial Reporting (Deirdre Folan's team)
-- Date      2026-03-10
-- Server    KMFIN01 (SQL Server), database KMFIN
-- Sources   gl.journal_line, gl.journal_header, gl.account; ri.treaty, ri.recovery
-- Target    sii.qrt_s0501 (the reporting date's rows replaced)
--
-- Mapping   Portfolio to line of business (Delegated Regulation (EU) 2015/35, Annex I) and S.05.01.02 column:
--             MOT  line 4 motor vehicle liability C0040 and line 5 other motor C0050, split below
--             MAR  line 6 marine, aviation and transport C0060
--             HHD, COM  line 7 fire and other damage to property C0070
--             LIA  line 8 general liability C0080
--           Motor is one portfolio in the ledger. Premium (and expenses, which follow premium) is split by the
--           third-party liability element of the rating engine's premium, 55%; claims by the liability share of
--           motor incurred from the claims system (bodily injury and third-party property), 67.74%.
--           Rows: R0110 written gross (account 2100 credits from the policy systems), R0140 reinsurers' share
--           written (treaty premiums and reinstatement premiums), R0210 earned gross (4000), R0240 reinsurers'
--           share earned, R0310 claims incurred gross (5000), R0340 reinsurers' share of claims (recoveries
--           advised in the year, re-advices down included), R0550 expenses incurred (5100, 5200, 5300). Net rows
--           R0200, R0300 and R0400 are computed, never keyed. Premiums exclude the levy and the Insurance
--           Compensation Fund contribution, as the template requires; the ledger holds them on other accounts.
--
-- Change log
--   2025-03-06  AG  First version for the FY2024 QRTs, replacing the spreadsheet build.
--   2025-05-20  AG  Reinstatement premiums added to R0140 and R0240 (Storm Fennick; nil in 2024).
--   2026-03-10  AG  FY2025: treaties mapped by family (CAT, PRX, MXL, LXL, MQS) so that re-advices on earlier
--                   years' treaties land in their line; totals column C0200 rounded from the unrounded sum.
--
-- Caveats   Rounding: each cell is rounded on its own, so lines may not add to C0200 by a thousand; the total is
--           rounded from the euro amounts, as the template's validations expect. Non-attributable expenses
--           (account 7000) are outside the technical account and not in R0550.
-- =====================================================================================================================

SET NOCOUNT ON;
SET XACT_ABORT ON;

DECLARE @reporting_date DATE = DATEFROMPARTS(2025, 12, 31);
DECLARE @year_start     DATE = DATEFROMPARTS(YEAR(@reporting_date), 1, 1);

-- 1. Portfolio to column, with the motor split (premium share for premiums and expenses, claims share for claims).
DROP TABLE IF EXISTS #lob_map;
CREATE TABLE #lob_map (portfolio_code CHAR(3) NOT NULL, column_code CHAR(5) NOT NULL,
                       premium_share DECIMAL(6, 4) NOT NULL, claims_share DECIMAL(6, 4) NOT NULL);
INSERT INTO #lob_map (portfolio_code, column_code, premium_share, claims_share)
VALUES ('MOT', 'C0040', 0.5500, 0.6774), ('MOT', 'C0050', 0.4500, 0.3226), ('MAR', 'C0060', 1, 1),
       ('HHD', 'C0070', 1, 1), ('COM', 'C0070', 1, 1), ('LIA', 'C0080', 1, 1);

-- 2. The ledger's year, by portfolio: euro amounts, signs as the template wants them (all positive).
DROP TABLE IF EXISTS #gl;
SELECT jl.portfolio_code,
       SUM(CASE WHEN jl.account_code = '2100' AND jh.source_system IN ('PAS', 'LARCH')
                THEN jl.credit_amount - jl.debit_amount ELSE 0 END)                   AS written_gross,
       SUM(CASE WHEN jl.account_code = '4000' THEN jl.credit_amount - jl.debit_amount ELSE 0 END) AS earned_gross,
       SUM(CASE WHEN jl.account_code = '5000' THEN jl.debit_amount - jl.credit_amount ELSE 0 END) AS claims_gross,
       SUM(CASE WHEN jl.account_code IN ('5100', '5200', '5300')
                THEN jl.debit_amount - jl.credit_amount ELSE 0 END)                   AS expenses
INTO #gl
FROM gl.journal_line AS jl
JOIN gl.journal_header AS jh ON jh.journal_id = jl.journal_id
WHERE jh.posting_date BETWEEN @year_start AND @reporting_date
  AND jl.currency_code = 'EUR'
  AND jl.portfolio_code IS NOT NULL
GROUP BY jl.portfolio_code;

-- 3. Reinsurers' share by treaty family. Excess of loss treaties incept on 1 January and are earned in full by
--    the year end, so written and earned are equal; the marine quota share's premium is the ceded earned premium
--    net of ceding commission, as settled on the quarterly accounts. The catastrophe family rides on the
--    household row and per risk on commercial: both land in C0070, so the split between them does not matter.
DROP TABLE IF EXISTS #ri;
WITH treaty_family AS (
    SELECT family, portfolio_code
    FROM (VALUES ('CAT', 'HHD'), ('PRX', 'COM'), ('MXL', 'MOT'), ('LXL', 'LIA'), ('MQS', 'MAR')) AS v (family, portfolio_code)
), premium AS (
    SELECT LEFT(t.treaty_id, 3) AS family, SUM(t.deposit_premium_eur) AS amount
    FROM ri.treaty AS t
    WHERE t.inception_date BETWEEN @year_start AND @reporting_date
    GROUP BY LEFT(t.treaty_id, 3)
), recovery AS (
    SELECT LEFT(r.treaty_id, 3) AS family, SUM(r.recovery_eur) AS recovered,
           SUM(ISNULL(r.reinstatement_premium_eur, 0)) AS reinstatement
    FROM ri.recovery AS r
    WHERE r.advised_date BETWEEN @year_start AND @reporting_date
    GROUP BY LEFT(r.treaty_id, 3)
)
SELECT f.portfolio_code,
       ISNULL(p.amount, 0) + ISNULL(rc.reinstatement, 0) AS ri_premium,
       ISNULL(rc.recovered, 0)                           AS ri_claims
INTO #ri
FROM treaty_family AS f
LEFT JOIN premium  AS p  ON p.family = f.family
LEFT JOIN recovery AS rc ON rc.family = f.family;

-- 4. Cells in euro, by row and column, unpivoted; the net rows are derived from the gross and ceded rows.
DROP TABLE IF EXISTS #cell;
SELECT x.row_code, m.column_code, SUM(x.amount) AS amount_eur
INTO #cell
FROM #lob_map AS m
LEFT JOIN #gl AS g ON g.portfolio_code = m.portfolio_code
LEFT JOIN #ri AS r ON r.portfolio_code = m.portfolio_code
CROSS APPLY (VALUES ('R0110', ISNULL(g.written_gross, 0) * m.premium_share),
                    ('R0140', ISNULL(r.ri_premium, 0)    * m.premium_share),
                    ('R0210', ISNULL(g.earned_gross, 0)  * m.premium_share),
                    ('R0240', ISNULL(r.ri_premium, 0)    * m.premium_share),
                    ('R0310', ISNULL(g.claims_gross, 0)  * m.claims_share),
                    ('R0340', ISNULL(r.ri_claims, 0)     * m.claims_share),
                    ('R0550', ISNULL(g.expenses, 0)      * m.premium_share)) AS x (row_code, amount)
GROUP BY x.row_code, m.column_code;

INSERT INTO #cell (row_code, column_code, amount_eur)
SELECT n.net_row, gr.column_code, gr.amount_eur - ce.amount_eur
FROM (VALUES ('R0200', 'R0110', 'R0140'), ('R0300', 'R0210', 'R0240'), ('R0400', 'R0310', 'R0340'),
             ('R1300', 'R0550', NULL)) AS n (net_row, gross_row, ceded_row)
JOIN #cell AS gr ON gr.row_code = n.gross_row
CROSS APPLY (SELECT ISNULL(SUM(c.amount_eur), 0) AS amount_eur FROM #cell AS c
             WHERE c.row_code = n.ceded_row AND c.column_code = gr.column_code) AS ce;

-- 5. Replace the reporting date's feed: lines rounded to thousands, C0200 rounded from the euro total.
BEGIN TRANSACTION;

DELETE FROM sii.qrt_s0501 WHERE reporting_date = @reporting_date;

INSERT INTO sii.qrt_s0501 (reporting_date, row_code, column_code, amount_eur_k)
SELECT @reporting_date, row_code, column_code, ROUND(amount_eur / 1000.0, 0)
FROM #cell
UNION ALL
SELECT @reporting_date, row_code, 'C0200', ROUND(SUM(amount_eur) / 1000.0, 0)
FROM #cell
GROUP BY row_code
UNION ALL
SELECT @reporting_date, 'R1200', 'C0200', 0;   -- other technical expenses: none

COMMIT TRANSACTION;

-- 6. Review grid, as the template lays it out.
SELECT q.row_code,
       SUM(CASE WHEN q.column_code = 'C0040' THEN q.amount_eur_k END) AS C0040,
       SUM(CASE WHEN q.column_code = 'C0050' THEN q.amount_eur_k END) AS C0050,
       SUM(CASE WHEN q.column_code = 'C0060' THEN q.amount_eur_k END) AS C0060,
       SUM(CASE WHEN q.column_code = 'C0070' THEN q.amount_eur_k END) AS C0070,
       SUM(CASE WHEN q.column_code = 'C0080' THEN q.amount_eur_k END) AS C0080,
       SUM(CASE WHEN q.column_code = 'C0200' THEN q.amount_eur_k END) AS C0200
FROM sii.qrt_s0501 AS q
WHERE q.reporting_date = @reporting_date
GROUP BY q.row_code
ORDER BY q.row_code;

-- 7. Tie-out of the gross rows to the ledger accounts behind them (C0200 against the year's account movement).
SELECT a.account_code, a.account_name, a.ifrs_line, v.row_code,
       ROUND(SUM(CASE WHEN a.account_class IN ('Income', 'Liability')
                      THEN jl.credit_amount - jl.debit_amount
                      ELSE jl.debit_amount - jl.credit_amount END) / 1000.0, 0) AS ledger_eur_k,
       MAX(q.amount_eur_k) AS template_eur_k
FROM gl.account AS a
JOIN (VALUES ('4000', 'R0210'), ('5000', 'R0310')) AS v (account_code, row_code) ON v.account_code = a.account_code
JOIN gl.journal_line AS jl ON jl.account_code = a.account_code
JOIN gl.journal_header AS jh ON jh.journal_id = jl.journal_id AND jh.posting_date BETWEEN @year_start AND @reporting_date
LEFT JOIN sii.qrt_s0501 AS q ON q.reporting_date = @reporting_date AND q.row_code = v.row_code AND q.column_code = 'C0200'
GROUP BY a.account_code, a.account_name, a.ifrs_line, v.row_code;
