-- =====================================================================================================================
-- 2025 인수연도 중개사별 손해율과 수수료율 비교: 점검이 필요한 중개사 선별
--
-- 목적      gold.broker_performance에 확정 수치가 있지만 역년 기준 경과보험료여서, 2025년에 나쁜 계약을 받은
--           중개사와 2024년 인수분의 잔여 손해가 섞여 보인다. 여기서는 silver 계층을 인수연도 기준으로 본다. 중개사별
--           2025년 개시 보험기간, 그 보험기간에 계상한 보험료와 수수료, 같은 보험기간에 발생한 사고의 2025년 12월
--           31일 기준 발생손해액. 수수료율이 중앙값보다 높으면서 손해율도 중앙값보다 높은 중개사가 Kevin 영업총괄이
--           가장 먼저 이야기하려는 상대다.
-- 작성자    Méabh Corrigan, 영업분석 담당
-- 작성일    2026-01-27
-- 서버      KMDW01 (Delta 기반 Spark SQL), 읽기 전용
-- 원천      silver.broker(중개사), silver.policy(계약), silver.premium_transaction(보험료 거래), silver.claim(사고),
--           silver.claim_financial(사고별 금액)
--
-- 분석 질문  수수료율을 높게 주면 더 나쁜 계약이 들어오는가, 그리고 수수료율과 손해율이 모두 높은 쪽에 있는 중개사는
--           어디인가.
--
-- 변경 이력
--   2025-09-15  MC  최초 작성: 2025 인수연도 8월 31일까지, 상반기 판매채널 위원회용.
--   2026-01-27  MC  연말 실행. 물량이 신뢰할 만한 중개사의 중앙값으로 사분면 구분. 폭풍 페닉 발생손해액을 따로
--                   보여 서부 주택보험 중개사가 날씨 탓으로 점검받지 않게 함.
--
-- 유의사항  - 2025 인수연도는 12월 31일 시점에 미성숙하다. 보험료는 모두 계상되었지만 사고는 아직 다 들어오지
--             않았다. 여기의 손해율은 순위 비교용이지 예측치가 아니며, 계리 부서의 진전계수를 적용하지 않았다.
--           - 수수료율은 모든 거래 유형의 수수료 ÷ 원수보험료다. 업무협약의 취지대로 해지 환수분이 상계된다.
--           - 신뢰 가능한 물량: 연간 원수보험료 150,000유로 이상. 그보다 작은 중개사는 목록에는 나오지만 중앙값
--             산출에서는 빠진다.
-- =====================================================================================================================

WITH uy2025 AS (
    -- 2025년에 개시한 중개 보험기간
    SELECT p.policy_number, p.term_seq, p.broker_code, p.line_of_business
    FROM silver.policy AS p
    JOIN silver.broker AS b
      ON b.broker_code = p.broker_code
    WHERE p.inception_date >= DATE'2025-01-01'
      AND p.inception_date <  DATE'2026-01-01'
),
written AS (
    SELECT u.broker_code,
           SUM(t.gross_written_premium)  AS gwp,
           SUM(t.commission)             AS commission,
           COUNT(DISTINCT t.policy_number, t.term_seq) AS terms
    FROM silver.premium_transaction AS t
    JOIN uy2025 AS u
      ON u.policy_number = t.policy_number
     AND u.term_seq = t.term_seq
    GROUP BY u.broker_code
),
incurred AS (
    SELECT u.broker_code,
           COUNT(DISTINCT c.claim_number)                                                  AS claims,
           SUM(f.incurred)                                                                 AS incurred,
           SUM(CASE WHEN c.event_code = 'STORM-FENNICK' THEN f.incurred ELSE 0 END)        AS storm_incurred,
           MAX(f.incurred)                                                                 AS largest_claim
    FROM silver.claim AS c
    JOIN uy2025 AS u
      ON u.policy_number = c.policy_number
     AND u.term_seq = c.term_seq
    JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date = DATE'2025-12-31'
    GROUP BY u.broker_code
),
ratios AS (
    SELECT w.broker_code,
           w.terms, w.gwp, w.commission,
           COALESCE(i.claims, 0)                                           AS claims,
           COALESCE(i.incurred, 0)                                         AS incurred,
           COALESCE(i.storm_incurred, 0)                                   AS storm_incurred,
           i.largest_claim,
           w.commission / NULLIF(w.gwp, 0)                                 AS commission_rate,
           COALESCE(i.incurred, 0) / NULLIF(w.gwp, 0)                      AS loss_ratio,
           (COALESCE(i.incurred, 0) - COALESCE(i.storm_incurred, 0)) / NULLIF(w.gwp, 0) AS loss_ratio_ex_storm,
           w.gwp >= 150000                                                 AS credible
    FROM written AS w
    LEFT JOIN incurred AS i
      ON i.broker_code = w.broker_code
),
medians AS (
    SELECT percentile_approx(r.commission_rate, 0.5)     AS median_commission_rate,
           percentile_approx(r.loss_ratio_ex_storm, 0.5) AS median_loss_ratio_ex_storm
    FROM ratios AS r
    WHERE r.credible
)
SELECT r.broker_code,
       b.broker_name,
       b.status,
       r.terms, r.gwp, r.commission, r.claims, r.incurred, r.storm_incurred, r.largest_claim,
       round(100 * r.commission_rate, 2)                                   AS commission_rate_pct,
       round(100 * r.loss_ratio, 1)                                        AS loss_ratio_pct,
       round(100 * r.loss_ratio_ex_storm, 1)                               AS loss_ratio_ex_storm_pct,
       round(100 * (r.commission_rate - m.median_commission_rate), 2)      AS rate_vs_median_pts,
       round(100 * (r.loss_ratio_ex_storm - m.median_loss_ratio_ex_storm), 1) AS loss_vs_median_pts,
       -- 소형 중개사는 고액사고 한 건으로 나빠 보일 수 있다: 최대 사고가 발생손해액에서 차지하는 비중
       round(100 * r.largest_claim / NULLIF(r.incurred, 0), 1)             AS largest_claim_share_pct,
       CASE WHEN NOT r.credible                                                      THEN 'NOT CREDIBLE'
            WHEN r.commission_rate >  m.median_commission_rate
             AND r.loss_ratio_ex_storm > m.median_loss_ratio_ex_storm                THEN 'REVIEW: PAID MORE, LOSES MORE'
            WHEN r.commission_rate >  m.median_commission_rate                       THEN 'PAID MORE, PERFORMS'
            WHEN r.loss_ratio_ex_storm > m.median_loss_ratio_ex_storm                THEN 'WATCH: LOSES MORE'
            ELSE 'CORE' END                                                AS quadrant,
       corr(r.commission_rate, r.loss_ratio_ex_storm) OVER ()              AS rate_loss_correlation
FROM ratios AS r
CROSS JOIN medians AS m
JOIN silver.broker AS b
  ON b.broker_code = r.broker_code
ORDER BY CASE WHEN r.credible AND r.commission_rate > m.median_commission_rate
                   AND r.loss_ratio_ex_storm > m.median_loss_ratio_ex_storm THEN 0 ELSE 1 END,
         r.loss_ratio_ex_storm DESC;
