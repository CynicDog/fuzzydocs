-- =====================================================================================================================
-- Kestrelmoor 레이크하우스(KMDW01): 보종·사고연도별 사고빈도와 평균 사고심도
--
-- 목적      준비금 보고서와 요율 검토의 근거가 되는 경험통계. 경과 익스포저 1,000계약연당 접수 건수, 유효사고
--           빈도, 평균 발생손해액 심도, 경험손해원가(burning cost), 경과보험료 대비 발생손해율을 보종과
--           사고연도(2021~2025)별로 낸다.
-- 작성자    Hannah Brophy, 계리 분석 담당(Dr Padraig Lennon 계리책임자 요청)
-- 작성일    2026-01-12
-- 서버      KMDW01 (Delta 기반 Spark SQL), 계리 워크스페이스
-- 원천      gold.earned_exposure(월별 경과 익스포저), silver.policy(증권), silver.claim(사고 기본),
--           silver.claim_financial(사고별 금액, 2025-12-31 월말 기준)
--
-- 분석 질문  2025년 자동차보험 보험금 원가 상승은 빈도 때문인가 심도 때문인가. 2025년 5월 요율 검토는 둘 다라고 했다.
--           모든 보종에 같은 익스포저 기준을 적용해 둘을 나누고, Dr Adeyemi 팀과 준비금팀이 같은 빈도를 인용하게
--           한다.
--
-- 방법      - 빈도의 분모는 증권 건수가 아니라 경과 익스포저. 10월에 인수한 계약은 그 사고연도에 4분의 1년만
--             경과하는데, 증권 한 건으로 세면 성장하는 보종일수록 빈도가 실제보다 낮아 보인다. 경과 익스포저는 월
--             테이블을 해당 월의 역년별로 합산하며, 이는 그 달에 난 사고가 속하는 사고연도와 같다.
--           - 심도 = 유효사고의 발생손해액(지급 + 개별추산액, 원수 기준) ÷ 유효사고 건수. 무지급 사고(면책, 취하,
--             자기부담금 이내)는 접수 빈도에는 넣지만 심도에 넣으면 심도가 희석된다.
--           - 폭풍 페닉(Storm Fennick)은 모든 보종에서 제외. 단일 사건은 자연재해 할증으로 요율과 준비금을 따로
--             잡는다. 두 번째 쿼리에서 주택보험·기업재산보험에 다시 넣어 영향을 확인한다.
--           - IBNR 미반영: 2025 사고연도는 12월 31일까지 접수된 사고만 세므로 지연 접수만큼 빈도가 낮게 나온다
--             (자동차보험 접수 건수는 해마다 진전 1년차에서 2년차로 약 5% 늘었다).
--
-- 변경 이력
--   2025-02-06  HB  2024년 결산 자료용 최초 작성. 자동차·주택, 증권 건수 기준.
--   2025-05-14  HB  gold.earned_exposure의 경과 익스포저 기준으로 변경, 요율용 유효사고 빈도 추가.
--   2026-01-12  HB  2025년 결산: 5개 보종 전체, 폭풍 포함 비교, 전년 대비 증감.
--
-- 유의사항  적하보험 익스포저는 항해 수나 신고가액이 아니라 계약연수다. 적하보험 빈도는 선적당 비율이 아니라 증권당
--           건수이며 참고로만 싣는다. silver.policy에 행이 없는 계약기간(Larch 이관 테스트 적재분)은 내부 조인에서
--           빠지며, 익스포저의 약 0.1%다.
-- =====================================================================================================================

