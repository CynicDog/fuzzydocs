---
title: Large claims at 31 December 2025 for Actuarial, from the claims mart
path: 05 Claims/SQL/Large claims for actuarial (mart).sql
render: sql
dialect: postgres
author: Darren Coughlan, Claims MI Analyst
date: 2026-01-08
audience: Dr Padraig Lennon, Head of Actuarial Function; Hannah Brophy, Actuarial Analyst
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: large claims at 31 December 2025, for the year-end reserving review
--
-- Purpose   Every claim with gross incurred of €250,000 or more at 31 December 2025, with paid, case reserve and
--           incurred at that date and a year earlier, and the reinsurance recoverable against it, for Actuarial's
--           large loss adjustment (large claims are projected one by one and taken out of the attritional
--           triangles). Requested by Hannah Brophy for the reserving pack.
-- Author    Darren Coughlan, Claims MI Analyst, Cork claims centre
-- Date      2026-01-08
-- Server    KMMART01 (PostgreSQL), schema claims_mart
-- Sources   claims_mart.claim, claims_mart.policy (portfolio), claims_mart.claim_reserve_movement,
--           claims_mart.claim_payment, claims_mart.reinsurance_recovery
-- Writes    Nothing; the result is exported to CSV for Actuarial
--
-- Rules     - Case reserve at a date: rsrv_bal_amt (the balance after the movement) of the last movement on or
--             before the date, per reserve type (INDM, EXPN). Paid: payments dated on or before the date.
--             Incurred = paid + case reserve, both types, gross of reinsurance.
--           - Duplicates are left out: a claim with dup_of_clm_id set is a second notification of the same
--             incident (there were many during Storm Fennick), withdrawn, its reserve moved to the surviving claim.
--           - Reinsurance: the claim-level recoveries (per risk, motor and liability excess of loss, marine quota
--             share) billed or advised by the date, disputed amounts shown apart. The catastrophe recovery on
--             FENNICK-2025 is held by event, not by claim, so a storm claim shows its gross only.
--             An advice not yet billed carries no date in the mart, so one raised in January 2026 would be
--             counted; there were none on the motor and liability large claims when this was run.
--           - The threshold applies to gross incurred at 31 December 2025; a claim above it a year ago and below it
--             now is not listed (Actuarial asked for that list separately in 2024 and found it of no use).
--
-- Change log
--   2025-01-09  DC  First version for year-end 2024, from the Db2 claims system.
--   2025-11-20  DC  Moved onto the claims mart (KMMART01) after the DDL of 14 November; duplicates excluded.
--   2026-01-08  DC  Year-end 2025: incurred a year earlier added for the movement; disputed recoveries split out.
--
-- Caveats   The mart is loaded nightly; run after the 31 December load has been signed off by Claims Operations
--           (Michelle Kearns), which was 7 January this year. Amounts in euro; the mart holds no other currency.
-- =====================================================================================================================

SET search_path TO claims_mart;

