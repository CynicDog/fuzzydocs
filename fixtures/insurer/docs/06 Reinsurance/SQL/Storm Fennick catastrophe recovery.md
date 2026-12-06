---
title: Storm Fennick catastrophe recovery by layer and reinsurer
path: 06 Reinsurance/SQL/Storm Fennick catastrophe recovery.sql
render: sql
dialect: tsql
author: Fergal Dunleavy, Head of Reinsurance
date: 2026-01-20
audience: Declan Moynihan, Chief Financial Officer; Brian Treacy, Financial Controller
facts:
  - events.stormFennick.grossUltimate
  - events.stormFennick.perRiskRecovery
  - events.stormFennick.catastropheLayers
  - reinsurance.programme.catastrophe
  - reinsurance.programme.panel
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: Storm Fennick (3-4 February 2025), recovery under the 2025 property catastrophe
-- excess of loss (CAT-2025), year-end 2025 position
--
-- Purpose   Re-perform the catastrophe recovery from the booked event loss: the loss to each layer, the recovery,
--           the reinstatement premium, each reinsurer's share, and the cash collected against what we advised.
--           The figures go to the CFO for the year-end reinsurance asset and to the 2026 renewal file.
-- Author    Fergal Dunleavy, Head of Reinsurance
-- Date      2026-01-20
-- Server    KMFIN01 (SQL Server), database KMFIN, schema ri
-- Sources   ri.treaty (CAT-2025 layers 1 to 3), ri.treaty_share, ri.reinsurer, ri.recovery (advices and cash)
-- Writes    Nothing: a calculation and a reconciliation, read-only
--
-- Treaty    Three layers, each any one event, with a 72-hour hours clause for windstorm; one reinstatement at 100%
--           additional premium, pro rata as to amount only (not as to time). The per-risk treaty (PRX-2025)
--           inures to the benefit of the catastrophe programme, so the event loss is taken net of per-risk
--           recoveries before it meets the retention. No storm claim reached the per-risk attachment of €1m, so
--           that deduction is nil this time; the query keeps it in for the next event.
--
-- Change log
--   2025-02-20  FD  First version for the loss advice to reinsurers: modelled loss, layer arithmetic only.
--   2025-04-04  FD  Booked loss in place of the model; reinstatement premium added; request for recovery.
--   2025-10-02  FD  Per reinsurer split and the collection check (Vantaa Mutual Re paid layer 2 late in Q3).
--   2026-01-20  FD  Year-end 2025 booked loss from the claims year-end advice of 12 January 2026.
--
-- Caveats   The booked loss is keyed below from the Claims advice, as KMFIN01 holds no claims. If the claims
--           system's storm incurred moves, the layer 2 recovery moves with it euro for euro: layer 1 is exhausted
--           and layer 3 is not reached.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @event_code      NVARCHAR(20)   = N'STORM-FENNICK';
DECLARE @treaty_id       CHAR(12)       = 'CAT-2025';
DECLARE @gross_event_loss DECIMAL(18, 2) = 42360799.00;   -- booked gross ultimate, household and commercial
DECLARE @reinstatement_rate DECIMAL(5, 4) = 1.0000;       -- one reinstatement at 100%

-- 1. Per-risk recoveries on storm claims, which come off the loss before the catastrophe layers.
DECLARE @per_risk_recovery DECIMAL(18, 2) =
    (SELECT ISNULL(SUM(r.recovery_eur), 0) FROM ri.recovery AS r
     WHERE r.event_code = @event_code AND r.treaty_id LIKE 'PRX-%');
DECLARE @net_event_loss DECIMAL(18, 2) = @gross_event_loss - @per_risk_recovery;

-- 2. Each layer: loss to the layer = the part of the net loss above the attachment, capped at the limit.
--    Reinstatement premium = the layer's premium x (recovery / limit) x 100%.
DROP TABLE IF EXISTS #layer;
SELECT t.layer_no, t.attachment_eur, t.limit_eur, t.deposit_premium_eur, t.rate_on_line,
       l.loss_to_layer AS recovery_eur,
       CAST(t.deposit_premium_eur * l.loss_to_layer / t.limit_eur * @reinstatement_rate AS DECIMAL(18, 2)) AS reinstatement_premium_eur,
       CAST(l.loss_to_layer / t.limit_eur AS DECIMAL(9, 6)) AS share_of_limit_used
