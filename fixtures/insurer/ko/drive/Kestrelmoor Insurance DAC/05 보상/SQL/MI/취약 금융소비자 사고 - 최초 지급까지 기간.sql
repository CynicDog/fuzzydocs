-- =====================================================================================================================
-- 취약 금융소비자 사고: 접수부터 최초 지급까지 기간, 다른 청구인과 비교
--
-- 목적      준법감시 부서의 2026년 점검 계획은 취약 금융소비자로 표시된 청구인이 다른 청구인보다 불리하게
--           처리되지 않는지를 시험한다. 보상업무 처리지침은 취약 금융소비자에게 맞춘 조치(긴급 숙소나 필수
--           수리를 위한 가지급 등)를 약속한다. 이 쿼리는 어려운 처지의 청구인에게 가장 중요한 결과, 곧 돈이
--           손에 들어오기까지의 기간을 잰다. 2025년 접수분을 보종·접수 분기별로, 취약 청구인이 있는 사고와
--           없는 사고로 나눠 비교한다.
-- 작성자    Sinéad Mulcahy, 보상 MI 분석 담당, 코크 보상센터
-- 작성일    2025-12-01
-- 서버      KMCLM01 (Db2), 스키마 CLM
-- 원천      CLM.CLAIMANT(청구인), CLM.CLAIM(사고 기본), CLM.PAYMENT(지급)
-- 적재 대상 없음
--
-- 분석 질문  취약 청구인이 있는 사고는 나머지 사고보다 최초 지급을 빨리 받는가, 늦게 받는가, 비슷한가?
--
-- 규칙
--   - 청구인 중 한 명이라도 VULN_IND가 'Y'이면 VULNERABLE(소비자보호규정의 취약 금융소비자 조항에 따라
--     담당자가 다는 표시). 아니면 OTHER.
--   - 최초 지급: PAY_AMT가 양수인 CLM.PAYMENT 중 가장 이른 것. 지급 유형 'EX'는 뺀다(손해사정사·변호사
--     수수료는 청구인에게 가는 돈이 아니다).
--   - 일수: PAY_DT - RPTD_DT. 구간은 0-7, 8-14, 15-30, 31-60, 60 초과. 아직 지급이 없는 사고는 미지급으로
--     세고 지금까지 기다린 일수를 WAITING_DAYS_AVG에 둔다. 지급 없이 종결한 사고(면책, 청구 취하,
--     무지급)는 대기 일수에서 뺀다.
--   - 폭풍 페닉 사고는 따로 보인다. 폭풍 전담반 자체의 가지급 기준이 그 사고 전부에 적용되었기 때문이다.
--
-- 변경 이력
--   2025-08-11  SM  준법감시 부서의 2분기 점검용 최초 작성. 취약 여부별 최초 지급까지 평균 일수.
--   2025-10-13  SM  구간과 14일 내 지급 비중 추가. 폭풍 사고 분리.
--   2025-12-01  SM  미지급 미결사고와 대기 일수 추가. 최초 지급에서 수수료 제외.
--
-- 유의사항  표시의 정확도는 담당자의 입력에 달려 있다. 표시를 늦게 단 사고는 느려 보인다. 건수만 내며 사고나
--           청구인 명단은 뽑지 않는다. 취약 사유는 이 쿼리는 물론 CLM 어디에도 없다.
-- =====================================================================================================================

