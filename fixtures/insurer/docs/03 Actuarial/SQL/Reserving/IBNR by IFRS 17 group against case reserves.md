---
title: IBNR by IFRS 17 group of contracts against case reserves
path: 03 Actuarial/SQL/Reserving/IBNR by IFRS 17 group against case reserves.sql
render: sql
dialect: spark
statement: select
author: Eoin Rafter, Senior Actuarial Analyst
date: 2026-01-20
audience: Dr Padraig Lennon, Head of Actuarial Function; Deirdre Folan, Head of Financial Reporting
facts:
  - ifrs17.lic.2025
---
-- =====================================================================================================================
-- Kestrelmoor lakehouse (KMDW01): IBNR against case reserves by IFRS 17 group and accident year, 31 December 2025
--
-- Purpose   A reasonableness review of the IBNR spread into gold.ifrs17_lic_input: for each group of contracts
--           (portfolio and annual cohort) and accident year, IBNR against the case reserve and the open claims
--           behind it, and the case reserve in the input reconciled to the claims register.
-- Author    Eoin Rafter, Senior Actuarial Analyst, for Dr Padraig Lennon, Head of Actuarial Function
-- Date      2026-01-20
-- Server    KMDW01 (Spark SQL on Delta), actuarial workspace
-- Reads     gold.ifrs17_lic_input (valuation 2025-12-31), silver.claim, silver.policy, silver.claim_financial
--
-- Question  The IBNR is set by portfolio and accident year and spread over cohorts in proportion to incurred.
--           Does that leave any group with IBNR out of line with its own claims: a large IBNR on a cohort with
--           almost no open claims, or a negative IBNR where the case reserves are thin? Deirdre Folan's team
--           asked before the groups are disclosed in the IFRS 17 note.
--
-- Method    - Group of a claim: KM-, its line, and the year its covering term incepted (IFRS 17 paragraph 22),
--             as the gold build sets it. The join to the input is on that key and the accident year.
--           - IBNR to case reserve, IBNR per open claim and IBNR as a share of total outstanding. For a mature
--             accident year IBNR should be a small multiple of case; for 2025 on motor and liability it is
--             mostly the unreported injury claims and is expected to exceed case.
--           - Case reserve reconciliation: the input's case reserve against the register's; any difference over
--             €1 is a break, except claims whose term is missing from silver.policy (taken at accident year).
--
-- Change log
--   2025-10-14  ER  First version for the 30 September 2025 quarter end.
--   2026-01-20  ER  Year-end: open claim counts, flags, cohort from the covering term as in the gold build.
--
-- Caveats   Storm Fennick's IBNR comes with the household and commercial 2025 accident year and so lands on the
--           2024 and 2025 cohorts by incurred; its case reserves are now small, so those groups' ratio of IBNR to
--           case is high for a reason that is not development. Flagged, not a break.
-- =====================================================================================================================

