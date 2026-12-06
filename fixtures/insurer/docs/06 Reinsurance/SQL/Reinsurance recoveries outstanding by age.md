---
title: Reinsurance recoveries outstanding by reinsurer and age
path: 06 Reinsurance/SQL/Reinsurance recoveries outstanding by age.sql
render: sql
dialect: tsql
statement: select
author: Fergal Dunleavy, Head of Reinsurance
date: 2025-09-30
audience: Brian Treacy, Financial Controller; Marieke van Dalen, Chief Risk Officer
facts:
  - reinsurance.programme.panel
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: reinsurance recoveries advised and not yet collected, by reinsurer and age
--
-- Purpose   The quarter-end ageing of what the panel owes us, for credit control (who to chase this week), for
--           the Financial Controller's review of the reinsurance asset and for the CRO's counterparty report.
-- Author    Fergal Dunleavy, Head of Reinsurance
-- Date      2025-09-30
-- Server    KMFIN01 (SQL Server), database KMFIN, schema ri
-- Reads     ri.recovery, ri.treaty_share, ri.reinsurer
-- Question  What does each reinsurer still owe us, how long since we advised it, and which advices are older than
--           the 30 days the treaty wordings give for settlement?
--
-- Rules     - Outstanding per advice = recovery less the reinstatement premium set off against it, less cash
--             collected; at 100%, then each reinsurer's share of the treaty (a share covers every layer).
--           - Age = days from advised_date to the quarter end. Buckets 0-30 (within terms), 31-60, 61-90, over
--             90. Over 90 days goes to the CRO by name and is considered for the non-performance allowance in
--             the reinsurance contracts held (IFRS 17 paragraph 63).
--           - Fully collected advices (outstanding at or below nil) are left out; an overpayment is listed in the
--             second result, as it is a liability to the reinsurer, not a reduction of another's debt.
--
-- Change log
--   2025-04-30  FD  First version after the Storm Fennick advices of 4 April.
--   2025-07-01  FD  Reinstatement premium set off, as the treaty settles net.
--   2025-09-30  FD  Q3: over-90 list by advice; Vantaa Mutual Re's late layer 2 payment.
--
-- Caveats   Collected is held at 100% against the advice, so a single reinsurer's late payment shows as a
--           shortfall spread over the panel until the cash book allocates it; check the bank reconciliation
--           before chasing anyone on this alone.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @as_at DATE = DATEFROMPARTS(2025, 9, 30);

-- 1. Ageing by reinsurer, the buckets across.
WITH outstanding AS (
    SELECT r.recovery_id, r.treaty_id, r.layer_no, r.event_code, r.advised_date,
           ts.reinsurer_id, ts.share,
           DATEDIFF(DAY, r.advised_date, @as_at) AS age_days,
           (r.recovery_eur - ISNULL(r.reinstatement_premium_eur, 0) - ISNULL(r.collected_eur, 0)) * ts.share AS due_eur
    FROM ri.recovery AS r
    JOIN ri.treaty_share AS ts ON ts.treaty_id = r.treaty_id
    WHERE r.advised_date <= @as_at
)
SELECT rs.reinsurer_name, rs.credit_quality_step,
       COUNT(*)                                                                    AS advices,
       SUM(CASE WHEN o.age_days <= 30 THEN o.due_eur ELSE 0 END)                   AS days_0_30,
       SUM(CASE WHEN o.age_days BETWEEN 31 AND 60 THEN o.due_eur ELSE 0 END)       AS days_31_60,
       SUM(CASE WHEN o.age_days BETWEEN 61 AND 90 THEN o.due_eur ELSE 0 END)       AS days_61_90,
       SUM(CASE WHEN o.age_days > 90 THEN o.due_eur ELSE 0 END)                    AS over_90,
       SUM(o.due_eur)                                                              AS total_due,
       CAST(SUM(o.due_eur * o.age_days) / NULLIF(SUM(o.due_eur), 0) AS DECIMAL(9, 1)) AS weighted_age_days,
       CAST(SUM(CASE WHEN o.age_days > 90 THEN o.due_eur ELSE 0 END) / NULLIF(SUM(o.due_eur), 0) AS DECIMAL(6, 4)) AS over_90_share
FROM outstanding AS o
JOIN ri.reinsurer AS rs ON rs.reinsurer_id = o.reinsurer_id
WHERE o.due_eur > 0
GROUP BY GROUPING SETS ((rs.reinsurer_name, rs.credit_quality_step), ())
ORDER BY GROUPING(rs.reinsurer_name), SUM(o.due_eur) DESC;

-- 2. Every advice past terms or overpaid, with the reinsurer, for the chase list.
SELECT rs.reinsurer_name, r.recovery_id, r.treaty_id, r.layer_no, r.event_code, r.claim_number, r.advised_date,
       DATEDIFF(DAY, r.advised_date, @as_at)                                                    AS age_days,
       r.recovery_eur, r.reinstatement_premium_eur, r.collected_eur, ts.share,
       CAST((r.recovery_eur - ISNULL(r.reinstatement_premium_eur, 0) - ISNULL(r.collected_eur, 0)) * ts.share
            AS DECIMAL(18, 2))                                                                  AS due_eur,
       CASE WHEN r.recovery_eur - ISNULL(r.reinstatement_premium_eur, 0) - ISNULL(r.collected_eur, 0) < 0
                THEN N'Overpaid: refund or set off'
            WHEN DATEDIFF(DAY, r.advised_date, @as_at) > 90 THEN N'Over 90 days: to the CRO'
            ELSE N'Past terms: chase' END                                                       AS action
FROM ri.recovery AS r
JOIN ri.treaty_share AS ts ON ts.treaty_id = r.treaty_id
JOIN ri.reinsurer AS rs ON rs.reinsurer_id = ts.reinsurer_id
WHERE r.advised_date <= @as_at
  AND (   (DATEDIFF(DAY, r.advised_date, @as_at) > 30
           AND r.recovery_eur - ISNULL(r.reinstatement_premium_eur, 0) - ISNULL(r.collected_eur, 0) > 0)
       OR r.recovery_eur - ISNULL(r.reinstatement_premium_eur, 0) - ISNULL(r.collected_eur, 0) < 0)
ORDER BY rs.reinsurer_name, age_days DESC, r.recovery_id;
