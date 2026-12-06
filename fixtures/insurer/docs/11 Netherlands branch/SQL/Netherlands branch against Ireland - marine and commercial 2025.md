---
title: Netherlands branch against Ireland - marine and commercial 2025
path: 11 Netherlands branch/SQL/Netherlands branch against Ireland - marine and commercial 2025.sql
render: sql
dialect: spark
statement: select
author: Sander Kuijpers, Branch Analyst, Rotterdam
date: 2026-01-16
audience: Joost Verhagen, Country Manager, Netherlands branch; Annelies Bosch, Head of Marine Cargo
---
-- =====================================================================================================================
-- Netherlands branch against Ireland, 2025: marine cargo and commercial property, premium, claims and the
-- container fire
--
-- Purpose   For Joost Verhagen's branch results paper to the CEO (February 2026): the branch's two lines set
--           against the same lines written from Dublin, gross and net of reinsurance, with the August container fire
--           in the Waalhaven shown on its own line so the paper can say what the year looks like without it. The
--           quota share on marine cargo (MQS-2025) and the per-risk treaty on commercial property (PRX-2025) are
--           read claim by claim from silver.ri_recovery and set against the recoverable in the claim financials.
-- Author    Sander Kuijpers, Branch Analyst, Rotterdam, for Joost Verhagen
-- Date      2026-01-16
-- Server    KMDW01 (Spark SQL on Delta), read only
-- Reads     silver.policy, silver.broker, silver.claim, silver.claim_financial, silver.ri_recovery
--
-- Question  Is the branch's book, without the fire, running better or worse than Ireland's on the same lines, and
--           how much of the fire did the quota share take?
--
-- Change log
--   2025-09-08  SK  First version after the fire: marine claims and recoveries only, branch only.
--   2025-11-10  SK  Ireland alongside; commercial property added; written premium on terms incepting in the year.
--   2026-01-16  SK  Year-end run; claims split fire / other; recovery advised against recoverable booked; net
--                   loss ratio.
--
-- Caveats   - silver.policy carries no branch. A term's branch is its broker's country: the branch writes only
--             through Dutch brokers, and commercial property in Ireland only through Irish ones. Claims carry their
--             own branch (silver.claim.branch); a claim whose branch differs from its term's is listed in the
--             mismatch count and should be zero.
--           - Written premium is on terms incepting in 2025; claims on occurrence in 2025, incurred at 31 December.
--             Marine is declared monthly by bordereau, so its written premium lags its claims by a month.
--           - Net = incurred less recoverable; collected is what the reinsurers have actually paid.
-- =====================================================================================================================

WITH term AS (
    SELECT p.policy_number, p.term_seq, p.line_of_business, p.gross_written_premium, p.inception_date,
           CASE WHEN b.country_code = 'NL' THEN 'NL' ELSE 'IE' END   AS branch
    FROM silver.policy AS p
    JOIN silver.broker AS b
      ON b.broker_code = p.broker_code
    WHERE p.line_of_business IN ('MAR', 'COM')
),
written AS (
    SELECT t.branch, t.line_of_business, COUNT(*) AS terms, SUM(t.gross_written_premium) AS gwp
    FROM term AS t
    WHERE t.inception_date >= DATE'2025-01-01' AND t.inception_date < DATE'2026-01-01'
    GROUP BY t.branch, t.line_of_business
),
recoveries AS (
    SELECT rr.claim_number,
           SUM(rr.recovery_eur)                                    AS recovery_advised,
           SUM(rr.collected_eur)                                   AS recovery_collected,
           concat_ws(',', collect_set(rr.treaty_id))               AS treaties
    FROM silver.ri_recovery AS rr
    GROUP BY rr.claim_number
),
claims AS (
    SELECT t.branch, t.line_of_business,
           CASE WHEN c.event_code = 'RTM-CONTAINER-FIRE' THEN 'Container fire' ELSE 'Other claims' END AS claim_group,
           c.claim_number,
           c.branch <> t.branch                                    AS branch_mismatch,
           f.incurred, f.paid_to_date, f.ri_recoverable,
           COALESCE(r.recovery_advised, 0)                         AS recovery_advised,
           COALESCE(r.recovery_collected, 0)                       AS recovery_collected
    FROM silver.claim AS c
    JOIN term AS t
      ON t.policy_number = c.policy_number
     AND t.term_seq = c.term_seq
    JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date = DATE'2025-12-31'
    LEFT JOIN recoveries AS r
      ON r.claim_number = c.claim_number
    WHERE c.occurrence_date >= DATE'2025-01-01' AND c.occurrence_date < DATE'2026-01-01'
)
SELECT cl.branch,
       cl.line_of_business,
       COALESCE(cl.claim_group, 'All claims')                                      AS claim_group,
       MAX(w.terms)                                                                AS terms_written,
       MAX(w.gwp)                                                                  AS gwp,
       COUNT(*)                                                                    AS claims,
       SUM(cl.incurred)                                                            AS gross_incurred,
       SUM(cl.paid_to_date)                                                        AS paid,
       SUM(cl.ri_recoverable)                                                      AS ri_recoverable_booked,
       SUM(cl.recovery_advised)                                                    AS ri_recovery_advised,
       SUM(cl.recovery_collected)                                                  AS ri_recovery_collected,
       SUM(cl.incurred) - SUM(cl.ri_recoverable)                                   AS net_incurred,
       round(100 * SUM(cl.incurred) / NULLIF(MAX(w.gwp), 0), 1)                    AS gross_loss_ratio_on_written_pct,
       round(100 * (SUM(cl.incurred) - SUM(cl.ri_recoverable)) / NULLIF(MAX(w.gwp), 0), 1) AS net_loss_ratio_on_written_pct,
       round(100 * SUM(cl.ri_recoverable) / NULLIF(SUM(cl.incurred), 0), 1)       AS ceded_share_pct,
       SUM(cl.ri_recoverable) - SUM(cl.recovery_advised)                           AS recoverable_not_advised,
       SUM(CASE WHEN cl.branch_mismatch THEN 1 ELSE 0 END)                         AS branch_mismatches
FROM claims AS cl
LEFT JOIN written AS w
  ON w.branch = cl.branch
 AND w.line_of_business = cl.line_of_business
GROUP BY GROUPING SETS ((cl.branch, cl.line_of_business, cl.claim_group), (cl.branch, cl.line_of_business))
ORDER BY cl.line_of_business, cl.branch DESC, 3;
