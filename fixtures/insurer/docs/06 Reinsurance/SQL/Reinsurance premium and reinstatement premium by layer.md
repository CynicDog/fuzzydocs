---
title: Reinsurance premium and reinstatement premium by treaty and layer
path: 06 Reinsurance/SQL/Reinsurance premium and reinstatement premium by layer.sql
render: sql
dialect: tsql
statement: select
author: Fergal Dunleavy, Head of Reinsurance
date: 2025-05-15
audience: Brian Treacy, Financial Controller; Aisling Grennan, Regulatory Reporting Analyst
facts:
  - reinsurance.programme.catastrophe
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: reinsurance premium and reinstatement premium by treaty and layer, 2025 programme
--
-- Purpose   The cost of the programme layer by layer: deposit premium against rate on line times limit, the
--           reinstatement premium each recovery has triggered (and the one the wording says it should be),
--           and what each layer has paid back so far. Used for the Q1 reinsurance accrual, for Aisling's
--           reinsurers' share rows in S.05.01 and for the renewal's burning cost.
-- Author    Fergal Dunleavy, Head of Reinsurance
-- Date      2025-05-15
-- Server    KMFIN01 (SQL Server), database KMFIN, schema ri (and gl for the ledger check)
-- Reads     ri.treaty, ri.recovery, gl.journal_line, gl.journal_header, gl.account
-- Question  What does each layer cost us in premium and reinstatement premium, and what has it recovered?
--
-- Rules     - Deposit premium should equal rate on line x limit for the excess of loss layers; a difference is a
--             minimum and deposit adjusted at placement and is listed, not corrected.
--           - Catastrophe layers: one reinstatement at 100% additional premium, pro rata as to amount only:
--             reinstatement premium = layer premium x recovery / limit. A recovery beyond one limit has no
--             reinstatement left, so the expected figure is capped at one layer premium.
--           - The marine quota share (MQS) has no limit or rate on line: its premium is the ceded share of the
--             branch's marine premium, settled on quarterly accounts; it is shown, not tested.
--           - Accounting: the deposit premium is allocated to profit or loss over the coverage period (5500,
--             allocation of reinsurance premiums); reinstatement premium follows the recovery that triggered it.
--
-- Change log
--   2025-01-20  FD  First version for the January renewal: deposit premiums by layer.
--   2025-05-15  FD  Reinstatement premium from the Storm Fennick advices; expected figure; ledger check.
--
-- Caveats   Recoveries here are the advices of the date, which move as the storm develops; the reinstatement
--           premium moves with layer 2 euro for euro times its rate.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @programme_year INT  = 2025;
DECLARE @as_at          DATE = DATEFROMPARTS(2025, 5, 15);

-- 1. Layer by layer.
WITH recovered AS (
    SELECT r.treaty_id, r.layer_no,
           COUNT(*)                                     AS advices,
           SUM(r.recovery_eur)                          AS recovery_eur,
           SUM(ISNULL(r.reinstatement_premium_eur, 0))  AS reinstatement_premium_eur,
           SUM(ISNULL(r.collected_eur, 0))              AS collected_eur
    FROM ri.recovery AS r
    WHERE r.advised_date <= @as_at
    GROUP BY r.treaty_id, r.layer_no
)
SELECT t.treaty_id, t.layer_no, t.treaty_type, t.attachment_eur, t.limit_eur, t.rate_on_line,
       t.deposit_premium_eur,
       CAST(t.rate_on_line * t.limit_eur AS DECIMAL(18, 2))                                    AS rol_premium_eur,
       t.deposit_premium_eur - CAST(t.rate_on_line * t.limit_eur AS DECIMAL(18, 2))            AS deposit_difference_eur,
       ISNULL(rc.recovery_eur, 0)                                                              AS recovery_eur,
       ISNULL(rc.reinstatement_premium_eur, 0)                                                 AS reinstatement_premium_eur,
       CASE WHEN t.treaty_id LIKE 'CAT-%' AND t.limit_eur > 0
            THEN CAST(t.deposit_premium_eur
                      * IIF(ISNULL(rc.recovery_eur, 0) > t.limit_eur, t.limit_eur, ISNULL(rc.recovery_eur, 0))
                      / t.limit_eur AS DECIMAL(18, 2)) END                                     AS expected_reinstatement_eur,
       t.deposit_premium_eur + ISNULL(rc.reinstatement_premium_eur, 0)                         AS total_cost_eur,
       ISNULL(rc.recovery_eur, 0) - t.deposit_premium_eur - ISNULL(rc.reinstatement_premium_eur, 0) AS net_benefit_eur,
       CAST(t.limit_eur / NULLIF(t.deposit_premium_eur, 0) AS DECIMAL(9, 1))                   AS payback_years,
       ISNULL(rc.collected_eur, 0)                                                             AS collected_eur
FROM ri.treaty AS t
LEFT JOIN recovered AS rc ON rc.treaty_id = t.treaty_id AND rc.layer_no = t.layer_no
WHERE YEAR(t.inception_date) = @programme_year
ORDER BY t.treaty_id, t.layer_no;

-- 2. By treaty family, the programme's cost, against the year's allocation of reinsurance premiums (5500).
--    Recoveries are summed to the layer first, so that a layer with several advices counts its premium once.
WITH recovered AS (
    SELECT r.treaty_id, r.layer_no,
           SUM(ISNULL(r.reinstatement_premium_eur, 0))  AS reinstatement_premium_eur,
           SUM(r.recovery_eur)                          AS recovery_eur
    FROM ri.recovery AS r
    WHERE r.advised_date <= @as_at
    GROUP BY r.treaty_id, r.layer_no
), family AS (
    SELECT LEFT(t.treaty_id, 3) AS family,
           SUM(t.deposit_premium_eur)                    AS deposit_premium_eur,
           SUM(ISNULL(rc.reinstatement_premium_eur, 0))  AS reinstatement_premium_eur,
           SUM(ISNULL(rc.recovery_eur, 0))               AS recovery_eur
    FROM ri.treaty AS t
    LEFT JOIN recovered AS rc ON rc.treaty_id = t.treaty_id AND rc.layer_no = t.layer_no
    WHERE YEAR(t.inception_date) = @programme_year
    GROUP BY LEFT(t.treaty_id, 3)
)
SELECT f.family, f.deposit_premium_eur, f.reinstatement_premium_eur, f.recovery_eur,
       SUM(f.deposit_premium_eur + f.reinstatement_premium_eur) OVER ()                       AS programme_cost_eur,
       (SELECT SUM(jl.debit_amount - jl.credit_amount)
        FROM gl.journal_line AS jl
        JOIN gl.journal_header AS jh ON jh.journal_id = jl.journal_id
        JOIN gl.account AS a ON a.account_code = jl.account_code
        WHERE a.account_code = '5500' AND jh.posting_date <= @as_at
          AND jh.fiscal_period >= CONCAT(@programme_year, '-01'))                             AS allocated_to_date_5500
FROM family AS f
ORDER BY f.family;
