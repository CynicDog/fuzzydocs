---
title: Lakehouse silver_claim load
path: 09 IT and data/Lakehouse/silver_claim load.sql
render: sql
dialect: spark
author: Priya Raghunathan, Senior Data Engineer
date: 2025-11-03
audience: Data engineering team; Shane Mullarkey, Data Governance Lead
---
-- =====================================================================================================================
-- Kestrelmoor lakehouse (KMDW01): silver_claim load
--
-- Purpose   Conform the claims system's claims into silver.claim (one row a claim, current state) and build
--           silver.claim_financial (one row a claim a month end: paid to date, case reserve, incurred, reinsurance
--           recoverable). Everything downstream reads these two tables: the reserving triangles, gold.large_claims,
--           gold.storm_event_claims and the IFRS 17 LIC input.
-- Author    Priya Raghunathan, Senior Data Engineer, Data and Analytics
-- Date      2025-11-03
-- Server    KMDW01 (Spark SQL on Delta). Runs nightly at 02:30 after the bronze copy of KMCLM01 lands.
-- Sources   kmclm01.CLM.CLAIM, kmclm01.CLM.PAYMENT, kmclm01.CLM.RESERVE_MVMT (bronze mirrors of the Db2 tables, read
--           through the kmclm01 catalog); kmfin01.ri.recovery (claim-level reinsurance recoveries)
-- Targets   silver.claim (MERGE), silver.claim_financial (MERGE, the last three closed month ends re-stated)
--
-- Change log
--   2024-03-18  PR  First version: silver.claim only, full overwrite each night.
--   2025-02-06  PR  Storm desk claims (TEAM_CD 'STM') keyed before the event code existed carry a blank EVENT_CD:
--                   tagged STORM-FENNICK when they occurred inside the 72-hour window of 3 to 5 February 2025.
--   2025-07-14  PR  Case reserve: the last movement in the month by MVMT_SEQ, not by MVMT_DT alone (two movements on
--                   one day were picked at random). Found by Actuarial in the June triangle reconciliation.
--   2025-11-03  PR  MERGE in place of overwrite; ri_recoverable from kmfin01.ri.recovery; RO (reopened) conformed.
--
-- Caveats   - CLM.CLAIM has no change timestamp, so the whole table is compared each night; MERGE updates only the
--             rows that differ (null-safe <=>), which keeps the Delta history readable.
--           - Paid is gross of salvage and subrogation (CLM.RECOVERY); the reserving team nets those separately.
--           - Catastrophe recoveries are advised by event, not by claim (claim_number is null in ri.recovery), so
--             ri_recoverable holds per-risk, motor, liability and quota share recoveries only.
--           - Closed claims are carried to every later month end with their final figures, so that each 31 December
--             diagonal of the triangles is complete.
-- =====================================================================================================================

SET spark.sql.shuffle.partitions = 64;

