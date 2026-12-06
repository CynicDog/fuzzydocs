-- =====================================================================================================================
-- Kestrelmoor 레이크하우스(KMDW01): 2025년 말 손해진전삼각형과 사고 원장의 지급보험금 대 발생손해액 비율
--
-- 목적      폭풍 제외 삼각형의 모든 셀에서 누적 지급보험금을 누적 발생손해액으로 나눈 비율을 진전연도 열 단위로
--           비교하고, 2025년 12월 31일 사고 원장에서도 폭풍 페닉(Storm Fennick) 포함·제외로 같은 비율을 낸다.
--           진전계수를 선택하기 전에 돌리는 준비금 검토용 진단.
-- 작성자    Hannah Brophy, 계리분석가(Dr Padraig Lennon 계리책임자 요청)
-- 작성일    2026-01-13
-- 서버      KMDW01 (Delta 기반 Spark SQL), 계리 작업공간
-- 원천      gold.claim_triangle(excludes_event STORM-FENNICK), silver.claim(사고 기본),
--           silver.claim_financial(사고별 손해액)
--
-- 분석 질문  개별추산액 산정이 사고연도 간에 일관된가. 같은 진전연도에서 최근 사고연도의 비율이 떨어진다면 지급이
--           느려졌거나 개별추산액을 증액한 것이다. 그러면 발생 기준 체인래더는 최근 연도를 과대평가하고, 지급
--           기준 체인래더는 과소평가한다. 9월 조직 개편 뒤로는 자동차보험 2025 사고연도 DY1 셀을 지켜봐야 한다.
--
-- 방법      - 지급·발생 삼각형은 같은 빌드에서 나오며 셀끼리 조인한다. 한 진전연도 안의 사고연도별 비율은 열을
--             따라 위아래로 읽고, 회계연도에 생긴 관행 변화는 대각선 단절로 나타난다.
--           - 열 평균은 최근 대각선을 빼고 내며, 각 셀이 열 평균과 몇 %p 차이 나는지 함께 보인다.
--           - 원장 확인은 silver.claim과 silver.claim_financial로 최근 대각선을 다시 만든다. 삼각형 빌드 자체의
--             통제(빌드 4a 단계)로 폭풍 제외 열은 이미 센트 단위까지 일치해야 한다.
--
-- 변경 이력
--   2025-01-14  HB  2024년 말 검토용 최초 작성.
--   2026-01-13  HB  2025년 말 결산. 폭풍 포함 원장 열, 열 평균과의 차이 추가.
--
-- 유의사항  지급보험금은 잔존물·구상 회수 전 금액이며 자동차보험은 회수가 늦게 들어온다. 후반 진전연도에서
--           자동차보험 비율이 1.0을 넘는 것은 회수액이 음수 추산액으로 잡힌 것이지 오류가 아니다.
-- =====================================================================================================================

WITH cells AS (
    SELECT pd.portfolio,
           pd.accident_year,
           pd.development_year,
           pd.accident_year + pd.development_year - 1                           AS calendar_year,
           pd.cumulative_amount                                                 AS paid,
           ic.cumulative_amount                                                 AS incurred,
           pd.cumulative_amount / NULLIF(ic.cumulative_amount, 0)               AS paid_to_incurred
    FROM gold.claim_triangle AS pd
    JOIN gold.claim_triangle AS ic
      ON ic.portfolio        = pd.portfolio
     AND ic.accident_year    = pd.accident_year
     AND ic.development_year = pd.development_year
     AND ic.excludes_event   = pd.excludes_event
     AND ic.basis = 'INCURRED'
    WHERE pd.basis = 'PAID'
      AND pd.excludes_event = 'STORM-FENNICK'
)
SELECT portfolio,
       accident_year,
       development_year,
       calendar_year,
       ROUND(paid, 0)                                                           AS paid,
       ROUND(incurred, 0)                                                       AS incurred,
       ROUND(paid_to_incurred, 4)                                               AS paid_to_incurred,
       ROUND(AVG(CASE WHEN calendar_year < 2025 THEN paid_to_incurred END)
               OVER (PARTITION BY portfolio, development_year), 4)              AS column_average_excl_latest,
       ROUND(100 * (paid_to_incurred
                    - AVG(CASE WHEN calendar_year < 2025 THEN paid_to_incurred END)
                        OVER (PARTITION BY portfolio, development_year)), 1)    AS points_from_column_average,
       ROUND(incurred - paid, 0)                                                AS case_reserve
FROM cells
ORDER BY portfolio, development_year, accident_year;

-- 2025년 12월 31일 사고 원장을 보종·사고연도별로, 폭풍 페닉 포함·제외로 집계해 삼각형의 최근 대각선과
-- 비교한다. 폭풍 제외 열은 삼각형과 정확히 일치해야 한다.
WITH register AS (
    SELECT c.line_of_business                                                   AS portfolio,
           year(c.occurrence_date)                                              AS accident_year,
           SUM(f.paid_to_date)                                                  AS paid_all,
           SUM(f.incurred)                                                      AS incurred_all,
           SUM(CASE WHEN COALESCE(c.event_code, '') <> 'STORM-FENNICK' THEN f.paid_to_date END) AS paid_excl_storm,
           SUM(CASE WHEN COALESCE(c.event_code, '') <> 'STORM-FENNICK' THEN f.incurred END)     AS incurred_excl_storm,
           SUM(CASE WHEN c.status IN ('OP', 'RO') THEN 1 ELSE 0 END)            AS open_claims
    FROM silver.claim AS c
    JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date   = DATE '2025-12-31'
    WHERE c.occurrence_date >= DATE '2021-01-01' AND c.occurrence_date < DATE '2026-01-01'
    GROUP BY c.line_of_business, year(c.occurrence_date)
)
SELECT t.portfolio,
       t.accident_year,
       t.development_year,
       ROUND(t.cumulative_amount, 0)                                            AS triangle_incurred,
       ROUND(r.incurred_excl_storm, 0)                                          AS register_incurred_excl_storm,
       ROUND(t.cumulative_amount - r.incurred_excl_storm, 2)                    AS difference,
       ROUND(r.paid_excl_storm / NULLIF(r.incurred_excl_storm, 0), 4)           AS paid_to_incurred_excl_storm,
       ROUND(r.paid_all / NULLIF(r.incurred_all, 0), 4)                         AS paid_to_incurred_all_claims,
       r.open_claims
FROM gold.claim_triangle AS t
JOIN register AS r
  ON r.portfolio     = t.portfolio
 AND r.accident_year = t.accident_year
WHERE t.basis = 'INCURRED'
  AND t.excludes_event = 'STORM-FENNICK'
  AND t.accident_year + t.development_year - 1 = 2025
ORDER BY t.portfolio, t.accident_year;
