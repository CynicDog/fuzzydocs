---
title: Solvency II S.05.01.02 feed QA against the ledger, 31 December 2025
path: 02 Finance/SQL/Solvency II S.05.01 feed QA against the ledger.sql
render: sql
dialect: tsql
statement: select
author: Aisling Grennan, Regulatory Reporting Analyst
date: 2026-03-12
audience: Deirdre Folan, Head of Financial Reporting
facts:
  - premiumsClaimsExpensesByLob.2025.motorVehicleLiabilityShareOfMotorPremium
  - premiumsClaimsExpensesByLob.2025.motorVehicleLiabilityShareOfMotorClaims
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: quality assurance of the S.05.01.02 feed (sii.qrt_s0501) against the general ledger,
-- by row and column code, 31 December 2025
--
-- Purpose   The second pair of eyes on the annual S.05.01.02 before it is submitted and published in the SFCR:
--           every cell of the feed rebuilt independently from the ledger, the difference by row and column code,
--           and the template's own arithmetic (net rows, the C0200 total) tested on the feed as loaded.
-- Author    Aisling Grennan, Regulatory Reporting Analyst, Financial Reporting (Deirdre Folan's team)
-- Date      2026-03-12
-- Server    KMFIN01 (SQL Server), database KMFIN
-- Reads     sii.qrt_s0501, gl.journal_line, gl.journal_header, gl.account
-- Question  Does each cell of the S.05.01.02 feed agree with the ledger it is drawn from, within rounding, and does
--           the feed add up?
--
-- Mapping   Columns as the feed: MOT to C0040 and C0050 (motor vehicle liability 55% of premium and expenses,
--           67.74% of claims), MAR C0060, HHD and COM C0070, LIA C0080 (Delegated Regulation (EU) 2015/35,
--           Annex I, lines 4 to 8). Rows from the ledger, all positive as the template wants them:
--             R0110  2100 credits less debits from the policy systems (PAS, LARCH): written gross, no levies
--             R0140  5500 allocation of reinsurance premiums (the ledger's view; the feed takes treaty premium
--                    plus reinstatement premium, so the MQS timing shows here and is explained, not changed)
--             R0210  4000 insurance revenue          R0240  5500, as R0140 (excess of loss earned in the year)
--             R0310  5000 claims incurred            R0340  5600 amounts recovered from reinsurance
--             R0550  5100, 5200, 5300 expenses       R0200, R0300, R0400 net = gross less reinsurers' share
--           Amounts in thousands (Implementing Regulation (EU) 2023/895). Tolerance 1 (a thousand) per cell for
--           rounding; C0200 is rounded from the euro total, so it may differ from the sum of the lines by 2.
--
-- Change log
--   2025-03-13  AG  First version for the FY2024 QRTs.
--   2026-03-12  AG  FY2025: reinsurers' share rows from 5500 and 5600; feed arithmetic checks added.
--
-- Caveats   Reinsurers' share written (R0140) is expected to differ for MAR, where the quota share is settled on
--           quarterly accounts. Periods 2025-01 to 2025-13: audit adjustments are in the template.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @reporting_date DATE          = DATEFROMPARTS(2025, 12, 31);
DECLARE @tolerance_k    DECIMAL(18, 0) = 1;

-- 1. The ledger's cell against the feed's, by row and column code.
WITH lob_map AS (
    SELECT portfolio_code, column_code, CAST(premium_share AS DECIMAL(6, 4)) AS premium_share,
           CAST(claims_share AS DECIMAL(6, 4)) AS claims_share
    FROM (VALUES ('MOT', 'C0040', 0.5500, 0.6774), ('MOT', 'C0050', 0.4500, 0.3226), ('MAR', 'C0060', 1, 1),
                 ('HHD', 'C0070', 1, 1), ('COM', 'C0070', 1, 1), ('LIA', 'C0080', 1, 1))
         AS v (portfolio_code, column_code, premium_share, claims_share)
), ledger AS (
    SELECT jl.portfolio_code,
           SUM(CASE WHEN a.account_code = '2100' AND jh.source_system IN (N'PAS', N'LARCH')
                    THEN jl.credit_amount - jl.debit_amount ELSE 0 END)                                       AS written_gross,
           SUM(CASE WHEN a.account_code = '4000' THEN jl.credit_amount - jl.debit_amount ELSE 0 END)          AS earned_gross,
           SUM(CASE WHEN a.account_code = '5000' THEN jl.debit_amount - jl.credit_amount ELSE 0 END)          AS claims_gross,
           SUM(CASE WHEN a.account_code IN ('5100', '5200', '5300') THEN jl.debit_amount - jl.credit_amount ELSE 0 END) AS expenses,
           SUM(CASE WHEN a.account_code = '5500' THEN jl.debit_amount - jl.credit_amount ELSE 0 END)          AS ri_premium,
           SUM(CASE WHEN a.account_code = '5600' THEN jl.credit_amount - jl.debit_amount ELSE 0 END)          AS ri_claims
    FROM gl.journal_line AS jl
    JOIN gl.journal_header AS jh ON jh.journal_id = jl.journal_id
    JOIN gl.account AS a ON a.account_code = jl.account_code
    WHERE jh.fiscal_period BETWEEN '2025-01' AND '2025-13' AND jl.portfolio_code IS NOT NULL
    GROUP BY jl.portfolio_code
), cell AS (
    SELECT r.row_code, m.column_code,
           SUM(CASE r.row_code
                   WHEN 'R0110' THEN g.written_gross * m.premium_share
                   WHEN 'R0140' THEN g.ri_premium * m.premium_share
                   WHEN 'R0200' THEN (g.written_gross - g.ri_premium) * m.premium_share
                   WHEN 'R0210' THEN g.earned_gross * m.premium_share
                   WHEN 'R0240' THEN g.ri_premium * m.premium_share
                   WHEN 'R0300' THEN (g.earned_gross - g.ri_premium) * m.premium_share
                   WHEN 'R0310' THEN g.claims_gross * m.claims_share
                   WHEN 'R0340' THEN g.ri_claims * m.claims_share
                   WHEN 'R0400' THEN (g.claims_gross - g.ri_claims) * m.claims_share
                   WHEN 'R0550' THEN g.expenses * m.premium_share
                   WHEN 'R1300' THEN g.expenses * m.premium_share END) AS amount_eur
    FROM lob_map AS m
    JOIN ledger AS g ON g.portfolio_code = m.portfolio_code
    CROSS JOIN (VALUES ('R0110'), ('R0140'), ('R0200'), ('R0210'), ('R0240'), ('R0300'), ('R0310'), ('R0340'),
                       ('R0400'), ('R0550'), ('R1300')) AS r (row_code)
    GROUP BY r.row_code, m.column_code
), expected AS (
    SELECT row_code, column_code, ROUND(amount_eur / 1000.0, 0) AS amount_eur_k FROM cell
    UNION ALL
    SELECT row_code, 'C0200', ROUND(SUM(amount_eur) / 1000.0, 0) FROM cell GROUP BY row_code
)
SELECT COALESCE(q.row_code, e.row_code) AS row_code, COALESCE(q.column_code, e.column_code) AS column_code,
       q.amount_eur_k                                AS feed_eur_k,
       e.amount_eur_k                                AS ledger_eur_k,
       ISNULL(q.amount_eur_k, 0) - ISNULL(e.amount_eur_k, 0) AS difference_eur_k,
       CASE WHEN q.row_code IS NULL THEN N'Missing from the feed'
            WHEN e.row_code IS NULL THEN N'In the feed only'
            WHEN ABS(q.amount_eur_k - e.amount_eur_k) <= @tolerance_k THEN N'Agreed'
            WHEN q.row_code IN ('R0140', 'R0200') AND q.column_code IN ('C0060', 'C0200') THEN N'Expected: quota share timing'
            ELSE N'Investigate' END                  AS status
FROM (SELECT s.row_code, s.column_code, s.amount_eur_k
      FROM sii.qrt_s0501 AS s WHERE s.reporting_date = @reporting_date) AS q
FULL OUTER JOIN expected AS e ON e.row_code = q.row_code AND e.column_code = q.column_code
ORDER BY row_code, column_code;

-- 2. The feed's own arithmetic: each net row against its gross and ceded rows, and C0200 against the lines.
SELECT n.row_code AS net_row, n.column_code, n.amount_eur_k AS net_eur_k,
       g.amount_eur_k - c.amount_eur_k AS gross_less_ceded_eur_k,
       n.amount_eur_k - (g.amount_eur_k - c.amount_eur_k) AS difference_eur_k
FROM sii.qrt_s0501 AS n
JOIN (VALUES ('R0200', 'R0110', 'R0140'), ('R0300', 'R0210', 'R0240'), ('R0400', 'R0310', 'R0340'))
     AS rule_ (net_row, gross_row, ceded_row) ON rule_.net_row = n.row_code
JOIN sii.qrt_s0501 AS g ON g.reporting_date = n.reporting_date AND g.column_code = n.column_code AND g.row_code = rule_.gross_row
JOIN sii.qrt_s0501 AS c ON c.reporting_date = n.reporting_date AND c.column_code = n.column_code AND c.row_code = rule_.ceded_row
WHERE n.reporting_date = @reporting_date
  AND ABS(n.amount_eur_k - (g.amount_eur_k - c.amount_eur_k)) > @tolerance_k
UNION ALL
SELECT t.row_code, 'C0200', t.amount_eur_k, SUM(l.amount_eur_k), t.amount_eur_k - SUM(l.amount_eur_k)
FROM sii.qrt_s0501 AS t
JOIN sii.qrt_s0501 AS l ON l.reporting_date = t.reporting_date AND l.row_code = t.row_code AND l.column_code <> 'C0200'
WHERE t.reporting_date = @reporting_date AND t.column_code = 'C0200'
GROUP BY t.row_code, t.amount_eur_k
HAVING ABS(t.amount_eur_k - SUM(l.amount_eur_k)) > 2;
