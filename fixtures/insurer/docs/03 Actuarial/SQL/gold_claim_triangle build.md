---
title: Gold claim triangle build, year-end 2025
path: 03 Actuarial/SQL/gold_claim_triangle build.sql
render: sql
dialect: spark
author: Hannah Brophy, Actuarial Analyst
date: 2026-01-09
audience: Dr Padraig Lennon, Head of Actuarial Function; the reserving team
facts:
  - reserves.2024.motor.factors
---
-- =====================================================================================================================
-- Kestrelmoor lakehouse (KMDW01): gold.claim_triangle, year-end 2025 build
--
-- Purpose   The paid and incurred development triangles for the 31 December 2025 reserving review: cumulative
--           amounts by portfolio, accident year 2021 to 2025 and development year, each cell the position at a
--           31 December, excluding Storm Fennick. These are the triangles behind the chain ladder and
--           Bornhuetter-Ferguson projections in the reserving report and the IBNR handed to Finance for IFRS 17.
-- Author    Hannah Brophy, Actuarial Analyst, for Dr Padraig Lennon, Head of Actuarial Function
-- Date      2026-01-09
-- Server    KMDW01 (Spark SQL on Delta), run from the actuarial workspace
-- Sources   silver.claim (accident date, portfolio, event code), silver.claim_financial (month-end paid and incurred)
-- Target    gold.claim_triangle (the STORM-FENNICK-excluded build replaced; other builds left alone)
--
-- Rules     - Accident year: the year of occurrence_date. Development year 1 is the accident year itself, so the
--             cell (AY 2023, DY 2) is the position at 31 December 2024.
--           - Paid: paid_to_date, gross of reinsurance and of salvage and subrogation. Incurred: paid plus case
--             reserve, also gross. No IBNR in a triangle, by definition.
--           - Storm Fennick (event_code STORM-FENNICK) is left out: a catastrophe reported and settled in weeks
--             would bend the household and commercial development factors for years. It is reserved on the claims-
--             led event estimate instead. The Rotterdam container fire stays in marine, under the large loss
--             adjustment, as agreed with Dr Lennon in the December reserving meeting.
--           - A claim enters a diagonal only once reported: a 2023 accident notified in 2024 adds nothing at
--             DY 1. That late reporting is what the IBNR is for.
--
-- Change log
--   2025-01-10  HB  First version for the year-end 2024 review (motor and household only).
--   2025-07-08  HB  All five portfolios; the June reserve movement fix in silver_claim load re-ran AY 2023-2024.
--   2025-10-06  HB  Build tagged with the event it excludes (excludes_event), so that an all-claims build can sit
--                   alongside it for the storm review.
--   2026-01-09  HB  Year-end 2025 run; accident year 2025 added; diagonal check against the register added.
--
-- Caveats   silver.claim_financial re-states only the last three month ends; the 31 December 2025 diagonal is
--           final once the January load of 2026-01-08 has run. Check step 4 before handing the triangles over.
-- =====================================================================================================================

-- 1. Each claim at each year end from its accident year to 2025, from the month-end table: put into a view
--    because the checks at step 4 read it again.
CREATE OR REPLACE TEMPORARY VIEW claim_year_end AS
SELECT c.line_of_business                  AS portfolio,
       year(c.occurrence_date)              AS accident_year,
       ye.valuation_year - year(c.occurrence_date) + 1 AS development_year,
       c.claim_number,
       f.paid_to_date,
       f.incurred
FROM silver.claim AS c
CROSS JOIN (SELECT explode(sequence(2021, 2025)) AS valuation_year) AS ye
JOIN silver.claim_financial AS f
  ON f.claim_number = c.claim_number
 AND f.as_of_date = make_date(ye.valuation_year, 12, 31)
WHERE year(c.occurrence_date) BETWEEN 2021 AND 2025
  AND ye.valuation_year >= year(c.occurrence_date)
  AND COALESCE(c.event_code, '') <> 'STORM-FENNICK';

