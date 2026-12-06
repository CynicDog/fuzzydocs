-- =====================================================================================================================
-- Kestrelmoor 레이크하우스(KMDW01): gold.earned_exposure와 silver.premium_transaction 대사, 2025 회계연도
--
-- 목적      결산 경험통계가 gold.earned_exposure(월별 경과 익스포저)를 분모로 쓰기 전에, 그 2025년 경과보험료가
--           보험료 거래를 계약기간에 일할로 펼쳐 경과시킨 금액과 같은지 보종별·계약기간별로 확인한다. 아울러
--           silver.policy의 계약기간별 원수보험료가 거래 합계와 같은지 본다. 재무의 보험수익은 원장 수치이고, 여기서
--           보는 것은 레이크하우스 안의 정합성이다. 계리 작업에 필요한 것은 이쪽이다.
-- 작성자    Sinéad Galvin, 요율 분석 담당(Dr Yusuf Adeyemi 요율팀장 요청)
-- 작성일    2026-01-07
-- 서버      KMDW01 (Delta 기반 Spark SQL), 요율 워크스페이스
-- 원천      gold.earned_exposure, silver.premium_transaction(보험료 거래), silver.policy(증권)
--
-- 분석 질문  빈도와 손해율의 분모가 실제로 인수한 보험료에 근거하는가. 경과 작업이 놓친 중도 배서나 해지는 경과보험료가
--           거래 기준 금액과 다른 계약기간으로 드러난다.
--
-- 방법      - 거래(신계약, 갱신, 중도 배서, 해지)마다 효력일부터 계약기간 종기까지 고르게 경과시키고, 그중 2025년에
--             속한 부분을 2025년 경과분으로 본다. 해지는 음(-)의 거래로, 남은 기간을 같은 방식으로 되돌린다.
--           - 월할이 아니라 일할(1/365). 경과 작업이 일 단위이므로, 월 단위로 검증하면 월중에 시작한 계약기간마다
--             차이가 난다.
--           - 허용오차는 월별 배분의 반올림을 감안해 계약기간당 1유로. 이를 넘는 건은 금액이 큰 순으로 나열한다.
--           - 원수보험료 검증: silver.policy.gross_written_premium과 해당 계약기간 거래 합계를 비교.
--
-- 변경 이력
--   2025-04-08  SG  Larch 1차 이관 이후 2025년 1분기 자동차보험만 대상으로 최초 작성.
--   2026-01-07  SG  2025 회계연도 전 보종, 원수보험료 검증, 계약기간 단위 차이 목록 추가.
--
-- 유의사항  Larch로 이관된 계약기간은 레거시 거래를 키만 바꿔 싣는다. 연중에 이관된 계약기간은 이력이 두 원천
--           시스템에 모두 있지만 silver에는 한 번만 있다. 보험부과금(levy)은 보험료가 아니므로 제외.
-- =====================================================================================================================

