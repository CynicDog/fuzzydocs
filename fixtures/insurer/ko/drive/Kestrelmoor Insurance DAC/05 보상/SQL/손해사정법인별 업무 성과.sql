-- =====================================================================================================================
-- 손해사정법인별 업무 성과: 선임부터 보고까지 기간, 사고당 수수료, 중복 선임
--
-- 목적      7월 손해사정법인 계약 갱신을 앞둔 협력업체 평가. 법인별로 당사가 의뢰한 사고 수, 선임부터 첫 보고서까지
--           걸린 기간, 협약상 14일 안에 들어온 보고서 수, 사고당 수수료와 해당 사고 지급보험금 대비 수수료,
--           같은 사고에 두 번째 법인이 선임된 빈도(폭풍 페닉(Storm Fennick) 중복 선임)를 본다. 폭풍 사고와 평상시
--           사고는 나누어 보인다. 2월에는 법인마다 일이 한계까지 몰렸으므로 그것만으로 평가하고 싶지 않다.
-- 작성자    Michelle Kearns, 코크 보상센터장
-- 작성일    2025-06-12
-- 서버      KMCLM01 (Db2), 스키마 CLM
-- 원천      CLM.ADJUSTER_APPT(손해사정 선임), CLM.CLAIM(사고 기본), CLM.PAYMENT(보험금 지급)
-- 적재 대상 없음
--
-- 분석 질문  폭풍 사고와 그 밖의 사고에서 어느 손해사정법인이 기한 안에, 적정한 비용으로 보고하는가.
--
-- 규칙
--   - 2024년 7월 1일~2025년 5월 31일 선임분. 법인명은 공백을 지우고 대문자로 바꿔 비교한다. 그러지 않으면
--     대장에 있는 "Harrow & Keel Loss Adjusters Ltd"와 "HARROW & KEEL LOSS ADJUSTERS LTD"가 두 법인이 된다.
--   - 보고 기간: APPT_DT부터 RPT_DT까지 역일 수. 아직 보고서가 없으면 미제출로 세고, 실행일 기준 선임 후
--     14일이 지났으면 지연으로도 센다.
--   - 사고당 수수료: 법인·사고별 FEE_AMT 합계. 보험금은 PAY_TYP_CD 'IN'인 CLM.PAYMENT(수수료 등 비용은 'EX'로
--     보험금이 아님).
--   - 중복 선임: 30일 안에 두 곳 이상의 법인이 선임된 사고.
--
-- 변경 이력
--   2025-03-20  MK  폭풍 전담반용 최초 작성. 전담반 관리표 기준 법인별 진행 중 선임 건.
--   2025-05-02  MK  CLM.ADJUSTER_APPT로 옮김. 사고당 수수료, 폭풍·기타 구분 추가.
--   2025-06-12  MK  지급보험금 대비 수수료, 중복 선임, 법인명 정규화 추가.
--
-- 유의사항  보고서 뒤에 입력한 수수료 청구서는 선임일자로 기록되므로 월별 수수료는 믿을 수 없다.
-- =====================================================================================================================

