---
title: Claim frequency and average severity by line and accident year
path: 03 Actuarial/SQL/Experience/Claim frequency and severity by line and accident year.sql
render: sql
dialect: spark
statement: select
author: Hannah Brophy, Actuarial Analyst
date: 2026-01-12
audience: Dr Padraig Lennon, Head of Actuarial Function; Dr Yusuf Adeyemi, Head of Pricing
facts:
  - triangles.motor.reportedCounts
  - triangles.household.reportedCounts
---
-- =====================================================================================================================
-- Kestrelmoor lakehouse (KMDW01): claim frequency and average severity by line and accident year
--
-- Purpose   The experience exhibit behind the reserving report and the pricing reviews: claims reported per
--           1,000 earned exposure years, non-nil frequency, average incurred severity, burning cost and the
--           incurred loss ratio on earned premium, by line of business and accident year 2021 to 2025.
-- Author    Hannah Brophy, Actuarial Analyst, for Dr Padraig Lennon, Head of Actuarial Function
-- Date      2026-01-12
-- Server    KMDW01 (Spark SQL on Delta), actuarial workspace
-- Reads     gold.earned_exposure, silver.policy, silver.claim, silver.claim_financial (2025-12-31 month end)
--
-- Question  Is the rise in motor claims cost in 2025 frequency or severity? The pricing review (May 2025) said
--           both; this splits them on a consistent exposure base for every line, so Dr Adeyemi's team and the
--           reserving team quote the same frequencies.
--
-- Method    - Frequency is on earned exposure, not on policy count: a term written in October earns a quarter
--             of a year in that accident year, and counting it as one policy would flatter the frequency of
--             every growing book. Earned exposure is the month table summed by the calendar year of the month,
--             which is the accident year the claims of that month fall in.
--           - Severity is incurred (paid plus case reserve, gross) over non-nil claims: nil claims (declined,
--             withdrawn, under the excess) count in reported frequency but would dilute severity.
--           - Storm Fennick is left out of every line: a single event is a catastrophe load, priced and reserved
--             apart. The second query puts it back for household and commercial so the effect can be seen.
--           - No IBNR: accident year 2025 counts only claims reported by 31 December, so its frequency is
--             understated by late reporting (motor reported counts grew about 5% from DY1 to DY2 in each year).
--
-- Change log
--   2025-02-06  HB  First version, motor and household, policy-count base, for the year-end 2024 pack.
--   2025-05-14  HB  Earned exposure base from gold.earned_exposure; non-nil frequency added for pricing.
--   2026-01-12  HB  Year-end 2025: all five lines, storm-included comparison, year-on-year changes.
--
-- Caveats   Marine cargo exposure is policy years, not voyages or declared values: its frequency is a count per
--           policy, not a rate per shipment, and is shown only for completeness. Terms with no row in
--           silver.policy (Larch migration test loads) are dropped by the inner join; about 0.1% of exposure.
-- =====================================================================================================================