WITH params AS (
    SELECT DATE '2025-12-31' AS val_dt, DATE '2024-12-31' AS prior_dt, 250000::numeric AS threshold
),
-- Last reserve balance per claim and reserve type at the valuation date, and at the prior year end.
reserve_now AS (
    SELECT DISTINCT ON (m.clm_id, m.rsrv_typ_cd) m.clm_id, m.rsrv_typ_cd, m.rsrv_bal_amt
    FROM claims_mart.claim_reserve_movement AS m
    CROSS JOIN params AS pr
    WHERE m.mvmt_dt <= pr.val_dt
    ORDER BY m.clm_id, m.rsrv_typ_cd, m.mvmt_dt DESC, m.rsrv_mvmt_id DESC
),
reserve_prior AS (
    SELECT DISTINCT ON (m.clm_id, m.rsrv_typ_cd) m.clm_id, m.rsrv_typ_cd, m.rsrv_bal_amt
    FROM claims_mart.claim_reserve_movement AS m
    CROSS JOIN params AS pr
    WHERE m.mvmt_dt <= pr.prior_dt
    ORDER BY m.clm_id, m.rsrv_typ_cd, m.mvmt_dt DESC, m.rsrv_mvmt_id DESC
),
reserve AS (
    SELECT clm_id, SUM(rsrv_bal_amt) AS case_reserve, 0::numeric AS case_reserve_prior FROM reserve_now GROUP BY clm_id
    UNION ALL
    SELECT clm_id, 0::numeric, SUM(rsrv_bal_amt) FROM reserve_prior GROUP BY clm_id
),
paid AS (
    SELECT p.clm_id,
           SUM(p.pmt_amt) FILTER (WHERE p.pmt_dt <= pr.val_dt)                              AS paid,
           SUM(p.pmt_amt) FILTER (WHERE p.pmt_dt <= pr.val_dt AND p.pmt_typ_cd = 'EXPN')    AS paid_expenses,
           SUM(p.pmt_amt) FILTER (WHERE p.pmt_dt <= pr.prior_dt)                            AS paid_prior
    FROM claims_mart.claim_payment AS p
    CROSS JOIN params AS pr
    GROUP BY p.clm_id
),
ri AS (
    SELECT r.clm_id,
           SUM(r.rcvy_amt) FILTER (WHERE r.rcvy_stat_cd IN ('ADVISED', 'BILLED', 'RECEIVED')) AS ri_recoverable,
           SUM(r.rcvy_amt) FILTER (WHERE r.rcvy_stat_cd = 'RECEIVED')                         AS ri_received,
           SUM(r.rcvy_amt) FILTER (WHERE r.rcvy_stat_cd = 'DISPUTED')                         AS ri_disputed,
           string_agg(DISTINCT r.trty_cd || COALESCE(' L' || r.lyr_no::text, ''), ', ')       AS treaties
    FROM claims_mart.reinsurance_recovery AS r
    CROSS JOIN params AS pr
    WHERE r.clm_id IS NOT NULL
      AND (r.bill_dt IS NULL OR r.bill_dt <= pr.val_dt)   -- unbilled advices: the mart keeps no advice date
    GROUP BY r.clm_id
),
incurred AS (
    SELECT c.clm_id, c.clm_no, pol.pfl_cd, c.acdnt_yr, c.clm_ocrd_dt, c.clm_ntfd_dt, c.peril_cd, c.cat_evt_cd,
           c.clm_stat_cd, c.hndl_team_cd, c.injury_ind, c.siu_rfrl_ind,
           COALESCE(pd.paid, 0)                                         AS paid,
           COALESCE(pd.paid_expenses, 0)                                AS paid_expenses,
           COALESCE(rs.case_reserve, 0)                                 AS case_reserve,
           COALESCE(pd.paid, 0) + COALESCE(rs.case_reserve, 0)          AS incurred,
           CASE WHEN c.clm_ntfd_dt <= pr.prior_dt
                THEN COALESCE(pd.paid_prior, 0) + COALESCE(rs.case_reserve_prior, 0) END AS incurred_prior
    FROM claims_mart.claim AS c
    JOIN claims_mart.policy AS pol ON pol.pol_id = c.pol_id
    CROSS JOIN params AS pr
    LEFT JOIN paid AS pd ON pd.clm_id = c.clm_id
    LEFT JOIN (SELECT clm_id, SUM(case_reserve) AS case_reserve, SUM(case_reserve_prior) AS case_reserve_prior
               FROM reserve GROUP BY clm_id) AS rs ON rs.clm_id = c.clm_id
    WHERE c.dup_of_clm_id IS NULL
      AND c.clm_ntfd_dt <= pr.val_dt
      AND c.ccy_cd = 'EUR'
)
SELECT i.clm_no, i.pfl_cd AS portfolio, i.acdnt_yr, i.clm_ocrd_dt, i.clm_ntfd_dt, i.peril_cd, i.cat_evt_cd,
       i.clm_stat_cd, i.hndl_team_cd, i.injury_ind, i.siu_rfrl_ind,
       i.paid, i.paid_expenses, i.case_reserve, i.incurred, i.incurred_prior,
       i.incurred - COALESCE(i.incurred_prior, 0)                     AS incurred_movement_2025,
       COALESCE(ri.ri_recoverable, 0)                                 AS ri_recoverable,
       COALESCE(ri.ri_received, 0)                                    AS ri_received,
       COALESCE(ri.ri_disputed, 0)                                    AS ri_disputed,
       ri.treaties,
       i.incurred - COALESCE(ri.ri_recoverable, 0)                    AS net_incurred,
       rank() OVER (PARTITION BY i.pfl_cd ORDER BY i.incurred DESC)   AS rank_in_portfolio,
       round(100.0 * i.incurred / SUM(i.incurred) OVER (PARTITION BY i.pfl_cd), 1) AS pct_of_portfolio_large
FROM incurred AS i
CROSS JOIN params AS pr
LEFT JOIN ri ON ri.clm_id = i.clm_id
WHERE i.incurred >= pr.threshold
ORDER BY i.pfl_cd, i.incurred DESC;
