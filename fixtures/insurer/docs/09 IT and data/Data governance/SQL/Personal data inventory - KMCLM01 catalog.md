---
title: Personal data inventory - KMCLM01 catalog
path: 09 IT and data/Data governance/SQL/Personal data inventory - KMCLM01 catalog.sql
render: sql
dialect: db2
statement: select
author: Shane Mullarkey, Data Governance Lead
date: 2025-09-22
audience: Nuala Freyne, Data Protection Officer; Cathal Rooney, Data Protection Analyst
---
-- =====================================================================================================================
-- Personal data inventory, KMCLM01: columns whose name or description suggests personal data, against the register
--
-- Purpose   The annual check of the sensitive column register (the masking register, sensitive.csv, which drives
--           test-data masking and the record of processing) against what the claims server actually holds. It reads
--           the Db2 catalog for every column of the CLM tables and of the PAS and HR nicknames defined on KMCLM01,
--           flags those whose name or catalog description looks like personal data, and compares them with the
--           register: registered and present, suspected but not registered, registered but gone.
-- Author    Shane Mullarkey, Data Governance Lead, for Nuala Freyne, Data Protection Officer
-- Date      2025-09-22
-- Server    KMCLM01 (Db2); catalog views SYSCAT.COLUMNS and SYSCAT.TABLES
-- Reads     SYSCAT.COLUMNS, SYSCAT.TABLES; the register for KMCLM01 and for the nicknames' home servers, typed in
--           below from sensitive.csv as approved on 1 September 2025
-- Writes    Nothing
--
-- Question  Does the register know every column on the claims server that holds personal data, including what the
--           federation nicknames bring across from the policy and HR servers?
--
-- Rules     - Suspect: the column name contains one of the tokens in TOKEN, or its catalog description (REMARKS, the
--             business term) is one of the personal data terms in TOKEN. Token matching uses LOCATE, not LIKE, so
--             that the underscore in CLM_NO is not a wildcard.
--           - A nickname column is registered when its home server's column is (PAS.CUSTOMER on KMPAS01, HR.* on
--             KMHR01): masking is applied at home, but a nickname is a second door to the same data and the record
--             of processing must say who reads it here.
--           - Expected false positives, kept in so that they are decided once: CNTY_NM (a county), FIRM_NM (a
--             loss adjuster firm). Expected true finds to decide: REPRESENTATIVE_NM, VULN_IND, IRB_REF, CASE_NM,
--             HNDLR_ID, AUTHOR_ID (staff are data subjects too).
--
-- Change log
--   2024-09-30  SM  First version: CLM tables, name tokens only.
--   2025-04-28  SM  Catalog REMARKS matched as well, now that the business terms are loaded into the catalog.
--   2025-09-22  SM  Nicknames included, after the DPO's question on the HR.EMPLOYEE nickname used by claims MI;
--                   registered-but-missing rows added (FULL OUTER JOIN).
--
-- Caveats   The catalog says what a column is called, not what is in it: free-text columns (NOTE_TXT, CASE_NM)
--           need sampling, which this does not do.
--           Data protection: reads catalog metadata only, no table data; no personal data is processed.
-- =====================================================================================================================

