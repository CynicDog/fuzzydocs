-- =====================================================================================================================
-- 2025년 계약 천 건당 민원 건수: 보종·중개사별(직판은 별도 채널로)
--
-- 목적      준법감시 부서는 민원을 유형별로 보고하지만 영업 부서는 누가 판 계약인지로 봐야 한다. 보험판매지침(IDD)에
--           따른 상품 감독 점검은 판매자의 고객이 보종 평균보다 민원을 더 많이 제기하는지 묻고, 2월 중개사 점검에서
--           이 표를 쓴다. 2025년에 접수한 민원을 보험기간 하나에 배정한다. 사고가 있으면 그 사고의 보험기간, 없으면
--           접수일 현재 유효한 민원인의 같은 보종 보험기간이다.
-- 작성자    Méabh Corrigan, 영업분석 담당
-- 작성일    2026-01-22
-- 서버      KMDW01 (Delta 기반 Spark SQL), 읽기 전용
-- 원천      silver.complaint(민원), silver.claim(사고), silver.policy(계약), silver.broker(중개사),
--           gold.complaints_sla(민원 처리기한)
--
-- 분석 질문  보종 평균보다 민원이 많은 중개사 고객은 어디인가, 무엇에 대한 민원인가, 그 민원은 더 자주 인용되거나
--           늦게 처리되는가.
--
-- 변경 이력
--   2025-07-21  MC  최초 작성: 2025년 상반기, 사고를 거친 보상 민원만.
--   2025-10-13  MC  사고 없는 민원은 고객의 같은 보종 보험기간으로 배정, 직판을 채널로 추가.
--   2026-01-22  MC  연간 전체, 인용 비중, gold.complaints_sla의 40일 기한 초과, 보종 평균 대비 비율 추가.
--
-- 유의사항  - 분모는 2025년 중 한 번이라도 유효했던 보험기간 수(중개사·보종별).
--           - 갱신 안내문 오발송(6월) 관련 민원 14건은 중개사가 아니라 당사 인쇄 위탁업체 문제였다. 건수에는 넣되
--             중개사가 그 때문에 불리한 평가를 받지 않도록 따로 표시한다.
--           - 보험기간에 배정할 수 없는 민원(사고도 없고 접수일에 같은 보종 보험기간도 없음)은 'UNPLACED'로
--             보인다. 건수는 적고 대부분 계약으로 이어지지 않은 견적 관련 민원이었다.
-- =====================================================================================================================

WITH in_force AS (
    SELECT COALESCE(p.broker_code, 'DIRECT') AS channel, p.line_of_business, COUNT(*) AS terms
    FROM silver.policy AS p
    WHERE p.inception_date < DATE'2026-01-01'
      AND p.expiry_date >= DATE'2025-01-01'
    GROUP BY COALESCE(p.broker_code, 'DIRECT'), p.line_of_business
),
-- 사고가 있는 민원: 그 사고의 보험기간
via_claim AS (
    SELECT k.complaint_reference, p.broker_code, p.line_of_business
    FROM silver.complaint AS k
    JOIN silver.claim AS c
      ON c.claim_number = k.claim_number
    JOIN silver.policy AS p
      ON p.policy_number = c.policy_number
     AND p.term_seq = c.term_seq
    WHERE k.received_date >= DATE'2025-01-01' AND k.received_date < DATE'2026-01-01'
),
-- 사고가 없는 민원: 접수일 현재 유효한 민원인의 같은 보종 보험기간
via_customer AS (
    SELECT k.complaint_reference,
           max_by(p.broker_code, p.inception_date) AS broker_code,
           MIN(k.line_of_business)                 AS line_of_business
    FROM silver.complaint AS k
    JOIN silver.policy AS p
      ON p.customer_id = k.customer_id
     AND p.line_of_business = k.line_of_business
    WHERE k.claim_number IS NULL
      AND k.received_date >= DATE'2025-01-01' AND k.received_date < DATE'2026-01-01'
      AND k.received_date BETWEEN p.inception_date AND p.expiry_date
    GROUP BY k.complaint_reference
),
placed AS (
    SELECT k.complaint_reference, k.category, k.outcome,
           -- 배정된 보험기간의 중개사. 배정되었는데 중개사가 없으면 직판 계약이다.
           CASE WHEN COALESCE(vc.broker_code, vu.broker_code) IS NOT NULL THEN COALESCE(vc.broker_code, vu.broker_code)
                WHEN vc.complaint_reference IS NOT NULL OR vu.complaint_reference IS NOT NULL THEN 'DIRECT'
                ELSE 'UNPLACED' END                                       AS channel,
           COALESCE(vc.line_of_business, vu.line_of_business, k.line_of_business) AS line_of_business,
           COALESCE(s.breached_40_days, false)                           AS breached_40_days
    FROM silver.complaint AS k
    LEFT JOIN via_claim AS vc     ON vc.complaint_reference = k.complaint_reference
    LEFT JOIN via_customer AS vu  ON vu.complaint_reference = k.complaint_reference
    LEFT JOIN gold.complaints_sla AS s ON s.complaint_reference = k.complaint_reference
    WHERE k.received_date >= DATE'2025-01-01' AND k.received_date < DATE'2026-01-01'
),
by_channel AS (
    SELECT pl.channel,
           pl.line_of_business,
           COUNT(*)                                                         AS complaints,
           SUM(CASE WHEN pl.outcome IN ('UPHELD', 'PARTLY_UPHELD') THEN 1 ELSE 0 END) AS upheld,
           SUM(CASE WHEN pl.breached_40_days THEN 1 ELSE 0 END)             AS breached_40_days,
           SUM(CASE WHEN pl.category LIKE 'Data protection%' THEN 1 ELSE 0 END) AS supplier_breach_complaints,
           SUM(CASE WHEN pl.category LIKE 'Claims:%' THEN 1 ELSE 0 END)     AS claims_complaints
    FROM placed AS pl
    GROUP BY 1, 2
)
SELECT bc.line_of_business,
       bc.channel,
       b.broker_name,
       f.terms,
       bc.complaints,
       bc.claims_complaints,
       bc.supplier_breach_complaints,
       round(1000 * bc.complaints / NULLIF(f.terms, 0), 2)                                        AS per_1000_terms,
       round(1000 * SUM(bc.complaints) OVER (PARTITION BY bc.line_of_business)
                  / NULLIF(SUM(f.terms) OVER (PARTITION BY bc.line_of_business), 0), 2)           AS line_per_1000_terms,
       round(100 * bc.upheld / NULLIF(bc.complaints, 0), 1)                                       AS upheld_pct,
       bc.breached_40_days,
       CASE WHEN f.terms < 500 THEN 'SMALL BOOK'
            WHEN 1000 * (bc.complaints - bc.supplier_breach_complaints) / f.terms
                 > 1.5 * 1000 * SUM(bc.complaints) OVER (PARTITION BY bc.line_of_business)
                       / NULLIF(SUM(f.terms) OVER (PARTITION BY bc.line_of_business), 0) THEN 'ABOVE 1.5x LINE'
            ELSE 'IN LINE' END                                                                    AS flag
FROM by_channel AS bc
LEFT JOIN in_force AS f
  ON f.channel = bc.channel
 AND f.line_of_business = bc.line_of_business
LEFT JOIN silver.broker AS b
  ON b.broker_code = bc.channel
ORDER BY bc.line_of_business, 8 DESC;
