---
title: Claims data quality rules 2025
path: 09 IT and data/SQL/Claims data quality rules 2025.sql
render: sql
dialect: db2
author: Shane Mullarkey, Data Governance Lead
date: 2026-01-12
audience: Dr Padraig Lennon, Head of Actuarial Function; data owners for claims data
---
-- =====================================================================================================================
-- Claims data quality rules, year-end 2025: the Solvency II data quality controls on the claims register
--
-- Purpose   The rule-level tests behind the claims data in the Solvency II data quality report: each rule returns its
--           id, dimension, records tested and exceptions, unioned into one result that is loaded to the data quality
--           dashboard and summarised for the Actuarial Function's assessment of data for the technical provisions
--           (Directive 2009/138/EC, Articles 48 and 82; Delegated Regulation (EU) 2015/35, Article 19).
-- Author    Shane Mullarkey, Data Governance Lead
-- Date      2026-01-12
-- Server    KMCLM01 (Db2), schema CLM
-- Reads     CLM.CLAIM, CLM.PAYMENT, CLM.RESERVE_MVMT, CLM.INJURY, CLM.ADJUSTER_APPT
-- Writes    Nothing (the dashboard load inserts the result; see the pipeline repository, job DQ_CLM_DAILY)
--
-- Scope     Claims on the register at 31 December 2025 that were open at any time in 2025 (reported by the year end
--           and not closed before 1 January 2025): the population whose data feed the year-end provisions.
--
-- Rule ids  C completeness, V validity, K consistency, T timeliness. The ids are stable: a rule changed in substance
--           takes a new number, so that the dashboard's history stays comparable.
--
-- Change log
--   2025-03-10  SM  First set after the storm: C01 to C03, V01, V02. Run weekly.
--   2025-06-23  SM  V04 IBAN format on payments, K01 payments against incurred, K02 reserve chain (LAG).
--   2025-10-06  SM  T01 and T02 timeliness; scope from a CTE so every rule tests the same population.
--   2026-01-12  SM  Year-end run: scope fixed at 31 December 2025 instead of CURRENT DATE; V03 team codes add STM.
--
-- Caveats   V04 tests the IBAN's form (country, check digits, length, characters), not the MOD 97-10 check digit,
--           which the payment file control (DQ-10) applies before each run. A rule's exception is a record to look
--           at, not an error: K01 exceptions on recovered claims are often right.
-- =====================================================================================================================

WITH SCOPE AS (
    SELECT C.*
    FROM CLM.CLAIM C
    WHERE C.RPTD_DT <= DATE('2025-12-31')
      AND (C.CLSD_DT IS NULL OR C.CLSD_DT >= DATE('2025-01-01'))
),
PAID AS (
    SELECT P.CLM_NO, SUM(P.PAY_AMT) AS PAID_AMT, MIN(P.PAY_DT) AS FIRST_PAY_DT
    FROM CLM.PAYMENT P
    WHERE P.PAY_DT <= DATE('2025-12-31')
    GROUP BY P.CLM_NO
),
RSV_CHAIN AS (
    -- each movement with the reserve the previous movement left: PREV_RSV_AMT must equal it (K02)
    SELECT R.CLM_NO, R.RSV_TYP_CD, R.MVMT_SEQ, R.MVMT_DT, R.PREV_RSV_AMT, R.NEW_RSV_AMT,
           LAG(R.NEW_RSV_AMT) OVER (PARTITION BY R.CLM_NO, R.RSV_TYP_CD ORDER BY R.MVMT_SEQ) AS LAST_NEW_AMT
    FROM CLM.RESERVE_MVMT R
    WHERE R.MVMT_DT <= DATE('2025-12-31')
),
RSV_RAISED AS (
    -- incurred as the register records it: every increase ever made to the case reserve (a payment erodes the
    -- reserve, so total payments beyond total reserve raised is a payment made with no reserve behind it)
    SELECT X.CLM_NO,
           SUM(CASE WHEN X.NEW_RSV_AMT > X.PREV_RSV_AMT THEN X.NEW_RSV_AMT - X.PREV_RSV_AMT ELSE 0 END) AS RAISED_AMT,
           MIN(X.MVMT_DT) AS FIRST_RSV_DT
    FROM RSV_CHAIN X
    GROUP BY X.CLM_NO
)
-- C01 mandatory fields on every claim
SELECT 'DQ-CLM-C01' AS RULE_ID, 'Completeness' AS DIMENSION,
       'Policy, line, dates of loss and notification, status, cause and branch present' AS RULE_TXT,
       COUNT(*) AS RECORDS_TESTED,
       SUM(CASE WHEN S.POL_NO IS NULL OR S.LOB_CD IS NULL OR S.OCRD_DT IS NULL OR S.RPTD_DT IS NULL
                  OR S.CLM_STAT_CD IS NULL OR S.CAUSE_CD IS NULL OR S.BR_CD IS NULL THEN 1 ELSE 0 END) AS EXCEPTIONS
