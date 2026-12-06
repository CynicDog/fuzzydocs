---
title: Issuer concentration against limits, month on month
path: 02 Finance/Investments/SQL/Issuer concentration against limits.sql
render: sql
dialect: tsql
statement: select
author: Lorcan Ahearne, Investment Analyst
date: 2025-11-20
audience: The Investment Committee; Marieke van Dalen, Chief Risk Officer
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: investment holdings by issuer against the investment policy's issuer limits, month on
-- month, with the reinsurance recoverables of issuers that are also our reinsurers
--
-- Purpose   The monthly issuer limit monitor for the Investment Committee: each issuer's share of the book at the
--           month end against its limit, the month before beside it, new and worsening breaches first, and, for
--           an issuer that is also a reinsurer, the recoveries it owes us added to the holding.
-- Author    Lorcan Ahearne, Investment Analyst, Finance (reporting to Brian Treacy, Financial Controller)
-- Date      2025-11-20
-- Server    KMFIN01 (SQL Server), database KMFIN
-- Reads     inv.holding (the month and the month before), ri.reinsurer, ri.treaty_share, ri.recovery
-- Question  Which issuers are above, or close to, their limit this month, which are new, and how large is our
--           whole exposure to a reinsurer we also hold the paper of?
--
-- Limits    Investment policy (approved by the Board, June 2025): a single issuer may be at most 5% of the book
--           at credit quality step 0 or 1, 3% at step 2, 1.5% at step 3 and nil below; unrated holdings 1%.
--           Government bonds of EEA states are outside the limit. Watch at 80% of the limit.
--           Solvency II's market concentration sub-module counts excess exposure above a threshold of 3% of the
--           assets for steps 0 to 2 and 1.5% for steps 3 to 6 (Delegated Regulation (EU) 2015/35, Article 184)
--           and exempts exposures to EEA governments; our policy limits sit at or inside those thresholds so
--           that the sub-module stays at nil.
--           Reinsurance recoverables are counterparty default risk in Solvency II, not market concentration; the
--           Committee looks at the combined figure because a failure would hit both at once.
--
-- Change log
--   2025-02-18  LA  First version: one month, issuer shares and limits.
--   2025-06-17  LA  Month before beside the month, by the holding's own row a month earlier; new breaches first.
--   2025-11-20  LA  Reinsurer recoverables added by LEI after the October Risk Committee.
--
-- Caveats   The worst step of an issuer's holdings sets its limit. Issuers are not grouped into their corporate
--           groups (no parent LEI in inv.holding), so a group with two issuing entities shows as two.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @valuation_date DATE = DATEFROMPARTS(2025, 10, 31);
DECLARE @watch_level    DECIMAL(5, 4) = 0.8000;

WITH issuer_month AS (
    SELECT h.issuer_lei,
           MAX(ISNULL(h.credit_quality_step, 9))                                   AS worst_cqs,
           MAX(CASE WHEN h.asset_class = N'Government bond' THEN 1 ELSE 0 END)     AS government,
           COUNT(*)                                                                AS holdings,
           SUM(h.market_value_eur)                                                 AS market_value_eur,
           SUM(ISNULL(p.market_value_eur, 0))                                      AS prior_market_value_eur,
           SUM(CASE WHEN p.isin IS NULL THEN h.market_value_eur ELSE 0 END)        AS bought_in_month_eur
    FROM inv.holding AS h
    LEFT JOIN inv.holding AS p ON p.isin = h.isin AND p.valuation_date = EOMONTH(h.valuation_date, -1)
    WHERE h.valuation_date = @valuation_date
    GROUP BY h.issuer_lei
), book AS (
    SELECT SUM(h.market_value_eur) AS total_eur,
           (SELECT SUM(p.market_value_eur) FROM inv.holding AS p
            WHERE p.valuation_date = EOMONTH(@valuation_date, -1)) AS prior_total_eur
    FROM inv.holding AS h
    WHERE h.valuation_date = @valuation_date
), ri_due AS (
    SELECT ts.reinsurer_id,
           SUM((r.recovery_eur - ISNULL(r.reinstatement_premium_eur, 0) - ISNULL(r.collected_eur, 0)) * ts.share) AS recoveries_due_eur
    FROM ri.recovery AS r
    JOIN ri.treaty_share AS ts ON ts.treaty_id = r.treaty_id
    WHERE r.advised_date <= @valuation_date
    GROUP BY ts.reinsurer_id
), scored AS (
    SELECT i.issuer_lei, i.worst_cqs, i.government, i.holdings, i.market_value_eur, i.prior_market_value_eur,
           i.bought_in_month_eur, b.total_eur, b.prior_total_eur,
           CAST(i.market_value_eur / NULLIF(b.total_eur, 0) AS DECIMAL(7, 5))             AS share_of_book,
           CAST(i.prior_market_value_eur / NULLIF(b.prior_total_eur, 0) AS DECIMAL(7, 5)) AS prior_share_of_book,
           CASE WHEN i.government = 1 THEN NULL
                WHEN i.worst_cqs <= 1 THEN 0.05000
                WHEN i.worst_cqs = 2  THEN 0.03000
                WHEN i.worst_cqs = 3  THEN 0.01500
                WHEN i.worst_cqs = 9  THEN 0.01000
                ELSE 0 END                                                                AS issuer_limit
    FROM issuer_month AS i
    CROSS JOIN book AS b
)
SELECT s.issuer_lei, rs.reinsurer_name, s.worst_cqs, s.government, s.holdings,
       s.market_value_eur, s.share_of_book, s.prior_share_of_book, s.issuer_limit,
       CAST(s.share_of_book / NULLIF(s.issuer_limit, 0) AS DECIMAL(7, 4))                AS limit_used,
       s.bought_in_month_eur,
       ISNULL(d.recoveries_due_eur, 0)                                                   AS ri_recoveries_due_eur,
       s.market_value_eur + ISNULL(d.recoveries_due_eur, 0)                              AS combined_exposure_eur,
       CASE WHEN s.issuer_limit IS NULL THEN N'Exempt: EEA government'
            WHEN s.share_of_book > s.issuer_limit AND ISNULL(s.prior_share_of_book, 0) <= s.issuer_limit THEN N'New breach'
            WHEN s.share_of_book > s.issuer_limit AND s.share_of_book > s.prior_share_of_book THEN N'Breach, worsening'
            WHEN s.share_of_book > s.issuer_limit THEN N'Breach, reducing'
            WHEN s.share_of_book > s.issuer_limit * @watch_level THEN N'Watch'
            ELSE N'Within limit' END                                                     AS status
FROM scored AS s
LEFT JOIN ri.reinsurer AS rs ON rs.lei = s.issuer_lei
LEFT JOIN ri_due AS d ON d.reinsurer_id = rs.reinsurer_id
ORDER BY CASE WHEN s.share_of_book > s.issuer_limit THEN 0
              WHEN s.share_of_book > s.issuer_limit * @watch_level THEN 1
              WHEN rs.reinsurer_id IS NOT NULL THEN 2 ELSE 3 END,
         s.share_of_book DESC;
