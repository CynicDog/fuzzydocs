---
title: Premium leakage - cancellations after a claim
path: 10 Distribution and products/SQL/Insight/Premium leakage - cancellations after a claim.sql
render: sql
dialect: spark
statement: select
author: Aisling Noonan, Senior Insight Analyst
date: 2025-11-25
audience: Fionnuala Ward, Head of Customer Insight; Aoife Carrabine, Chief Underwriting Officer; Brian Treacy, Financial Controller
---
-- =====================================================================================================================
-- Premium leakage: cancellations within 60 days of a claim, 2025 to 31 October
--
-- Purpose   Our wordings say no return premium is due on a cancelled term once a claim has been paid or is
--           pending on it. Internal Audit's sample in the summer found refunds that broke the rule; this sizes it
--           across the book. Every cancellation booked in 2025 whose term had a claim notified in the 60 days before
--           the cancellation took effect, the return premium and commission clawback on it, and what was paid on
--           the claim. A refund on a term with a paid claim is leakage; on a term with a declined or nil claim it is
--           allowed, and is shown so the two are not confused.
-- Author    Aisling Noonan, Senior Insight Analyst
-- Date      2025-11-25
-- Server    KMDW01 (Spark SQL on Delta), read only
-- Reads     silver.premium_transaction, silver.policy, silver.broker, silver.claim, silver.claim_payment
--
-- Question  How much premium did we hand back in 2025 on terms we had already paid claims on, by line and channel?
--
-- Change log
--   2025-08-18  AN  First version for Internal Audit's follow-up: motor, cancellations January to July.
--   2025-11-25  AN  All lines, to 31 October; payments on the claim up to the cancellation date; broker or direct;
--                   the nine policies cancelled after Operation Hawthorn flagged so they are not read as leakage
--                   (no refund was due and none should show).
--
-- Caveats   - A cancellation is transaction_type 'CN'; its premium is negative (the refund) and its commission
--             negative (the clawback). Refund here is shown positive.
--           - The 60 days run from the claim's notification date to the cancellation's effective date.
--           - Claims flagged by the SIU are not identified in silver; the Hawthorn cancellations are found by their
--             claims' cause and team instead, which is approximate.
-- =====================================================================================================================

WITH cancellations AS (
    SELECT x.transaction_id, x.policy_number, x.term_seq, x.effective_date, x.transaction_date,
           -x.gross_written_premium   AS refund,
           -x.commission              AS clawback
    FROM silver.premium_transaction AS x
    WHERE x.transaction_type = 'CN'
      AND x.transaction_date >= DATE'2025-01-01' AND x.transaction_date < DATE'2025-11-01'
),
claim_before AS (
    -- claims on the same term notified in the 60 days before the cancellation took effect
    SELECT n.transaction_id, c.claim_number, c.status, c.claims_team, c.notification_date,
           datediff(n.effective_date, c.notification_date) AS days_claim_to_cancel
    FROM cancellations AS n
    JOIN silver.claim AS c
      ON c.policy_number = n.policy_number
     AND c.term_seq = n.term_seq
    WHERE c.notification_date BETWEEN date_sub(n.effective_date, 60) AND n.effective_date
),
paid_before AS (
    SELECT cb.transaction_id, SUM(cp.amount) AS paid_before_cancel
    FROM claim_before AS cb
    JOIN silver.claim_payment AS cp
      ON cp.claim_number = cb.claim_number
    JOIN cancellations AS n
      ON n.transaction_id = cb.transaction_id
    WHERE cp.payment_date <= n.effective_date
    GROUP BY cb.transaction_id
),
flagged AS (
    SELECT n.transaction_id, n.refund, n.clawback, p.line_of_business,
           CASE WHEN p.broker_code IS NULL THEN 'DIRECT' ELSE b.broker_name END   AS channel,
           COUNT(cb.claim_number)                                                 AS claims_in_window,
           MIN(cb.days_claim_to_cancel)                                           AS days_since_last_claim,
           COALESCE(MAX(pb.paid_before_cancel), 0)                                AS paid_before_cancel,
           MAX(CASE WHEN cb.claims_team = 'LIT' AND p.line_of_business = 'MOT' THEN 1 ELSE 0 END) AS possible_hawthorn
    FROM cancellations AS n
    JOIN silver.policy AS p
      ON p.policy_number = n.policy_number
     AND p.term_seq = n.term_seq
    LEFT JOIN silver.broker AS b
      ON b.broker_code = p.broker_code
    LEFT JOIN claim_before AS cb
      ON cb.transaction_id = n.transaction_id
    LEFT JOIN paid_before AS pb
      ON pb.transaction_id = n.transaction_id
    GROUP BY n.transaction_id, n.refund, n.clawback, p.line_of_business,
             CASE WHEN p.broker_code IS NULL THEN 'DIRECT' ELSE b.broker_name END
)
SELECT f.line_of_business,
       f.channel,
       CASE WHEN f.claims_in_window = 0                        THEN '1 no claim in 60 days'
            WHEN f.possible_hawthorn = 1                       THEN '4 SIU cancellation (check)'
            WHEN f.paid_before_cancel > 0 AND f.refund > 0     THEN '3 LEAKAGE: refund after paid claim'
            ELSE '2 claim, nothing paid' END                   AS segment,
       COUNT(*)                                                AS cancellations,
       SUM(f.refund)                                           AS refund,
       SUM(f.clawback)                                         AS commission_clawed_back,
       SUM(f.refund) - SUM(f.clawback)                         AS net_refund,
       SUM(f.paid_before_cancel)                               AS claims_paid_before_cancel,
       round(AVG(f.days_since_last_claim), 1)                  AS avg_days_claim_to_cancel,
       round(100 * SUM(f.refund) / SUM(SUM(f.refund)) OVER (PARTITION BY f.line_of_business), 1) AS pct_of_line_refunds
FROM flagged AS f
GROUP BY f.line_of_business, f.channel, 3
ORDER BY f.line_of_business, 3 DESC, 5 DESC;
