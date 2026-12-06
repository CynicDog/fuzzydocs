---
title: Direct against broker channel - combined ratio proxy
path: 10 Distribution and products/SQL/Insight/Direct against broker channel - combined ratio proxy.sql
render: sql
dialect: spark
statement: select
author: Lorcan Hegarty, Strategy and Planning Analyst
date: 2025-12-02
audience: Siobhán Ferriter, Chief Executive Officer; Declan Moynihan, Chief Financial Officer; Kevin Lally, Head of Distribution
---
-- =====================================================================================================================
-- Direct against broker channel, 2025 to 30 November: a combined ratio proxy by line
--
-- Purpose   The 2026 plan debate (Board, 11 December 2025) turns on whether to push private motor and household
--           harder through the direct channel. The finance combined ratio is not split by channel, so this builds a
--           proxy from the lakehouse: loss ratio on earned premium, commission ratio on written premium, and for
--           direct business the acquisition cost the commission does not capture (marketing, aggregator fees),
--           taken from the plan's own assumptions below. It is a ranking of channels, not a restatement of results.
-- Author    Lorcan Hegarty, Strategy and Planning Analyst, Office of the CEO
-- Date      2025-12-02
-- Server    KMDW01 (Spark SQL on Delta), read only
-- Reads     silver.policy, silver.broker, silver.premium_transaction, silver.claim, silver.claim_financial,
--           gold.earned_exposure
--
-- Question  On each line sold both ways, which channel costs less per euro of premium once claims, commission and
--           direct acquisition are counted?
--
-- Change log
--   2025-10-01  LH  First version: loss ratio by channel, motor and household, accident months January to August.
--   2025-12-02  LH  To 30 November; commission from premium transactions; direct acquisition and admin loadings from
--                   the plan assumptions; Storm Fennick shown in and out; Netherlands brokers excluded.
--
-- Caveats   - Direct acquisition 7% (motor) and 9% (household) of written premium, and admin 11% on both channels:
--             the plan's assumptions, not measured costs. Change them in the loadings CTE, nowhere else.
--           - Loss ratio is on accident months January to November 2025 against premium earned in the same months;
--             incurred at the 30 November month end without IBNR, which flatters both channels alike.
--           - Commercial lines are broker-only and are shown for scale, not for comparison.
-- =====================================================================================================================

WITH loadings AS (
    SELECT 'MOT' AS line_of_business, 0.07 AS direct_acquisition, 0.11 AS admin UNION ALL
    SELECT 'HHD', 0.09, 0.11 UNION ALL
    SELECT 'COM', 0.00, 0.11 UNION ALL
    SELECT 'LIA', 0.00, 0.11
),
term AS (
    -- Irish terms with their channel: a broker on the term makes it broker business
    SELECT p.policy_number, p.term_seq, p.line_of_business,
           CASE WHEN p.broker_code IS NULL THEN 'DIRECT' ELSE 'BROKER' END AS channel
    FROM silver.policy AS p
    LEFT JOIN silver.broker AS b
      ON b.broker_code = p.broker_code
    WHERE p.line_of_business IN ('MOT', 'HHD', 'COM', 'LIA')
      AND COALESCE(b.country_code, 'IE') = 'IE'
),
written AS (
    SELECT t.channel, t.line_of_business,
           SUM(x.gross_written_premium)  AS gwp,
           SUM(x.commission)             AS commission
    FROM silver.premium_transaction AS x
    JOIN term AS t
      ON t.policy_number = x.policy_number
     AND t.term_seq = x.term_seq
    WHERE x.transaction_date >= DATE'2025-01-01' AND x.transaction_date < DATE'2025-12-01'
    GROUP BY t.channel, t.line_of_business
),
earned AS (
    SELECT t.channel, t.line_of_business, SUM(e.earned_premium) AS earned_premium
    FROM gold.earned_exposure AS e
    JOIN term AS t
      ON t.policy_number = e.policy_number
     AND t.term_seq = e.term_seq
    WHERE e.month >= DATE'2025-01-01' AND e.month < DATE'2025-12-01'
    GROUP BY t.channel, t.line_of_business
),
incurred AS (
    SELECT t.channel, t.line_of_business,
           SUM(f.incurred)                                                              AS incurred,
           SUM(CASE WHEN COALESCE(c.event_code, '') <> 'STORM-FENNICK' THEN f.incurred ELSE 0 END) AS incurred_ex_storm
    FROM silver.claim AS c
    JOIN term AS t
      ON t.policy_number = c.policy_number
     AND t.term_seq = c.term_seq
    JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date = DATE'2025-11-30'
    WHERE c.occurrence_date >= DATE'2025-01-01' AND c.occurrence_date < DATE'2025-12-01'
    GROUP BY t.channel, t.line_of_business
),
ratios AS (
    SELECT w.line_of_business, w.channel, w.gwp, ea.earned_premium, i.incurred, i.incurred_ex_storm, w.commission,
           i.incurred / NULLIF(ea.earned_premium, 0)                                   AS loss_ratio,
           i.incurred_ex_storm / NULLIF(ea.earned_premium, 0)                          AS loss_ratio_ex_storm,
           w.commission / NULLIF(w.gwp, 0)                                             AS commission_ratio,
           CASE WHEN w.channel = 'DIRECT' THEN l.direct_acquisition ELSE 0 END         AS direct_acquisition_ratio,
           l.admin                                                                     AS admin_ratio
    FROM written AS w
    JOIN earned AS ea   ON ea.channel = w.channel AND ea.line_of_business = w.line_of_business
    LEFT JOIN incurred AS i ON i.channel = w.channel AND i.line_of_business = w.line_of_business
    JOIN loadings AS l  ON l.line_of_business = w.line_of_business
)
SELECT r.line_of_business,
       r.channel,
       r.gwp,
       r.earned_premium,
       r.incurred,
       round(100 * r.loss_ratio, 1)                                                    AS loss_ratio_pct,
       round(100 * r.loss_ratio_ex_storm, 1)                                           AS loss_ratio_ex_storm_pct,
       round(100 * r.commission_ratio, 1)                                              AS commission_ratio_pct,
       round(100 * r.direct_acquisition_ratio, 1)                                      AS direct_acquisition_pct,
       round(100 * (r.loss_ratio + r.commission_ratio + r.direct_acquisition_ratio + r.admin_ratio), 1) AS combined_proxy_pct,
       round(100 * (r.loss_ratio_ex_storm + r.commission_ratio + r.direct_acquisition_ratio + r.admin_ratio), 1) AS combined_proxy_ex_storm_pct,
       -- points by which this channel beats (negative) or trails the other on the same line, ex storm
       round(100 * ((r.loss_ratio_ex_storm + r.commission_ratio + r.direct_acquisition_ratio)
                    - (SUM(r.loss_ratio_ex_storm + r.commission_ratio + r.direct_acquisition_ratio)
                           OVER (PARTITION BY r.line_of_business)
                       - (r.loss_ratio_ex_storm + r.commission_ratio + r.direct_acquisition_ratio))), 1) AS pts_vs_other_channel,
       round(100 * r.gwp / SUM(r.gwp) OVER (PARTITION BY r.line_of_business), 1)       AS channel_share_of_line_pct
FROM ratios AS r
ORDER BY r.line_of_business, r.channel;
