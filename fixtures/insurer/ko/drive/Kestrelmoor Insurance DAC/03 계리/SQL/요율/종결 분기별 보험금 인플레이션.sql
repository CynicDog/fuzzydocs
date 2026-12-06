-- =====================================================================================================================
-- Kestrelmoor 레이크하우스(KMDW01): 보종·종결 분기별 평균 지급 심도와 추세
--
-- 목적      자동차보험 요율 검토와 주택보험 요율 검토에 쓸 보험금 인플레이션 근거. 2022년 이후 분기마다 종결된
--           사고의 평균 지급보험금을 보종별로(자동차보험은 물적과 대인으로 나눠) 내고, 전년 동기 대비 증감과 적합한
--           연간 추세를 붙인다.
-- 작성자    Tadhg Ó Murchú, 요율 분석 선임(Dr Yusuf Adeyemi 요율팀장 요청)
-- 작성일    2025-06-10
-- 서버      KMDW01 (Delta 기반 Spark SQL), 요율 워크스페이스
-- 원천      silver.claim(사고 기본), silver.claim_payment(보험금 지급 내역)
--
-- 분석 질문  수리비, 대차료, 대인 보험금은 얼마나 빨리 오르는가. 봄에 정비업체 단가표가 올랐다. 2024년 실적을 2026년
--           요율 적용기간으로 투영하려면 보종마다 추세 수치가 하나씩 필요하고, 그것이 2025년 구성 변화 탓만이
--           아니라는 점을 이사회에 보여야 한다.
--
-- 방법      - 지급 심도: 해당 분기에 종결된 사고의 보험금 지급액(지급 유형 IN) 합을 보험금이 지급된 사고 수로 나눈 값.
--             비용 지급(EX)은 처리비와 소송비를 따라가는 별개의 지수이므로 뺀다. 재개 사고는 다시 종결될 때까지
--             제외한다.
--           - 사고 시점이 아니라 종결 분기 기준. 현재 가격으로 돈이 나가는 때가 종결 시점이고, 요율 적용기간에
--             필요한 보험금 인플레이션도 바로 그것이다. 다만 느리고 큰 사고 쪽으로 구성이 옮겨 가면 인플레이션처럼
--             보이므로 대인과 물적을 나눠 보인다.
--           - 25만 유로 이상으로 종결된 사고는 평균에서 제외. 한 분기에 대인 고액 합의 두 건만 들어와도 인플레이션으로
--             읽히기 때문이다. 이런 사고는 대형사고 할증으로 요율에 반영한다.
--           - 적합 추세는 분기 평균의 로그를 분기 지수에 최소제곱 회귀한 기울기(공분산 ÷ 분산)이며 분기마다 같은
--             가중치를 준다. exp(4 x 기울기) - 1이 연간 추세다.
--
-- 변경 이력
--   2024-05-28  TÓM  최초 작성. 자동차 자기차량손해만, 종결 연도별.
--   2025-06-10  TÓM  분기별, 전 보종, 물적·대인 구분, 25만 유로 상한, 적합 연간 추세 추가.
--
-- 유의사항  2025년 2분기는 5월 31일까지. 폭풍 페닉(Storm Fennick) 주택 사고 종결분은 제외한다. 2025년 1분기에 몰려
--           있고 일반 사고보다 금액이 작아서, 넣으면 주택보험 보험금이 내려가는 것처럼 보인다.
-- =====================================================================================================================

WITH settled AS (
    SELECT c.claim_number,
           c.line_of_business,
           CASE WHEN c.line_of_business <> 'MOT' THEN 'All'
                WHEN c.cause = 'TPBI' THEN 'Injury'
                ELSE 'Damage' END                                                   AS claim_type,
           date_trunc('QUARTER', c.closed_date)                                     AS settlement_quarter,
           SUM(CASE WHEN pay.payment_type = 'IN' THEN pay.amount ELSE 0 END)        AS indemnity_paid,
           SUM(CASE WHEN pay.payment_type = 'EX' THEN pay.amount ELSE 0 END)        AS expenses_paid,
           MAX(pay.payment_date)                                                    AS last_payment_date
    FROM silver.claim AS c
    JOIN silver.claim_payment AS pay
      ON pay.claim_number = c.claim_number
    WHERE c.status = 'CL'
      AND c.closed_date >= DATE '2022-01-01' AND c.closed_date <= DATE '2025-05-31'
      AND COALESCE(c.event_code, '') <> 'STORM-FENNICK'
    GROUP BY c.claim_number, c.line_of_business,
             CASE WHEN c.line_of_business <> 'MOT' THEN 'All' WHEN c.cause = 'TPBI' THEN 'Injury' ELSE 'Damage' END,
             date_trunc('QUARTER', c.closed_date)
),
quarters AS (
    SELECT line_of_business,
           claim_type,
           settlement_quarter,
           COUNT(*)                                                                 AS claims_settled,
           AVG(indemnity_paid)                                                      AS average_settled,
           percentile_approx(indemnity_paid, 0.5)                                   AS median_settled,
           AVG(expenses_paid)                                                       AS average_expenses,
           -- 추세 적합용 분기 지수(2022년 1분기 = 0)
           (year(settlement_quarter) - 2022) * 4 + quarter(settlement_quarter) - 1  AS q_index
    FROM settled
    WHERE indemnity_paid > 0
      AND indemnity_paid < 250000
    GROUP BY line_of_business, claim_type, settlement_quarter
)
SELECT line_of_business,
       claim_type,
       CAST(settlement_quarter AS DATE)                                             AS settlement_quarter,
       claims_settled,
       ROUND(average_settled, 0)                                                    AS average_settled,
       ROUND(median_settled, 0)                                                     AS median_settled,
       ROUND(average_expenses, 0)                                                   AS average_expenses,
       ROUND(average_settled / lag(average_settled, 4)
                 OVER (PARTITION BY line_of_business, claim_type ORDER BY settlement_quarter) - 1, 4)
                                                                                    AS change_on_same_quarter_last_year,
       -- 분기말 일괄 지급의 출렁임을 고르는 4분기 이동평균(건수 가중)
       ROUND(SUM(average_settled * claims_settled) OVER (PARTITION BY line_of_business, claim_type ORDER BY settlement_quarter
                                                    ROWS BETWEEN 3 PRECEDING AND CURRENT ROW)
             / SUM(claims_settled) OVER (PARTITION BY line_of_business, claim_type ORDER BY settlement_quarter
                                                    ROWS BETWEEN 3 PRECEDING AND CURRENT ROW), 0) AS rolling_4q_average,
       ROUND(exp(4 * covar_pop(q_index, ln(average_settled)) OVER (PARTITION BY line_of_business, claim_type)
                   / var_pop(q_index) OVER (PARTITION BY line_of_business, claim_type)) - 1, 4)                               AS fitted_annual_trend
FROM quarters
ORDER BY line_of_business, claim_type, settlement_quarter;
