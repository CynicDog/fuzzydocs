-- =====================================================================================================================
-- 지급 배치 KM-PAY-20251215-001: 보종·지급 유형별 대사와 예외 건
--
-- 목적      2025년 12월 15일 보험금 지급 배치(SEPA 계좌이체 파일 KM-PAY-20251215-001, 이체 요청일 12월 16일)를
--           재무팀이 은행에 보내기 전에 보상시스템과 대사한다. 보종·지급 유형별 지급 건수와 합계(control sum)가
--           파일의 그룹 헤더와 맞아야 하고, 모든 지급이 지급 가능한 사고에 걸려 있어야 한다. 쿼리 1은 재무팀이
--           pain.001 헤더와 맞춰 보는 합계, 쿼리 2는 송금 전에 지급 담당이 정리할 예외 건이다.
-- 작성자    Darren Coughlan, 보상 MI 분석 담당, 코크 보상센터
-- 작성일    2025-12-16
-- 서버      KMCLM01 (Db2), 스키마 CLM
-- 원천      CLM.PAYMENT(지급), CLM.CLAIM(사고 기본)
-- 적재 대상 없음
--
-- 분석 질문  배치에 보상시스템상 들어가야 할 지급이 다 들어 있는가? 들어가면 안 될 지급은 없는가?
--
-- 규칙
--   - 대상 배치: PAY_RUN_ID 'KM-PAY-20251215-001'. 지급 유형은 'IN' 보험금, 'EX' 손해조사비(손해사정·법률
--     비용, 기타 수수료). 그 밖의 코드는 코드 그대로 보이며 예외 건으로 본다.
--   - 보종·유형별 합계와 소계, 총계(ROLLUP). 총계가 곧 control sum이다.
--   - 예외 건: end-to-end ID 중복, 사고번호로 만들지 않은 end-to-end ID('<CLM_NO>-P<n>' 형식이 아닌 것),
--     배치 전에 종결된 사고의 지급, SIU에 의뢰된 사고의 지급, 유로 외 통화, 5만 유로 이상 지급(업무절차상
--     2차 승인 필요, 수작업 확인), 한 배치 안에서 두 건 이상의 사고에 지급되는 계좌(정비업체나 변호사라면
--     정상이지만 개인이면 아님).
--   - 해상 사고는 로테르담에서 지급하므로 이 배치에 없어야 한다. 들어 있으면 예외 건이다.
--
-- 변경 이력
--   2025-10-13  DC  10월 배치용 최초 작성. 보종별 합계.
--   2025-11-17  DC  지급 유형 구분. 예외 건 쿼리 추가. control sum을 ROLLUP으로 산출.
--   2025-12-16  DC  배치를 KM-PAY-20251215-001로 고정. 해상 확인, 여러 사고에 걸친 동일 계좌 확인 추가.
--
-- 유의사항  계좌는 끝 네 자리만, 수취인 이름은 보이지 않는다. 정리할 건의 상세는 지급 화면에서 확인한다.
-- =====================================================================================================================

-- 1. 보종·지급 유형별 건수와 control sum. 소계와 배치 총계 포함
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

-- 2. 송금 전에 정리할 예외 건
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
