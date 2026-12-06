-- =====================================================================================================================
-- 직판과 중개 채널 비교, 2025년 1월~11월 30일: 보종별 합산비율 대용지표
--
-- 목적      2026년 사업계획 논의(이사회, 2025년 12월 11일)의 쟁점은 개인용 자동차보험과 주택보험을 직판 채널에서 더
--           밀 것인가다. 재무의 합산비율은 채널별로 나뉘지 않으므로 레이크하우스에서 대용지표를 만든다. 경과보험료
--           기준 손해율, 원수보험료 기준 수수료율, 그리고 직판 계약에는 수수료에 잡히지 않는 모집비용(마케팅,
--           비교사이트 수수료)을 아래 사업계획 가정치로 더한다. 채널 간 순위 비교용이며 실적을 다시 산출하는 것이
--           아니다.
-- 작성자    Lorcan Hegarty, 대표이사실 전략기획 담당
-- 작성일    2025-12-02
-- 서버      KMDW01 (Delta 기반 Spark SQL), 읽기 전용
-- 원천      silver.policy(계약), silver.broker(중개사), silver.premium_transaction(보험료 거래), silver.claim(사고),
--           silver.claim_financial(사고별 금액), gold.earned_exposure(경과 위험노출)
--
-- 분석 질문  두 채널로 모두 파는 보종에서 보험금, 수수료, 직판 모집비용을 다 넣으면 보험료 1유로당 비용이 덜 드는
--           채널은 어느 쪽인가.
--
-- 변경 이력
--   2025-10-01  LH  최초 작성: 채널별 손해율, 자동차·주택보험, 사고월 1월~8월.
--   2025-12-02  LH  11월 30일까지로 확대. 수수료는 보험료 거래에서, 직판 모집비·관리비 부가율은 사업계획 가정치에서
--                   가져옴. 폭풍 페닉 포함·제외 병기, 네덜란드 중개사 제외.
--
-- 유의사항  - 직판 모집비 원수보험료의 7%(자동차), 9%(주택), 관리비 두 채널 모두 11%는 사업계획 가정치이며 실측
--             비용이 아니다. 바꿀 때는 loadings CTE에서만 바꾼다.
--           - 손해율은 2025년 1월~11월 사고월 기준 발생손해액을 같은 달의 경과보험료로 나눈 것이다. 발생손해액은
--             11월 30일 월말 기준이고 IBNR이 없어 두 채널 모두 똑같이 좋게 나온다.
--           - 기업보험 보종은 중개 채널뿐이라 비교용이 아니라 규모 참고용으로 보인다.
-- =====================================================================================================================

