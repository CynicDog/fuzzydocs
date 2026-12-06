---
title: Gold IFRS 17 LIC input, 31 December 2025
path: 03 Actuarial/SQL/gold_ifrs17_lic_input.sql
render: sql
dialect: spark
author: Hannah Brophy, Actuarial Analyst
date: 2026-01-14
audience: Dr Padraig Lennon, Head of Actuarial Function; Deirdre Folan, Head of Financial Reporting
facts:
  - ifrs17.lic.2025
---
-- =====================================================================================================================
-- Kestrelmoor lakehouse (KMDW01): gold.ifrs17_lic_input at 31 December 2025
--
-- Purpose   The actuarial input to the IFRS 17 liability for incurred claims: undiscounted outstanding claims
--           (case reserve and IBNR) and the reinsurers' share, by group of contracts (portfolio and annual cohort)
--           and accident year. Finance discounts it and adds the risk adjustment on KMFIN01 (IFRS 17 LIC load).
-- Author    Hannah Brophy, Actuarial Analyst, for Dr Padraig Lennon, Head of Actuarial Function
-- Date      2026-01-14
-- Server    KMDW01 (Spark SQL on Delta), actuarial workspace
-- Sources   silver.claim, silver.claim_financial (case reserve, reinsurance recoverable at 2025-12-31),
--           silver.policy (the term that covers each claim, for its cohort), and the IBNR file signed off by the
--           Head of Actuarial Function, read as a temporary view
-- Target    gold.ifrs17_lic_input (MERGE on group, valuation date and accident year)
--
-- Rules     - Group of contracts: portfolio and annual cohort (IFRS 17 paragraph 22), the cohort being the year
--             the covering term incepted. A 2025 accident on a term written in July 2024 belongs to KM-MOT-2024.
--             No group is onerous at the valuation date, so the key carries no profitability suffix.
--           - IBNR comes by portfolio and accident year only. It is spread over the cohorts of an accident year in
--             proportion to their incurred at the valuation date: steadier than case reserve, which for an old
--             accident year can be a handful of claims.
--           - Reinsurers' share on case reserves: each claim's advised recoverable times the share of its
--             incurred still outstanding. The catastrophe recovery on Storm Fennick is advised by event, not by
--             claim, and comes through the IBNR file's ri column (agreed with Fergal Dunleavy, Head of
--             Reinsurance), as does the reinsurers' share of IBNR.
--           - Storm Fennick is in: the LIC covers every incurred claim, unlike the triangles.
--
-- Change log
--   2025-04-11  HB  First version for the Q1 2025 quarter end (case reserves only, IBNR keyed by hand in Finance).
--   2025-10-09  HB  IBNR file read directly; sign-off guard added after the Q2 file went over unsigned.
--   2026-01-14  HB  Year-end 2025: cohort from the covering policy term instead of the accident year; Larch terms
--                   found through silver.policy; control totals against the reserving report.
--
-- Caveats   Claims whose policy term is not in silver.policy (about forty, mostly 2021 motor claims on terms purged
--           from the legacy system) take their accident year as cohort; step 6 lists them.
-- =====================================================================================================================

-- 1. The signed IBNR file. Dr Lennon signs the reserving review's results file; the job refuses to run on a
--    file that is unsigned or for another valuation date (step 2).
CREATE OR REPLACE TEMPORARY VIEW actuarial_ibnr
  (portfolio STRING, accident_year INT, ibnr_gross DECIMAL(18,2), ibnr_ri_share DECIMAL(18,2),
   valuation_date DATE, signed_off_by STRING, signed_off_date DATE, model_version STRING)
USING csv
OPTIONS (path '/mnt/actuarial/reserving/2025-12-31/ibnr_by_portfolio_ay_signed.csv', header 'true', dateFormat 'yyyy-MM-dd');

-- 2. Guard: every row signed by the Head of Actuarial Function, for this valuation date.
SELECT raise_error(concat('IBNR file not signed off for 2025-12-31: ', portfolio, ' AY ', CAST(accident_year AS STRING)))
FROM actuarial_ibnr
WHERE valuation_date <> DATE '2025-12-31'
   OR signed_off_by IS NULL OR signed_off_by NOT LIKE '%Padraig Lennon%'
   OR signed_off_date IS NULL;