FROM SCOPE S
UNION ALL
-- C02 closed claims carry a closed date; open claims carry a team and a handler
SELECT 'DQ-CLM-C02', 'Completeness', 'Closed date on closed claims; team and handler on open claims',
       COUNT(*),
       SUM(CASE WHEN (S.CLM_STAT_CD = 'CL' AND S.CLSD_DT IS NULL)
                  OR (S.CLM_STAT_CD IN ('OP', 'RO') AND (S.TEAM_CD IS NULL OR S.HNDLR_ID IS NULL)) THEN 1 ELSE 0 END)
FROM SCOPE S
UNION ALL
-- C03 catastrophe claims carry a county: the event provision and the CAT recovery are allocated by county
SELECT 'DQ-CLM-C03', 'Completeness', 'County present on catastrophe event claims',
       COUNT(*), SUM(CASE WHEN COALESCE(TRIM(S.CNTY_NM), '') = '' THEN 1 ELSE 0 END)
FROM SCOPE S
WHERE S.EVENT_CD IS NOT NULL
UNION ALL
-- C04 injuries with a medical report have a Personal Injuries Guidelines band (needed to reserve the injury)
SELECT 'DQ-CLM-C04', 'Completeness', 'Guidelines band on injuries with a medical report',
       COUNT(*), SUM(CASE WHEN I.GUIDELINE_BAND_CD IS NULL THEN 1 ELSE 0 END)
FROM CLM.INJURY I
INNER JOIN SCOPE S ON S.CLM_NO = I.CLM_NO
WHERE I.MED_RPT_RCVD_DT IS NOT NULL
UNION ALL
-- V01 dates in order: occurred <= notified <= closed, nothing in the future
SELECT 'DQ-CLM-V01', 'Validity', 'Occurrence <= notification <= closure <= year end',
       COUNT(*),
       SUM(CASE WHEN S.OCRD_DT > S.RPTD_DT OR S.RPTD_DT > COALESCE(S.CLSD_DT, S.RPTD_DT)
                  OR S.CLSD_DT > DATE('2025-12-31') OR S.OCRD_DT < DATE('2000-01-01') THEN 1 ELSE 0 END)
FROM SCOPE S
UNION ALL
-- V02 line of business in the list, and the claim number carries the same line (KM-MOT-2025-000123)
SELECT 'DQ-CLM-V02', 'Validity', 'LOB_CD in MOT, HHD, COM, LIA, MAR and equal to the line in the claim number',
       COUNT(*),
       SUM(CASE WHEN S.LOB_CD NOT IN ('MOT', 'HHD', 'COM', 'LIA', 'MAR')
                  OR SUBSTR(S.CLM_NO, 4, 3) <> S.LOB_CD OR LENGTH(TRIM(S.CLM_NO)) <> 18 THEN 1 ELSE 0 END)
FROM SCOPE S
UNION ALL
-- V03 status, branch and team codes in their lists (STM valid for claims notified February to April 2025 only)
SELECT 'DQ-CLM-V03', 'Validity', 'Status, branch and team codes valid',
       COUNT(*),
       SUM(CASE WHEN S.CLM_STAT_CD NOT IN ('OP', 'CL', 'RO') OR S.BR_CD NOT IN ('IE', 'NL')
                  OR S.TEAM_CD NOT IN ('FST', 'COR', 'CLL', 'LIT', 'STM')
                  OR (S.TEAM_CD = 'STM' AND S.RPTD_DT NOT BETWEEN DATE('2025-02-03') AND DATE('2025-04-30'))
                THEN 1 ELSE 0 END)
