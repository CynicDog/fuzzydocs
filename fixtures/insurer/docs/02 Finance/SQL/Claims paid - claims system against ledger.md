---
title: Claims paid by month, the claims system against the ledger
path: 02 Finance/SQL/Claims paid - claims system against ledger.sql
render: sql
dialect: tsql
statement: select
author: Brian Treacy, Financial Controller
date: 2025-07-22
audience: Deirdre Folan, Head of Financial Reporting; Michelle Kearns, Claims Operations Manager
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: claims cash flow, claims paid by month and portfolio from the claims system (KMCLM01)
-- against the claims paid the ledger holds, first half of 2025
--
-- Purpose   The monthly claims cash reconciliation, run for the half year: what the claims system paid by SEPA
--           credit transfer, month by month and portfolio by portfolio, against the cash the claims interface
--           posted to the ledger, with the cumulative difference, the month-end payment runs behind it, and
--           any payment on a claim the claims system cannot place.
-- Author    Brian Treacy, Financial Controller
-- Date      2025-07-22
-- Server    KMFIN01 (SQL Server), database KMFIN; the claims system read through the linked server KMCLM01
-- Reads     KMCLM01.KMCLAIMS.CLM.PAYMENT, KMCLM01.KMCLAIMS.CLM.CLAIM, gl.journal_line, gl.journal_header, gl.account
-- Question  Did the ledger record, month by month and portfolio by portfolio, the claims the claims system paid?
--
-- Accounting
--   - The ledger's claims paid: credits less debits on 1000 cash at bank from the claims interface journals
--     (source_system CLM), which debit 2200 (the LIC is settled by payment; claims incurred went to 5000 when
--     reserved). A returned SEPA payment comes back as a debit to cash and nets.
--   - Months: the claims system by PAY_DT; the ledger by fiscal period, because the interface posts the last
--     working day's run on the next morning back to the month it was paid in.
--   - Both payment types count: 'IN' indemnity and 'EX' fees and expenses paid on a claim (loss adjusters,
--     engineers, solicitors), which are part of the LIC's cash flows.
--   - Euro only: claims are paid by SEPA credit transfer.
--
-- Change log
--   2025-03-11  BT  First version for February, after the storm desk's payment volumes outran the old check.
--   2025-07-22  BT  Half year; month-end runs listed against the ledger by run identifier; orphan payments.
--
-- Caveats   The linked server reads take a few minutes in the storm months; payments are summed on the claims
--           side before anything is joined. The claims system's LOB_CD is the claim's line of business, which
--           is the ledger's portfolio code.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @first_month DATE = DATEFROMPARTS(2025, 1, 1);
DECLARE @last_month  DATE = DATEFROMPARTS(2025, 6, 1);

