---
title: Reinsurer exposure by credit quality step
path: 06 Reinsurance/SQL/Reinsurer exposure by credit quality step.sql
render: sql
dialect: tsql
statement: select
author: Fergal Dunleavy, Head of Reinsurance
date: 2025-12-08
audience: Declan Moynihan, Chief Financial Officer; Marieke van Dalen, Chief Risk Officer
facts:
  - reinsurance.programme.panel
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: exposure to each reinsurer by credit quality step: its share of each treaty, the
-- limits it stands behind, and the recoveries it owes us
--
-- Purpose   For the 2026 renewal file and the Risk Committee's counterparty report: what each reinsurer on the
--           panel writes of each treaty and layer, what that puts at risk if it fails (limit and recoveries due),
--           and the total by credit quality step, with the checks that every panel adds to 100% and that nobody
--           below step 2 is on a treaty.
-- Author    Fergal Dunleavy, Head of Reinsurance
-- Date      2025-12-08
-- Server    KMFIN01 (SQL Server), database KMFIN, schema ri
-- Reads     ri.treaty_share, ri.reinsurer, ri.treaty, ri.recovery
-- Question  How much do we stand to lose, by reinsurer and by credit quality step, through the limits each one
--           writes and the recoveries each one has yet to pay?
--
-- Rules     - A share applies to every layer of its treaty, so a reinsurer's limit is its share of the sum of
--             the layers' limits. The motor top layer is unlimited (limit_eur NULL) and is counted apart.
--           - Recoveries due = advised recovery less reinstatement premium (settled net on the same account)
--             less cash collected, at 100%, then times the share. Collected is held at 100% too.
--           - Credit quality step as Solvency II maps the rating (Article 109a of Directive 2009/138/EC). The
--             reinsurance security policy admits steps 1 and 2 only; anything else is listed as a breach.
--           - IFRS 17 paragraph 63: the reinsurance asset allows for the risk of the reinsurer not performing;
--             this is the exposure that allowance is measured on.
--
-- Change log
--   2025-01-09  FD  First version for the 2025 renewal: shares and limits, no recoveries.
--   2025-06-03  FD  Recoveries due after Storm Fennick; panel check.
--   2025-12-08  FD  For the 2026 renewal: treaties of both years; unlimited layer kept apart.
--
-- Caveats   Collections are allocated to the panel by share; Vantaa Mutual Re paid its layer 2 share late in Q3,
--           so its own collected figure differs from the share-based one until the cash book is matched.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @as_at DATE = DATEFROMPARTS(2025, 11, 30);

-- 1. Each reinsurer on each treaty: share, limit written, premium, recoveries due.
WITH treaty_terms AS (
    SELECT t.treaty_id, MIN(t.treaty_type) AS treaty_type, MIN(t.inception_date) AS inception_date,
           COUNT(*)                                           AS layers,
           SUM(t.limit_eur)                                   AS limit_eur,
           SUM(CASE WHEN t.limit_eur IS NULL THEN 1 ELSE 0 END) AS unlimited_layers,
           SUM(t.deposit_premium_eur)                         AS deposit_premium_eur
    FROM ri.treaty AS t
    WHERE t.inception_date <= @as_at
    GROUP BY t.treaty_id
), due AS (
    SELECT r.treaty_id,
           SUM(r.recovery_eur)                                                        AS advised_eur,
           SUM(ISNULL(r.reinstatement_premium_eur, 0))                                AS reinstatement_eur,
           SUM(ISNULL(r.collected_eur, 0))                                            AS collected_eur
    FROM ri.recovery AS r
    JOIN ri.treaty AS t ON t.treaty_id = r.treaty_id AND t.layer_no = r.layer_no
    WHERE r.advised_date <= @as_at
    GROUP BY r.treaty_id
)
SELECT rs.credit_quality_step, rs.reinsurer_name, rs.country_code, tt.treaty_id, tt.treaty_type, tt.layers,
       ts.share,
       CAST(tt.limit_eur * ts.share AS DECIMAL(18, 2))                                            AS limit_written_eur,
       tt.unlimited_layers,
       CAST(tt.deposit_premium_eur * ts.share AS DECIMAL(18, 2))                                  AS premium_eur,
       CAST((ISNULL(d.advised_eur, 0) - ISNULL(d.reinstatement_eur, 0) - ISNULL(d.collected_eur, 0)) * ts.share
            AS DECIMAL(18, 2))                                                                    AS recoveries_due_eur,
       SUM(ts.share) OVER (PARTITION BY tt.treaty_id)                                             AS panel_total,
       CASE WHEN rs.credit_quality_step > 2 THEN N'Below security policy' ELSE N'' END            AS security_check