WITH exposure AS (
    SELECT e.line_of_business,
           year(e.month)                AS accident_year,
           SUM(e.earned_exposure_years) AS earned_exposure_years,
           SUM(e.earned_premium)        AS earned_premium
    FROM gold.earned_exposure AS e
    JOIN silver.policy AS p
      ON p.policy_number = e.policy_number
     AND p.term_seq      = e.term_seq
    WHERE e.month >= DATE '2021-01-01' AND e.month < DATE '2026-01-01'
    GROUP BY e.line_of_business, year(e.month)
),
claims AS (
    SELECT c.line_of_business,
           year(c.occurrence_date)                                        AS accident_year,
           COUNT(*)                                                       AS claims_reported,
           SUM(CASE WHEN COALESCE(f.incurred, 0) > 0 THEN 1 ELSE 0 END)   AS claims_non_nil,
           SUM(COALESCE(f.incurred, 0))                                   AS incurred,
           SUM(COALESCE(f.paid_to_date, 0))                               AS paid,
           percentile_approx(CASE WHEN f.incurred > 0 THEN f.incurred END, 0.5) AS median_severity,
           percentile_approx(CASE WHEN f.incurred > 0 THEN f.incurred END, 0.9) AS p90_severity
    FROM silver.claim AS c
    LEFT JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date   = DATE '2025-12-31'
    WHERE c.occurrence_date >= DATE '2021-01-01' AND c.occurrence_date < DATE '2026-01-01'
      AND c.notification_date <= DATE '2025-12-31'
      AND COALESCE(c.event_code, '') <> 'STORM-FENNICK'
    GROUP BY c.line_of_business, year(c.occurrence_date)
)
SELECT x.line_of_business,
       x.accident_year,
       CAST(x.earned_exposure_years AS DECIMAL(14,1))                                  AS earned_exposure_years,
       COALESCE(k.claims_reported, 0)                                                  AS claims_reported,
       ROUND(1000 * COALESCE(k.claims_reported, 0) / x.earned_exposure_years, 2)       AS frequency_per_1000,
       ROUND(1000 * COALESCE(k.claims_non_nil, 0) / x.earned_exposure_years, 2)        AS non_nil_frequency_per_1000,
       ROUND(k.incurred / NULLIF(k.claims_non_nil, 0), 0)                              AS average_severity,
       ROUND(k.median_severity, 0)                                                     AS median_severity,
       ROUND(k.p90_severity, 0)                                                        AS p90_severity,
       ROUND(k.incurred / x.earned_exposure_years, 2)                                  AS burning_cost_per_exposure_year,
       ROUND(k.incurred / NULLIF(x.earned_premium, 0), 4)                              AS incurred_loss_ratio,
       ROUND(k.paid / NULLIF(k.incurred, 0), 4)                                        AS paid_to_incurred,
       -- 전년 대비 증감. 빈도 증감과 심도 증감을 곱하면 경험손해원가 증감이 된다
       ROUND(k.claims_non_nil / x.earned_exposure_years
             / lag(k.claims_non_nil / x.earned_exposure_years)
                 OVER (PARTITION BY x.line_of_business ORDER BY x.accident_year) - 1, 4)  AS non_nil_frequency_change,
       ROUND((k.incurred / NULLIF(k.claims_non_nil, 0))
             / lag(k.incurred / NULLIF(k.claims_non_nil, 0))
                 OVER (PARTITION BY x.line_of_business ORDER BY x.accident_year) - 1, 4)  AS severity_change
FROM exposure AS x
LEFT JOIN claims AS k
  ON k.line_of_business = x.line_of_business
 AND k.accident_year    = x.accident_year
ORDER BY x.line_of_business, x.accident_year;

-- 폭풍 페닉을 다시 넣은 재산 보종, 2025 사고연도만. 같은 익스포저에서 폭풍이 더한 빈도를 본다. 폭풍 사고는
-- 대부분 종결되어, 2025년 일반손해와 달리 심도가 최종손해액에 가깝다.
SELECT c.line_of_business,
       CASE WHEN c.event_code = 'STORM-FENNICK' THEN 'Storm Fennick' ELSE 'Attritional' END AS claim_group,
       COUNT(*)                                                                         AS claims_reported,
       ROUND(1000 * COUNT(*) / MAX(x.earned_exposure_years), 2)                         AS frequency_per_1000,
       ROUND(SUM(f.incurred) / NULLIF(SUM(CASE WHEN f.incurred > 0 THEN 1 ELSE 0 END), 0), 0) AS average_severity,
       ROUND(SUM(f.incurred) / MAX(x.earned_premium), 4)                                AS incurred_loss_ratio
FROM silver.claim AS c
JOIN silver.claim_financial AS f
  ON f.claim_number = c.claim_number
 AND f.as_of_date   = DATE '2025-12-31'
JOIN (SELECT e.line_of_business, SUM(e.earned_exposure_years) AS earned_exposure_years,
             SUM(e.earned_premium) AS earned_premium
      FROM gold.earned_exposure AS e
      WHERE year(e.month) = 2025 AND e.line_of_business IN ('HHD', 'COM')
      GROUP BY e.line_of_business) AS x
  ON x.line_of_business = c.line_of_business
WHERE year(c.occurrence_date) = 2025
  AND c.line_of_business IN ('HHD', 'COM')
GROUP BY c.line_of_business, CASE WHEN c.event_code = 'STORM-FENNICK' THEN 'Storm Fennick' ELSE 'Attritional' END
ORDER BY c.line_of_business, claim_group;
