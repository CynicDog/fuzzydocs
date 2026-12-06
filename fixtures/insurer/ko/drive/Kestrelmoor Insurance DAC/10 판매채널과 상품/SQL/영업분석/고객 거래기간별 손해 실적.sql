-- =====================================================================================================================
-- 고객 거래기간 구간별 손해 실적, 2025년 1월~11월 30일(역년 기준)
--
-- 목적      갱신 요율 검토에서 오래 거래한 고객이 정말 더 좋은 위험인지, 아니면 조용한 주에 사는 나이 든 운전자라서
--           그렇게 보일 뿐인지를 묻는다. 경과 위험노출 기준 사고빈도, 사고심도, 손해율을 보종별·보험기간 개시 시점의
--           거래기간별로 보고, 자동차보험은 최연소 운전자 연령으로 한 번 더 나눠 연령 효과를 뺀 거래기간 효과를 읽게
--           한다.
-- 작성자    Tadhg Conneely, 고객분석 담당(Fionnuala Ward 팀장과 요율 검토 요청)
-- 작성일    2025-12-08
-- 서버      KMDW01 (Delta 기반 Spark SQL), 읽기 전용
-- 원천      silver.customer(고객), silver.policy(계약), silver.vehicle(차량), silver.claim(사고),
--           silver.claim_financial(사고별 금액), gold.earned_exposure(경과 위험노출)
--
-- 분석 질문  5년 이상 거래한 고객은 신규 고객보다 사고가 덜 나고 덜 비싼가. 보종별로, 자동차보험은 운전자 연령을
--           같게 놓고 볼 때도 그런가.
--
-- 변경 이력
--   2025-08-11  TC  최초 작성: 거래기간 구간별 고객당 사고빈도, 위험노출 미반영.
--   2025-12-08  TC  계약 건수 대신 gold.earned_exposure의 경과 위험노출 사용, silver.claim_financial의 11월 30일 기준
--                   발생손해액, 자동차보험 최연소 운전자 연령 구분, 재물보험 사고빈도에서 폭풍 페닉 제외(거래기간이
--                   아니라 날씨 문제).
--
-- 유의사항  - 거래기간은 silver.customer.customer_since부터 보험기간 개시일까지의 연수다. 그래서 한 고객이 한 해 안에서
--             두 구간에 걸칠 수 있다. customer_since는 기존 시스템의 최초 계약일이며, Larch에만 있는 고객은 Larch
--             party 생성일부터 센다.
--           - 위험노출은 2025년 1월~11월, 사고도 같은 달의 사고일 기준. 발생손해액은 11월 30일 월말 기준이라 연말에
--             가까운 사고는 모든 구간에서 똑같이 덜 진전되어 있다.
--           - 위험노출이 200년 미만인 구간은 보여 주되 해석하지 않는다.
-- =====================================================================================================================

WITH term AS (
    SELECT p.policy_number, p.term_seq, p.line_of_business,
           CAST(floor(months_between(p.inception_date, cu.customer_since) / 12) AS INT) AS tenure_years,
           v.youngest_driver_age
    FROM silver.policy AS p
    JOIN silver.customer AS cu
      ON cu.customer_id = p.customer_id
    LEFT JOIN silver.vehicle AS v
      ON v.policy_number = p.policy_number
     AND v.term_seq = p.term_seq
),
exposure AS (
    SELECT e.policy_number, e.term_seq,
           SUM(e.earned_exposure_years) AS exposure_years,
           SUM(e.earned_premium)        AS earned_premium
    FROM gold.earned_exposure AS e
    WHERE e.month >= DATE'2025-01-01' AND e.month < DATE'2025-12-01'
    GROUP BY e.policy_number, e.term_seq
),
claims AS (
    SELECT c.policy_number, c.term_seq,
           SUM(CASE WHEN COALESCE(c.event_code, '') <> 'STORM-FENNICK' THEN 1 ELSE 0 END)          AS claims_ex_cat,
           SUM(CASE WHEN COALESCE(c.event_code, '') <> 'STORM-FENNICK' THEN f.incurred ELSE 0 END) AS incurred_ex_cat,
           SUM(f.incurred)                                                                        AS incurred_all
    FROM silver.claim AS c
    JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date = DATE'2025-11-30'
    WHERE c.occurrence_date >= DATE'2025-01-01' AND c.occurrence_date < DATE'2025-12-01'
    GROUP BY c.policy_number, c.term_seq
),
banded AS (
    SELECT t.line_of_business,
           CASE WHEN t.tenure_years < 1  THEN '1: under 1 year'
                WHEN t.tenure_years < 3  THEN '2: 1-2 years'
                WHEN t.tenure_years < 5  THEN '3: 3-4 years'
                WHEN t.tenure_years < 10 THEN '4: 5-9 years'
                ELSE '5: 10+ years' END                                         AS tenure_band,
           CASE WHEN t.line_of_business <> 'MOT'   THEN 'n/a'
                WHEN t.youngest_driver_age < 25    THEN 'under 25'
                WHEN t.youngest_driver_age < 40    THEN '25-39'
                WHEN t.youngest_driver_age < 60    THEN '40-59'
                ELSE '60+' END                                               AS driver_age_band,
           x.exposure_years, x.earned_premium,
           COALESCE(k.claims_ex_cat, 0)   AS claims_ex_cat,
           COALESCE(k.incurred_ex_cat, 0) AS incurred_ex_cat,
           COALESCE(k.incurred_all, 0)    AS incurred_all
    FROM term AS t
    JOIN exposure AS x
      ON x.policy_number = t.policy_number AND x.term_seq = t.term_seq
    LEFT JOIN claims AS k
      ON k.policy_number = t.policy_number AND k.term_seq = t.term_seq
)
SELECT b.line_of_business,
       b.driver_age_band,
       b.tenure_band,
       round(SUM(b.exposure_years), 1)                                              AS exposure_years,
       SUM(b.claims_ex_cat)                                                         AS claims_ex_cat,
       round(100 * SUM(b.claims_ex_cat) / NULLIF(SUM(b.exposure_years), 0), 2)      AS frequency_per_100,
       round(SUM(b.incurred_ex_cat) / NULLIF(SUM(b.claims_ex_cat), 0), 0)           AS severity,
       round(SUM(b.incurred_ex_cat) / NULLIF(SUM(b.exposure_years), 0), 2)          AS loss_cost_per_year,
       round(100 * SUM(b.incurred_all) / NULLIF(SUM(b.earned_premium), 0), 1)       AS loss_ratio_incl_cat_pct,
       -- 같은 보종·운전자 연령에서 1년 미만 구간 대비 사고빈도: 1보다 작으면 더 좋음
       round((SUM(b.claims_ex_cat) / NULLIF(SUM(b.exposure_years), 0))
             / NULLIF(first_value(SUM(b.claims_ex_cat) / NULLIF(SUM(b.exposure_years), 0))
                      OVER (PARTITION BY b.line_of_business, b.driver_age_band ORDER BY b.tenure_band), 0), 2)
                                                                                    AS frequency_relativity,
       CASE WHEN SUM(b.exposure_years) < 200 THEN 'THIN' ELSE 'READ' END            AS credibility
FROM banded AS b
GROUP BY b.line_of_business, b.driver_age_band, b.tenure_band
ORDER BY b.line_of_business, b.driver_age_band, b.tenure_band;