WITH APPT AS (
    SELECT A.APPT_ID, A.CLM_NO, UPPER(TRIM(A.FIRM_NM)) AS FIRM, A.APPT_DT, A.RPT_DT, COALESCE(A.FEE_AMT, 0) AS FEE_AMT,
           CASE WHEN C.EVENT_CD = 'STORM-FENNICK' THEN 'STORM' ELSE 'BAU' END                 AS BOOK,
           C.LOB_CD,
           CASE WHEN A.RPT_DT IS NOT NULL THEN DAYS(A.RPT_DT) - DAYS(A.APPT_DT) END          AS DAYS_TO_REPORT,
           LAG(A.APPT_DT) OVER (PARTITION BY A.CLM_NO ORDER BY A.APPT_DT, A.APPT_ID)          AS PRIOR_APPT_DT,
           LAG(UPPER(TRIM(A.FIRM_NM))) OVER (PARTITION BY A.CLM_NO ORDER BY A.APPT_DT, A.APPT_ID) AS PRIOR_FIRM
    FROM CLM.ADJUSTER_APPT A
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = A.CLM_NO
    WHERE A.APPT_DT BETWEEN DATE('2024-07-01') AND DATE('2025-05-31')
),
INDEMNITY AS (
    SELECT P.CLM_NO, SUM(P.PAY_AMT) AS PAID_IN
    FROM CLM.PAYMENT P
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = P.CLM_NO
    WHERE P.PAY_TYP_CD = 'IN'
      -- 선임 테이블과 조인하지 않고 EXISTS를 쓴다. 조인하면 지급 한 건이 선임 건수만큼 반복된다.
      AND EXISTS (SELECT 1 FROM CLM.ADJUSTER_APPT A WHERE A.CLM_NO = C.CLM_NO)
    GROUP BY P.CLM_NO
),
FIRM_CLAIM AS (
    -- 법인·사고당 한 행. 같은 법인에 다시 의뢰한 사고를 두 번 세지 않기 위해
    SELECT X.FIRM, X.BOOK, X.CLM_NO,
           SUM(X.FEE_AMT)                                                                    AS FEES,
           MIN(X.DAYS_TO_REPORT)                                                             AS DAYS_TO_REPORT,
           MAX(CASE WHEN X.RPT_DT IS NULL AND DAYS(CURRENT DATE) - DAYS(X.APPT_DT) > 14 THEN 1 ELSE 0 END) AS LATE_OPEN,
           MAX(CASE WHEN X.RPT_DT IS NULL THEN 1 ELSE 0 END)                                 AS NO_REPORT,
           MAX(CASE WHEN X.PRIOR_FIRM IS NOT NULL AND X.PRIOR_FIRM <> X.FIRM
                     AND DAYS(X.APPT_DT) - DAYS(X.PRIOR_APPT_DT) <= 30 THEN 1 ELSE 0 END)   AS DUPLICATE
    FROM APPT X
    GROUP BY X.FIRM, X.BOOK, X.CLM_NO
)
SELECT F.FIRM,
       F.BOOK,
       COUNT(*)                                                                        AS CLAIMS,
       DECIMAL(AVG(DOUBLE(F.DAYS_TO_REPORT)), 7, 1)                                    AS AVG_DAYS_TO_REPORT,
       MAX(F.DAYS_TO_REPORT)                                                           AS MAX_DAYS_TO_REPORT,
       DECIMAL(100.0 * SUM(CASE WHEN F.DAYS_TO_REPORT <= 14 THEN 1 ELSE 0 END)
               / NULLIF(COUNT(F.DAYS_TO_REPORT), 0), 5, 1)                             AS PCT_IN_14_DAYS,
       SUM(F.NO_REPORT)                                                                AS OUTSTANDING,
       SUM(F.LATE_OPEN)                                                                AS OUTSTANDING_LATE,
       SUM(F.FEES)                                                                     AS FEES,
       DECIMAL(SUM(F.FEES) / COUNT(*), 11, 2)                                          AS FEE_PER_CLAIM,
       DECIMAL(100.0 * SUM(F.FEES) / NULLIF(SUM(COALESCE(I.PAID_IN, 0)), 0), 5, 1)     AS FEES_PCT_OF_INDEMNITY,
       SUM(F.DUPLICATE)                                                                AS DUPLICATE_INSTRUCTIONS,
       RANK() OVER (PARTITION BY F.BOOK ORDER BY AVG(DOUBLE(F.DAYS_TO_REPORT)))        AS SPEED_RANK
FROM FIRM_CLAIM F
LEFT OUTER JOIN INDEMNITY I ON I.CLM_NO = F.CLM_NO
GROUP BY F.FIRM, F.BOOK
HAVING COUNT(*) >= 5          -- 의뢰가 몇 건뿐인 법인은 평가하지 않음
ORDER BY F.BOOK, SPEED_RANK
WITH UR;
