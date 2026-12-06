---
title: Fraud indicators across policy and claim
path: 07 Risk and compliance/SQL/Fraud indicators across policy and claim.sql
render: sql
dialect: spark
statement: select
author: Rachel Dempsey, Risk Analyst
date: 2025-12-15
audience: Marieke van Dalen, Chief Risk Officer; Ciarán Mulready, Head of Special Investigations Unit
---
-- =====================================================================================================================
-- Fraud indicators across policy and claim: early claims, claims after a cover increase, repeat claims on short
-- tenure
--
-- Purpose   The claims system's SIU referral rules look at the claim alone. The ring the SIU broke in April 2025
--           (Operation Hawthorn) showed its pattern only across systems: new policies, bought direct, a mid-term
--           change, then a claim within weeks, several customers new to us at once. The fraud risk in the risk
--           register (Q4 2025) asks for a detective control that reads policy and claim together; this is the
--           prototype. It scores each claim notified in 2025 on five indicators and lists those scoring two or more
--           for the SIU's triage, with the handling team so Ciarán can see where they landed.
-- Author    Rachel Dempsey, Risk Analyst, Risk Management Function, for Marieke van Dalen
-- Date      2025-12-15
-- Server    KMDW01 (Spark SQL on Delta), read only
-- Reads     silver.claim, silver.policy, silver.customer, silver.premium_transaction, silver.employee
--
-- Question  Which 2025 claims carry two or more of the indicators the Hawthorn ring showed, and are they
--           reaching the SIU or being handled in fast track?
--
-- Change log
--   2025-06-30  RD  First version with Ciarán: claims within 30 days of inception, motor only; tested against the
--                   fourteen Hawthorn claims, of which it found eleven.
--   2025-12-15  RD  All lines; mid-term cover increase before the loss; repeat claims on short tenure; late
--                   notification; the handler's team and location from silver.employee.
--
-- Caveats   - Indicators, not findings: a claim in the first month of a policy is usually just bad luck. The SIU
--             decides; this only orders the queue.
--           - Tenure is from silver.customer.customer_since; a customer migrated to Larch keeps the legacy date.
--           - silver.employee carries no names, by design; the handler is reported by team and location only.
-- =====================================================================================================================

WITH claim_term AS (
    SELECT c.claim_number, c.line_of_business, c.occurrence_date, c.notification_date, c.claims_team, c.status,
           c.handler_id, p.policy_number, p.term_seq, p.customer_id, p.broker_code, p.inception_date,
           cu.customer_since, cu.party_type,
           datediff(c.occurrence_date, p.inception_date)                    AS days_from_inception,
           datediff(c.notification_date, c.occurrence_date)                 AS days_to_notify,
           months_between(c.occurrence_date, cu.customer_since)             AS tenure_months
    FROM silver.claim AS c
    JOIN silver.policy AS p
      ON p.policy_number = c.policy_number
     AND p.term_seq = c.term_seq
    JOIN silver.customer AS cu
      ON cu.customer_id = p.customer_id
    WHERE c.notification_date >= DATE'2025-01-01' AND c.notification_date < DATE'2026-01-01'
),
-- a mid-term adjustment that raised the premium (cover added) in the 30 days before the loss
cover_increase AS (
    SELECT ct.claim_number, MAX(x.effective_date) AS last_increase_date
    FROM claim_term AS ct
    JOIN silver.premium_transaction AS x
      ON x.policy_number = ct.policy_number
     AND x.term_seq = ct.term_seq
    WHERE x.transaction_type = 'MA'
      AND x.gross_written_premium > 0
      AND x.effective_date BETWEEN date_sub(ct.occurrence_date, 30) AND ct.occurrence_date
    GROUP BY ct.claim_number
),
scored AS (
    SELECT ct.claim_number, ct.line_of_business, ct.policy_number, ct.term_seq, ct.occurrence_date,
           ct.notification_date, ct.days_from_inception, ct.days_to_notify, ct.tenure_months, ct.claims_team,
           ct.handler_id, ct.status, ct.customer_id,
           ci.last_increase_date,
           -- claims by the same customer within twelve months, counted across all their policies
           COUNT(*) OVER (PARTITION BY ct.customer_id ORDER BY ct.occurrence_date
                          RANGE BETWEEN INTERVAL 365 DAYS PRECEDING AND CURRENT ROW)          AS customer_claims_12m,
           CASE WHEN ct.days_from_inception <= 30 AND ct.term_seq = 1 THEN 1 ELSE 0 END     AS ind_early_claim,
           CASE WHEN ci.claim_number IS NOT NULL THEN 1 ELSE 0 END                          AS ind_cover_increase,
           CASE WHEN ct.days_to_notify > 60 THEN 1 ELSE 0 END                               AS ind_late_notice,
           CASE WHEN ct.broker_code IS NULL AND ct.tenure_months < 6 THEN 1 ELSE 0 END      AS ind_new_direct
    FROM claim_term AS ct
    LEFT JOIN cover_increase AS ci
      ON ci.claim_number = ct.claim_number
)
SELECT s.claim_number,
       s.line_of_business,
       s.policy_number,
       s.term_seq,
       s.occurrence_date,
       s.notification_date,
       s.days_from_inception,
       s.days_to_notify,
       round(s.tenure_months, 1)                                                    AS tenure_months,
       s.customer_claims_12m,
       s.last_increase_date,
       s.ind_early_claim, s.ind_cover_increase, s.ind_late_notice, s.ind_new_direct,
       CASE WHEN s.customer_claims_12m >= 2 AND s.tenure_months < 12 THEN 1 ELSE 0 END AS ind_repeat_short_tenure,
       s.ind_early_claim + s.ind_cover_increase + s.ind_late_notice + s.ind_new_direct
         + CASE WHEN s.customer_claims_12m >= 2 AND s.tenure_months < 12 THEN 1 ELSE 0 END AS score,
       s.claims_team,
       e.business_function                                                          AS handler_function,
       e.location_code                                                              AS handler_location,
       s.status,
       CASE WHEN s.claims_team = 'FST' THEN 'IN FAST TRACK: REVIEW BEFORE PAYMENT' ELSE '' END AS action
FROM scored AS s
LEFT JOIN silver.employee AS e
  ON e.employee_id = s.handler_id
WHERE s.ind_early_claim + s.ind_cover_increase + s.ind_late_notice + s.ind_new_direct
      + CASE WHEN s.customer_claims_12m >= 2 AND s.tenure_months < 12 THEN 1 ELSE 0 END >= 2
ORDER BY 17 DESC, s.notification_date;
