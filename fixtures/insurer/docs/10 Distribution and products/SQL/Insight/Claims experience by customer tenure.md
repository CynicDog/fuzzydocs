---
title: Claims experience by customer tenure
path: 10 Distribution and products/SQL/Insight/Claims experience by customer tenure.sql
render: sql
dialect: spark
statement: select
author: Tadhg Conneely, Insight Analyst
date: 2025-12-08
audience: Fionnuala Ward, Head of Customer Insight; Dr Yusuf Adeyemi, Head of Pricing
---
-- =====================================================================================================================
-- Claims experience by customer tenure band, calendar year 2025 to 30 November
--
-- Purpose   The renewal pricing review asks whether long-standing customers are better risks, or only look it
--           because they are older drivers in quieter counties. Frequency, severity and loss ratio on earned
--           exposure, by line and by the customer's tenure with us at the start of the term, with motor split
--           again by the age of the youngest driver so the tenure effect can be read net of age.
-- Author    Tadhg Conneely, Insight Analyst, for Fionnuala Ward and the pricing review
-- Date      2025-12-08
-- Server    KMDW01 (Spark SQL on Delta), read only
-- Reads     silver.customer, silver.policy, silver.vehicle, silver.claim, silver.claim_financial,
--           gold.earned_exposure
--
-- Question  Do customers of five years and more claim less often, and less expensively, than new ones, line by line,
--           once motor is held at the same driver age?
--
-- Change log
--   2025-08-11  TC  First version: frequency per customer by tenure band, no exposure.
--   2025-12-08  TC  Earned exposure from gold.earned_exposure in place of policy counts; incurred at 30 November from
--                   silver.claim_financial; motor split by youngest driver age; Storm Fennick excluded from the
--                   property frequency (it is weather, not tenure).
--
-- Caveats   - Tenure is years from silver.customer.customer_since to the term's inception, so one customer can sit in
--             two bands within the year. customer_since is the legacy system's first policy; Larch-only customers
--             start at their Larch party date.
--           - Exposure months January to November 2025; claims by occurrence in the same months. Incurred at the
--             30 November month end, so the late-year claims are under-developed in every band alike.
--           - Bands with fewer than 200 exposure years are shown but not read.
-- =====================================================================================================================

WITH term AS (
    SELECT p.policy_number, p.term_seq, p.line_of_business,
           CAST(floor(months_between(p.inception_date, cu.customer_since) / 12) AS INT) AS tenure_years,
           v.youngest_driver_age
    FROM silver.policy AS p
    JOIN silver.customer AS cu
      ON cu.customer_id = p.customer_id
    LEFT JOIN silver.vehicle AS v
      ON v.policy_number = p.policy_number
     AND v.term_seq = p.term_seq
),
exposure AS (
    SELECT e.policy_number, e.term_seq,
           SUM(e.earned_exposure_years) AS exposure_years,
           SUM(e.earned_premium)        AS earned_premium
    FROM gold.earned_exposure AS e
    WHERE e.month >= DATE'2025-01-01' AND e.month < DATE'2025-12-01'
    GROUP BY e.policy_number, e.term_seq
),
claims AS (
    SELECT c.policy_number, c.term_seq,
           SUM(CASE WHEN COALESCE(c.event_code, '') <> 'STORM-FENNICK' THEN 1 ELSE 0 END)          AS claims_ex_cat,
           SUM(CASE WHEN COALESCE(c.event_code, '') <> 'STORM-FENNICK' THEN f.incurred ELSE 0 END) AS incurred_ex_cat,
           SUM(f.incurred)                                                                        AS incurred_all
    FROM silver.claim AS c
    JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date = DATE'2025-11-30'
    WHERE c.occurrence_date >= DATE'2025-01-01' AND c.occurrence_date < DATE'2025-12-01'
    GROUP BY c.policy_number, c.term_seq
),
banded AS (
    SELECT t.line_of_business,
           CASE WHEN t.tenure_years < 1  THEN '1: under 1 year'
                WHEN t.tenure_years < 3  THEN '2: 1-2 years'
                WHEN t.tenure_years < 5  THEN '3: 3-4 years'
                WHEN t.tenure_years < 10 THEN '4: 5-9 years'
                ELSE '5: 10+ years' END                                         AS tenure_band,
           CASE WHEN t.line_of_business <> 'MOT'   THEN 'n/a'
                WHEN t.youngest_driver_age < 25    THEN 'under 25'
                WHEN t.youngest_driver_age < 40    THEN '25-39'
                WHEN t.youngest_driver_age < 60    THEN '40-59'
                ELSE '60+' END                                               AS driver_age_band,
           x.exposure_years, x.earned_premium,
           COALESCE(k.claims_ex_cat, 0)   AS claims_ex_cat,
           COALESCE(k.incurred_ex_cat, 0) AS incurred_ex_cat,
           COALESCE(k.incurred_all, 0)    AS incurred_all
    FROM term AS t
    JOIN exposure AS x
      ON x.policy_number = t.policy_number AND x.term_seq = t.term_seq
    LEFT JOIN claims AS k
      ON k.policy_number = t.policy_number AND k.term_seq = t.term_seq
)
SELECT b.line_of_business,
       b.driver_age_band,
       b.tenure_band,
       round(SUM(b.exposure_years), 1)                                              AS exposure_years,
       SUM(b.claims_ex_cat)                                                         AS claims_ex_cat,
       round(100 * SUM(b.claims_ex_cat) / NULLIF(SUM(b.exposure_years), 0), 2)      AS frequency_per_100,
       round(SUM(b.incurred_ex_cat) / NULLIF(SUM(b.claims_ex_cat), 0), 0)           AS severity,
       round(SUM(b.incurred_ex_cat) / NULLIF(SUM(b.exposure_years), 0), 2)          AS loss_cost_per_year,
       round(100 * SUM(b.incurred_all) / NULLIF(SUM(b.earned_premium), 0), 1)       AS loss_ratio_incl_cat_pct,
       -- the band's frequency against the first-year band of the same line and driver age: below 1 is better
       round((SUM(b.claims_ex_cat) / NULLIF(SUM(b.exposure_years), 0))
             / NULLIF(first_value(SUM(b.claims_ex_cat) / NULLIF(SUM(b.exposure_years), 0))
                      OVER (PARTITION BY b.line_of_business, b.driver_age_band ORDER BY b.tenure_band), 0), 2)
                                                                                    AS frequency_relativity,
       CASE WHEN SUM(b.exposure_years) < 200 THEN 'THIN' ELSE 'READ' END            AS credibility
FROM banded AS b
GROUP BY b.line_of_business, b.driver_age_band, b.tenure_band
ORDER BY b.line_of_business, b.driver_age_band, b.tenure_band;