FROM ri.treaty_share AS ts
JOIN ri.reinsurer AS rs ON rs.reinsurer_id = ts.reinsurer_id
JOIN treaty_terms AS tt ON tt.treaty_id = ts.treaty_id
LEFT JOIN due AS d ON d.treaty_id = ts.treaty_id
ORDER BY rs.credit_quality_step, rs.reinsurer_name, tt.treaty_id;

-- 2. By credit quality step and reinsurer: the counterparty view, with each one's share of the recoveries due.
WITH due AS (
    SELECT r.treaty_id,
           SUM(r.recovery_eur - ISNULL(r.reinstatement_premium_eur, 0) - ISNULL(r.collected_eur, 0)) AS net_due_eur
    FROM ri.recovery AS r
    WHERE r.advised_date <= @as_at
    GROUP BY r.treaty_id
), written AS (
    SELECT t.treaty_id, SUM(t.limit_eur) AS limit_eur
    FROM ri.treaty AS t
    WHERE t.inception_date <= @as_at
    GROUP BY t.treaty_id
)
SELECT rs.credit_quality_step, rs.reinsurer_name,
       COUNT(DISTINCT ts.treaty_id)                                                   AS treaties,
       SUM(w.limit_eur * ts.share)                                                    AS limit_written_eur,
       SUM(ISNULL(d.net_due_eur, 0) * ts.share)                                       AS recoveries_due_eur,
       -- denominator at 100%, not a window: the window would count the ROLLUP's subtotal rows as well
       CAST(SUM(ISNULL(d.net_due_eur, 0) * ts.share)
            / NULLIF((SELECT SUM(x.recovery_eur - ISNULL(x.reinstatement_premium_eur, 0) - ISNULL(x.collected_eur, 0))
                      FROM ri.recovery AS x WHERE x.advised_date <= @as_at), 0) AS DECIMAL(6, 4)) AS share_of_recoveries_due
FROM ri.treaty_share AS ts
JOIN ri.reinsurer AS rs ON rs.reinsurer_id = ts.reinsurer_id
JOIN written AS w ON w.treaty_id = ts.treaty_id
LEFT JOIN due AS d ON d.treaty_id = ts.treaty_id
GROUP BY ROLLUP (rs.credit_quality_step, rs.reinsurer_name)
ORDER BY GROUPING(rs.credit_quality_step), rs.credit_quality_step, GROUPING(rs.reinsurer_name), rs.reinsurer_name;

-- 3. Panels that do not add to 100%: any row here makes every split above wrong.
SELECT t.treaty_id, COUNT(DISTINCT t.layer_no) AS layers, p.reinsurers, ISNULL(p.panel_total, 0) AS panel_total
FROM ri.treaty AS t
LEFT JOIN (SELECT ts.treaty_id, COUNT(*) AS reinsurers, SUM(ts.share) AS panel_total
           FROM ri.treaty_share AS ts
           GROUP BY ts.treaty_id) AS p ON p.treaty_id = t.treaty_id
GROUP BY t.treaty_id, p.reinsurers, p.panel_total
HAVING ISNULL(p.panel_total, 0) <> 1.0000;
