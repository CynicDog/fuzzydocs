---
title: Storm Fennick recoveries by claim against the claims' payments
path: 06 Reinsurance/SQL/Storm Fennick recoveries by claim against payments.sql
render: sql
dialect: tsql
statement: select
author: Fergal Dunleavy, Head of Reinsurance
date: 2025-11-06
audience: Ronan Tierney, Chief Claims Officer; Brian Treacy, Financial Controller
facts:
  - events.stormFennick.dates
  - reinsurance.programme.catastrophe.hoursClause
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: Storm Fennick, the catastrophe recoveries allocated to each claim on the bordereau,
-- against what the claims system has paid on that claim
--
-- Purpose   The reinsurers' auditors asked, at the September review, for the bordereau behind CAT-2025's
--           recoveries tied to paid claims. This lists every storm claim the recoveries are allocated to, with
--           its payments and salvage from the claims system, and flags the claims that should not be on the
--           bordereau or are recovered ahead of payment.
-- Author    Fergal Dunleavy, Head of Reinsurance
-- Date      2025-11-06
-- Server    KMFIN01 (SQL Server), database KMFIN; the claims system read through the linked server KMCLM01
-- Reads     ri.recovery, KMCLM01.KMCLAIMS.CLM.CLAIM, KMCLM01.KMCLAIMS.CLM.PAYMENT, KMCLM01.KMCLAIMS.CLM.RECOVERY
-- Question  For each claim our catastrophe recovery rests on, has the claim been paid, net of salvage, as far as
--           the recovery allocated to it?
--
-- Treaty    The catastrophe layers respond to the event loss, not claim by claim; the bordereau allocates each
--           layer's recovery over the claims in proportion to their paid loss. A claim belongs to the event
--           only if it is coded STORM-FENNICK and occurred within the 72-hour hours clause, which for this
--           storm we date from 00:00 on 3 February 2025: occurrence dates 3, 4 and 5 February.
--           Salvage and subrogation received (CLM.RECOVERY) reduce the ultimate net loss the layers pay on.
--
-- Flags     E  the claim is not coded to the event in the claims system
--           H  occurrence date outside the hours clause
--           P  recovery allocated above the claim's paid net of salvage: recovered ahead of payment
--           R  the claim is closed and has recovery not collected
--
-- Change log
--   2025-04-02  FD  First version, for the request for recovery of 4 April: claims and payments only.
--   2025-07-08  FD  Salvage from CLM.RECOVERY; hours clause flag after two claims dated 7 February were found.
--   2025-11-06  FD  For the reinsurers' audit: flags E, P and R; totals by line of business.
--
-- Caveats   The linked server reads take about three minutes; payments and salvage are summed on the claims side
--           before the join, never joined row by row across the link. Payment types 'IN' (indemnity) and 'EX'
--           (fees) both count: loss adjusters' fees are part of the ultimate net loss under the wording.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @event_code   NVARCHAR(20) = N'STORM-FENNICK';
DECLARE @treaty_id    CHAR(12)     = 'CAT-2025';
DECLARE @clause_start DATE         = DATEFROMPARTS(2025, 2, 3);
DECLARE @clause_end   DATE         = DATEFROMPARTS(2025, 2, 5);
DECLARE @as_at        DATE         = DATEFROMPARTS(2025, 10, 31);