-- 1. Month by portfolio: the claims system, the ledger, the difference and its running total.
WITH month_spine AS (
    SELECT @first_month AS month_start
    UNION ALL
    SELECT DATEADD(MONTH, 1, month_start) FROM month_spine WHERE month_start < @last_month
), portfolio AS (
    SELECT portfolio_code FROM (VALUES ('MOT'), ('HHD'), ('COM'), ('LIA'), ('MAR')) AS v (portfolio_code)
), claims_paid AS (
    SELECT c.LOB_CD, DATEFROMPARTS(YEAR(p.PAY_DT), MONTH(p.PAY_DT), 1)       AS month_start,
           SUM(p.PAY_AMT)                                                    AS paid_eur,
           SUM(CASE WHEN p.PAY_TYP_CD = 'IN' THEN p.PAY_AMT ELSE 0 END)       AS indemnity_eur,
           SUM(CASE WHEN p.PAY_TYP_CD = 'EX' THEN p.PAY_AMT ELSE 0 END)       AS fees_eur,
           COUNT(*)                                                          AS payments
    FROM KMCLM01.KMCLAIMS.CLM.PAYMENT AS p
    JOIN KMCLM01.KMCLAIMS.CLM.CLAIM AS c ON c.CLM_NO = p.CLM_NO
    WHERE p.PAY_DT >= @first_month AND p.PAY_DT < DATEADD(MONTH, 1, @last_month) AND p.CCY_CD = 'EUR'
    GROUP BY c.LOB_CD, DATEFROMPARTS(YEAR(p.PAY_DT), MONTH(p.PAY_DT), 1)
), ledger_paid AS (
    SELECT jl.portfolio_code,
           DATEFROMPARTS(CAST(LEFT(jh.fiscal_period, 4) AS INT), CAST(RIGHT(jh.fiscal_period, 2) AS INT), 1) AS month_start,
           SUM(jl.credit_amount - jl.debit_amount) AS paid_eur
    FROM gl.journal_header AS jh
    JOIN gl.journal_line AS jl ON jl.journal_id = jh.journal_id
    JOIN gl.account AS a ON a.account_code = jl.account_code
    WHERE a.account_code = '1000' AND jh.source_system = N'CLM'
      AND jh.fiscal_period BETWEEN FORMAT(@first_month, 'yyyy-MM') AND FORMAT(@last_month, 'yyyy-MM')
    GROUP BY jl.portfolio_code, jh.fiscal_period
)
SELECT s.month_start, pf.portfolio_code,
       ISNULL(cp.paid_eur, 0) AS claims_system_eur, cp.indemnity_eur, cp.fees_eur, cp.payments,
       ISNULL(lp.paid_eur, 0) AS ledger_eur,
       ISNULL(lp.paid_eur, 0) - ISNULL(cp.paid_eur, 0) AS difference_eur,
       SUM(ISNULL(lp.paid_eur, 0) - ISNULL(cp.paid_eur, 0))
           OVER (PARTITION BY pf.portfolio_code ORDER BY s.month_start
                 ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS cumulative_difference_eur
FROM month_spine AS s
CROSS JOIN portfolio AS pf
LEFT JOIN claims_paid AS cp ON cp.month_start = s.month_start AND cp.LOB_CD = pf.portfolio_code
LEFT JOIN ledger_paid AS lp ON lp.month_start = s.month_start AND lp.portfolio_code = pf.portfolio_code
ORDER BY pf.portfolio_code, s.month_start;

-- 2. Payment runs of the last three working days of each month, and the interface journal that carries each
--    (the interface writes the run identifier into the journal description).
SELECT p.PAY_RUN_ID, MIN(p.PAY_DT) AS paid_on, COUNT(*) AS payments, SUM(p.PAY_AMT) AS run_eur,
       MIN(jh.journal_id) AS journal_id, MIN(jh.posting_date) AS posted_on, MIN(jh.fiscal_period) AS fiscal_period,
       CASE WHEN MIN(jh.journal_id) IS NULL THEN N'Not in the ledger'
            WHEN MIN(jh.fiscal_period) <> FORMAT(MIN(p.PAY_DT), 'yyyy-MM') THEN N'Posted to another period'
            ELSE N'' END AS cut_off
FROM KMCLM01.KMCLAIMS.CLM.PAYMENT AS p
LEFT JOIN gl.journal_header AS jh ON jh.source_system = N'CLM' AND jh.description LIKE N'%' + p.PAY_RUN_ID + N'%'
WHERE p.PAY_DT >= @first_month AND p.PAY_DT < DATEADD(MONTH, 1, @last_month)
  AND p.PAY_DT > DATEADD(DAY, -5, EOMONTH(p.PAY_DT))
GROUP BY p.PAY_RUN_ID
ORDER BY paid_on;

-- 3. Payments the by-portfolio view drops: no claim behind them, or a claim number whose line differs from LOB_CD.
SELECT p.PAY_ID, p.CLM_NO, p.PAY_DT, p.PAY_AMT, p.PAY_TYP_CD, p.PAY_RUN_ID, c.LOB_CD,
       CASE WHEN c.CLM_NO IS NULL THEN N'No claim' ELSE N'Line in claim number differs' END AS issue
FROM KMCLM01.KMCLAIMS.CLM.PAYMENT AS p
LEFT JOIN KMCLM01.KMCLAIMS.CLM.CLAIM AS c ON c.CLM_NO = p.CLM_NO
WHERE p.PAY_DT >= @first_month AND p.PAY_DT < DATEADD(MONTH, 1, @last_month)
  AND (c.CLM_NO IS NULL OR SUBSTRING(p.CLM_NO, 4, 3) <> c.LOB_CD)
ORDER BY p.PAY_DT, p.PAY_ID;