-- 1. Claims, conformed. The line of business is taken from LOB_CD; where it is blank (claims converted from the
--    2016 system) the claim number carries it: KM-MOT-2025-000123, characters 4 to 6.
CREATE OR REPLACE TEMPORARY VIEW claim_conformed AS
SELECT TRIM(c.CLM_NO)                                              AS claim_number,
       TRIM(c.POL_NO)                                              AS policy_number,
       CASE WHEN UPPER(TRIM(c.LOB_CD)) IN ('MOT', 'HHD', 'COM', 'LIA', 'MAR') THEN UPPER(TRIM(c.LOB_CD))
            ELSE substr(c.CLM_NO, 4, 3) END                        AS line_of_business,
       c.OCRD_DT                                                   AS occurrence_date,
       c.RPTD_DT                                                   AS notification_date,
       c.CLSD_DT                                                   AS closed_date,
       CASE UPPER(TRIM(c.CLM_STAT_CD)) WHEN 'OP' THEN 'OPEN'
                                       WHEN 'CL' THEN 'CLOSED'
                                       WHEN 'RO' THEN 'REOPENED'
                                       ELSE 'UNKNOWN' END          AS status,
       TRIM(c.CAUSE_CD)                                            AS cause,
       -- The event code as keyed, else the storm desk rule (change of 2025-02-06): the 72-hour hours clause of
       -- the catastrophe treaty is what makes a claim part of the event, so the window is 3 to 5 February.
       CASE WHEN NULLIF(TRIM(c.EVENT_CD), '') IS NOT NULL THEN UPPER(TRIM(c.EVENT_CD))
            WHEN c.TEAM_CD = 'STM' AND c.OCRD_DT BETWEEN DATE '2025-02-03' AND DATE '2025-02-05'
                 AND c.LOB_CD IN ('HHD', 'COM') THEN 'STORM-FENNICK'
            END                                                    AS event_code,
       INITCAP(TRIM(c.CNTY_NM))                                    AS county,
       -- Branch: marine cargo is written only by the Netherlands branch; a blank BR_CD defaults by line.
       COALESCE(NULLIF(TRIM(c.BR_CD), ''),
                CASE WHEN c.LOB_CD = 'MAR' THEN 'NL' ELSE 'IE' END) AS branch
FROM kmclm01.CLM.CLAIM AS c
WHERE c.CLM_NO RLIKE '^KM-(MOT|HHD|COM|LIA|MAR)-[0-9]{4}-[0-9]{6}$';

MERGE INTO silver.claim AS t
USING claim_conformed AS s
ON t.claim_number = s.claim_number
WHEN MATCHED AND NOT (t.status <=> s.status AND t.closed_date <=> s.closed_date AND t.event_code <=> s.event_code
                      AND t.cause <=> s.cause AND t.county <=> s.county AND t.policy_number <=> s.policy_number
                      AND t.line_of_business <=> s.line_of_business AND t.branch <=> s.branch) THEN
  UPDATE SET t.policy_number = s.policy_number, t.line_of_business = s.line_of_business,
             t.occurrence_date = s.occurrence_date, t.notification_date = s.notification_date,
             t.closed_date = s.closed_date, t.status = s.status, t.cause = s.cause,
             t.event_code = s.event_code, t.county = s.county, t.branch = s.branch
WHEN NOT MATCHED THEN
  INSERT (claim_number, policy_number, line_of_business, occurrence_date, notification_date, closed_date, status,
          cause, event_code, county, branch)
  VALUES (s.claim_number, s.policy_number, s.line_of_business, s.occurrence_date, s.notification_date,
          s.closed_date, s.status, s.cause, s.event_code, s.county, s.branch);

-- 2. The month-end spine: every claim at every month end from the month it was reported to the last closed month.
CREATE OR REPLACE TEMPORARY VIEW claim_month AS
SELECT TRIM(c.CLM_NO) AS claim_number, me.month_end
FROM kmclm01.CLM.CLAIM AS c
LATERAL VIEW explode(sequence(last_day(c.RPTD_DT), last_day(add_months(current_date(), -1)), interval 1 month)) me AS month_end
WHERE c.RPTD_DT <= last_day(add_months(current_date(), -1));

-- 3. Paid in each month (indemnity and expense payments alike; all claim payments are in EUR), folded
--    into the spine at step 6.
CREATE OR REPLACE TEMPORARY VIEW paid_month AS
SELECT TRIM(p.CLM_NO) AS claim_number, last_day(p.PAY_DT) AS month_end, SUM(p.PAY_AMT) AS paid_in_month
FROM kmclm01.CLM.PAYMENT AS p
WHERE p.CCY_CD = 'EUR'
GROUP BY TRIM(p.CLM_NO), last_day(p.PAY_DT);

