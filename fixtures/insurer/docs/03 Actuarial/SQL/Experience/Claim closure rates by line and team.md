---
title: Claim closure rates within 30, 90 and 365 days by line and team
path: 03 Actuarial/SQL/Experience/Claim closure rates by line and team.sql
render: sql
dialect: spark
statement: select
author: Niamh Cleary, Actuarial Analyst
date: 2025-12-04
audience: Dr Padraig Lennon, Head of Actuarial Function; Michelle Kearns, Claims Operations Manager
---
-- =====================================================================================================================
-- Kestrelmoor lakehouse (KMDW01): closure within 30, 90 and 365 days of notification, by line and claims team
--
-- Purpose   Settlement speed by line, claims team and notification half-year, with the handler's office and
--           length of service, for the reserving review's discussion of payment patterns after the Cork claims
--           restructuring of September 2025. A faster closure rate moves paid development forward and makes
--           paid chain ladder factors from earlier years too high.
-- Author    Niamh Cleary, Actuarial Analyst, for Dr Padraig Lennon, Head of Actuarial Function
-- Date      2025-12-04
-- Server    KMDW01 (Spark SQL on Delta), actuarial workspace
-- Reads     silver.claim, silver.employee (pseudonymised: office, grade, hire date; no names)
--
-- Question  Has the move to complexity-based teams (fast track FST, core COR, complex and large loss CLL,
--           litigation LIT) sped up the simple claims and slowed the complex ones, as intended, and by how much?
--           Michelle Kearns's operational dashboards count closures in a month; reserving needs closure by age.
--
-- Method    - A closure rate within N days counts only claims old enough to have had N days: a claim notified
--             on 1 November cannot have closed within 90 days by 30 November, and counting it as open would
--             make every recent cohort look slow. Each rate therefore has its own denominator.
--           - Closed: closed_date set and status CL. A reopened claim (RO) counts as not closed at its first
--             closure, since the reserve came back.
--           - Handler length of service at notification, in three bands, from silver.employee.hire_date.
--           - Storm Fennick claims on the storm desk (STM) are shown as their own team; the desk closed in April.
--
-- Change log
--   2025-10-21  NC  First version: closure within 30 and 90 days by line.
--   2025-12-04  NC  By team and half-year; 365 days; handler office and service bands; censoring by age.
--
-- Caveats   Claims reassigned between teams in September carry their new team, so the 2025 H1 cohort of COR
--           and CLL includes claims handled under the old structure for most of their life. Read the H1 rows as
--           a mixed cohort. Handler is the current handler, not the first.
-- =====================================================================================================================

WITH claims AS (
    SELECT c.claim_number,
           c.line_of_business,
           c.claims_team,
           concat(CAST(year(c.notification_date) AS STRING),
                  CASE WHEN month(c.notification_date) <= 6 THEN ' H1' ELSE ' H2' END)   AS notification_half,
           e.location_code                                                              AS handler_office,
           CASE WHEN months_between(c.notification_date, e.hire_date) < 12 THEN 'Under 1 year'
                WHEN months_between(c.notification_date, e.hire_date) < 36 THEN '1 to 3 years'
                ELSE 'Over 3 years' END                                                 AS handler_service,
           datediff(DATE '2025-11-30', c.notification_date)                             AS age_days,
           CASE WHEN c.status = 'CL' AND c.closed_date IS NOT NULL
                THEN datediff(c.closed_date, c.notification_date) END                   AS days_to_close
    FROM silver.claim AS c
    LEFT JOIN silver.employee AS e
      ON e.employee_id = c.handler_id
    WHERE c.notification_date >= DATE '2024-01-01'
      AND c.notification_date <= DATE '2025-11-30'
)
SELECT line_of_business,
       claims_team,
       notification_half,
       COUNT(*)                                                                         AS claims_notified,
       ROUND(SUM(CASE WHEN age_days >= 30 AND days_to_close <= 30 THEN 1 ELSE 0 END)
             / NULLIF(SUM(CASE WHEN age_days >= 30 THEN 1 ELSE 0 END), 0), 4)          AS closed_within_30_days,
       ROUND(SUM(CASE WHEN age_days >= 90 AND days_to_close <= 90 THEN 1 ELSE 0 END)
             / NULLIF(SUM(CASE WHEN age_days >= 90 THEN 1 ELSE 0 END), 0), 4)          AS closed_within_90_days,
       ROUND(SUM(CASE WHEN age_days >= 365 AND days_to_close <= 365 THEN 1 ELSE 0 END)
             / NULLIF(SUM(CASE WHEN age_days >= 365 THEN 1 ELSE 0 END), 0), 4)         AS closed_within_365_days,
       SUM(CASE WHEN age_days >= 365 THEN 1 ELSE 0 END)                                 AS claims_old_enough_for_365,
       percentile_approx(days_to_close, 0.5)                                            AS median_days_to_close_closed_only,
       ROUND(AVG(CASE WHEN handler_office = 'ORK' THEN 1.0 ELSE 0.0 END), 4)             AS share_handled_in_cork,
       ROUND(AVG(CASE WHEN handler_service = 'Under 1 year' THEN 1.0 ELSE 0.0 END), 4)   AS share_new_handlers
FROM claims
GROUP BY line_of_business, claims_team, notification_half
ORDER BY line_of_business, claims_team, notification_half;

-- Before and after the restructuring, by handler office and service: is any difference the new teams, or that
-- the fast track team was staffed with newly hired handlers in Cork? 30-day closure only, as the post-September
-- cohort is too young for longer windows.
SELECT c.line_of_business,
       c.claims_team,
       CASE WHEN c.notification_date >= DATE '2025-09-01' THEN 'After restructuring' ELSE 'Before restructuring' END AS structure,
       e.location_code                                                                   AS handler_office,
       CASE WHEN months_between(c.notification_date, e.hire_date) < 12 THEN 'Under 1 year'
            WHEN months_between(c.notification_date, e.hire_date) < 36 THEN '1 to 3 years'
            ELSE 'Over 3 years' END                                                      AS handler_service,
       COUNT(DISTINCT e.employee_id)                                                     AS handlers,
       COUNT(*)                                                                          AS claims,
       ROUND(AVG(CASE WHEN c.status = 'CL' AND datediff(c.closed_date, c.notification_date) <= 30 THEN 1.0 ELSE 0.0 END), 4)
                                                                                         AS closed_within_30_days
FROM silver.claim AS c
JOIN silver.employee AS e
  ON e.employee_id = c.handler_id
WHERE c.notification_date >= DATE '2025-06-01'
  AND c.notification_date <= DATE '2025-10-31'
  AND c.line_of_business IN ('MOT', 'HHD')
GROUP BY c.line_of_business, c.claims_team,
         CASE WHEN c.notification_date >= DATE '2025-09-01' THEN 'After restructuring' ELSE 'Before restructuring' END,
         e.location_code,
         CASE WHEN months_between(c.notification_date, e.hire_date) < 12 THEN 'Under 1 year'
              WHEN months_between(c.notification_date, e.hire_date) < 36 THEN '1 to 3 years'
              ELSE 'Over 3 years' END
HAVING COUNT(*) >= 50
ORDER BY c.line_of_business, c.claims_team, structure, handler_office, handler_service;
