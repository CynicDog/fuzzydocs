---
title: Complaints timeliness by claims team 2025
path: 07 Risk and compliance/SQL/Complaints timeliness by claims team 2025.sql
render: sql
dialect: spark
statement: select
author: Róisín Kehoe, Compliance Analyst
date: 2026-01-19
audience: Eimear Gaskin, Head of Compliance; Ronan Tierney, Chief Claims Officer
---
-- =====================================================================================================================
-- Complaints timeliness 2025, by claims team and the handler's function (lakehouse)
--
-- Purpose   The December version of the timeliness test (CLM.COMPLAINT on KMCLM01) answers by category. Ronan asked
--           the follow-up: which claims teams, and which functions' handlers, hold the complaints that miss the
--           Consumer Protection Code's two deadlines (written acknowledgement within 5 business days, resolution or
--           an explanation within 40)? This answers it from the lakehouse, where the complaint, its claim, the
--           claim's team and the handler's function are already conformed, and adds the vulnerable customer flag,
--           which the Code asks us to watch.
-- Author    Róisín Kehoe, Compliance Analyst, for Eimear Gaskin, Head of Compliance
-- Date      2026-01-19
-- Server    KMDW01 (Spark SQL on Delta), catalog kmdw01
-- Reads     silver.complaint, silver.claim, silver.employee (pseudonymised: function and grade, no names),
--           silver.customer (vulnerable flag)
-- Writes    Nothing
--
-- Question  Which claims teams and handler functions miss the acknowledgement and final response deadlines, and are
--           vulnerable customers' complaints any slower?
--
-- Rules     - Calendar and clock as in the December test: business days Monday to Friday less Irish public holidays
--             (Good Friday counts as a business day), the clock starting the business day after receipt; the
--             receiving day is the last business day on or before received_date.
--           - Breach: dated after the due date, or undated with the due date passed at the as-at date (2026-01-16).
--             Undated and not yet due: pending, left out of the rates.
--           - Team and function: the claim's claims_team and the business_function of its handler today. A
--             complaint about a policy, not a claim, is shown as team '(no claim)'.
--           - Totals must agree with the December test over CLM.COMPLAINT (complaints received in 2025); a
--             difference is a lakehouse load gap and goes to Shane Mullarkey.
--
-- Change log
--   2025-12-01  RK  Category and month version on KMCLM01 (Complaints timeliness 2025).
--   2026-01-19  RK  This version: by claims team and handler function; vulnerable customers split out.
--
-- Caveats   The team is the claim's team now, not when the complaint arrived: storm desk claims moved to Core after
--           30 April and count there. silver.employee carries one function per person (the current one).
--           Data protection: no names or contact details: silver.employee and silver.customer are pseudonymised,
--           and the output is counts by team and function. The vulnerable flag is used only to compare service
--           levels, as the Code requires. Lawful basis: GDPR Article 6(1)(c).
-- =====================================================================================================================

WITH cal AS (
    SELECT explode(sequence(DATE'2025-01-01', DATE'2026-03-31', INTERVAL 1 DAY)) AS d
),
holiday AS (
    SELECT h.d
    FROM VALUES (DATE'2025-01-01'), (DATE'2025-02-03'), (DATE'2025-03-17'), (DATE'2025-04-21'), (DATE'2025-05-05'),
                (DATE'2025-06-02'), (DATE'2025-08-04'), (DATE'2025-10-27'), (DATE'2025-12-25'), (DATE'2025-12-26'),
                (DATE'2026-01-01'), (DATE'2026-02-02'), (DATE'2026-03-17') AS h(d)
),
bday AS (
    SELECT c.d, row_number() OVER (ORDER BY c.d) AS bd_no
    FROM cal AS c
    LEFT ANTI JOIN holiday AS h ON h.d = c.d
    WHERE dayofweek(c.d) BETWEEN 2 AND 6
),
received AS (
    SELECT k.complaint_reference, max(b.bd_no) AS start_bd
    FROM silver.complaint AS k
    INNER JOIN bday AS b ON b.d <= k.received_date
    WHERE k.received_date BETWEEN DATE'2025-01-01' AND DATE'2025-12-31'
    GROUP BY k.complaint_reference
),
tested AS (
    SELECT k.complaint_reference,
           coalesce(c.claims_team, '(no claim)')                         AS claims_team,
           coalesce(e.business_function, CASE WHEN c.claim_number IS NULL THEN '(no claim)'
                                              ELSE '(handler unknown)' END) AS handler_function,
           coalesce(cu.vulnerable_flag, false)                           AS vulnerable,
           datediff(k.final_response_date, k.received_date)              AS days_to_final,
           CASE WHEN k.acknowledged_date > a5.d THEN 'BREACH'
                WHEN k.acknowledged_date IS NULL AND a5.d < DATE'2026-01-16' THEN 'BREACH'
                WHEN k.acknowledged_date IS NULL THEN 'PENDING' ELSE 'MET' END AS ack_result,
           CASE WHEN k.final_response_date > a40.d THEN 'BREACH'
                WHEN k.final_response_date IS NULL AND a40.d < DATE'2026-01-16' THEN 'BREACH'
                WHEN k.final_response_date IS NULL THEN 'PENDING' ELSE 'MET' END AS final_result
    FROM silver.complaint AS k
    INNER JOIN received AS r ON r.complaint_reference = k.complaint_reference
    LEFT JOIN bday AS a5 ON a5.bd_no = r.start_bd + 5
    LEFT JOIN bday AS a40 ON a40.bd_no = r.start_bd + 40
    LEFT JOIN silver.claim AS c ON c.claim_number = k.claim_number
    LEFT JOIN silver.employee AS e ON e.employee_id = c.handler_id
    LEFT JOIN silver.customer AS cu ON cu.customer_id = k.customer_id
)
SELECT t.claims_team,
       t.handler_function,
       count(*)                                                                             AS received,
       count_if(t.ack_result = 'BREACH')                                                    AS ack_breaches,
       round(100.0 * count_if(t.ack_result = 'BREACH') / nullif(count_if(t.ack_result <> 'PENDING'), 0), 1)
                                                                                            AS ack_breach_pct,
       count_if(t.final_result = 'BREACH')                                                  AS final_breaches,
       round(100.0 * count_if(t.final_result = 'BREACH') / nullif(count_if(t.final_result <> 'PENDING'), 0), 1)
                                                                                            AS final_breach_pct,
       percentile_approx(t.days_to_final, 0.5)                                              AS median_days_to_final,
       count_if(t.vulnerable)                                                               AS from_vulnerable,
       count_if(t.vulnerable AND t.final_result = 'BREACH')                                 AS vulnerable_final_breaches,
       count_if(t.final_result = 'PENDING')                                                 AS still_open
FROM tested AS t
GROUP BY ROLLUP (t.claims_team, t.handler_function)
ORDER BY t.claims_team NULLS LAST, t.handler_function NULLS LAST;
