---
title: IFRS 17 liability for incurred claims load, 31 December 2025
path: 02 Finance/SQL/IFRS 17 LIC load.sql
render: sql
dialect: tsql
author: Ciara Nolan, Financial Reporting Analyst
date: 2026-01-20
audience: Deirdre Folan, Head of Financial Reporting; Brian Treacy, Financial Controller
facts:
  - ifrs17.discountRateFlatEquivalent.2025
  - ifrs17.riskAdjustmentConfidenceLevel
  - ifrs17.riskAdjustmentShareOfPv
  - ifrs17.lic.2025
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: IFRS 17 liability for incurred claims (LIC), load of 31 December 2025
--
-- Purpose   Turn Actuarial's undiscounted outstanding claims (gold.ifrs17_lic_input on the lakehouse) into the
--           LIC held in ifrs17.lic_balance: the present value of future cash flows and the risk adjustment for
--           non-financial risk, by group of contracts and accident year. The year-end LIC journal is posted to
--           account 2200 from this table.
-- Author    Ciara Nolan, Financial Reporting Analyst, Financial Reporting (Deirdre Folan's team)
-- Date      2026-01-20
-- Server    KMFIN01 (SQL Server), database KMFIN; the lakehouse read through the linked server KMDW01
-- Sources   KMDW01.spark_catalog.gold.ifrs17_lic_input (staged into #lic_input), ifrs17.contract_group
-- Target    ifrs17.lic_balance (MERGE for the valuation date)
--
-- IFRS 17   - Paragraph 59(b): under the premium allocation approach the LIC need not be discounted where the
--             claims are expected to be paid within a year. Kestrelmoor discounts every portfolio, household
--             included, so that one method runs across the book (accounting policy note, FY2023).
--           - Paragraph 100: the reconciliation shows the LIC's present value of future cash flows and its risk
--             adjustment separately, which is why they are two columns and not one.
--           - Paragraph 119: the confidence level of the risk adjustment is disclosed. It is set at the 75th
--             percentile; the share of present value per portfolio below is what Actuarial's bootstrap gives at
--             that level, and is reviewed each year end by the Head of Actuarial Function.
--           - Discounting: bottom-up rates, risk-free plus an illiquidity premium; 2.45% is the flat equivalent
--             of the 2025 curve at the book's durations. Durations are the mean term of the expected payments.
--           - Reinsurers' share (ri_share) is not part of the gross LIC: it is loaded to the reinsurance contracts
--             held asset by the separate reinsurance job (paragraph 98 asks for its own reconciliation).
--
-- Change log
--   2025-04-17  CN  First version for Q1 2025: input keyed from Actuarial's spreadsheet into a staging table.
--   2025-10-14  CN  Input read from the lakehouse over the linked server; group checked against contract_group.
--   2026-01-20  CN  Year-end 2025: 2025 rate and durations; tie-out to account 2200 after the journal is posted.
--
-- Caveats   The linked server query is slow (about four minutes); it is staged once into #lic_input and never
--           joined across the link. Re-running for the same date replaces that date's rows only.
-- =====================================================================================================================

SET NOCOUNT ON;
SET XACT_ABORT ON;

DECLARE @valuation_date DATE          = DATEFROMPARTS(2025, 12, 31);
DECLARE @discount_rate  DECIMAL(7, 5) = 0.02450;     -- flat equivalent of the 2025 discount curve

-- 1. Stage the lakehouse input once.
DROP TABLE IF EXISTS #lic_input;
SELECT CAST(g.group_id AS CHAR(12)) AS group_id, g.valuation_date, CAST(g.accident_year AS SMALLINT) AS accident_year,
       CAST(g.case_reserve AS DECIMAL(18, 2)) AS case_reserve, CAST(g.ibnr AS DECIMAL(18, 2)) AS ibnr,
       CAST(g.ri_share AS DECIMAL(18, 2)) AS ri_share
INTO #lic_input
FROM KMDW01.spark_catalog.gold.ifrs17_lic_input AS g
WHERE g.valuation_date = @valuation_date;

IF @@ROWCOUNT = 0
    THROW 50101, 'No lakehouse LIC input for the valuation date: has Actuarial run gold_ifrs17_lic_input?', 1;

-- 2. Every group must be a known PAA group: an unknown group means a new cohort not yet set up in contract_group.
IF EXISTS (SELECT 1 FROM #lic_input AS i
           LEFT JOIN ifrs17.contract_group AS cg ON cg.group_id = i.group_id
           WHERE cg.group_id IS NULL OR cg.measurement_model <> 'PAA')
    THROW 50102, 'LIC input holds a group that is not a PAA group in ifrs17.contract_group', 1;

-- 3. Present value and risk adjustment, per portfolio parameters (duration in years, RA as a share of PV).
DROP TABLE IF EXISTS #lic;
WITH portfolio_param AS (
    SELECT portfolio_code, duration_years, ra_share_of_pv
    FROM (VALUES ('MOT', CAST(1.90 AS DECIMAL(5, 2)), CAST(0.0750 AS DECIMAL(6, 4))),   -- injury claims settle slowly
                 ('HHD', 0.40, 0.0450),                                                  -- within a year: 59(b) not used
                 ('COM', 0.90, 0.0650),
                 ('LIA', 3.10, 0.1000),                                                  -- longest tail, widest RA
                 ('MAR', 0.60, 0.0600)) AS v (portfolio_code, duration_years, ra_share_of_pv)
)
SELECT i.group_id, i.valuation_date, i.accident_year, cg.portfolio_code,
       i.case_reserve + i.ibnr                                                     AS undiscounted,
       CAST(POWER(CAST(1 + @discount_rate AS FLOAT), -CAST(p.duration_years AS FLOAT)) AS DECIMAL(12, 10)) AS discount_factor,
       p.ra_share_of_pv
INTO #lic
FROM #lic_input AS i
JOIN ifrs17.contract_group AS cg ON cg.group_id = i.group_id
JOIN portfolio_param AS p ON p.portfolio_code = cg.portfolio_code;

-- 4. Load. Rows of this valuation date that the input no longer has (a group merged away) are deleted.
BEGIN TRANSACTION;

MERGE ifrs17.lic_balance AS t
USING (SELECT group_id, valuation_date, accident_year,
              ROUND(undiscounted * discount_factor, 2)                   AS pv_future_cash_flows,
              ROUND(undiscounted * discount_factor * ra_share_of_pv, 2)  AS risk_adjustment
       FROM #lic) AS s
   ON t.group_id = s.group_id AND t.valuation_date = s.valuation_date AND t.accident_year = s.accident_year
WHEN MATCHED THEN
    UPDATE SET t.pv_future_cash_flows = s.pv_future_cash_flows, t.risk_adjustment = s.risk_adjustment,
               t.discount_rate = @discount_rate
WHEN NOT MATCHED BY TARGET THEN
    INSERT (group_id, valuation_date, accident_year, pv_future_cash_flows, risk_adjustment, discount_rate)
    VALUES (s.group_id, s.valuation_date, s.accident_year, s.pv_future_cash_flows, s.risk_adjustment, @discount_rate)
WHEN NOT MATCHED BY SOURCE AND t.valuation_date = @valuation_date THEN
    DELETE;

COMMIT TRANSACTION;

-- 5. Review: by portfolio, undiscounted, discount effect, PV, RA and the year's movement in PV and RA (the LIC
--    lines of the paragraph 100 reconciliation start from these), with the implied RA share as a sense check.
WITH closing AS (
    SELECT l.portfolio_code, SUM(l.undiscounted) AS undiscounted,
           SUM(b.pv_future_cash_flows) AS pv, SUM(b.risk_adjustment) AS ra
    FROM #lic AS l
    JOIN ifrs17.lic_balance AS b
      ON b.group_id = l.group_id AND b.valuation_date = l.valuation_date AND b.accident_year = l.accident_year
    GROUP BY l.portfolio_code
), opening AS (
    SELECT cg.portfolio_code, SUM(b.pv_future_cash_flows) AS pv, SUM(b.risk_adjustment) AS ra
    FROM ifrs17.lic_balance AS b
    JOIN ifrs17.contract_group AS cg ON cg.group_id = b.group_id
    WHERE b.valuation_date = DATEFROMPARTS(2024, 12, 31)
    GROUP BY cg.portfolio_code
)
SELECT c.portfolio_code, c.undiscounted, c.undiscounted - c.pv AS discount_effect, c.pv, c.ra,
       c.pv + c.ra AS lic, c.pv - ISNULL(o.pv, 0) AS pv_movement, c.ra - ISNULL(o.ra, 0) AS ra_movement,
       CAST(c.ra / NULLIF(c.pv, 0) AS DECIMAL(6, 4)) AS ra_share_check
FROM closing AS c
LEFT JOIN opening AS o ON o.portfolio_code = c.portfolio_code
ORDER BY c.portfolio_code;

-- 6. Tie-out, after the year-end LIC journal is posted: the LIC credit balance on account 2200 must equal
--    the table, PV plus RA, to the cent.
SELECT b.lic_table, g.lic_ledger, b.lic_table - g.lic_ledger AS difference
FROM (SELECT SUM(pv_future_cash_flows + risk_adjustment) AS lic_table
      FROM ifrs17.lic_balance WHERE valuation_date = @valuation_date) AS b
CROSS JOIN (SELECT SUM(jl.credit_amount - jl.debit_amount) AS lic_ledger
            FROM gl.journal_line AS jl
            JOIN gl.journal_header AS jh ON jh.journal_id = jl.journal_id
            WHERE jl.account_code = '2200' AND jh.posting_date <= @valuation_date) AS g;
