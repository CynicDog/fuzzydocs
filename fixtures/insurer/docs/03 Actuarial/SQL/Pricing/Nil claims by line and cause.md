---
title: Nil claims - share closed with no indemnity payment by line and cause
path: 03 Actuarial/SQL/Pricing/Nil claims by line and cause.sql
render: sql
dialect: spark
statement: select
author: Sinéad Galvin, Pricing Analyst
date: 2025-09-03
audience: Dr Yusuf Adeyemi, Head of Pricing
---
-- =====================================================================================================================
-- Kestrelmoor lakehouse (KMDW01): nil claims by line, cause and year of closure
--
-- Purpose   The share of closed claims settled with no indemnity payment, by line and cause of loss, and what
--           they cost to handle. The rating models are fitted on non-nil frequency; the nil rate turns that into
--           the reported frequency the claims team and the reserving triangles count, and the expense on nil
--           claims is part of the claims handling loading.
-- Author    Sinéad Galvin, Pricing Analyst, for Dr Yusuf Adeyemi, Head of Pricing
-- Date      2025-09-03
-- Server    KMDW01 (Spark SQL on Delta), pricing workspace
-- Reads     silver.claim, silver.claim_payment
--
-- Question  The motor nil rate rose in 2025. Is that the fourteen declined Hawthorn claims and the SIU's wider
--           scrutiny, or more claims notified below the excess since the July rate increase raised voluntary
--           excesses? And has household's escape of water nil rate fallen since the roof survey questions came in?
--
-- Method    - Nil: closed (status CL) with indemnity paid of zero or less. Indemnity payments only (type IN):
--             a claim with only expense payments (an adjuster's or engineer's fee) is still nil for frequency.
--             Net of recoveries booked as negative payments, so a fully recovered motor claim is nil too, which
--             is right for pricing (the cost was nil) but is shown apart as 'recovered'.
--           - By year of closure, not of notification: a nil claim closes fast and a paid one slowly, so recent
--             notification years have too many nil claims among their closures.
--           - Days to close for nil and paid claims, as a sense check: a nil claim that took a year to close was
--             likely disputed, which is a liability signal and not an excess one.
--
-- Change log
--   2024-08-27  SG  First version, motor only.
--   2025-09-03  SG  All lines, by cause; expenses on nil claims; recovered claims shown apart; 2025 to August.
--
-- Caveats   Storm Fennick claims are excluded (the desk's high nil rate on minor fence and slate damage under the
--           excess is an event effect). Cause codes are four characters from the claims system; null cause is
--           shown as 'NONE'.
-- =====================================================================================================================

WITH payments AS (
    SELECT pay.claim_number,
           SUM(CASE WHEN pay.payment_type = 'IN' THEN pay.amount ELSE 0 END)                  AS indemnity_paid,
           SUM(CASE WHEN pay.payment_type = 'IN' AND pay.amount > 0 THEN pay.amount ELSE 0 END) AS indemnity_gross,
           SUM(CASE WHEN pay.payment_type = 'EX' THEN pay.amount ELSE 0 END)                  AS expenses_paid,
           COUNT(*)                                                                           AS payments
    FROM silver.claim_payment AS pay
    WHERE pay.payment_date <= DATE '2025-08-31'
    GROUP BY pay.claim_number
),
closed AS (
    SELECT c.line_of_business,
           COALESCE(c.cause, 'NONE')                                                          AS cause,
           year(c.closed_date)                                                                AS closure_year,
           datediff(c.closed_date, c.notification_date)                                       AS days_to_close,
           COALESCE(p.indemnity_paid, 0)                                                      AS indemnity_paid,
           COALESCE(p.expenses_paid, 0)                                                       AS expenses_paid,
           CASE WHEN COALESCE(p.indemnity_paid, 0) > 0 THEN 'Paid'
                WHEN COALESCE(p.indemnity_gross, 0) > 0 THEN 'Recovered'
                ELSE 'Nil' END                                                                AS outcome
    FROM silver.claim AS c
    LEFT JOIN payments AS p
      ON p.claim_number = c.claim_number
    WHERE c.status = 'CL'
      AND c.closed_date >= DATE '2022-01-01' AND c.closed_date <= DATE '2025-08-31'
      AND COALESCE(c.event_code, '') <> 'STORM-FENNICK'
)
SELECT line_of_business,
       cause,
       closure_year,
       COUNT(*)                                                                               AS claims_closed,
       SUM(CASE WHEN outcome = 'Nil' THEN 1 ELSE 0 END)                                       AS nil_claims,
       ROUND(AVG(CASE WHEN outcome = 'Nil' THEN 1.0 ELSE 0.0 END), 4)                         AS nil_share,
       ROUND(AVG(CASE WHEN outcome = 'Recovered' THEN 1.0 ELSE 0.0 END), 4)                   AS recovered_share,
       -- change in the nil share on the previous closure year, in points
       ROUND(100 * (AVG(CASE WHEN outcome = 'Nil' THEN 1.0 ELSE 0.0 END)
                    - lag(AVG(CASE WHEN outcome = 'Nil' THEN 1.0 ELSE 0.0 END))
                        OVER (PARTITION BY line_of_business, cause ORDER BY closure_year)), 1)   AS nil_share_change_points,
       ROUND(AVG(CASE WHEN outcome = 'Nil' THEN expenses_paid END), 0)                        AS avg_expense_per_nil_claim,
       ROUND(SUM(CASE WHEN outcome = 'Nil' THEN expenses_paid ELSE 0 END)
             / NULLIF(SUM(expenses_paid), 0), 4)                                              AS nil_share_of_expenses,
       percentile_approx(CASE WHEN outcome = 'Nil' THEN days_to_close END, 0.5)               AS median_days_nil,
       percentile_approx(CASE WHEN outcome = 'Paid' THEN days_to_close END, 0.5)              AS median_days_paid,
       -- the factor from non-nil to reported frequency: reported = non-nil / (1 - nil share)
       ROUND(1 / NULLIF(1 - AVG(CASE WHEN outcome = 'Nil' THEN 1.0 ELSE 0.0 END), 0), 4)      AS reported_to_non_nil_factor
FROM closed
GROUP BY line_of_business, cause, closure_year
HAVING COUNT(*) >= 20
ORDER BY line_of_business, cause, closure_year;
