---
title: Paid to incurred ratios by line, accident year and development year
path: 03 Actuarial/SQL/Reserving/Paid to incurred ratios by line and development year.sql
render: sql
dialect: spark
statement: select
author: Hannah Brophy, Actuarial Analyst
date: 2026-01-13
audience: Dr Padraig Lennon, Head of Actuarial Function
facts:
  - triangles.motor.paid
  - triangles.motor.incurred
---
-- =====================================================================================================================
-- Kestrelmoor lakehouse (KMDW01): paid-to-incurred ratios from the year-end 2025 triangles, and the register
--
-- Purpose   The ratio of cumulative paid to cumulative incurred for every cell of the storm-excluded triangles,
--           compared down each development year, and the same ratio from the claims register at 31 December
--           2025 with and without Storm Fennick. A diagnostic for the reserving review, run before factors are
--           selected.
-- Author    Hannah Brophy, Actuarial Analyst, for Dr Padraig Lennon, Head of Actuarial Function
-- Date      2026-01-13
-- Server    KMDW01 (Spark SQL on Delta), actuarial workspace
-- Reads     gold.claim_triangle (excludes_event STORM-FENNICK), silver.claim, silver.claim_financial
--
-- Question  Is case reserving consistent across accident years? If the ratio at a given development year falls
--           for the recent accident years, either payments have slowed or case reserves have been strengthened;
--           the incurred chain ladder would then overstate the recent years and the paid chain ladder understate
--           them. Motor accident year 2025 at DY1 is the cell to watch after the September restructuring.
--
-- Method    - The paid and incurred triangles are the same build, joined cell to cell; a ratio by accident year
--             within a development year reads down a column, where a calendar-year change in practice shows as
--             a diagonal break.
--           - The column average excludes the latest diagonal, and each cell is shown against it in points.
--           - The register check rebuilds the latest diagonal from silver.claim and silver.claim_financial; the
--             triangle build's own control (step 4a of the build) should already make the storm-excluded
--             columns agree to the cent.
--
-- Change log
--   2025-01-14  HB  First version for the year-end 2024 review.
--   2026-01-13  HB  Year-end 2025; storm-included register column; difference to the column average.
--
-- Caveats   Paid is gross of salvage and subrogation, which motor receives late; a motor ratio above 1.0 at a
--           late development year is recoveries booked as negative reserve, not an error.
-- =====================================================================================================================

WITH cells AS (
    SELECT pd.portfolio,
           pd.accident_year,
           pd.development_year,
           pd.accident_year + pd.development_year - 1                           AS calendar_year,
           pd.cumulative_amount                                                 AS paid,
           ic.cumulative_amount                                                 AS incurred,
           pd.cumulative_amount / NULLIF(ic.cumulative_amount, 0)               AS paid_to_incurred
    FROM gold.claim_triangle AS pd
    JOIN gold.claim_triangle AS ic
      ON ic.portfolio        = pd.portfolio
     AND ic.accident_year    = pd.accident_year
     AND ic.development_year = pd.development_year
     AND ic.excludes_event   = pd.excludes_event
     AND ic.basis = 'INCURRED'
    WHERE pd.basis = 'PAID'
      AND pd.excludes_event = 'STORM-FENNICK'
)
SELECT portfolio,
       accident_year,
       development_year,
       calendar_year,
       ROUND(paid, 0)                                                           AS paid,
       ROUND(incurred, 0)                                                       AS incurred,
       ROUND(paid_to_incurred, 4)                                               AS paid_to_incurred,
       ROUND(AVG(CASE WHEN calendar_year < 2025 THEN paid_to_incurred END)
               OVER (PARTITION BY portfolio, development_year), 4)              AS column_average_excl_latest,
       ROUND(100 * (paid_to_incurred
                    - AVG(CASE WHEN calendar_year < 2025 THEN paid_to_incurred END)
                        OVER (PARTITION BY portfolio, development_year)), 1)    AS points_from_column_average,
       ROUND(incurred - paid, 0)                                                AS case_reserve
FROM cells
ORDER BY portfolio, development_year, accident_year;

-- The register at 31 December 2025, by line and accident year, with and without Storm Fennick, against the
-- triangle's latest diagonal. The storm-excluded columns should agree with the triangle exactly.
WITH register AS (
    SELECT c.line_of_business                                                   AS portfolio,
           year(c.occurrence_date)                                              AS accident_year,
           SUM(f.paid_to_date)                                                  AS paid_all,
           SUM(f.incurred)                                                      AS incurred_all,
           SUM(CASE WHEN COALESCE(c.event_code, '') <> 'STORM-FENNICK' THEN f.paid_to_date END) AS paid_excl_storm,
           SUM(CASE WHEN COALESCE(c.event_code, '') <> 'STORM-FENNICK' THEN f.incurred END)     AS incurred_excl_storm,
           SUM(CASE WHEN c.status IN ('OP', 'RO') THEN 1 ELSE 0 END)            AS open_claims
    FROM silver.claim AS c
    JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date   = DATE '2025-12-31'
    WHERE c.occurrence_date >= DATE '2021-01-01' AND c.occurrence_date < DATE '2026-01-01'
    GROUP BY c.line_of_business, year(c.occurrence_date)
)
SELECT t.portfolio,
       t.accident_year,
       t.development_year,
       ROUND(t.cumulative_amount, 0)                                            AS triangle_incurred,
       ROUND(r.incurred_excl_storm, 0)                                          AS register_incurred_excl_storm,
       ROUND(t.cumulative_amount - r.incurred_excl_storm, 2)                    AS difference,
       ROUND(r.paid_excl_storm / NULLIF(r.incurred_excl_storm, 0), 4)           AS paid_to_incurred_excl_storm,
       ROUND(r.paid_all / NULLIF(r.incurred_all, 0), 4)                         AS paid_to_incurred_all_claims,
       r.open_claims
FROM gold.claim_triangle AS t
JOIN register AS r
  ON r.portfolio     = t.portfolio
 AND r.accident_year = t.accident_year
WHERE t.basis = 'INCURRED'
  AND t.excludes_event = 'STORM-FENNICK'
  AND t.accident_year + t.development_year - 1 = 2025
ORDER BY t.portfolio, t.accident_year;