WITH register AS (
    SELECT c.line_of_business                                                       AS portfolio,
           COALESCE(year(p.inception_date), year(c.occurrence_date))                AS cohort_year,
           year(c.occurrence_date)                                                  AS accident_year,
           SUM(CASE WHEN c.status IN ('OP', 'RO') THEN 1 ELSE 0 END)                AS open_claims,
           SUM(f.case_reserve)                                                      AS register_case_reserve,
           SUM(f.incurred)                                                          AS register_incurred,
           SUM(CASE WHEN c.event_code = 'STORM-FENNICK' THEN f.case_reserve ELSE 0 END) AS storm_case_reserve
    FROM silver.claim AS c
    LEFT JOIN silver.policy AS p
      ON p.policy_number = c.policy_number
     AND p.term_seq      = c.term_seq
    JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date   = DATE '2025-12-31'
    GROUP BY c.line_of_business, COALESCE(year(p.inception_date), year(c.occurrence_date)), year(c.occurrence_date)
)
SELECT l.group_id,
       l.accident_year,
       COALESCE(r.open_claims, 0)                                                   AS open_claims,
       ROUND(l.case_reserve, 0)                                                     AS case_reserve,
       ROUND(l.ibnr, 0)                                                             AS ibnr,
       ROUND(l.case_reserve + l.ibnr, 0)                                            AS outstanding,
       ROUND(l.ibnr / NULLIF(l.case_reserve, 0), 3)                                 AS ibnr_to_case,
       ROUND(l.ibnr / NULLIF(l.case_reserve + l.ibnr, 0), 4)                        AS ibnr_share_of_outstanding,
       ROUND(l.ibnr / NULLIF(r.open_claims, 0), 0)                                  AS ibnr_per_open_claim,
       ROUND(l.ri_share / NULLIF(l.case_reserve + l.ibnr, 0), 4)                    AS reinsurers_share,
       -- the portfolio's IBNR to case across all its cohorts in the same accident year: a group far from it
       -- means the spread by incurred has put IBNR where the claims are not
       ROUND(SUM(l.ibnr) OVER (PARTITION BY substr(l.group_id, 4, 3), l.accident_year)
             / NULLIF(SUM(l.case_reserve) OVER (PARTITION BY substr(l.group_id, 4, 3), l.accident_year), 0), 3)
                                                                                    AS portfolio_ibnr_to_case,
       ROUND(l.case_reserve - COALESCE(r.register_case_reserve, 0), 2)              AS case_reserve_difference,
       CASE WHEN abs(l.case_reserve - COALESCE(r.register_case_reserve, 0)) > 1 THEN 'Case reserve break'
            WHEN l.ibnr < 0 THEN 'Negative IBNR'
            WHEN COALESCE(r.storm_case_reserve, 0) > 0 THEN 'Includes Storm Fennick'
            WHEN l.ibnr > 0 AND COALESCE(r.open_claims, 0) = 0 THEN 'IBNR with no open claims'
            WHEN l.ibnr > 5 * l.case_reserve AND l.accident_year < 2024 THEN 'High IBNR for a mature year'
            ELSE '' END                                                             AS flag
FROM gold.ifrs17_lic_input AS l
LEFT JOIN register AS r
  ON l.group_id      = concat('KM-', r.portfolio, '-', CAST(r.cohort_year AS STRING))
 AND l.accident_year = r.accident_year
WHERE l.valuation_date = DATE '2025-12-31'
ORDER BY l.group_id, l.accident_year;

-- Completeness, for the sign-off note: every case reserve in the register must sit in some group of the input.
-- The full outer join shows register cells with no group (a cohort the build did not create) and groups with
-- no claims behind them.
SELECT COALESCE(substr(l.group_id, 4, 3), r.portfolio)                              AS portfolio,
       ROUND(SUM(l.case_reserve), 0)                                                AS input_case_reserve,
       ROUND(SUM(r.register_case_reserve), 0)                                       AS register_case_reserve,
       ROUND(SUM(l.ibnr), 0)                                                        AS input_ibnr,
       SUM(CASE WHEN l.group_id IS NULL THEN 1 ELSE 0 END)                          AS register_cells_without_group,
       SUM(CASE WHEN r.portfolio IS NULL THEN 1 ELSE 0 END)                         AS groups_without_claims
FROM (SELECT * FROM gold.ifrs17_lic_input WHERE valuation_date = DATE '2025-12-31') AS l
FULL OUTER JOIN (
      SELECT c.line_of_business AS portfolio,
             COALESCE(year(p.inception_date), year(c.occurrence_date)) AS cohort_year,
             year(c.occurrence_date) AS accident_year,
             SUM(f.case_reserve) AS register_case_reserve
      FROM silver.claim AS c
      LEFT JOIN silver.policy AS p
        ON p.policy_number = c.policy_number AND p.term_seq = c.term_seq
      JOIN silver.claim_financial AS f
        ON f.claim_number = c.claim_number AND f.as_of_date = DATE '2025-12-31'
      WHERE f.case_reserve <> 0
      GROUP BY c.line_of_business, COALESCE(year(p.inception_date), year(c.occurrence_date)), year(c.occurrence_date)
     ) AS r
  ON l.group_id      = concat('KM-', r.portfolio, '-', CAST(r.cohort_year AS STRING))
 AND l.accident_year = r.accident_year
GROUP BY COALESCE(substr(l.group_id, 4, 3), r.portfolio)
ORDER BY portfolio;