WITH exposure AS (
    SELECT e.line_of_business,
           year(e.month)                AS accident_year,
           SUM(e.earned_exposure_years) AS earned_exposure_years,
           SUM(e.earned_premium)        AS earned_premium
    FROM gold.earned_exposure AS e
    JOIN silver.policy AS p
      ON p.policy_number = e.policy_number
     AND p.term_seq      = e.term_seq
    WHERE e.month >= DATE '2021-01-01' AND e.month < DATE '2026-01-01'
    GROUP BY e.line_of_business, year(e.month)
),
claims AS (
    SELECT c.line_of_business,
           year(c.occurrence_date)                                        AS accident_year,
           COUNT(*)                                                       AS claims_reported,
           SUM(CASE WHEN COALESCE(f.incurred, 0) > 0 THEN 1 ELSE 0 END)   AS claims_non_nil,
           SUM(COALESCE(f.incurred, 0))                                   AS incurred,
           SUM(COALESCE(f.paid_to_date, 0))                               AS paid,
           percentile_approx(CASE WHEN f.incurred > 0 THEN f.incurred END, 0.5) AS median_severity,
           percentile_approx(CASE WHEN f.incurred > 0 THEN f.incurred END, 0.9) AS p90_severity
    FROM silver.claim AS c
    LEFT JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date   = DATE '2025-12-31'
    WHERE c.occurrence_date >= DATE '2021-01-01' AND c.occurrence_date < DATE '2026-01-01'
      AND c.notification_date <= DATE '2025-12-31'
      AND COALESCE(c.event_code, '') <> 'STORM-FENNICK'
    GROUP BY c.line_of_business, year(c.occurrence_date)
)
SELECT x.line_of_business,
       x.accident_year,
       CAST(x.earned_exposure_years AS DECIMAL(14,1))                                  AS earned_exposure_years,
       COALESCE(k.claims_reported, 0)                                                  AS claims_reported,
       ROUND(1000 * COALESCE(k.claims_reported, 0) / x.earned_exposure_years, 2)       AS frequency_per_1000,
       ROUND(1000 * COALESCE(k.claims_non_nil, 0) / x.earned_exposure_years, 2)        AS non_nil_frequency_per_1000,
       ROUND(k.incurred / NULLIF(k.claims_non_nil, 0), 0)                              AS average_severity,
       ROUND(k.median_severity, 0)                                                     AS median_severity,
       ROUND(k.p90_severity, 0)                                                        AS p90_severity,
       ROUND(k.incurred / x.earned_exposure_years, 2)                                  AS burning_cost_per_exposure_year,
       ROUND(k.incurred / NULLIF(x.earned_premium, 0), 4)                              AS incurred_loss_ratio,
       ROUND(k.paid / NULLIF(k.incurred, 0), 4)                                        AS paid_to_incurred,
       -- year-on-year: frequency and severity changes multiply to the change in burning cost
       ROUND(k.claims_non_nil / x.earned_exposure_years
             / lag(k.claims_non_nil / x.earned_exposure_years)
                 OVER (PARTITION BY x.line_of_business ORDER BY x.accident_year) - 1, 4)  AS non_nil_frequency_change,
       ROUND((k.incurred / NULLIF(k.claims_non_nil, 0))
             / lag(k.incurred / NULLIF(k.claims_non_nil, 0))
                 OVER (PARTITION BY x.line_of_business ORDER BY x.accident_year) - 1, 4)  AS severity_change
FROM exposure AS x
LEFT JOIN claims AS k
  ON k.line_of_business = x.line_of_business
 AND k.accident_year    = x.accident_year
ORDER BY x.line_of_business, x.accident_year;

-- Storm Fennick put back, property lines, accident year 2025 only: the frequency the storm adds on the same
-- exposure. Its claims are mostly closed, so its severity is near its ultimate, unlike attritional 2025.
SELECT c.line_of_business,
       CASE WHEN c.event_code = 'STORM-FENNICK' THEN 'Storm Fennick' ELSE 'Attritional' END AS claim_group,
       COUNT(*)                                                                         AS claims_reported,
       ROUND(1000 * COUNT(*) / MAX(x.earned_exposure_years), 2)                         AS frequency_per_1000,
       ROUND(SUM(f.incurred) / NULLIF(SUM(CASE WHEN f.incurred > 0 THEN 1 ELSE 0 END), 0), 0) AS average_severity,
       ROUND(SUM(f.incurred) / MAX(x.earned_premium), 4)                                AS incurred_loss_ratio
FROM silver.claim AS c
JOIN silver.claim_financial AS f
  ON f.claim_number = c.claim_number
 AND f.as_of_date   = DATE '2025-12-31'
JOIN (SELECT e.line_of_business, SUM(e.earned_exposure_years) AS earned_exposure_years,
             SUM(e.earned_premium) AS earned_premium
      FROM gold.earned_exposure AS e
      WHERE year(e.month) = 2025 AND e.line_of_business IN ('HHD', 'COM')
      GROUP BY e.line_of_business) AS x
  ON x.line_of_business = c.line_of_business
WHERE year(c.occurrence_date) = 2025
  AND c.line_of_business IN ('HHD', 'COM')
GROUP BY c.line_of_business, CASE WHEN c.event_code = 'STORM-FENNICK' THEN 'Storm Fennick' ELSE 'Attritional' END
ORDER BY c.line_of_business, claim_group;
