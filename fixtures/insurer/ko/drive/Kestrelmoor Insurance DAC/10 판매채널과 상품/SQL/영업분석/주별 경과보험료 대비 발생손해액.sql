-- =====================================================================================================================
-- 주·보종별 경과보험료 대비 발생손해액, 2025 사고연도, 2025년 12월 31일 기준
--
-- 목적      요율팀의 주별 상대도는 2023년 데이터로 마지막 산출했다. 2026년 주택·자동차보험 요율 검토에 앞서 2025년
--           경과보험료 기준 주별 손해율을 낸다. 폭풍 페닉 포함·제외, 고액사고를 gold.large_claims 기준 금액으로 잘라
--           화재 한 건이 작은 주의 수치를 흔들지 않게 하고, 지역 기준을 두 가지로 본다. 경과보험료는 계약자의 주에,
--           사고는 손해가 난 주에 기록되기 때문이다.
-- 작성자    Tadhg Conneely, 고객분석 담당
-- 작성일    2026-01-19
-- 서버      KMDW01 (Delta 기반 Spark SQL), 읽기 전용
-- 원천      gold.earned_exposure(경과 위험노출), gold.large_claims(고액사고), silver.claim(사고),
--           silver.claim_financial(사고별 금액)
--
-- 분석 질문  폭풍과 고액사고를 걷어내면 보험료로 사고를 감당하는 주와 그렇지 못한 주는 어디인가.
--
-- 변경 이력
--   2025-07-28  TC  최초 작성(반기): 사고 발생 주 기준 발생손해액 ÷ 주별 경과보험료.
--   2025-10-20  TC  사고를 해당 보험기간·사고월의 경과 위험노출 행에 붙여 양쪽이 같은 주를 쓰게 함. 비교용으로 손해
--                   발생 주 기준도 병기.
--   2026-01-19  TC  연말 실행. 고액사고 250,000유로로 상한 적용, 폭풍 제외, 위험노출 기준 사고빈도.
--
-- 유의사항  - 사고는 보험기간과 사고월(사고일이 속한 달이 위험노출 월)로 gold.earned_exposure에 붙인다. 그 달에
--             위험노출 행이 없는 보험기간의 사고(대부분 중도 해지 후 사고)는 위험노출 기준에서 빠지고 미배정
--             건수(unplaced)로 센다.
--           - 발생손해액은 2025년 12월 31일 월말 기준 개별추산액만이며 IBNR은 없다.
--           - 적하보험(네덜란드 지점)은 주 구분이 없어 뺀다.
-- =====================================================================================================================

WITH earned AS (
    SELECT e.county, e.line_of_business,
           SUM(e.earned_premium)          AS earned_premium,
           SUM(e.earned_exposure_years)   AS exposure_years
    FROM gold.earned_exposure AS e
    WHERE e.month >= DATE'2025-01-01' AND e.month < DATE'2026-01-01'
      AND e.line_of_business <> 'MAR'
    GROUP BY e.county, e.line_of_business
),
claims AS (
    SELECT c.claim_number,
           c.line_of_business,
           c.county                                                   AS loss_county,
           e.county                                                   AS exposure_county,
           f.incurred,
           CASE WHEN lc.claim_number IS NOT NULL THEN least(f.incurred, 250000) ELSE f.incurred END AS incurred_capped,
           COALESCE(c.event_code, '') = 'STORM-FENNICK'               AS storm
    FROM silver.claim AS c
    JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date = DATE'2025-12-31'
    LEFT JOIN gold.earned_exposure AS e
      ON e.policy_number = c.policy_number
     AND e.term_seq = c.term_seq
     AND e.month = trunc(c.occurrence_date, 'MM')
    LEFT JOIN gold.large_claims AS lc
      ON lc.claim_number = c.claim_number
    WHERE c.occurrence_date >= DATE'2025-01-01' AND c.occurrence_date < DATE'2026-01-01'
      AND c.line_of_business <> 'MAR'
),
on_exposure AS (
    SELECT cl.exposure_county AS county, cl.line_of_business,
           COUNT(*)                                                               AS claims,
           SUM(CASE WHEN NOT cl.storm THEN 1 ELSE 0 END)                          AS claims_ex_storm,
           SUM(cl.incurred)                                                       AS incurred,
           SUM(CASE WHEN NOT cl.storm THEN cl.incurred_capped ELSE 0 END)         AS incurred_ex_storm_capped
    FROM claims AS cl
    WHERE cl.exposure_county IS NOT NULL
    GROUP BY cl.exposure_county, cl.line_of_business
),
on_loss AS (
    SELECT cl.loss_county AS county, cl.line_of_business,
           SUM(cl.incurred)                                                       AS incurred_loss_basis,
           SUM(CASE WHEN cl.exposure_county IS NULL THEN 1 ELSE 0 END)            AS unplaced_claims
    FROM claims AS cl
    GROUP BY cl.loss_county, cl.line_of_business
)
SELECT ea.county,
       ea.line_of_business,
       round(ea.exposure_years, 1)                                                AS exposure_years,
       ea.earned_premium,
       ox.claims,
       ox.incurred,
       round(100 * ox.incurred / NULLIF(ea.earned_premium, 0), 1)                 AS loss_ratio_pct,
       round(100 * ox.incurred_ex_storm_capped / NULLIF(ea.earned_premium, 0), 1) AS loss_ratio_ex_storm_capped_pct,
       round(100 * ox.claims_ex_storm / NULLIF(ea.exposure_years, 0), 2)          AS frequency_ex_storm_per_100,
       ol.incurred_loss_basis,
       round(100 * ol.incurred_loss_basis / NULLIF(ea.earned_premium, 0), 1)      AS loss_ratio_loss_county_pct,
       ol.unplaced_claims,
       -- 폭풍 제외·상한 적용 손해율의 보종 전체 대비 비율: 요율팀이 비교할 상대도
       round((ox.incurred_ex_storm_capped / NULLIF(ea.earned_premium, 0))
             / NULLIF(SUM(ox.incurred_ex_storm_capped) OVER (PARTITION BY ea.line_of_business)
                      / SUM(ea.earned_premium) OVER (PARTITION BY ea.line_of_business), 0), 2) AS relativity_to_line,
       DENSE_RANK() OVER (PARTITION BY ea.line_of_business
                          ORDER BY ox.incurred_ex_storm_capped / NULLIF(ea.earned_premium, 0) DESC) AS rank_in_line
FROM earned AS ea
LEFT JOIN on_exposure AS ox
  ON ox.county = ea.county
 AND ox.line_of_business = ea.line_of_business
LEFT JOIN on_loss AS ol
  ON ol.county = ea.county
 AND ol.line_of_business = ea.line_of_business
ORDER BY ea.line_of_business, rank_in_line;