-- 4. Case reserve: NEW_RSV_AMT is the reserve after the movement, so the reserve at a month end is the last
--    movement in or before that month, per reserve type (IN indemnity, EX expenses). Never sum the movements:
--    the June 2025 triangle break came from exactly that. Carried into the spine at step 6.
CREATE OR REPLACE TEMPORARY VIEW reserve_month AS
SELECT claim_number, month_end,
       MAX(CASE WHEN rsv_typ_cd = 'IN' THEN new_rsv_amt END) AS indemnity_reserve,
       MAX(CASE WHEN rsv_typ_cd = 'EX' THEN new_rsv_amt END) AS expense_reserve
FROM (SELECT TRIM(r.CLM_NO) AS claim_number, last_day(r.MVMT_DT) AS month_end, r.RSV_TYP_CD AS rsv_typ_cd,
             r.NEW_RSV_AMT AS new_rsv_amt,
             row_number() OVER (PARTITION BY r.CLM_NO, r.RSV_TYP_CD, last_day(r.MVMT_DT)
                                ORDER BY r.MVMT_DT DESC, r.MVMT_SEQ DESC) AS rn
      FROM kmclm01.CLM.RESERVE_MVMT AS r) AS last_in_month
WHERE rn = 1
GROUP BY claim_number, month_end;

-- 5. Reinsurance recoverable advised against the claim (per-risk, motor and liability XL, marine quota share),
--    read from the finance server and carried into the spine at step 6.
CREATE OR REPLACE TEMPORARY VIEW ri_month AS
SELECT TRIM(x.claim_number) AS claim_number, last_day(x.advised_date) AS month_end, SUM(x.recovery_eur) AS ri_in_month
FROM kmfin01.ri.recovery AS x
WHERE x.claim_number IS NOT NULL
GROUP BY TRIM(x.claim_number), last_day(x.advised_date);

-- 6. Carry everything forward along the spine: cumulative paid, last known reserve (ignore nulls). Merged
--    into silver.claim_financial at step 7.
CREATE OR REPLACE TEMPORARY VIEW claim_financial_build AS
SELECT m.claim_number, m.month_end AS as_of_date,
       CAST(SUM(COALESCE(p.paid_in_month, 0)) OVER w_cum AS DECIMAL(15,2))                  AS paid_to_date,
       CAST(COALESCE(last_value(r.indemnity_reserve, true) OVER w_cum, 0)
          + COALESCE(last_value(r.expense_reserve, true) OVER w_cum, 0) AS DECIMAL(15,2))   AS case_reserve,
       CAST(SUM(COALESCE(x.ri_in_month, 0)) OVER w_cum AS DECIMAL(15,2))                    AS ri_recoverable
FROM claim_month AS m
LEFT JOIN paid_month    AS p ON p.claim_number = m.claim_number AND p.month_end = m.month_end
LEFT JOIN reserve_month AS r ON r.claim_number = m.claim_number AND r.month_end = m.month_end
LEFT JOIN ri_month      AS x ON x.claim_number = m.claim_number AND x.month_end = m.month_end
WINDOW w_cum AS (PARTITION BY m.claim_number ORDER BY m.month_end ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW);

-- 7. Re-state the last three closed month ends only: earlier months are frozen once Actuarial has used them.
--    A late payment keyed into a frozen month surfaces in the next month's paid, as the claims system books it.
MERGE INTO silver.claim_financial AS t
USING (SELECT claim_number, as_of_date, paid_to_date, case_reserve,
              paid_to_date + case_reserve AS incurred, ri_recoverable
       FROM claim_financial_build
       WHERE as_of_date >= last_day(add_months(current_date(), -3))) AS s
ON t.claim_number = s.claim_number AND t.as_of_date = s.as_of_date
WHEN MATCHED THEN
  UPDATE SET t.paid_to_date = s.paid_to_date, t.case_reserve = s.case_reserve, t.incurred = s.incurred,
             t.ri_recoverable = s.ri_recoverable
WHEN NOT MATCHED THEN
  INSERT (claim_number, as_of_date, paid_to_date, case_reserve, incurred, ri_recoverable)
  VALUES (s.claim_number, s.as_of_date, s.paid_to_date, s.case_reserve, s.incurred, s.ri_recoverable);