WITH TOKEN (TOKEN, KIND) AS (
    SELECT 'NM',      'name'      FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'NAME',    'name'      FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'BRTH',    'birth'     FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'DOB',     'birth'     FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'PPS',     'national'  FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'ADDR',    'contact'   FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'EMAIL',   'contact'   FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'MBL',     'contact'   FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'EIRCODE', 'contact'   FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'IBAN',    'financial' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'BANK',    'financial' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'SALARY',  'financial' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'GENDER',  'special'   FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'INJ',     'special'   FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'MED',     'special'   FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'IRB',     'special'   FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'VULN',    'special'   FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'TXT',     'free text' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'HNDLR',   'staff'     FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'AUTHOR',  'staff'     FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'EMP_NO',  'staff'     FROM SYSIBM.SYSDUMMY1
),
CATALOG_COL AS (
    SELECT C.TABSCHEMA, C.TABNAME, C.COLNAME, C.TYPENAME, C.LENGTH, C.REMARKS,
           CASE T.TYPE WHEN 'N' THEN 'nickname' WHEN 'T' THEN 'table' WHEN 'V' THEN 'view' ELSE T.TYPE END AS OBJ_TYPE
    FROM SYSCAT.COLUMNS C
    INNER JOIN SYSCAT.TABLES T ON T.TABSCHEMA = C.TABSCHEMA AND T.TABNAME = C.TABNAME
    WHERE C.TABSCHEMA IN ('CLM', 'PAS', 'HR')
),
SUSPECT AS (
    SELECT K.TABSCHEMA, K.TABNAME, K.COLNAME, K.TYPENAME, K.REMARKS, K.OBJ_TYPE,
           COALESCE(MIN(W.KIND), 'business term') AS SUSPECT_KIND
    FROM CATALOG_COL K
    LEFT OUTER JOIN TOKEN W ON LOCATE(W.TOKEN, K.COLNAME) > 0
    WHERE W.TOKEN IS NOT NULL
       OR K.REMARKS IN ('Person Name', 'Given Name', 'Family Name', 'Birth Date', 'National Identifier',
                        'Postal Address', 'Email Address', 'Telephone Number', 'Bank Account Number',
                        'Legal Representative Name', 'Vulnerable Customer Indicator', 'Employee Identifier')
    GROUP BY K.TABSCHEMA, K.TABNAME, K.COLNAME, K.TYPENAME, K.REMARKS, K.OBJ_TYPE
),
REGISTER (TABSCHEMA, TABNAME, COLNAME, ENC_TYPE, HOME_SERVER) AS (
    SELECT 'CLM', 'CLAIMANT', 'CLMT_NM', 'NAME', 'KMCLM01' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'CLM', 'CLAIMANT', 'BRTH_DT', 'DOB', 'KMCLM01' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'CLM', 'CLAIMANT', 'PPSN', 'PPSN', 'KMCLM01' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'CLM', 'CLAIMANT', 'ADDR_TXT', 'ADDRESS', 'KMCLM01' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'CLM', 'CLAIMANT', 'EMAIL_ADDR', 'EMAIL', 'KMCLM01' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'CLM', 'INJURY', 'INJ_TYP_CD', 'HEALTH', 'KMCLM01' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'CLM', 'INJURY', 'INJ_DESC', 'HEALTH', 'KMCLM01' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'CLM', 'INJURY', 'MED_RPT_RCVD_DT', 'HEALTH', 'KMCLM01' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'CLM', 'INJURY', 'GUIDELINE_BAND_CD', 'HEALTH', 'KMCLM01' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'CLM', 'PAYMENT', 'PAYEE_NM', 'NAME', 'KMCLM01' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'CLM', 'PAYMENT', 'PAYEE_IBAN', 'ACCOUNT', 'KMCLM01' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'CLM', 'CLAIM_NOTE', 'NOTE_TXT', 'FREETEXT', 'KMCLM01' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'CLM', 'SIU_LINK', 'ENTITY_KEY', 'FREETEXT', 'KMCLM01' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'PAS', 'CUSTOMER', 'FRST_NM', 'NAME', 'KMPAS01' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'PAS', 'CUSTOMER', 'LAST_NM', 'NAME', 'KMPAS01' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'PAS', 'CUSTOMER', 'BRTH_DT', 'DOB', 'KMPAS01' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'PAS', 'CUSTOMER', 'PPSN', 'PPSN', 'KMPAS01' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'PAS', 'CUSTOMER', 'EMAIL_ADDR', 'EMAIL', 'KMPAS01' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'PAS', 'CUSTOMER', 'MBL_NO', 'PHONE', 'KMPAS01' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'PAS', 'CUSTOMER', 'ADDR_LN1', 'ADDRESS', 'KMPAS01' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'PAS', 'CUSTOMER', 'ADDR_LN2', 'ADDRESS', 'KMPAS01' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'PAS', 'CUSTOMER', 'EIRCODE', 'ADDRESS', 'KMPAS01' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'HR', 'EMPLOYEE', 'FIRST_NAME', 'NAME', 'KMHR01' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'HR', 'EMPLOYEE', 'SURNAME', 'NAME', 'KMHR01' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'HR', 'EMPLOYEE', 'DOB', 'DOB', 'KMHR01' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'HR', 'EMPLOYEE', 'PPS_NUMBER', 'PPSN', 'KMHR01' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'HR', 'EMPLOYEE', 'GENDER_CD', 'GENDER', 'KMHR01' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'HR', 'EMPLOYEE', 'HOME_ADDRESS', 'ADDRESS', 'KMHR01' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'HR', 'EMPLOYEE', 'PERSONAL_EMAIL', 'EMAIL', 'KMHR01' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'HR', 'EMPLOYEE', 'BANK_ACCT_NO', 'ACCOUNT', 'KMHR01' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'HR', 'POSITION', 'ANNUAL_SALARY', 'SALARY', 'KMHR01' FROM SYSIBM.SYSDUMMY1
)
SELECT COALESCE(S.TABSCHEMA, R.TABSCHEMA)                       AS TABSCHEMA,
       COALESCE(S.TABNAME, R.TABNAME)                           AS TABNAME,
       COALESCE(S.COLNAME, R.COLNAME)                           AS COLNAME,
       S.OBJ_TYPE, S.TYPENAME, S.REMARKS AS BUSINESS_TERM,
       S.SUSPECT_KIND, R.ENC_TYPE AS REGISTERED_AS, R.HOME_SERVER,
       CASE WHEN S.COLNAME IS NOT NULL AND R.COLNAME IS NOT NULL THEN '1 registered and present'
            WHEN R.COLNAME IS NULL THEN '2 suspected, not registered: decide'
            ELSE '3 registered, not in the catalog: register is stale' END AS STATUS
FROM SUSPECT S
FULL OUTER JOIN REGISTER R
       ON R.TABSCHEMA = S.TABSCHEMA AND R.TABNAME = S.TABNAME AND R.COLNAME = S.COLNAME
ORDER BY STATUS DESC, TABSCHEMA, TABNAME, COLNAME
WITH UR;
