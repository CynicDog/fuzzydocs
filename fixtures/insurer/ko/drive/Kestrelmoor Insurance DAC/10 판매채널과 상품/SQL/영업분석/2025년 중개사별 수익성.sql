-- =====================================================================================================================
-- 2025년 중개사별 수익성: 중개사·보종별 손해율과 수수료율, 2024년 대비
--
-- 목적      Kevin Lally 영업총괄의 연간 중개사 점검(2026년 2월)용. 중개사별·보종별 경과보험료, 발생손해액, 손해율,
--           수수료율과 같은 항목의 2024년 수치, 당사 사업비를 빼기 전에 남는 마진. 확정 연말 수치인
--           gold.broker_performance를 기준으로 하고, 중개사 원장에서 이름·상태·업무협약 개시일을, silver.policy에서
--           2026년으로 넘어가는 유지계약을 가져온다.
-- 작성자    Méabh Corrigan, 영업분석 담당(Kevin Lally 영업총괄 요청)
-- 작성일    2026-01-20
-- 서버      KMDW01 (Delta 기반 Spark SQL), 읽기 전용
-- 원천      gold.broker_performance(중개사 실적), silver.broker(중개사), silver.policy(계약)
--
-- 분석 질문  보험금과 수수료를 치르고도 보종마다 마진을 남겨 주는 중개사는 어디인가, 나빠지는 중개사는 어디인가,
--           내년 계약 중 얼마가 그 중개사들에 걸려 있는가.
--
-- 변경 이력
--   2025-02-10  MC  2024년 점검용 최초 작성: 중개사별 손해율, 보종 합산.
--   2025-08-04  MC  보종별 분리, 원수보험료 기준 수수료율, 반기 실행.
--   2026-01-20  MC  2025년 연말 실행. 2024년 수치와 %p 증감 병기, 신뢰도 구간, 2026년 1월 1일 유지계약 추가.
--
-- 유의사항  - 손해율은 발생손해액 ÷ 경과보험료, 수수료율은 업무협약의 지급 기준대로 수수료 ÷ 원수보험료다. 분모가
--             달라서 "마진"은 순위를 매기는 보조 지표일 뿐 이익이 아니다.
--           - 서부와 남부의 주택보험·기업보험 중개사는 모두 2025년 발생손해액에 폭풍 페닉이 들어 있다. 2025년
--             재물보험 손해율은 폭풍을 감안해 읽는다. 중개사의 영업 지역 때문에 그 중개사가 나쁜 것은 아니다.
--           - 신뢰도: 연간 경과보험료가 250,000유로 미만이면 중개사·보종 손해율이 고액사고 한 건에 크게 움직인다.
-- =====================================================================================================================

WITH perf AS (
    SELECT bp.broker_code,
           bp.line_of_business,
           bp.year,
           bp.gross_written_premium,
           bp.earned_premium,
           bp.incurred,
           bp.commission,
           bp.policies,
           bp.incurred   / NULLIF(bp.earned_premium, 0)          AS loss_ratio,
           bp.commission / NULLIF(bp.gross_written_premium, 0)   AS commission_ratio
    FROM gold.broker_performance AS bp
    JOIN silver.broker AS b
      ON b.broker_code = bp.broker_code
    WHERE bp.year IN (2024, 2025)
),
-- 중개사별로 2026년에 넘어가는 계약: 2026년 1월 1일 현재 유효한 보험기간
live_book AS (
    SELECT p.broker_code,
           p.line_of_business,
           COUNT(*)                        AS live_terms,
           SUM(p.gross_written_premium)    AS live_gwp
    FROM silver.policy AS p
    JOIN silver.broker AS b
      ON b.broker_code = p.broker_code
    WHERE p.inception_date <= DATE'2026-01-01'
      AND p.expiry_date > DATE'2026-01-01'
    GROUP BY p.broker_code, p.line_of_business
),
yoy AS (
    SELECT f.broker_code, f.line_of_business, f.year, f.gross_written_premium, f.earned_premium, f.incurred,
           f.commission, f.policies, f.loss_ratio, f.commission_ratio,
           LAG(f.loss_ratio)       OVER (PARTITION BY f.broker_code, f.line_of_business ORDER BY f.year) AS loss_ratio_prior,
           LAG(f.commission_ratio) OVER (PARTITION BY f.broker_code, f.line_of_business ORDER BY f.year) AS commission_ratio_prior,
           SUM(f.earned_premium)   OVER (PARTITION BY f.line_of_business, f.year)                        AS line_earned
    FROM perf AS f
)
SELECT y.broker_code,
       b.broker_name,
       b.country_code,
       b.status,
       b.agreement_start,
       y.line_of_business,
       y.policies,
       y.gross_written_premium,
       y.earned_premium,
       y.incurred,
       y.commission,
       round(100 * y.loss_ratio, 1)                                          AS loss_ratio_pct,
       round(100 * y.commission_ratio, 1)                                    AS commission_ratio_pct,
       round(100 * (1 - y.loss_ratio - y.commission_ratio), 1)               AS margin_before_expenses_pct,
       round(100 * (y.loss_ratio - y.loss_ratio_prior), 1)                   AS loss_ratio_change_pts,
       round(100 * (y.commission_ratio - y.commission_ratio_prior), 1)       AS commission_ratio_change_pts,
       round(100 * y.earned_premium / NULLIF(y.line_earned, 0), 1)           AS share_of_line_earned_pct,
       RANK() OVER (PARTITION BY y.line_of_business ORDER BY y.earned_premium DESC) AS rank_in_line,
       lb.live_terms,
       lb.live_gwp,
       CASE WHEN y.earned_premium < 250000                                   THEN 'LOW CREDIBILITY'
            WHEN y.loss_ratio + y.commission_ratio > 1.0                     THEN 'LOSS-MAKING'
            WHEN y.loss_ratio - y.loss_ratio_prior > 0.10                    THEN 'DETERIORATING'
            WHEN y.loss_ratio + y.commission_ratio < 0.75                    THEN 'STRONG'
            ELSE 'WITHIN APPETITE' END                                       AS review_band
FROM yoy AS y
JOIN silver.broker AS b
  ON b.broker_code = y.broker_code
LEFT JOIN live_book AS lb
  ON lb.broker_code = y.broker_code
 AND lb.line_of_business = y.line_of_business
WHERE y.year = 2025
ORDER BY y.line_of_business, y.earned_premium DESC;

-- 2. 점검 안건용 중개사당 한 줄, 보종 합산: 경과보험료 가중 비율
SELECT b.broker_code,
       b.broker_name,
       COUNT(DISTINCT bp.line_of_business)                                   AS lines_written,
       SUM(bp.earned_premium)                                                AS earned_premium,
       round(100 * SUM(bp.incurred) / NULLIF(SUM(bp.earned_premium), 0), 1)  AS loss_ratio_pct,
       round(100 * SUM(bp.commission) / NULLIF(SUM(bp.gross_written_premium), 0), 1) AS commission_ratio_pct,
       round(100 * SUM(bp.earned_premium) / SUM(SUM(bp.earned_premium)) OVER (), 1)  AS share_of_broker_earned_pct
FROM silver.broker AS b
JOIN gold.broker_performance AS bp
  ON bp.broker_code = b.broker_code
WHERE bp.year = 2025
GROUP BY b.broker_code, b.broker_name
ORDER BY 4 DESC;