WITH loadings AS (
    SELECT 'MOT' AS line_of_business, 0.07 AS direct_acquisition, 0.11 AS admin UNION ALL
    SELECT 'HHD', 0.09, 0.11 UNION ALL
    SELECT 'COM', 0.00, 0.11 UNION ALL
    SELECT 'LIA', 0.00, 0.11
),
term AS (
    -- 채널을 붙인 아일랜드 보험기간: 중개사가 있으면 중개 계약
    SELECT p.policy_number, p.term_seq, p.line_of_business,
           CASE WHEN p.broker_code IS NULL THEN 'DIRECT' ELSE 'BROKER' END AS channel
    FROM silver.policy AS p
    LEFT JOIN silver.broker AS b
      ON b.broker_code = p.broker_code
    WHERE p.line_of_business IN ('MOT', 'HHD', 'COM', 'LIA')
      AND COALESCE(b.country_code, 'IE') = 'IE'
),
written AS (
    SELECT t.channel, t.line_of_business,
           SUM(x.gross_written_premium)  AS gwp,
           SUM(x.commission)             AS commission
    FROM silver.premium_transaction AS x
    JOIN term AS t
      ON t.policy_number = x.policy_number
     AND t.term_seq = x.term_seq
    WHERE x.transaction_date >= DATE'2025-01-01' AND x.transaction_date < DATE'2025-12-01'
    GROUP BY t.channel, t.line_of_business
),
earned AS (
    SELECT t.channel, t.line_of_business, SUM(e.earned_premium) AS earned_premium
    FROM gold.earned_exposure AS e
    JOIN term AS t
      ON t.policy_number = e.policy_number
     AND t.term_seq = e.term_seq
    WHERE e.month >= DATE'2025-01-01' AND e.month < DATE'2025-12-01'
    GROUP BY t.channel, t.line_of_business
),
incurred AS (
    SELECT t.channel, t.line_of_business,
           SUM(f.incurred)                                                              AS incurred,
           SUM(CASE WHEN COALESCE(c.event_code, '') <> 'STORM-FENNICK' THEN f.incurred ELSE 0 END) AS incurred_ex_storm
    FROM silver.claim AS c
    JOIN term AS t
      ON t.policy_number = c.policy_number
     AND t.term_seq = c.term_seq
    JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date = DATE'2025-11-30'
    WHERE c.occurrence_date >= DATE'2025-01-01' AND c.occurrence_date < DATE'2025-12-01'
    GROUP BY t.channel, t.line_of_business
),
ratios AS (
    SELECT w.line_of_business, w.channel, w.gwp, ea.earned_premium, i.incurred, i.incurred_ex_storm, w.commission,
           i.incurred / NULLIF(ea.earned_premium, 0)                                   AS loss_ratio,
           i.incurred_ex_storm / NULLIF(ea.earned_premium, 0)                          AS loss_ratio_ex_storm,
           w.commission / NULLIF(w.gwp, 0)                                             AS commission_ratio,
           CASE WHEN w.channel = 'DIRECT' THEN l.direct_acquisition ELSE 0 END         AS direct_acquisition_ratio,
           l.admin                                                                     AS admin_ratio
    FROM written AS w
    JOIN earned AS ea   ON ea.channel = w.channel AND ea.line_of_business = w.line_of_business
    LEFT JOIN incurred AS i ON i.channel = w.channel AND i.line_of_business = w.line_of_business
    JOIN loadings AS l  ON l.line_of_business = w.line_of_business
)
SELECT r.line_of_business,
       r.channel,
       r.gwp,
       r.earned_premium,
       r.incurred,
       round(100 * r.loss_ratio, 1)                                                    AS loss_ratio_pct,
       round(100 * r.loss_ratio_ex_storm, 1)                                           AS loss_ratio_ex_storm_pct,
       round(100 * r.commission_ratio, 1)                                              AS commission_ratio_pct,
       round(100 * r.direct_acquisition_ratio, 1)                                      AS direct_acquisition_pct,
       round(100 * (r.loss_ratio + r.commission_ratio + r.direct_acquisition_ratio + r.admin_ratio), 1) AS combined_proxy_pct,
       round(100 * (r.loss_ratio_ex_storm + r.commission_ratio + r.direct_acquisition_ratio + r.admin_ratio), 1) AS combined_proxy_ex_storm_pct,
       -- 폭풍 제외 기준으로 같은 보종의 다른 채널보다 낮으면(음수) 우위, 높으면 열위인 %p
       round(100 * ((r.loss_ratio_ex_storm + r.commission_ratio + r.direct_acquisition_ratio)
                    - (SUM(r.loss_ratio_ex_storm + r.commission_ratio + r.direct_acquisition_ratio)
                           OVER (PARTITION BY r.line_of_business)
                       - (r.loss_ratio_ex_storm + r.commission_ratio + r.direct_acquisition_ratio))), 1) AS pts_vs_other_channel,
       round(100 * r.gwp / SUM(r.gwp) OVER (PARTITION BY r.line_of_business), 1)       AS channel_share_of_line_pct
FROM ratios AS r
ORDER BY r.line_of_business, r.channel;