-- 2. Cells: cumulative by portfolio, accident year and development year, unpivoted into the two bases.
CREATE OR REPLACE TEMPORARY VIEW triangle_cells AS
SELECT portfolio, b.basis, accident_year, development_year, CAST(b.amount AS DECIMAL(18,2)) AS cumulative_amount
FROM (SELECT portfolio, accident_year, development_year,
             SUM(paid_to_date) AS paid, SUM(incurred) AS incurred
      FROM claim_year_end
      GROUP BY portfolio, accident_year, development_year) AS agg
LATERAL VIEW stack(2, 'PAID', paid, 'INCURRED', incurred) b AS basis, amount;

-- 3. Replace this build only: rows of other builds (an all-claims build has excludes_event null) stay.
DELETE FROM gold.claim_triangle WHERE excludes_event = 'STORM-FENNICK';

INSERT INTO gold.claim_triangle
SELECT portfolio, basis, accident_year, development_year, cumulative_amount, 'STORM-FENNICK' AS excludes_event
FROM triangle_cells;

-- 4. Checks before hand-over.
-- 4a. The latest diagonal must equal the claims register at 31 December 2025 (same exclusions): any row
--     returned is a break to explain before the triangles go into the reserving model.
SELECT t.portfolio, t.basis, t.accident_year, t.cumulative_amount AS triangle_amount, reg.register_amount,
       t.cumulative_amount - reg.register_amount AS difference
FROM gold.claim_triangle AS t
JOIN (SELECT portfolio, accident_year, r.register_basis, r.register_amount
      FROM (SELECT c.line_of_business AS portfolio, year(c.occurrence_date) AS accident_year,
                   SUM(f.paid_to_date) AS register_paid, SUM(f.incurred) AS register_incurred
            FROM silver.claim AS c
            JOIN silver.claim_financial AS f
              ON f.claim_number = c.claim_number AND f.as_of_date = DATE '2025-12-31'
            WHERE year(c.occurrence_date) BETWEEN 2021 AND 2025
              AND COALESCE(c.event_code, '') <> 'STORM-FENNICK'
            GROUP BY c.line_of_business, year(c.occurrence_date)) AS by_ay
      LATERAL VIEW stack(2, 'PAID', register_paid, 'INCURRED', register_incurred) r AS register_basis, register_amount
     ) AS reg
  ON reg.portfolio = t.portfolio AND reg.accident_year = t.accident_year AND reg.register_basis = t.basis
WHERE t.excludes_event = 'STORM-FENNICK'
  AND t.accident_year + t.development_year - 1 = 2025
  AND abs(t.cumulative_amount - reg.register_amount) > 0.5;

-- 4b. Volume-weighted age-to-age factors, for a first look against last year's selections (motor incurred
--     DY1 to DY2 was selected at 1.1106 at year-end 2024). Cumulative paid falling from one year to the next
--     is flagged: it happens only on a recovery booked as a negative payment and is worth a look each time.
SELECT portfolio, basis, development_year AS from_dy, development_year + 1 AS to_dy,
       SUM(next_amount) / SUM(cumulative_amount) AS volume_weighted_factor,
       COUNT(*) AS accident_years_used,
       SUM(CASE WHEN next_amount < cumulative_amount AND basis = 'PAID' THEN 1 ELSE 0 END) AS paid_decreases
FROM (SELECT portfolio, basis, accident_year, development_year, cumulative_amount,
             lead(cumulative_amount) OVER (PARTITION BY portfolio, basis, accident_year ORDER BY development_year) AS next_amount
      FROM gold.claim_triangle
      WHERE excludes_event = 'STORM-FENNICK') AS d
WHERE next_amount IS NOT NULL
GROUP BY portfolio, basis, development_year
ORDER BY portfolio, basis, from_dy;