WITH PARM (AS_AT_DT) AS (
    SELECT DATE('2025-11-30') FROM SYSIBM.SYSDUMMY1
),
FLAG AS (
    SELECT CL.CLM_NO,
           MAX(CASE WHEN CL.VULN_IND = 'Y' THEN 1 ELSE 0 END) AS IS_VULN
    FROM CLM.CLAIMANT CL
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = CL.CLM_NO
    WHERE C.RPTD_DT BETWEEN DATE('2025-01-01') AND DATE('2025-11-30')
    GROUP BY CL.CLM_NO
),
FIRST_PAY AS (
    SELECT P.CLM_NO, MIN(P.PAY_DT) AS FIRST_PAY_DT
    FROM CLM.PAYMENT P
    CROSS JOIN PARM X
    WHERE P.PAY_AMT > 0
      AND P.PAY_TYP_CD <> 'EX'
      AND P.PAY_DT <= X.AS_AT_DT
    GROUP BY P.CLM_NO
),
CLAIM_DAYS AS (
    SELECT C.CLM_NO, C.LOB_CD, C.CLM_STAT_CD,
           'Q' || CHAR(QUARTER(C.RPTD_DT))                                              AS RPTD_QTR,
           CASE WHEN C.EVENT_CD = 'STORM-FENNICK' THEN 'STORM' ELSE 'BAU' END           AS BOOK,
           CASE WHEN COALESCE(F.IS_VULN, 0) = 1 THEN 'VULNERABLE' ELSE 'OTHER' END      AS GROUP_NM,
           CASE WHEN FP.FIRST_PAY_DT IS NOT NULL
                THEN DAYS(FP.FIRST_PAY_DT) - DAYS(C.RPTD_DT) END                        AS DAYS_TO_PAY,
           CASE WHEN FP.FIRST_PAY_DT IS NULL AND C.CLM_STAT_CD <> 'CL'
                THEN DAYS(X.AS_AT_DT) - DAYS(C.RPTD_DT) END                             AS DAYS_WAITING
    FROM CLM.CLAIM C
    CROSS JOIN PARM X
    INNER JOIN FLAG F ON F.CLM_NO = C.CLM_NO
    LEFT OUTER JOIN FIRST_PAY FP ON FP.CLM_NO = C.CLM_NO
)
SELECT D.LOB_CD,
       D.BOOK,
       D.RPTD_QTR,
       D.GROUP_NM,
       COUNT(*)                                                                        AS CLAIMS,
       COUNT(D.DAYS_TO_PAY)                                                            AS PAID,
       DECIMAL(AVG(DOUBLE(D.DAYS_TO_PAY)), 7, 1)                                       AS AVG_DAYS_TO_PAY,
       SUM(CASE WHEN D.DAYS_TO_PAY <= 7 THEN 1 ELSE 0 END)                             AS D_0_7,
       SUM(CASE WHEN D.DAYS_TO_PAY BETWEEN 8 AND 14 THEN 1 ELSE 0 END)                 AS D_8_14,
       SUM(CASE WHEN D.DAYS_TO_PAY BETWEEN 15 AND 30 THEN 1 ELSE 0 END)                AS D_15_30,
       SUM(CASE WHEN D.DAYS_TO_PAY BETWEEN 31 AND 60 THEN 1 ELSE 0 END)                AS D_31_60,
       SUM(CASE WHEN D.DAYS_TO_PAY > 60 THEN 1 ELSE 0 END)                             AS D_OVER_60,
       DECIMAL(100.0 * SUM(CASE WHEN D.DAYS_TO_PAY <= 14 THEN 1 ELSE 0 END)
               / NULLIF(COUNT(D.DAYS_TO_PAY), 0), 5, 1)                                AS PCT_PAID_IN_14_DAYS,
       COUNT(D.DAYS_WAITING)                                                           AS OPEN_UNPAID,
       DECIMAL(AVG(DOUBLE(D.DAYS_WAITING)), 7, 1)                                      AS WAITING_DAYS_AVG,
       -- 같은 보종·구분·분기 안에서 두 그룹 중 느린 쪽과의 차이: 느린 쪽은 0, 빠른 쪽은 음수
       DECIMAL(AVG(DOUBLE(D.DAYS_TO_PAY))
               - MAX(AVG(DOUBLE(D.DAYS_TO_PAY))) OVER (PARTITION BY D.LOB_CD, D.BOOK, D.RPTD_QTR), 7, 1) AS GAP_TO_SLOWEST
FROM CLAIM_DAYS D
GROUP BY D.LOB_CD, D.BOOK, D.RPTD_QTR, D.GROUP_NM
ORDER BY D.LOB_CD, D.BOOK, D.RPTD_QTR, D.GROUP_NM DESC
WITH UR;
