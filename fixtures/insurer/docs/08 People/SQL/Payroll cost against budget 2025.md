---
title: Payroll cost against budget 2025
path: 08 People/SQL/Payroll cost against budget 2025.sql
render: sql
dialect: tsql
statement: select
author: Orlaith Breen, HR Analyst
date: 2026-01-16
audience: Gráinne Hollis, Chief People Officer; Brian Treacy, Financial Controller
---
-- =====================================================================================================================
-- Payroll cost by function and month, 2025, against the year's budget; and payroll tied to the ledger
--
-- Purpose   The staff cost line of the year-end people pack: what each function cost in each pay period of 2025
--           (basic pay and allowances, overtime, variable pay, employer's PRSI and pension), the month's budget, the
--           variance in the month and year to date; then the payroll by period tied to the payroll journals in the
--           general ledger, so that the people pack and the accounts tell the same staff cost.
-- Author    Orlaith Breen, HR Analyst, for Gráinne Hollis, Chief People Officer, with Brian Treacy's team
-- Date      2026-01-16
-- Server    KMHR01 (SQL Server), database KMHR, schema hr; the ledger through the linked server KMFIN01
--           (KMFIN01.KMFIN.gl, four-part names)
-- Reads     hr.PAYROLL_LINE, hr.EMPLOYEE, hr.ORG_UNIT; KMFIN01.KMFIN.gl.journal_line, gl.journal_header, gl.account
-- Writes    Nothing
--
-- Question  Which functions ran over their 2025 staff cost budget, in which months, and does payroll agree with the
--           ledger period by period?
--
-- Rules     - Cost elements: BASIC, ALLOWANCE, SHIFT, OVERTIME, BONUS, ER_PRSI, ER_PENSION. Employee deductions
--             (PAYE, USC, EE_PRSI, EE_PENSION) are inside gross pay and are not added again; statement 3 lists any
--             element that is in neither list, which is how the new REDUNDANCY element was found in October.
--           - Function: of the employee's current unit (EMPLOYEE holds no history), so a mover's whole year falls in
--             the function they are in now.
--           - Budget: the 2025 staff cost budget by function from the budget pack approved in December 2024,
--             typed in below, phased evenly over twelve months. Statutory redundancy and the ex gratia payments of
--             the Cork restructuring were budgeted centrally, not in Claims: element REDUNDANCY is left out of
--             statement 1, kept in statement 2 (the ledger carries it) and shown on its own in statement 3.
--           - Ledger: journals with source_system 'PAYROLL' on Expense accounts, debit less credit, by fiscal period.
--
-- Change log
--   2025-04-14  OB  First version for Q1: Claims only, for the storm desk overtime question.
--   2025-07-21  OB  All functions; year-to-date variance; employer's pension added (it was missing from the cost).
--   2026-01-16  OB  Year end; payroll to ledger tie-out over the linked server; unknown elements listed.
--
-- Caveats   Pay periods are calendar months ('2025-01'); the December bonus is paid in the December period.
--           Data protection: pay is personal data. The query reads amounts by employee number only to total them;
--           no output row is about one person, and no name, bank account or PPS number is read. Lawful basis: GDPR
--           Article 6(1)(b) and (c) (payroll and its accounting). Functions with fewer than five staff (none in
--           2025) would need their months combined before the pack leaves HR and Finance.
-- =====================================================================================================================

-- 1. Cost by function and month against budget
WITH budget AS (
    SELECT b.function_name, b.annual_budget
    FROM (VALUES (N'Underwriting', 7050000.00), (N'Claims', 13900000.00),
                 (N'Distribution and customer service', 6300000.00), (N'Finance', 3800000.00),
                 (N'Actuarial', 2150000.00), (N'Risk, compliance and internal audit', 2250000.00),
                 (N'Information technology', 9900000.00), (N'People', 1120000.00),
                 (N'Executive office', 2000000.00)) AS b (function_name, annual_budget)
),
cost AS (
    SELECT pl.PAY_PERIOD,
           ISNULL(ou.FUNCTION_NAME, N'Unassigned')                                                   AS function_name,
           SUM(CASE WHEN pl.PAY_ELEMENT IN ('BASIC', 'ALLOWANCE', 'SHIFT') THEN pl.AMOUNT ELSE 0 END) AS basic_pay,
           SUM(CASE WHEN pl.PAY_ELEMENT = 'OVERTIME' THEN pl.AMOUNT ELSE 0 END)                      AS overtime,
           SUM(CASE WHEN pl.PAY_ELEMENT = 'BONUS' THEN pl.AMOUNT ELSE 0 END)                         AS variable_pay,
           SUM(CASE WHEN pl.PAY_ELEMENT IN ('ER_PRSI', 'ER_PENSION') THEN pl.AMOUNT ELSE 0 END)      AS employer_costs,
           SUM(pl.AMOUNT)                                                                            AS total_cost,
           COUNT(DISTINCT pl.EMP_NO)                                                                 AS paid_staff
    FROM hr.PAYROLL_LINE AS pl
    INNER JOIN hr.EMPLOYEE AS e ON e.EMP_NO = pl.EMP_NO
    LEFT JOIN hr.ORG_UNIT AS ou ON ou.ORG_UNIT_CD = e.ORG_UNIT_CD
    WHERE pl.PAY_PERIOD BETWEEN '2025-01' AND '2025-12'
      AND pl.PAY_ELEMENT IN ('BASIC', 'ALLOWANCE', 'SHIFT', 'OVERTIME', 'BONUS', 'ER_PRSI', 'ER_PENSION')
    GROUP BY pl.PAY_PERIOD, ou.FUNCTION_NAME
)
SELECT c.function_name,
       c.PAY_PERIOD,
       c.paid_staff,
       c.basic_pay, c.overtime, c.variable_pay, c.employer_costs, c.total_cost,
       CAST(b.annual_budget / 12 AS DECIMAL(14, 2))                                             AS month_budget,
       CAST(c.total_cost - b.annual_budget / 12 AS DECIMAL(14, 2))                              AS month_variance,
       SUM(c.total_cost) OVER (PARTITION BY c.function_name ORDER BY c.PAY_PERIOD
                               ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)                AS ytd_cost,
       CAST(b.annual_budget * CAST(RIGHT(c.PAY_PERIOD, 2) AS INT) / 12 AS DECIMAL(14, 2))       AS ytd_budget,
       CAST(100.0 * (SUM(c.total_cost) OVER (PARTITION BY c.function_name ORDER BY c.PAY_PERIOD
                                             ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)
                     / NULLIF(b.annual_budget * CAST(RIGHT(c.PAY_PERIOD, 2) AS INT) / 12, 0) - 1)
            AS DECIMAL(6, 1))                                                                   AS ytd_variance_pct
FROM cost AS c
LEFT JOIN budget AS b ON b.function_name = c.function_name
ORDER BY c.function_name, c.PAY_PERIOD;

-- 2. Payroll to ledger, by period: payroll cost elements against the PAYROLL journals on Expense accounts
WITH payroll AS (
    SELECT pl.PAY_PERIOD,
           SUM(pl.AMOUNT)                                              AS payroll_cost,
           SUM(CASE WHEN e.EMP_NO IS NULL THEN pl.AMOUNT ELSE 0 END)   AS paid_without_employee
    FROM hr.PAYROLL_LINE AS pl
    LEFT JOIN hr.EMPLOYEE AS e ON e.EMP_NO = pl.EMP_NO
    WHERE pl.PAY_PERIOD BETWEEN '2025-01' AND '2025-12'
      AND pl.PAY_ELEMENT IN ('BASIC', 'ALLOWANCE', 'SHIFT', 'OVERTIME', 'BONUS', 'ER_PRSI', 'ER_PENSION', 'REDUNDANCY')
    GROUP BY pl.PAY_PERIOD
),
ledger AS (
    SELECT jh.fiscal_period, SUM(jl.debit_amount - jl.credit_amount) AS ledger_cost
    FROM KMFIN01.KMFIN.gl.journal_line AS jl
    INNER JOIN KMFIN01.KMFIN.gl.journal_header AS jh ON jh.journal_id = jl.journal_id
    INNER JOIN KMFIN01.KMFIN.gl.account AS a ON a.account_code = jl.account_code
    WHERE jh.source_system = 'PAYROLL'
      AND a.account_class = 'Expense'
      AND jh.fiscal_period BETWEEN '2025-01' AND '2025-12'
    GROUP BY jh.fiscal_period
)
SELECT COALESCE(p.PAY_PERIOD, l.fiscal_period)                       AS period,
       p.payroll_cost,
       l.ledger_cost,
       ISNULL(p.payroll_cost, 0) - ISNULL(l.ledger_cost, 0)          AS difference,
       p.paid_without_employee
FROM payroll AS p
FULL JOIN ledger AS l ON l.fiscal_period = p.PAY_PERIOD
ORDER BY period;

-- 3. Pay elements in 2025 that are neither a cost element nor a known deduction
SELECT pl.PAY_ELEMENT, ISNULL(ou.FUNCTION_NAME, N'Unassigned') AS function_name,
       COUNT(*) AS lines, SUM(pl.AMOUNT) AS amount
FROM hr.PAYROLL_LINE AS pl
INNER JOIN hr.EMPLOYEE AS e ON e.EMP_NO = pl.EMP_NO
LEFT JOIN hr.ORG_UNIT AS ou ON ou.ORG_UNIT_CD = e.ORG_UNIT_CD
WHERE pl.PAY_PERIOD BETWEEN '2025-01' AND '2025-12'
  AND pl.PAY_ELEMENT NOT IN ('BASIC', 'ALLOWANCE', 'SHIFT', 'OVERTIME', 'BONUS', 'ER_PRSI', 'ER_PENSION',
                             'PAYE', 'USC', 'EE_PRSI', 'EE_PENSION')
GROUP BY pl.PAY_ELEMENT, ou.FUNCTION_NAME
ORDER BY amount DESC;
