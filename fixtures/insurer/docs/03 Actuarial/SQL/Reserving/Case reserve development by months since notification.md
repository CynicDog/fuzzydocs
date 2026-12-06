---
title: Case reserve development by months since notification
path: 03 Actuarial/SQL/Reserving/Case reserve development by months since notification.sql
render: sql
dialect: spark
statement: select
author: Eoin Rafter, Senior Actuarial Analyst
date: 2025-11-05
audience: Dr Padraig Lennon, Head of Actuarial Function; Michelle Kearns, Claims Operations Manager
---
-- =====================================================================================================================
-- Kestrelmoor lakehouse (KMDW01): average case reserve per open claim by months since notification
--
-- Purpose   How case reserves on a claim move as it ages: the average indemnity and expense reserve per open
--           claim at each month since notification, by line and notification year, and the ratio of that
--           average to the average set at notification. A run-up in the ratio is reserve strengthening after
--           notification; a change in the run-up between notification years is a change in reserving practice,
--           which the chain ladder on incurred would read as a change in development.
-- Author    Eoin Rafter, Senior Actuarial Analyst, for Dr Padraig Lennon, Head of Actuarial Function
-- Date      2025-11-05
-- Server    KMDW01 (Spark SQL on Delta), actuarial workspace
-- Reads     silver.claim, silver.claim_reserve_movement
--
-- Question  Motor injury reserves are set low at notification and raised as solicitors are instructed. Did the
--           September move to complexity-based teams change the reserve set in the first months? If so, the
--           2025 incurred is not on the same footing as earlier years at the same age, and the first motor
--           development factor needs an adjustment before it is selected.
--
-- Method    - A reserve at a month end is the new_reserve of the last movement on or before that day, for each
--             reserve type (IN indemnity, EX expenses). A claim with no movement of a type has no reserve of it.
--           - Open at a month end: notified on or before, and not closed by then (closed_date null or later).
--             A reopened claim counts as open from its reopening movement, approximated by status RO.
--           - Months since notification 0 to 36; month 0 is the month end of the notification month.
--           - Storm Fennick is excluded: its desk reserved on a standard tariff per claim and would swamp
--             household in 2025.
--
-- Change log
--   2025-03-18  ER  First version, motor only, indemnity reserves.
--   2025-11-05  ER  All lines; expense reserves; ratio to month 0; split of 2025 notifications before and after
--                   the claims restructuring of 1 September 2025.
--
-- Caveats   The grid of claims by month is large (about four million rows for motor); run it on the large
--           cluster. Movements dated before notification (a handful, data-entry backdating) are taken as made at
--           notification.
-- =====================================================================================================================

WITH claims AS (
    SELECT c.claim_number, c.line_of_business, c.notification_date, c.closed_date, c.status,
           CASE WHEN year(c.notification_date) < 2025 THEN CAST(year(c.notification_date) AS STRING)
                WHEN c.notification_date < DATE '2025-09-01' THEN '2025 Jan-Aug'
                ELSE '2025 Sep-Oct' END                                    AS notification_cohort
    FROM silver.claim AS c
    WHERE c.notification_date >= DATE '2022-01-01'
      AND c.notification_date <= DATE '2025-10-31'
      AND COALESCE(c.event_code, '') <> 'STORM-FENNICK'
),
grid AS (
    SELECT cl.claim_number, cl.line_of_business, cl.notification_cohort, k.months_since,
           last_day(add_months(cl.notification_date, k.months_since))     AS month_end
    FROM claims AS cl
    CROSS JOIN (SELECT explode(sequence(0, 36)) AS months_since) AS k
    WHERE last_day(add_months(cl.notification_date, k.months_since)) <= DATE '2025-10-31'
      AND (cl.closed_date IS NULL OR cl.closed_date > last_day(add_months(cl.notification_date, k.months_since))
           OR cl.status = 'RO')
),
reserve_at AS (
    SELECT g.claim_number, g.line_of_business, g.notification_cohort, g.months_since,
           m.reserve_type, m.new_reserve,
           row_number() OVER (PARTITION BY g.claim_number, g.months_since, m.reserve_type
                              ORDER BY m.movement_date DESC, m.movement_seq DESC)  AS latest
    FROM grid AS g
    JOIN silver.claim_reserve_movement AS m
      ON m.claim_number = g.claim_number
     AND m.movement_date <= g.month_end
),
per_claim AS (
    SELECT claim_number, line_of_business, notification_cohort, months_since,
           SUM(CASE WHEN reserve_type = 'IN' THEN new_reserve ELSE 0 END)  AS indemnity_reserve,
           SUM(CASE WHEN reserve_type = 'EX' THEN new_reserve ELSE 0 END)  AS expense_reserve
    FROM reserve_at
    WHERE latest = 1
    GROUP BY claim_number, line_of_business, notification_cohort, months_since
),
averages AS (
    SELECT line_of_business, notification_cohort, months_since,
           COUNT(*)                                                         AS open_claims,
           AVG(indemnity_reserve)                                           AS avg_indemnity_reserve,
           AVG(expense_reserve)                                             AS avg_expense_reserve,
           percentile_approx(indemnity_reserve, 0.9)                        AS p90_indemnity_reserve
    FROM per_claim
    GROUP BY line_of_business, notification_cohort, months_since
)
SELECT line_of_business,
       notification_cohort,
       months_since,
       open_claims,
       ROUND(avg_indemnity_reserve, 0)                                      AS avg_indemnity_reserve,
       ROUND(avg_expense_reserve, 0)                                        AS avg_expense_reserve,
       ROUND(p90_indemnity_reserve, 0)                                      AS p90_indemnity_reserve,
       -- the average at this age over the average at notification, same cohort: the strengthening curve
       ROUND(avg_indemnity_reserve
             / first_value(avg_indemnity_reserve) OVER (PARTITION BY line_of_business, notification_cohort
                                                        ORDER BY months_since), 3) AS ratio_to_month_0,
       ROUND(avg_indemnity_reserve
             / lag(avg_indemnity_reserve) OVER (PARTITION BY line_of_business, notification_cohort
                                                ORDER BY months_since) - 1, 4)     AS month_on_month_change
FROM averages
WHERE open_claims >= 30
ORDER BY line_of_business, notification_cohort, months_since;

-- Why reserves move in the first three months: reason codes of the movements, by line and cohort. A rise in
-- 'INF' (new information) and a fall in 'REV' (periodic review) after September is what the new teams intended.
SELECT c.line_of_business,
       CASE WHEN c.notification_date < DATE '2025-09-01' THEN 'Before restructuring' ELSE 'After restructuring' END AS period,
       m.reason_code,
       COUNT(*)                                                             AS movements,
       ROUND(AVG(m.new_reserve - m.previous_reserve), 0)                    AS avg_change,
       ROUND(COUNT(*) / SUM(COUNT(*)) OVER (PARTITION BY c.line_of_business,
             CASE WHEN c.notification_date < DATE '2025-09-01' THEN 'Before restructuring' ELSE 'After restructuring' END), 4) AS share
FROM silver.claim AS c
JOIN silver.claim_reserve_movement AS m
  ON m.claim_number = c.claim_number
WHERE c.notification_date >= DATE '2025-03-01' AND c.notification_date <= DATE '2025-10-31'
  AND m.movement_date < add_months(c.notification_date, 3)
  AND m.reserve_type = 'IN'
GROUP BY c.line_of_business,
         CASE WHEN c.notification_date < DATE '2025-09-01' THEN 'Before restructuring' ELSE 'After restructuring' END,
         m.reason_code
ORDER BY c.line_of_business, period, movements DESC;