FROM SCOPE S
UNION ALL
-- V04 payee IBAN in form: two letters, two digits, alphanumeric, the country's length (IE 22, NL 18)
SELECT 'DQ-CLM-V04', 'Validity', 'Payee IBAN form (ISO 13616) on 2025 payments',
       COUNT(*),
       SUM(CASE WHEN P.PAYEE_IBAN IS NULL
                  OR TRANSLATE(SUBSTR(P.PAYEE_IBAN, 1, 2), '', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') <> ''
                  OR TRANSLATE(SUBSTR(P.PAYEE_IBAN, 3, 2), '', '0123456789') <> ''
                  OR TRANSLATE(P.PAYEE_IBAN, '', '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ') <> ''
                  OR (SUBSTR(P.PAYEE_IBAN, 1, 2) = 'IE' AND LENGTH(P.PAYEE_IBAN) <> 22)
                  OR (SUBSTR(P.PAYEE_IBAN, 1, 2) = 'NL' AND LENGTH(P.PAYEE_IBAN) <> 18)
                  OR LENGTH(P.PAYEE_IBAN) NOT BETWEEN 15 AND 34 THEN 1 ELSE 0 END)
FROM CLM.PAYMENT P
WHERE P.PAY_DT BETWEEN DATE('2025-01-01') AND DATE('2025-12-31')
UNION ALL
-- K01 payments to date do not exceed the incurred the reserve history supports
SELECT 'DQ-CLM-K01', 'Consistency', 'Paid to date <= case reserve raised to date',
       COUNT(*), SUM(CASE WHEN PD.PAID_AMT > COALESCE(RR.RAISED_AMT, 0) + 0.01 THEN 1 ELSE 0 END)
FROM SCOPE S
INNER JOIN PAID PD ON PD.CLM_NO = S.CLM_NO
LEFT OUTER JOIN RSV_RAISED RR ON RR.CLM_NO = S.CLM_NO
UNION ALL
-- K02 the reserve chain is unbroken: each movement starts from the reserve the last one left
SELECT 'DQ-CLM-K02', 'Consistency', 'PREV_RSV_AMT equals the previous movement''s NEW_RSV_AMT',
       COUNT(*), SUM(CASE WHEN X.PREV_RSV_AMT <> X.LAST_NEW_AMT OR X.NEW_RSV_AMT < 0 THEN 1 ELSE 0 END)
FROM RSV_CHAIN X
WHERE X.LAST_NEW_AMT IS NOT NULL
UNION ALL
-- K03 no payment before the loss occurred, nor on a claim closed before the payment and not reopened
SELECT 'DQ-CLM-K03', 'Consistency', 'Payments dated within the claim''s life',
       COUNT(*),
       SUM(CASE WHEN P.PAY_DT < S.OCRD_DT
                  OR (S.CLM_STAT_CD = 'CL' AND P.PAY_DT > S.CLSD_DT + 30 DAYS) THEN 1 ELSE 0 END)
FROM CLM.PAYMENT P
INNER JOIN SCOPE S ON S.CLM_NO = P.CLM_NO
WHERE P.PAY_DT <= DATE('2025-12-31')
UNION ALL
-- T01 a case reserve set within 2 days of notification (the procedure's first-reserve standard)
SELECT 'DQ-CLM-T01', 'Timeliness', 'First case reserve within 2 days of notification, claims notified in 2025',
       COUNT(*),
       SUM(CASE WHEN RR.FIRST_RSV_DT IS NULL OR DAYS(RR.FIRST_RSV_DT) - DAYS(S.RPTD_DT) > 2 THEN 1 ELSE 0 END)
FROM SCOPE S
LEFT OUTER JOIN RSV_RAISED RR ON RR.CLM_NO = S.CLM_NO
WHERE S.RPTD_DT >= DATE('2025-01-01')
UNION ALL
-- T02 loss adjusters' reports within 30 days of appointment (open appointments count once 30 days have passed)
SELECT 'DQ-CLM-T02', 'Timeliness', 'Adjuster report within 30 days of appointment',
       COUNT(*),
       SUM(CASE WHEN COALESCE(A.RPT_DT, DATE('2025-12-31')) > A.APPT_DT + 30 DAYS THEN 1 ELSE 0 END)
FROM CLM.ADJUSTER_APPT A
INNER JOIN SCOPE S ON S.CLM_NO = A.CLM_NO
WHERE A.APPT_DT BETWEEN DATE('2025-01-01') AND DATE('2025-11-30')
ORDER BY 1
WITH UR;