-- 3. Each claim's case reserve and outstanding recoverable at the valuation date, with its group: written
--    into a view because steps 4 and 6 both read it.
CREATE OR REPLACE TEMPORARY VIEW claim_group AS
SELECT c.claim_number,
       c.line_of_business                                               AS portfolio,
       year(c.occurrence_date)                                          AS accident_year,
       COALESCE(year(p.inception_date), year(c.occurrence_date))        AS cohort_year,
       p.policy_number IS NULL                                          AS cohort_defaulted,
       f.case_reserve,
       f.incurred,
       CASE WHEN f.incurred > 0 THEN f.ri_recoverable * f.case_reserve / f.incurred ELSE 0 END AS ri_on_case
FROM silver.claim AS c
JOIN silver.claim_financial AS f
  ON f.claim_number = c.claim_number AND f.as_of_date = DATE '2025-12-31'
LEFT JOIN silver.policy AS p
  ON p.policy_number = c.policy_number
 AND c.occurrence_date >= p.inception_date AND c.occurrence_date < p.expiry_date;

-- 4. By group and accident year, with the weight that splits the accident year's IBNR into its cohorts.
CREATE OR REPLACE TEMPORARY VIEW group_ay AS
SELECT concat('KM-', portfolio, '-', CAST(cohort_year AS STRING)) AS group_id,
       portfolio, accident_year,
       SUM(case_reserve) AS case_reserve,
       SUM(ri_on_case)   AS ri_on_case,
       SUM(incurred) / NULLIF(SUM(SUM(incurred)) OVER (PARTITION BY portfolio, accident_year), 0) AS ibnr_weight
FROM claim_group
GROUP BY portfolio, cohort_year, accident_year;

-- 5. Merge into gold: rows for this valuation date not produced again are deleted, so a re-run is clean.
MERGE INTO gold.ifrs17_lic_input AS t
USING (SELECT g.group_id, DATE '2025-12-31' AS valuation_date, g.accident_year,
              CAST(g.case_reserve AS DECIMAL(18,2))                                         AS case_reserve,
              CAST(COALESCE(i.ibnr_gross, 0) * COALESCE(g.ibnr_weight, 0) AS DECIMAL(18,2)) AS ibnr,
              CAST(g.ri_on_case + COALESCE(i.ibnr_ri_share, 0) * COALESCE(g.ibnr_weight, 0) AS DECIMAL(18,2)) AS ri_share
       FROM group_ay AS g
       LEFT JOIN actuarial_ibnr AS i ON i.portfolio = g.portfolio AND i.accident_year = g.accident_year) AS s
ON t.group_id = s.group_id AND t.valuation_date = s.valuation_date AND t.accident_year = s.accident_year
WHEN MATCHED THEN UPDATE SET t.case_reserve = s.case_reserve, t.ibnr = s.ibnr, t.ri_share = s.ri_share
WHEN NOT MATCHED THEN INSERT (group_id, valuation_date, accident_year, case_reserve, ibnr, ri_share)
                      VALUES (s.group_id, s.valuation_date, s.accident_year, s.case_reserve, s.ibnr, s.ri_share)
WHEN NOT MATCHED BY SOURCE AND t.valuation_date = DATE '2025-12-31' THEN DELETE;

-- 6. Controls. (a) Undiscounted LIC by portfolio against the reserving report (case plus IBNR, gross; the
--    report's figures, which Finance will also tie to); (b) an IBNR row with no claims to carry it, which the
--    weighting would silently drop; (c) the claims whose cohort defaulted to the accident year.
SELECT substr(l.group_id, 4, 3) AS portfolio, SUM(l.case_reserve + l.ibnr) AS undiscounted_lic, c.report_lic,
       SUM(l.case_reserve + l.ibnr) - c.report_lic AS difference, SUM(l.ri_share) AS ri_share
FROM gold.ifrs17_lic_input AS l
JOIN (VALUES ('MOT', 115489803), ('HHD', 6178055), ('COM', 17926229), ('LIA', 43229956), ('MAR', 2904768))
     AS c(portfolio, report_lic) ON c.portfolio = substr(l.group_id, 4, 3)
WHERE l.valuation_date = DATE '2025-12-31'
GROUP BY substr(l.group_id, 4, 3), c.report_lic;

SELECT i.portfolio, i.accident_year, i.ibnr_gross
FROM actuarial_ibnr AS i
LEFT ANTI JOIN group_ay AS g ON g.portfolio = i.portfolio AND g.accident_year = i.accident_year
WHERE i.ibnr_gross <> 0;

SELECT portfolio, accident_year, COUNT(*) AS claims, SUM(case_reserve) AS case_reserve
FROM claim_group
WHERE cohort_defaulted
GROUP BY portfolio, accident_year
ORDER BY portfolio, accident_year;
