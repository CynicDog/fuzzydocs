---
title: 개인정보 현황 점검 - KMCLM01 카탈로그
path: 09 IT와 데이터/데이터 거버넌스/SQL/개인정보 현황 점검 - KMCLM01 카탈로그.sql
original: 09 IT and data/Data governance/SQL/Personal data inventory - KMCLM01 catalog.md
render: sql
dialect: db2
statement: select
author: Shane Mullarkey, 데이터거버넌스 담당
date: 2025-09-22
audience: Nuala Freyne 개인정보 보호책임자(DPO), Cathal Rooney 개인정보보호 담당
---
-- =====================================================================================================================
-- KMCLM01 개인정보 현황: 이름이나 설명으로 보아 개인정보로 의심되는 컬럼과 등록대장의 대사
--
-- 목적      민감 컬럼 등록대장(마스킹 대장 sensitive.csv. 테스트 데이터 마스킹과 처리활동 기록의 기준)을 보상 서버에
--           실제로 있는 컬럼과 맞춰 보는 연례 점검. Db2 카탈로그에서 CLM 테이블과 KMCLM01에 정의된 PAS·HR 닉네임의
--           모든 컬럼을 읽고, 이름이나 카탈로그 설명이 개인정보로 보이는 컬럼을 표시한 뒤 등록대장과 비교한다.
--           결과는 등록되어 있고 실재함, 의심되나 미등록, 등록되어 있으나 사라짐의 세 가지.
-- 작성자    Shane Mullarkey, 데이터거버넌스 담당(Nuala Freyne 개인정보 보호책임자 요청)
-- 작성일    2025-09-22
-- 서버      KMCLM01 (Db2), 카탈로그 뷰 SYSCAT.COLUMNS, SYSCAT.TABLES
-- 원천      SYSCAT.COLUMNS, SYSCAT.TABLES. KMCLM01과 닉네임 원 서버의 등록대장은 2025년 9월 1일 승인된
--           sensitive.csv를 아래에 직접 옮겨 적음
-- 적재 대상 없음
--
-- 분석 질문  보상 서버에서 개인정보를 담은 컬럼을, 페더레이션 닉네임으로 계약·인사 서버에서 넘어오는 것까지 포함해
--           등록대장이 빠짐없이 알고 있는가?
--
-- 규칙      - 의심 컬럼: 컬럼 이름에 TOKEN의 토큰이 들어 있거나, 카탈로그 설명(REMARKS, 업무 용어)이 TOKEN의
--             개인정보 용어 중 하나인 경우. 토큰 비교는 LIKE가 아니라 LOCATE로 한다. CLM_NO의 밑줄이 와일드카드로
--             읽히지 않게 하기 위해서다.
--           - 닉네임 컬럼은 원 서버의 컬럼(KMPAS01의 PAS.CUSTOMER, KMHR01의 HR.*)이 등록되어 있으면 등록된 것으로
--             본다. 마스킹은 원 서버에서 하지만 닉네임은 같은 데이터로 들어오는 또 하나의 문이므로, 여기서 누가
--             읽는지를 처리활동 기록에 적어야 한다.
--           - 예상되는 오탐은 한 번에 판단하도록 결과에 남긴다: CNTY_NM(주 이름), FIRM_NM(손해사정법인 이름).
--             판단이 필요한 예상 정탐: REPRESENTATIVE_NM, VULN_IND, IRB_REF, CASE_NM, HNDLR_ID, AUTHOR_ID(직원도
--             정보주체다).
--
-- 변경 이력
--   2024-09-30  SM  최초 작성. CLM 테이블, 이름 토큰만.
--   2025-04-28  SM  업무 용어가 카탈로그에 적재되어 카탈로그 REMARKS도 비교.
--   2025-09-22  SM  보상 MI가 쓰는 HR.EMPLOYEE 닉네임에 대한 DPO 질의 이후 닉네임 포함. 등록되어 있으나 없는 행
--                   추가(FULL OUTER JOIN).
--
-- 유의사항  카탈로그로는 컬럼의 이름을 알 수 있을 뿐 내용은 알 수 없다. 자유 기재 컬럼(NOTE_TXT, CASE_NM)은 표본
--           점검이 필요하며 이 쿼리에서는 하지 않는다.
--           개인정보 보호: 카탈로그 메타데이터만 읽고 테이블 데이터는 읽지 않으므로 개인정보를 처리하지 않는다.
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
