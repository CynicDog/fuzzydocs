---
title: Payment run KM-PAY-20251215-001 reconciliation
path: 05 Claims/SQL/MI/Payment run KM-PAY-20251215-001 reconciliation.sql
render: sql
dialect: db2
statement: select
author: Darren Coughlan, Claims MI Analyst
date: 2025-12-16
audience: Michelle Kearns, Claims Operations Manager; Brian Treacy, Financial Controller
---
-- =====================================================================================================================
-- Payment run KM-PAY-20251215-001: reconciliation by line and payment type, and exceptions
--
-- Purpose   The claims payment run of 15 December 2025 (SEPA credit transfer file KM-PAY-20251215-001, requested
--           execution 16 December) is reconciled to the claims system before Finance releases it to the bank: the
--           number of payments and the control sum by line and payment type must equal the file's group header,
--           and every payment must belong to a claim that can be paid. Statement 1 is the totals Finance ties to
--           the pain.001 header; statement 2 the exceptions the payments team clears before release.
-- Author    Darren Coughlan, Claims MI Analyst, Cork claims centre
-- Date      2025-12-16
-- Server    KMCLM01 (Db2), schema CLM
-- Reads     CLM.PAYMENT, CLM.CLAIM
-- Writes    Nothing
--
-- Question  Does the run hold what the claims system says it should, and is anything in it that should not be?
--
-- Rules
--   - The run: PAY_RUN_ID 'KM-PAY-20251215-001'. Payment types: 'IN' indemnity, 'EX' expenses (adjusters, legal,
--     other fees); anything else is shown as itself and is an exception.
--   - Totals by line and type with subtotals and a grand total (ROLLUP); the grand total is the control sum.
--   - Exceptions: a duplicate end-to-end id; an end-to-end id not built from the claim number ('<CLM_NO>-P<n>');
--     a payment on a claim closed before the run; a payment on a claim referred to the SIU; a currency other than
--     EUR; a payment of EUR 50,000 or more (second approver required under the procedure, checked by hand); and an
--     account paid on more than one claim in the run (legitimate for a garage or a solicitor, not for a person).
--   - Marine claims are paid from Rotterdam and are not in this run; a marine claim in it is an exception.
--
-- Change log
--   2025-10-13  DC  First version for the October runs: totals by line.
--   2025-11-17  DC  Payment type split; exceptions statement; ROLLUP for the control sum.
--   2025-12-16  DC  Fixed to KM-PAY-20251215-001; marine check; shared account check across claims.
--
-- Caveats   Only the last four characters of an account are shown; the payee's name is not. Read the full details
--           in the payments screen for the items you clear.
-- =====================================================================================================================

-- 1. Count and control sum by line and payment type, with subtotals and the run total
SELECT COALESCE(C.LOB_CD, 'ALL')                                              AS LOB_CD,
       COALESCE(P.PAY_TYP_CD, 'ALL')                                          AS PAY_TYP_CD,
       COUNT(*)                                                               AS PAYMENTS,
       SUM(P.PAY_AMT)                                                         AS CONTROL_SUM,
       MIN(P.PAY_AMT)                                                         AS SMALLEST,
       MAX(P.PAY_AMT)                                                         AS LARGEST,
       COUNT(DISTINCT P.CLM_NO)                                               AS CLAIMS
FROM CLM.PAYMENT P
INNER JOIN CLM.CLAIM C ON C.CLM_NO = P.CLM_NO
WHERE P.PAY_RUN_ID = 'KM-PAY-20251215-001'
GROUP BY ROLLUP (C.LOB_CD, P.PAY_TYP_CD)
ORDER BY C.LOB_CD, P.PAY_TYP_CD
WITH UR;

-- 2. Exceptions to clear before release
WITH RUN AS (
    SELECT P.PAY_ID, P.CLM_NO, P.PAY_DT, P.PAY_AMT, P.CCY_CD, P.PAY_TYP_CD, P.E2E_ID, P.PAYEE_IBAN,
           C.LOB_CD, C.CLM_STAT_CD, C.CLSD_DT, C.SIU_REF_IND,
           COUNT(*) OVER (PARTITION BY P.E2E_ID)                          AS E2E_COUNT
    FROM CLM.PAYMENT P
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = P.CLM_NO
    WHERE P.PAY_RUN_ID = 'KM-PAY-20251215-001'
),
IBAN_CLAIMS AS (
    SELECT R.PAYEE_IBAN, COUNT(DISTINCT R.CLM_NO) AS N_CLAIMS
    FROM RUN R
    GROUP BY R.PAYEE_IBAN
)
SELECT R.PAY_ID,
       R.CLM_NO,
       R.LOB_CD,
       R.PAY_TYP_CD,
       R.PAY_AMT,
       '...' || RIGHT(R.PAYEE_IBAN, 4)                                        AS ACCOUNT_END,
       CASE WHEN R.E2E_COUNT > 1                         THEN 'DUPLICATE END-TO-END ID'
            WHEN R.E2E_ID NOT LIKE TRIM(R.CLM_NO) || '-P%' THEN 'END-TO-END ID NOT FROM CLAIM'
            WHEN R.LOB_CD = 'MAR'                        THEN 'MARINE: PAID FROM ROTTERDAM'
            WHEN R.CLM_STAT_CD = 'CL' AND R.CLSD_DT < DATE('2025-12-15') THEN 'CLAIM CLOSED BEFORE RUN'
            WHEN R.SIU_REF_IND = 'Y'                     THEN 'SIU REFERRAL: HOLD'
            WHEN R.CCY_CD <> 'EUR'                       THEN 'NOT EUR'
            WHEN R.PAY_TYP_CD NOT IN ('IN', 'EX')        THEN 'UNKNOWN PAYMENT TYPE'
            WHEN I.N_CLAIMS > 1                          THEN 'ACCOUNT PAID ON ' || TRIM(CHAR(I.N_CLAIMS)) || ' CLAIMS'
            WHEN R.PAY_AMT >= 50000                      THEN 'SECOND APPROVER'
       END                                                                    AS EXCEPTION
FROM RUN R
INNER JOIN IBAN_CLAIMS I ON I.PAYEE_IBAN = R.PAYEE_IBAN
WHERE R.E2E_COUNT > 1
   OR R.E2E_ID NOT LIKE TRIM(R.CLM_NO) || '-P%'
   OR R.LOB_CD = 'MAR'
   OR (R.CLM_STAT_CD = 'CL' AND R.CLSD_DT < DATE('2025-12-15'))
   OR R.SIU_REF_IND = 'Y'
   OR R.CCY_CD <> 'EUR'
   OR R.PAY_TYP_CD NOT IN ('IN', 'EX')
   OR I.N_CLAIMS > 1
   OR R.PAY_AMT >= 50000
ORDER BY EXCEPTION, R.PAY_AMT DESC
WITH UR;
