-- =====================================================================================================================
-- 2025년 민원 후 갱신율: 처리 결과별, 회신 소요기간별
--
-- 목적      준법감시 부서는 소비자보호규정(Consumer Protection Code 2012, CPC)의 처리기한을 기준으로 민원을 관리하지만,
--           민원이 고객 관계에 어떤 영향을 주는지는 아무도 재 본 적이 없다. 2025년에 접수한 민원마다 접수일에 유효했던
--           민원인의 보험기간을 찾고, 만기가 되었을 때 갱신되었는지 본다. 처리 결과(인용, 일부 인용, 불인용)와 최종
--           회신까지 걸린 기간별로 나누고, 민원이 없는 고객의 갱신율과 비교한다. 민원 담당 쪽의 가설은 빠른 "불인용"이
--           느린 "인용"보다 고객을 더 많이 붙잡는다는 것이다.
-- 작성자    Fionnuala Ward, 고객분석팀장
-- 작성일    2026-01-28
-- 서버      KMDW01 (Delta 기반 Spark SQL), 읽기 전용
-- 원천      silver.complaint(민원), silver.customer(고객), silver.policy(계약, 유효 보험기간과 다음 보험기간)
--
-- 분석 질문  고객이 남을지를 정하는 것은 민원의 처리 결과인가, 처리 속도인가.
--
-- 변경 이력
--   2025-11-03  FW  최초 작성: 2025년 1월~6월 민원, 처리 결과별 고객 보험기간 갱신 여부.
--   2026-01-28  FW  연간 전체(2025년 12월 31일까지 만기 보험기간), 회신 소요기간 구간, 보종별 무민원 기준선 추가.
--                   취약 금융소비자 점검용으로 취약 금융소비자를 따로 보임.
--
-- 유의사항  - 민원 접수 후 2025년 12월 31일까지 만기가 된 보험기간만, 그것도 1년짜리 보험기간만 센다. 다음 보험기간은
--             같은 계약에서 term_seq가 하나 큰 것이다.
--           - 만기 시점까지 미결인 민원은 지연으로 세지 않고 별도 구간('open at expiry')으로 둔다.
--           - 갱신 안내문 오발송(6월) 민원은 별도 유형이며 포함한다. 사과가 고객을 붙잡는지를 가장 분명하게 보여 주는
--             사례이기 때문이다.
-- =====================================================================================================================

WITH term_outcome AS (
    -- 2025년에 만기가 된 모든 1년짜리 보험기간, 갱신 여부 포함
    SELECT p.policy_number, p.term_seq, p.customer_id, p.line_of_business, p.inception_date, p.expiry_date,
           n.policy_number IS NOT NULL AS renewed
    FROM silver.policy AS p
    LEFT JOIN silver.policy AS n
      ON n.policy_number = p.policy_number
     AND n.term_seq = p.term_seq + 1
    WHERE p.expiry_date >= DATE'2025-01-01' AND p.expiry_date < DATE'2026-01-01'
      AND months_between(p.expiry_date, p.inception_date) >= 11
),
complained AS (
    SELECT k.complaint_reference, k.outcome, k.category, cu.vulnerable_flag,
           t.policy_number, t.term_seq, t.line_of_business, t.renewed,
           CASE WHEN k.final_response_date IS NULL OR k.final_response_date > t.expiry_date THEN 'open at expiry'
                WHEN datediff(k.final_response_date, k.received_date) <= 14 THEN 'within 2 weeks'
                WHEN datediff(k.final_response_date, k.received_date) <= 56 THEN '2 to 8 weeks'
                ELSE 'over 8 weeks' END                                        AS response_band
    FROM silver.complaint AS k
    JOIN silver.customer AS cu
      ON cu.customer_id = k.customer_id
    JOIN term_outcome AS t
      ON t.customer_id = cu.customer_id
     AND k.received_date BETWEEN t.inception_date AND t.expiry_date
    WHERE k.received_date >= DATE'2025-01-01'
),
baseline AS (
    -- 같은 보종에서 2025년에 민원이 없었던 고객
    SELECT t.line_of_business, AVG(CASE WHEN t.renewed THEN 1 ELSE 0 END) AS baseline_rate
    FROM term_outcome AS t
    LEFT ANTI JOIN silver.complaint AS k
      ON k.customer_id = t.customer_id
     AND k.received_date >= DATE'2025-01-01'
    GROUP BY t.line_of_business
)
SELECT c.line_of_business,
       COALESCE(c.outcome, 'ALL OUTCOMES')                                         AS outcome,
       COALESCE(c.response_band, 'ALL')                                            AS response_band,
       COUNT(DISTINCT c.complaint_reference)                                       AS complaints,
       COUNT(*)                                                                    AS terms_at_expiry,
       round(100 * AVG(CASE WHEN c.renewed THEN 1 ELSE 0 END), 1)                  AS renewal_rate_pct,
       round(100 * MAX(b.baseline_rate), 1)                                        AS baseline_renewal_rate_pct,
       round(100 * (AVG(CASE WHEN c.renewed THEN 1 ELSE 0 END) - MAX(b.baseline_rate)), 1) AS pts_vs_baseline,
       round(100 * AVG(CASE WHEN c.vulnerable_flag AND c.renewed THEN 1
                            WHEN c.vulnerable_flag THEN 0 END), 1)                 AS vulnerable_renewal_rate_pct,
       SUM(CASE WHEN c.vulnerable_flag THEN 1 ELSE 0 END)                          AS vulnerable_terms
FROM complained AS c
JOIN baseline AS b
  ON b.line_of_business = c.line_of_business
GROUP BY GROUPING SETS ((c.line_of_business, c.outcome, c.response_band), (c.line_of_business, c.outcome), (c.line_of_business))
ORDER BY c.line_of_business, 2, 3;