INTO #layer
FROM ri.treaty AS t
CROSS APPLY (SELECT CASE WHEN @net_event_loss <= t.attachment_eur THEN 0
                         WHEN @net_event_loss - t.attachment_eur >= t.limit_eur THEN t.limit_eur
                         ELSE @net_event_loss - t.attachment_eur END AS loss_to_layer) AS l
WHERE t.treaty_id = @treaty_id;

-- The programme view: retention kept, each layer, and the net cost of the event to Kestrelmoor.
SELECT layer_no, attachment_eur, limit_eur, recovery_eur, share_of_limit_used, reinstatement_premium_eur,
       recovery_eur - reinstatement_premium_eur AS net_recovery_eur
FROM #layer
UNION ALL
SELECT NULL, NULL, NULL, SUM(recovery_eur), NULL, SUM(reinstatement_premium_eur),
       SUM(recovery_eur) - SUM(reinstatement_premium_eur)
FROM #layer
ORDER BY layer_no;

SELECT @gross_event_loss AS gross_event_loss, @per_risk_recovery AS per_risk_recovery, @net_event_loss AS net_event_loss,
       SUM(recovery_eur) AS catastrophe_recovery, SUM(reinstatement_premium_eur) AS reinstatement_premium,
       @net_event_loss - SUM(recovery_eur) + SUM(reinstatement_premium_eur) AS net_cost_of_event
FROM #layer;

-- 3. Each reinsurer's share: the panel writes every layer in the same proportions (ri.treaty_share by treaty).
--    Recovery and reinstatement premium are settled net on one account per reinsurer.
SELECT rs.reinsurer_name, rs.credit_quality_step, ts.share, l.layer_no,
       CAST(l.recovery_eur * ts.share AS DECIMAL(18, 2))                                  AS recovery_due_eur,
       CAST(l.reinstatement_premium_eur * ts.share AS DECIMAL(18, 2))                     AS reinstatement_premium_eur,
       CAST((l.recovery_eur - l.reinstatement_premium_eur) * ts.share AS DECIMAL(18, 2))  AS net_due_eur,
       SUM(CAST((l.recovery_eur - l.reinstatement_premium_eur) * ts.share AS DECIMAL(18, 2)))
           OVER (PARTITION BY rs.reinsurer_id)                                            AS net_due_all_layers_eur
FROM ri.treaty_share AS ts
JOIN ri.reinsurer AS rs ON rs.reinsurer_id = ts.reinsurer_id
CROSS JOIN #layer AS l
WHERE ts.treaty_id = @treaty_id AND l.recovery_eur > 0
ORDER BY ts.share DESC, rs.reinsurer_name, l.layer_no;

-- The panel must add to 100%, or the split above is wrong before it starts.
IF (SELECT SUM(share) FROM ri.treaty_share WHERE treaty_id = @treaty_id) <> 1.0000
    THROW 50201, 'CAT-2025 panel shares do not add to 100%', 1;

-- 4. Cash: what we advised and what has been collected, by layer, against this calculation. An advice that
--    differs from the calculation is a re-advice to send; advised less collected is the receivable.
WITH advised AS (
    SELECT r.layer_no, COUNT(*) AS advices, MIN(r.advised_date) AS first_advised, MAX(r.advised_date) AS last_advised,
           SUM(r.recovery_eur) AS advised_recovery_eur, SUM(ISNULL(r.reinstatement_premium_eur, 0)) AS advised_reinstatement_eur,
           SUM(ISNULL(r.collected_eur, 0)) AS collected_eur
    FROM ri.recovery AS r
    WHERE r.treaty_id = @treaty_id AND r.event_code = @event_code
    GROUP BY r.layer_no
)
SELECT l.layer_no, l.recovery_eur AS calculated_recovery_eur, a.advised_recovery_eur,
       l.recovery_eur - ISNULL(a.advised_recovery_eur, 0)                AS re_advice_needed_eur,
       l.reinstatement_premium_eur - ISNULL(a.advised_reinstatement_eur, 0) AS reinstatement_difference_eur,
       a.collected_eur,
       ISNULL(a.advised_recovery_eur, 0) - ISNULL(a.advised_reinstatement_eur, 0) - ISNULL(a.collected_eur, 0) AS outstanding_net_eur,
       a.advices, a.first_advised, a.last_advised,
       DATEDIFF(DAY, a.last_advised, DATEFROMPARTS(2025, 12, 31))       AS days_since_last_advice
FROM #layer AS l
LEFT JOIN advised AS a ON a.layer_no = l.layer_no
ORDER BY l.layer_no;