-- 1. Claim by claim.
WITH bordereau AS (
    SELECT r.claim_number,
           SUM(r.recovery_eur)              AS recovery_eur,
           SUM(ISNULL(r.collected_eur, 0))  AS collected_eur,
           MIN(r.layer_no)                  AS first_layer,
           MAX(r.layer_no)                  AS last_layer
    FROM ri.recovery AS r
    WHERE r.treaty_id = @treaty_id AND r.event_code = @event_code AND r.advised_date <= @as_at
    GROUP BY r.claim_number
), paid AS (
    SELECT p.CLM_NO,
           SUM(p.PAY_AMT)                                          AS paid_eur,
           SUM(CASE WHEN p.PAY_TYP_CD = 'EX' THEN p.PAY_AMT ELSE 0 END) AS of_which_fees_eur,
           COUNT(*)                                                AS payments,
           MAX(p.PAY_DT)                                           AS last_paid
    FROM KMCLM01.KMCLAIMS.CLM.PAYMENT AS p
    WHERE p.PAY_DT <= @as_at AND p.CCY_CD = 'EUR'
    GROUP BY p.CLM_NO
), salvage AS (
    SELECT s.CLM_NO, SUM(ISNULL(s.RCVD_AMT, 0)) AS salvage_eur
    FROM KMCLM01.KMCLAIMS.CLM.RECOVERY AS s
    WHERE s.RCVD_DT <= @as_at
    GROUP BY s.CLM_NO
)
SELECT b.claim_number, c.LOB_CD, c.CLM_STAT_CD, c.EVENT_CD, c.OCRD_DT, c.CNTY_NM,
       b.first_layer, b.last_layer, b.recovery_eur, b.collected_eur,
       ISNULL(pd.paid_eur, 0)                                         AS paid_eur,
       ISNULL(pd.of_which_fees_eur, 0)                                AS of_which_fees_eur,
       ISNULL(sv.salvage_eur, 0)                                      AS salvage_eur,
       ISNULL(pd.paid_eur, 0) - ISNULL(sv.salvage_eur, 0)             AS net_paid_eur,
       CAST(b.recovery_eur / NULLIF(ISNULL(pd.paid_eur, 0) - ISNULL(sv.salvage_eur, 0), 0) AS DECIMAL(7, 4)) AS recovery_on_net_paid,
       pd.last_paid,
       CONCAT_WS(N' ',
           CASE WHEN c.CLM_NO IS NULL OR ISNULL(c.EVENT_CD, '') <> @event_code THEN N'E' END,
           CASE WHEN c.OCRD_DT NOT BETWEEN @clause_start AND @clause_end THEN N'H' END,
           CASE WHEN b.recovery_eur > ISNULL(pd.paid_eur, 0) - ISNULL(sv.salvage_eur, 0) + 0.01 THEN N'P' END,
           CASE WHEN c.CLM_STAT_CD = 'CL' AND b.collected_eur < b.recovery_eur THEN N'R' END) AS flags
FROM bordereau AS b
LEFT JOIN KMCLM01.KMCLAIMS.CLM.CLAIM AS c ON c.CLM_NO = b.claim_number
LEFT JOIN paid AS pd ON pd.CLM_NO = c.CLM_NO
LEFT JOIN salvage AS sv ON sv.CLM_NO = c.CLM_NO
ORDER BY CASE WHEN c.CLM_NO IS NULL OR ISNULL(c.EVENT_CD, '') <> @event_code THEN 0 ELSE 1 END,
         b.recovery_eur DESC;

-- 2. The event as a whole by line of business: all storm claims paid against the recoveries allocated to them.
WITH event_claims AS (
    SELECT c.CLM_NO, c.LOB_CD, SUM(p.PAY_AMT) AS paid_eur
    FROM KMCLM01.KMCLAIMS.CLM.CLAIM AS c
    JOIN KMCLM01.KMCLAIMS.CLM.PAYMENT AS p ON p.CLM_NO = c.CLM_NO
    WHERE c.EVENT_CD = @event_code AND p.PAY_DT <= @as_at
    GROUP BY c.CLM_NO, c.LOB_CD
)
SELECT ec.LOB_CD,
       COUNT(*)                                                         AS claims_paid,
       SUM(ec.paid_eur)                                                 AS paid_eur,
       COUNT(r.claim_number)                                            AS claims_on_bordereau,
       SUM(CASE WHEN r.claim_number IS NOT NULL THEN ec.paid_eur END)   AS paid_on_bordereau_eur,
       SUM(r.recovery_eur)                                              AS recovery_eur
FROM event_claims AS ec
LEFT JOIN (SELECT x.claim_number, SUM(x.recovery_eur) AS recovery_eur
           FROM ri.recovery AS x
           WHERE x.treaty_id = @treaty_id AND x.event_code = @event_code AND x.advised_date <= @as_at
           GROUP BY x.claim_number) AS r ON r.claim_number = ec.CLM_NO
GROUP BY ROLLUP (ec.LOB_CD)
ORDER BY GROUPING(ec.LOB_CD), ec.LOB_CD;