WITH txn_earned AS (
    SELECT p.policy_number,
           p.term_seq,
           p.line_of_business,
           p.source_system,
           MAX(p.gross_written_premium)                                                      AS policy_gwp,
           SUM(t.gross_written_premium)                                                      AS transactions_gwp,
           SUM(t.gross_written_premium
               * greatest(0, datediff(least(p.expiry_date, DATE '2026-01-01'),
                                      greatest(t.effective_date, DATE '2025-01-01')))
               / NULLIF(datediff(p.expiry_date, t.effective_date), 0))                       AS transactions_earned_2025,
           SUM(CASE WHEN t.transaction_type = 'MA' THEN 1 ELSE 0 END)                        AS adjustments,
           SUM(CASE WHEN t.transaction_type = 'CN' THEN 1 ELSE 0 END)                        AS cancellations
    FROM silver.premium_transaction AS t
    JOIN silver.policy AS p
      ON p.policy_number = t.policy_number
     AND p.term_seq      = t.term_seq
    WHERE p.expiry_date > DATE '2025-01-01'
      AND p.inception_date < DATE '2026-01-01'
    GROUP BY p.policy_number, p.term_seq, p.line_of_business, p.source_system
),
lake_earned AS (
    SELECT e.policy_number, e.term_seq,
           SUM(e.earned_premium)                                                             AS earned_premium_2025,
           SUM(e.earned_exposure_years)                                                      AS earned_exposure_2025
    FROM gold.earned_exposure AS e
    WHERE e.month >= DATE '2025-01-01' AND e.month < DATE '2026-01-01'
    GROUP BY e.policy_number, e.term_seq
),
terms AS (
    SELECT x.policy_number, x.term_seq, x.line_of_business, x.source_system, x.adjustments, x.cancellations,
           x.policy_gwp, x.transactions_gwp, x.transactions_earned_2025,
           COALESCE(l.earned_premium_2025, 0)                                                AS lake_earned_2025,
           COALESCE(l.earned_premium_2025, 0) - x.transactions_earned_2025                   AS earned_difference,
           x.policy_gwp - x.transactions_gwp                                                 AS written_difference
    FROM txn_earned AS x
    LEFT JOIN lake_earned AS l
      ON l.policy_number = x.policy_number
     AND l.term_seq      = x.term_seq
)
-- 1. 보종·원천시스템별 합계와 차이 나는 계약기간 수
SELECT line_of_business,
       source_system,
       COUNT(*)                                                                              AS terms,
       ROUND(SUM(transactions_earned_2025), 0)                                               AS transactions_earned_2025,
       ROUND(SUM(lake_earned_2025), 0)                                                       AS lake_earned_2025,
       ROUND(SUM(earned_difference), 0)                                                      AS earned_difference,
       ROUND(SUM(earned_difference) / NULLIF(SUM(transactions_earned_2025), 0), 6)           AS earned_difference_share,
       SUM(CASE WHEN abs(earned_difference) > 1 THEN 1 ELSE 0 END)                           AS earned_breaks,
       SUM(CASE WHEN abs(earned_difference) > 1 AND (adjustments > 0 OR cancellations > 0) THEN 1 ELSE 0 END)
                                                                                             AS earned_breaks_with_mta_or_cancellation,
       SUM(CASE WHEN abs(written_difference) > 1 THEN 1 ELSE 0 END)                          AS written_breaks
FROM terms
GROUP BY line_of_business, source_system
ORDER BY line_of_business, source_system;

-- 2. 익스포저 검증. 데이터 거버넌스(Shane Mullarkey 팀)가 추적할 목록으로, 2025년 경과 익스포저가 2025년 위험
--    노출 일수와 1% 넘게 다른 계약기간. 해지된 계약기간은 기간보다 익스포저가 적게 경과하는 것이 맞으며 그대로
--    보인다. 그 밖의 차이는 경과 작업의 문제이며, 보험료가 큰 순으로 정렬한다.
SELECT p.policy_number, p.term_seq, p.line_of_business, p.inception_date, p.expiry_date,
       ROUND(SUM(e.earned_premium), 2)                                                       AS lake_earned_2025,
       ROUND(MAX(p.gross_written_premium), 2)                                                AS policy_gwp,
       COUNT(DISTINCT e.month)                                                               AS months_earned_2025,
       ROUND(SUM(e.earned_exposure_years) * 365.0
             / NULLIF(datediff(least(p.expiry_date, DATE '2026-01-01'),
                               greatest(p.inception_date, DATE '2025-01-01')), 0), 4)        AS exposure_to_days_ratio,
       MAX(cn.cancelled_from)                                                                AS cancelled_from
FROM gold.earned_exposure AS e
JOIN silver.policy AS p
  ON p.policy_number = e.policy_number
 AND p.term_seq      = e.term_seq
LEFT JOIN (SELECT t.policy_number, t.term_seq, MIN(t.effective_date) AS cancelled_from
           FROM silver.premium_transaction AS t
           WHERE t.transaction_type = 'CN'
           GROUP BY t.policy_number, t.term_seq) AS cn
  ON cn.policy_number = p.policy_number
 AND cn.term_seq      = p.term_seq
WHERE e.month >= DATE '2025-01-01' AND e.month < DATE '2026-01-01'
GROUP BY p.policy_number, p.term_seq, p.line_of_business, p.inception_date, p.expiry_date
HAVING abs(SUM(e.earned_exposure_years) * 365.0
           / NULLIF(datediff(least(p.expiry_date, DATE '2026-01-01'),
                             greatest(p.inception_date, DATE '2025-01-01')), 0) - 1) > 0.01
ORDER BY MAX(p.gross_written_premium) DESC
LIMIT 200;
