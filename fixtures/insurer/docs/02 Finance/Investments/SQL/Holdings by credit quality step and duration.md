---
title: Investment holdings by credit quality step and duration bucket
path: 02 Finance/Investments/SQL/Holdings by credit quality step and duration.sql
render: sql
dialect: tsql
statement: select
author: Lorcan Ahearne, Investment Analyst
date: 2026-01-12
audience: Declan Moynihan, Chief Financial Officer; the Investment Committee
facts:
  - balanceSheet.2025.bonds
  - balanceSheet.2025.funds
  - solvency.2025.balanceSheet.governmentBonds
  - solvency.2025.balanceSheet.corporateBonds
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: investment holdings at 31 December 2025 by credit quality step and modified duration
-- bucket, with the issuers that are also on the reinsurance panel
--
-- Purpose   The credit and duration grid for the Investment Committee's January meeting: market value by credit
--           quality step and duration bucket, the weighted duration of each step, and the holdings whose issuer
--           is a reinsurer we also cede to (the concentration check the CRO asked for after Storm Fennick, when
--           the catastrophe recoveries put the panel's credit at the centre of the balance sheet).
-- Author    Lorcan Ahearne, Investment Analyst, Finance (reporting to Brian Treacy, Financial Controller)
-- Date      2026-01-12
-- Server    KMFIN01 (SQL Server), database KMFIN
-- Reads     inv.holding, ri.reinsurer
-- Question  How is the portfolio spread across credit quality and duration, and how much of it is invested in
--           companies that are also our reinsurers?
--
-- Rules     - Holdings at month end from the custodian's file, valued at market (fair value: FVOCI for the bond
--             portfolio, account 1100; FVTPL for the funds, 1150). Cash at bank (1000) is not a holding.
--           - Credit quality step as Solvency II maps an ECAI rating (0 the best, 6 the worst); funds carry
--             none and are shown as 'n/a', as are any securities without a rating (treated as unrated by the
--             spread risk module).
--           - Buckets on modified duration: under 1, 1 to 3, 3 to 5, 5 to 7, 7 and over. The liabilities run
--             short (motor about 1.9 years, liability about 3.1, property under a year), so the investment
--             policy keeps the bond book's weighted duration between 2 and 4.
--           - Issuer matched to the panel by Legal Entity Identifier, not by name: the custodian spells names
--             its own way.
--
-- Change log
--   2025-04-08  LA  First version for the April Investment Committee: grid only.
--   2025-10-07  LA  Reinsurer-issuer list added, with the two credit quality steps compared.
--   2026-01-12  LA  Year end; weighted duration by step; funds shown apart.
--
-- Caveats   The custodian's duration on floating-rate notes is to the next reset, which flatters the short end.
--           A reinsurer's parent or affiliate issuing under its own LEI is not caught by the match.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @valuation_date DATE = DATEFROMPARTS(2025, 12, 31);

-- 1. The grid: credit quality step by duration bucket, with each cell's share and the step's weighted duration.
WITH book AS (
    SELECT h.isin, h.asset_class, h.market_value_eur, h.modified_duration,
           ISNULL(CAST(h.credit_quality_step AS VARCHAR(3)), 'n/a') AS cqs,
           CASE WHEN h.modified_duration IS NULL THEN N'n/a'
                WHEN h.modified_duration < 1 THEN N'0-1'
                WHEN h.modified_duration < 3 THEN N'1-3'
                WHEN h.modified_duration < 5 THEN N'3-5'
                WHEN h.modified_duration < 7 THEN N'5-7'
                ELSE N'7+' END AS duration_bucket
    FROM inv.holding AS h
    WHERE h.valuation_date = @valuation_date
)
SELECT cqs,
       SUM(CASE WHEN duration_bucket = N'0-1' THEN market_value_eur ELSE 0 END)   AS dur_0_1,
       SUM(CASE WHEN duration_bucket = N'1-3' THEN market_value_eur ELSE 0 END)   AS dur_1_3,
       SUM(CASE WHEN duration_bucket = N'3-5' THEN market_value_eur ELSE 0 END)   AS dur_3_5,
       SUM(CASE WHEN duration_bucket = N'5-7' THEN market_value_eur ELSE 0 END)   AS dur_5_7,
       SUM(CASE WHEN duration_bucket = N'7+'  THEN market_value_eur ELSE 0 END)   AS dur_7_plus,
       SUM(CASE WHEN duration_bucket = N'n/a' THEN market_value_eur ELSE 0 END)   AS no_duration,
       SUM(market_value_eur)                                                     AS market_value_eur,
       CAST(SUM(market_value_eur) / NULLIF((SELECT SUM(x.market_value_eur) FROM inv.holding AS x
                                            WHERE x.valuation_date = @valuation_date), 0) AS DECIMAL(6, 4)) AS share_of_book,
       CAST(SUM(market_value_eur * modified_duration)
            / NULLIF(SUM(CASE WHEN modified_duration IS NOT NULL THEN market_value_eur END), 0) AS DECIMAL(7, 3)) AS weighted_duration,
       COUNT(*)                                                                  AS holdings
FROM book
GROUP BY ROLLUP (cqs)
ORDER BY GROUPING(cqs), cqs;

-- 2. Asset class by duration bucket: the bond book against the investment policy's duration range.
SELECT h.asset_class,
       SUM(h.market_value_eur)                                                                      AS market_value_eur,
       CAST(SUM(h.market_value_eur * h.modified_duration) / NULLIF(SUM(h.market_value_eur), 0) AS DECIMAL(7, 3)) AS weighted_duration,
       CASE WHEN h.asset_class LIKE N'%bond%'
                 AND SUM(h.market_value_eur * h.modified_duration) / NULLIF(SUM(h.market_value_eur), 0) NOT BETWEEN 2 AND 4
            THEN N'Outside policy range' ELSE N'' END                                               AS policy_check
FROM inv.holding AS h
WHERE h.valuation_date = @valuation_date
GROUP BY h.asset_class
ORDER BY market_value_eur DESC;

-- 3. Holdings issued by a reinsurer on the panel: the concentration check, with both credit quality steps.
SELECT rs.reinsurer_name, rs.lei, rs.country_code,
       rs.credit_quality_step                                     AS reinsurer_cqs,
       h.isin, h.asset_class, h.credit_quality_step               AS holding_cqs,
       h.market_value_eur, h.modified_duration,
       SUM(h.market_value_eur) OVER (PARTITION BY rs.reinsurer_id) AS issuer_total_eur,
       CASE WHEN h.credit_quality_step <> rs.credit_quality_step
            THEN N'Steps differ: senior debt and financial strength rated apart, or a stale rating' ELSE N'' END AS note
FROM inv.holding AS h
JOIN ri.reinsurer AS rs ON rs.lei = h.issuer_lei
WHERE h.valuation_date = @valuation_date
ORDER BY issuer_total_eur DESC, rs.reinsurer_name, h.market_value_eur DESC;
