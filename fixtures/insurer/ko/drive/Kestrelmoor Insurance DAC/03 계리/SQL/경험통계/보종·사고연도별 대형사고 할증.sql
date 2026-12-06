-- =====================================================================================================================
-- Kestrelmoor 레이크하우스(KMDW01): 25만 유로 이상 사고가 발생손해액에서 차지하는 비중, 보종·사고연도별
--
-- 목적      2026년 기술요율의 대형사고 할증. 보종·사고연도별로 gold.large_claims 사고가 원수 발생손해액에서 차지하는
--           비중, 그중 25만 유로 기준금액을 넘는 부분, 그리고 둘을 경과 익스포저 1년당으로 환산한 값. 일반손해
--           요율은 기준금액에서 절단한 사고로 만들고 할증은 장기 평균으로 더하므로, 한 해 실적이 나빠도 요율이
--           출렁이지 않는다.
-- 작성자    Sinéad Galvin, 요율 분석 담당(Dr Yusuf Adeyemi 요율팀장 요청)
-- 작성일    2025-10-14
-- 서버      KMDW01 (Delta 기반 Spark SQL), 요율 워크스페이스
-- 원천      gold.large_claims(대형사고 목록), silver.claim(사고 기본), silver.claim_financial(사고별 금액,
--           2025-09-30 월말 기준), gold.earned_exposure(월별 경과 익스포저)
--
-- 분석 질문  보종별 보험금 원가 가운데 대형사고 몫은 얼마이고, 그 비중은 해마다 얼마나 흔들리는가. 할증이 가장 큰
--           보종은 기업재산보험과 중소기업 배상책임보험이며, 적하보험의 2025년은 사고 한 건이 좌우한다.
--
-- 방법      - 대형사고 여부는 gold.large_claims(최근 재구축 시점 발생손해액 25만 유로 이상)로 가리되, 발생손해액은
--             다른 사고와 똑같이 2025년 9월 30일 silver.claim_financial에서 가져와 한 평가 시점에서 비중이 맞게 한다.
--           - 할증은 대형사고 전액이 아니라 기준금액 초과분. 대형사고의 처음 25만 유로는 이미 절단된 일반손해 원가에
--             들어 있다.
--           - 경과 익스포저 1년당 금액으로 내어 경험손해원가에 바로 더할 수 있게 한다. 보험료 대비 비중으로 하면 요율
--             변경에 따라 왜곡된다.
--           - 사건 사고는 따로 본다. 폭풍 페닉(Storm Fennick)은 자연재해 할증 대상이다. 로테르담항 컨테이너 화재는
--             이 할증이 다루는 단일 위험의 대형 손해이므로 여기서 표시한다.
--           - 할증은 2021~2024년 평균. 2025년은 싣되 아직 미성숙하다.
--
-- 변경 이력
--   2024-10-08  SG  최초 작성. 기준금액 10만 유로, 자동차·기업재산.
--   2025-10-14  SG  gold.large_claims에 맞춰 기준금액 25만 유로로 변경, 전 보종, 초과분 할증, 장기 평균.
--
-- 유의사항  자동차보험 대인 대형사고는 여러 해에 걸쳐 진전한다. 지금 18만 유로인 2023년 사고가 나중에 목록에 들어올
--           수 있어, 최근 연도의 비중은 과소평가된다. 기준금액 아래로 내려간 사고는 다음 재구축 때
--           gold.large_claims에서 빠지지만, 그때까지는 올해 집계에 남는다.
-- =====================================================================================================================

WITH claims AS (
    SELECT c.line_of_business,
           year(c.occurrence_date)                                                      AS accident_year,
           COUNT(*)                                                                     AS claims,
           SUM(f.incurred)                                                              AS incurred,
           SUM(CASE WHEN lc.claim_number IS NOT NULL THEN 1 ELSE 0 END)                 AS large_claims,
           SUM(CASE WHEN lc.claim_number IS NOT NULL THEN f.incurred ELSE 0 END)        AS large_incurred,
           SUM(CASE WHEN lc.claim_number IS NOT NULL THEN greatest(f.incurred - 250000, 0) ELSE 0 END) AS excess_incurred,
           MAX(CASE WHEN c.event_code = 'RTM-CONTAINER-FIRE' THEN f.incurred END)       AS container_fire_incurred,
           MAX(f.incurred)                                                              AS largest_claim
    FROM silver.claim AS c
    JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date   = DATE '2025-09-30'
    LEFT JOIN gold.large_claims AS lc
      ON lc.claim_number = c.claim_number
    WHERE c.occurrence_date >= DATE '2021-01-01' AND c.occurrence_date <= DATE '2025-09-30'
      AND COALESCE(c.event_code, '') <> 'STORM-FENNICK'
    GROUP BY c.line_of_business, year(c.occurrence_date)
),
exposure AS (
    SELECT e.line_of_business,
           year(e.month)                                                                AS accident_year,
           SUM(e.earned_exposure_years)                                                 AS earned_exposure_years
    FROM gold.earned_exposure AS e
    WHERE e.month >= DATE '2021-01-01' AND e.month < DATE '2025-10-01'
    GROUP BY e.line_of_business, year(e.month)
),
by_year AS (
    SELECT k.line_of_business, k.accident_year, k.claims, k.large_claims, k.incurred, k.large_incurred,
           k.excess_incurred, k.container_fire_incurred, k.largest_claim, x.earned_exposure_years,
           k.large_incurred / NULLIF(k.incurred, 0)                                     AS large_share,
           k.excess_incurred / NULLIF(k.incurred - k.excess_incurred, 0)                AS excess_loading_on_capped,
           k.excess_incurred / x.earned_exposure_years                                  AS excess_per_exposure_year
    FROM claims AS k
    JOIN exposure AS x
      ON x.line_of_business = k.line_of_business
     AND x.accident_year    = k.accident_year
)
SELECT line_of_business,
       accident_year,
       claims,
       large_claims,
       ROUND(incurred, 0)                                                               AS incurred,
       ROUND(large_share, 4)                                                            AS large_share_of_incurred,
       ROUND(excess_loading_on_capped, 4)                                               AS excess_loading_on_capped,
       ROUND(excess_per_exposure_year, 2)                                               AS excess_per_exposure_year,
       ROUND(largest_claim, 0)                                                          AS largest_claim,
       CASE WHEN container_fire_incurred IS NOT NULL THEN 'Includes the Rotterdam container fire' ELSE '' END AS note,
       -- 장기 할증: 2021~2024년 통합(합계 ÷ 합계)과 연도 간 변동(표준편차)
       ROUND(SUM(CASE WHEN accident_year <= 2024 THEN excess_incurred END) OVER (PARTITION BY line_of_business)
             / SUM(CASE WHEN accident_year <= 2024 THEN incurred - excess_incurred END)
                 OVER (PARTITION BY line_of_business), 4)                               AS long_run_excess_loading,
       ROUND(stddev_samp(CASE WHEN accident_year <= 2024 THEN excess_loading_on_capped END)
               OVER (PARTITION BY line_of_business), 4)                                 AS loading_std_dev
FROM by_year
ORDER BY line_of_business, accident_year;
