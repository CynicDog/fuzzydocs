-- =====================================================================================================================
-- 보종별 접수 후 경과월별 지급 패턴
--
-- 목적      보종별로 사고 접수 뒤 보험금이 얼마나 빨리 나가는지 본다. 2023년, 2024년 접수 코호트의 접수 후
--           월별 지급 비중과 누적 비중. 계리팀의 지급 패턴은 레이크하우스에서 사고일 기준으로 내지만, 이
--           쿼리는 보상 운영이 손댈 수 있는 접수일 기준이다. 3월 이후 자동차보험 지급이 느려진 것이 당사
--           문제인지 시장 전체의 흐름인지 Michelle 센터장이 가늠하는 데 쓴다.
-- 작성자    Sinéad Mulcahy, 보상 MI 분석 담당, 코크 보상센터
-- 작성일    2025-07-21
-- 서버      KMCLM01 (Db2), 스키마 CLM
-- 원천      CLM.PAYMENT(지급), CLM.CLAIM(사고 기본)
-- 적재 대상 없음
--
-- 분석 질문  보종별로 사고 한 건에 지급하는 보험금 가운데 접수 후 3, 6, 12, 24개월 안에 나가는 몫은 얼마인가?
--
-- 규칙
--   - 진전월: RPTD_DT가 속한 달부터 PAY_DT가 속한 달까지의 역월 수(0 = 접수한 달에 지급). 36개월을 넘으면
--     36으로 묶는다.
--   - 지급액은 취소분을 차감한 순액. 지급 정지·반송된 SEPA 지급은 같은 사고에 음수 PAY_AMT로 다시 입력하므로,
--     합계가 곧 실제로 은행에서 나간 금액이다.
--   - 유로화만 집계. 네덜란드 지점의 해상 사고도 유로로 지급하지만 일부 적하 사고는 미 달러로 정산하므로
--     제외(CCY_CD <> 'EUR'). 해상은 빠짐없이 보이려고 넣었을 뿐 판단 근거로 쓰지 않는다.
--   - 2023년, 2024년 접수 코호트만. 2025년 접수분은 아직 패턴을 볼 만큼 지나지 않았다. 폭풍 페닉은 2025년
--     사고이므로 주택보험 패턴을 왜곡하지 않는다.
--
-- 변경 이력
--   2025-04-14  SM  최초 작성. 보종·지급 연도별 지급보험금.
--   2025-06-30  SM  접수 기준 진전월 도입. 윈도 함수로 누적 비중 산출.
--   2025-07-21  SM  음수로 재입력한 지급을 상계. 진전월 상한 36. 최초 지급까지의 기간을 보는 쿼리 2 추가.
--
-- 유의사항  지급이 없는 사고(면책, 무지급 종결)는 쿼리 1에는 없고 쿼리 2의 건수에만 들어간다.
-- =====================================================================================================================

-- 1. 보종·코호트·진전월별 지급보험금과 코호트 누계 지급액 대비 누적 비중
WITH PAID AS (
    SELECT C.LOB_CD,
           YEAR(C.RPTD_DT)                                                           AS RPTD_YR,
           CASE WHEN (YEAR(P.PAY_DT) * 12 + MONTH(P.PAY_DT)) - (YEAR(C.RPTD_DT) * 12 + MONTH(C.RPTD_DT)) > 36
                THEN 36
                ELSE (YEAR(P.PAY_DT) * 12 + MONTH(P.PAY_DT)) - (YEAR(C.RPTD_DT) * 12 + MONTH(C.RPTD_DT))
           END                                                                       AS DEV_MTH,
           P.PAY_AMT
    FROM CLM.PAYMENT P
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = P.CLM_NO
    WHERE C.RPTD_DT BETWEEN DATE('2023-01-01') AND DATE('2024-12-31')
      AND P.CCY_CD = 'EUR'
      AND P.PAY_DT >= C.RPTD_DT - 7 DAYS      -- 전화 접수 사고의 당일 긴급 지급을 접수 전날로 입력한 건 포함
),
BY_MONTH AS (
    SELECT D.LOB_CD, D.RPTD_YR, D.DEV_MTH, SUM(D.PAY_AMT) AS PAID_AMT
    FROM PAID D
    GROUP BY D.LOB_CD, D.RPTD_YR, D.DEV_MTH
)
SELECT B.LOB_CD,
       B.RPTD_YR,
       B.DEV_MTH,
       B.PAID_AMT,
       SUM(B.PAID_AMT) OVER (PARTITION BY B.LOB_CD, B.RPTD_YR ORDER BY B.DEV_MTH
                             ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)       AS CUM_PAID_AMT,
       DECIMAL(100.0 * SUM(B.PAID_AMT) OVER (PARTITION BY B.LOB_CD, B.RPTD_YR ORDER BY B.DEV_MTH
                                             ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)
               / NULLIF(SUM(B.PAID_AMT) OVER (PARTITION BY B.LOB_CD, B.RPTD_YR), 0), 5, 1) AS CUM_PCT,
       CASE WHEN B.DEV_MTH IN (3, 6, 12, 24) THEN 'MILESTONE' ELSE '' END            AS MARK
FROM BY_MONTH B
ORDER BY B.LOB_CD, B.RPTD_YR, B.DEV_MTH
WITH UR;

-- 2. 보종·코호트별 접수부터 최초 지급까지: 지급 건수, 평균·최장 소요일, 30일 안에 지급한 비중
WITH FIRST_PAY AS (
    SELECT P.CLM_NO, MIN(P.PAY_DT) AS FIRST_PAY_DT
    FROM CLM.PAYMENT P
    WHERE P.PAY_AMT > 0
    GROUP BY P.CLM_NO
)
SELECT C.LOB_CD,
       YEAR(C.RPTD_DT)                                                          AS RPTD_YR,
       COUNT(*)                                                                 AS CLAIMS,
       COUNT(F.CLM_NO)                                                          AS CLAIMS_PAID,
       DECIMAL(AVG(DOUBLE(DAYS(F.FIRST_PAY_DT) - DAYS(C.RPTD_DT))), 7, 1)       AS AVG_DAYS_TO_FIRST_PAY,
       MAX(DAYS(F.FIRST_PAY_DT) - DAYS(C.RPTD_DT))                              AS MAX_DAYS_TO_FIRST_PAY,
       DECIMAL(100.0 * SUM(CASE WHEN DAYS(F.FIRST_PAY_DT) - DAYS(C.RPTD_DT) <= 30 THEN 1 ELSE 0 END)
               / NULLIF(COUNT(F.CLM_NO), 0), 5, 1)                              AS PCT_PAID_IN_30_DAYS
FROM CLM.CLAIM C
LEFT OUTER JOIN FIRST_PAY F ON F.CLM_NO = C.CLM_NO
WHERE C.RPTD_DT BETWEEN DATE('2023-01-01') AND DATE('2024-12-31')
GROUP BY C.LOB_CD, YEAR(C.RPTD_DT)
ORDER BY C.LOB_CD, RPTD_YR
WITH UR;
