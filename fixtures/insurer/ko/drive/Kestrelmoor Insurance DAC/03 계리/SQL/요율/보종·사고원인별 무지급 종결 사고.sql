-- =====================================================================================================================
-- Kestrelmoor 레이크하우스(KMDW01): 보종·사고원인·종결연도별 무지급 종결 사고
--
-- 목적      종결 사고 가운데 보험금 지급 없이 종결된 사고의 비중과 그 처리비용을 보종·사고원인별로 본다.
--           요율 모형은 유지급 사고빈도로 적합하므로, 무지급 비율로 이를 보상팀과 준비금 삼각형이 세는 접수
--           기준 사고빈도로 환산한다. 무지급 사고에 든 비용은 손해조사비 부가율의 일부다.
-- 작성자    Sinéad Galvin, 요율팀 분석가(Dr Yusuf Adeyemi 요율팀장 요청)
-- 작성일    2025-09-03
-- 서버      KMDW01 (Delta 기반 Spark SQL), 요율 작업공간
-- 원천      silver.claim(사고 기본), silver.claim_payment(보험금 지급)
--
-- 분석 질문  2025년 자동차보험 무지급 비율이 올랐다. Hawthorn 조사에서 면책된 14건과 SIU의 심사 강화 때문인가,
--           아니면 7월 요율 인상으로 임의 자기부담금이 올라 자기부담금 미만 사고 접수가 늘었기 때문인가. 또 가계성
--           재산보험의 급배수 누출 무지급 비율은 지붕 조사 문항 도입 뒤 낮아졌는가.
--
-- 방법      - 무지급: 종결(상태 CL)되고 지급보험금이 0 이하인 사고. 보험금 지급(유형 IN)만 본다. 비용 지급(손해사정
--             수수료, 기술자 수수료)만 있는 사고도 빈도에서는 무지급이다. 음수 지급으로 잡힌 구상금은 차감하므로
--             전액 구상된 자동차 사고도 무지급이 된다. 요율 산출에서는 맞는 처리(비용이 0이었으므로)지만
--             'Recovered'로 따로 표시한다.
--           - 접수연도가 아니라 종결연도 기준. 무지급 사고는 빨리, 지급 사고는 늦게 종결되므로 최근 접수연도의
--             종결분에는 무지급 사고가 지나치게 많다.
--           - 무지급·지급 사고의 종결 소요일을 확인용으로 본다. 종결까지 1년 걸린 무지급 사고는 다툼이 있었을
--             가능성이 높으며, 이는 자기부담금이 아니라 책임 판단의 신호다.
--
-- 변경 이력
--   2024-08-27  SG  최초 작성, 자동차보험만.
--   2025-09-03  SG  전 보종, 사고원인별로 확대. 무지급 사고 비용, 구상 종결 사고 별도 표시, 2025년은 8월까지.
--
-- 유의사항  폭풍 페닉(Storm Fennick) 사고는 제외한다(자기부담금 미만의 경미한 울타리·슬레이트 피해로 폭풍 전담반의
--           무지급 비율이 높은 것은 사건 효과다). 사고원인 코드는 보상시스템의 4자리 코드이며, 원인이 없으면
--           'NONE'으로 표시한다.
-- =====================================================================================================================

WITH payments AS (
    SELECT pay.claim_number,
           SUM(CASE WHEN pay.payment_type = 'IN' THEN pay.amount ELSE 0 END)                  AS indemnity_paid,
           SUM(CASE WHEN pay.payment_type = 'IN' AND pay.amount > 0 THEN pay.amount ELSE 0 END) AS indemnity_gross,
           SUM(CASE WHEN pay.payment_type = 'EX' THEN pay.amount ELSE 0 END)                  AS expenses_paid,
           COUNT(*)                                                                           AS payments
    FROM silver.claim_payment AS pay
    WHERE pay.payment_date <= DATE '2025-08-31'
    GROUP BY pay.claim_number
),
closed AS (
    SELECT c.line_of_business,
           COALESCE(c.cause, 'NONE')                                                          AS cause,
           year(c.closed_date)                                                                AS closure_year,
           datediff(c.closed_date, c.notification_date)                                       AS days_to_close,
           COALESCE(p.indemnity_paid, 0)                                                      AS indemnity_paid,
           COALESCE(p.expenses_paid, 0)                                                       AS expenses_paid,
           CASE WHEN COALESCE(p.indemnity_paid, 0) > 0 THEN 'Paid'
                WHEN COALESCE(p.indemnity_gross, 0) > 0 THEN 'Recovered'
                ELSE 'Nil' END                                                                AS outcome
    FROM silver.claim AS c
    LEFT JOIN payments AS p
      ON p.claim_number = c.claim_number
    WHERE c.status = 'CL'
      AND c.closed_date >= DATE '2022-01-01' AND c.closed_date <= DATE '2025-08-31'
      AND COALESCE(c.event_code, '') <> 'STORM-FENNICK'
)
SELECT line_of_business,
       cause,
       closure_year,
       COUNT(*)                                                                               AS claims_closed,
       SUM(CASE WHEN outcome = 'Nil' THEN 1 ELSE 0 END)                                       AS nil_claims,
       ROUND(AVG(CASE WHEN outcome = 'Nil' THEN 1.0 ELSE 0.0 END), 4)                         AS nil_share,
       ROUND(AVG(CASE WHEN outcome = 'Recovered' THEN 1.0 ELSE 0.0 END), 4)                   AS recovered_share,
       -- 직전 종결연도 대비 무지급 비중 변동(%p)
       ROUND(100 * (AVG(CASE WHEN outcome = 'Nil' THEN 1.0 ELSE 0.0 END)
                    - lag(AVG(CASE WHEN outcome = 'Nil' THEN 1.0 ELSE 0.0 END))
                        OVER (PARTITION BY line_of_business, cause ORDER BY closure_year)), 1)   AS nil_share_change_points,
       ROUND(AVG(CASE WHEN outcome = 'Nil' THEN expenses_paid END), 0)                        AS avg_expense_per_nil_claim,
       ROUND(SUM(CASE WHEN outcome = 'Nil' THEN expenses_paid ELSE 0 END)
             / NULLIF(SUM(expenses_paid), 0), 4)                                              AS nil_share_of_expenses,
       percentile_approx(CASE WHEN outcome = 'Nil' THEN days_to_close END, 0.5)               AS median_days_nil,
       percentile_approx(CASE WHEN outcome = 'Paid' THEN days_to_close END, 0.5)              AS median_days_paid,
       -- 유지급 빈도를 접수 기준 빈도로 바꾸는 계수: 접수 빈도 = 유지급 빈도 / (1 - 무지급 비중)
       ROUND(1 / NULLIF(1 - AVG(CASE WHEN outcome = 'Nil' THEN 1.0 ELSE 0.0 END), 0), 4)      AS reported_to_non_nil_factor
FROM closed
GROUP BY line_of_business, cause, closure_year
HAVING COUNT(*) >= 20
ORDER BY line_of_business, cause, closure_year;
