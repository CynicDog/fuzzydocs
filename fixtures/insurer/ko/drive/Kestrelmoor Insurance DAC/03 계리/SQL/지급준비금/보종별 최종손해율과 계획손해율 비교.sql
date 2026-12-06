-- =====================================================================================================================
-- Kestrelmoor 레이크하우스(KMDW01): 체인래더법·BF법 최종손해율과 계획손해율 비교
--
-- 목적      폭풍 제외 발생 기준 삼각형과 경과보험료로 보종별·사고연도별 최종손해율을 1차로 내고, BF법에 쓰는
--           계획(a priori) 손해율과 비교한다. 준비금 모형 결과를 읽을 때 기준으로 삼는 확인 자료이며, 재무총괄이
--           요청한 표이기도 하다. 요율 산출 때의 계획보다 나쁘게 흘러가는 보종이 어디인지를 본다.
-- 작성자    Hannah Brophy, 계리분석가(Dr Padraig Lennon 계리책임자 요청)
-- 작성일    2026-01-16
-- 서버      KMDW01 (Delta 기반 Spark SQL), 계리 작업공간
-- 원천      gold.claim_triangle(발생 기준, 폭풍 제외), gold.earned_exposure(경과보험료·경과 익스포저)
--
-- 분석 질문  자동차보험 2025 사고연도의 예정손해율은 71.5%다. 10월 대각선 기준으로 체인래더법은 약 75%, BF법은
--           약 74%였다. 12월 대각선에서는 어디에 오는가. 다른 보종 중 최근 연도가 계획에서 5%p 넘게 벗어난
--           곳이 있는가.
--
-- 방법      - 체인래더법: 최근 발생손해액 × 해당 경과 시점부터 DY5까지 가중평균 진전계수의 곱 × 꼬리계수. 선택
--             전 진전계수를 쓰므로 준비금이 아니라 확인용이다.
--           - BF법: 최근 발생손해액 + (1 - 1 / CDF) × 예정손해율 × 경과보험료. 진전이 적게 된 곳에서는 계획에
--             기대므로, 준비금 보고서에서 장기 보종의 최근 연도에 이 방법을 쓴다.
--           - 경과월의 회계연도 기준 경과보험료를 해당 사고연도의 보험료로 본다. 사고연도 기준 손해율은 그
--             해에 경과한 보험료로 나눈다.
--           - 폭풍 페닉(Storm Fennick)은 삼각형에서 빠지므로 손해율에서도 빠진다. 계획손해율도 자연재해를
--             제외한 것이며, 폭풍은 여기서가 아니라 자연재해 예산과 비교해 보고한다.
--
-- 변경 이력
--   2025-07-10  HB  6월 반기 삼각형으로 최초 작성, 체인래더법만.
--   2026-01-16  HB  2025년 말 결산. 2025년 예정손해율과 꼬리계수로 BF법 추가.
--
-- 유의사항  데이터 범위를 넘는 진전(DY5 이후)은 꼬리계수뿐이다. 적하보험 경과보험료는 40% 비례재보험 출재 전
--           금액이고 발생손해액도 출재 전이므로 원수 기준 손해율로는 일관된다.
-- =====================================================================================================================

WITH factors AS (
    SELECT a.portfolio, a.development_year AS from_dy,
           SUM(b.cumulative_amount) / SUM(a.cumulative_amount)                     AS f
    FROM gold.claim_triangle AS a
    JOIN gold.claim_triangle AS b
      ON b.portfolio = a.portfolio AND b.basis = a.basis AND b.accident_year = a.accident_year
     AND b.excludes_event = a.excludes_event AND b.development_year = a.development_year + 1
    WHERE a.basis = 'INCURRED' AND a.excludes_event = 'STORM-FENNICK'
    GROUP BY a.portfolio, a.development_year
),
plan AS (
    SELECT * FROM VALUES
        ('MOT', 0.715, 1.035), ('HHD', 0.580, 1.000), ('COM', 0.560, 1.005),
        ('LIA', 0.620, 1.060), ('MAR', 0.550, 1.000)
        AS v(portfolio, plan_loss_ratio, tail)
),
latest AS (
    SELECT t.portfolio, t.accident_year, t.development_year, t.cumulative_amount AS incurred,
           -- 이 경과 시점 이후 진전계수의 곱. Spark에 곱 집계함수가 없으므로 exp(sum(ln))으로 계산
           COALESCE((SELECT exp(SUM(ln(f2.f))) FROM factors AS f2
                     WHERE f2.portfolio = t.portfolio AND f2.from_dy >= t.development_year), 1.0) AS cdf_to_dy5
    FROM gold.claim_triangle AS t
    WHERE t.basis = 'INCURRED'
      AND t.excludes_event = 'STORM-FENNICK'
      AND t.accident_year + t.development_year - 1 = 2025
),
premium AS (
    SELECT e.line_of_business,
           trunc(e.month, 'YEAR')                                                   AS earning_year_start,
           SUM(e.earned_premium)                                                    AS earned_premium
    FROM gold.earned_exposure AS e
    WHERE e.month >= DATE '2021-01-01' AND e.month < DATE '2026-01-01'
    GROUP BY e.line_of_business, trunc(e.month, 'YEAR')
),
projected AS (
    SELECT l.portfolio, l.accident_year, l.development_year, l.incurred, pr.earned_premium,
           pl.plan_loss_ratio,
           l.cdf_to_dy5 * pl.tail                                                   AS cdf,
           l.incurred * l.cdf_to_dy5 * pl.tail                                      AS cl_ultimate,
           l.incurred + (1 - 1 / (l.cdf_to_dy5 * pl.tail)) * pl.plan_loss_ratio * pr.earned_premium AS bf_ultimate
    FROM latest AS l
    JOIN premium AS pr
      ON pr.line_of_business   = l.portfolio
     AND pr.earning_year_start = make_date(l.accident_year, 1, 1)
    JOIN plan AS pl
      ON pl.portfolio = l.portfolio
)
SELECT portfolio,
       accident_year,
       development_year,
       ROUND(earned_premium, 0)                                                     AS earned_premium,
       ROUND(incurred, 0)                                                           AS incurred,
       ROUND(cdf, 4)                                                                AS cdf_to_ultimate,
       ROUND(incurred / earned_premium, 4)                                          AS incurred_loss_ratio,
       ROUND(cl_ultimate / earned_premium, 4)                                       AS chain_ladder_loss_ratio,
       ROUND(bf_ultimate / earned_premium, 4)                                       AS bf_loss_ratio,
       plan_loss_ratio,
       ROUND(100 * (bf_ultimate / earned_premium - plan_loss_ratio), 1)             AS bf_points_over_plan,
       ROUND(100 * (cl_ultimate - bf_ultimate) / earned_premium, 1)                 AS cl_less_bf_points,
       ROUND(bf_ultimate - incurred, 0)                                             AS bf_ibnr,
       CASE WHEN abs(bf_ultimate / earned_premium - plan_loss_ratio) > 0.05 THEN 'More than 5 points from plan'
            ELSE '' END                                                             AS flag
FROM projected
ORDER BY portfolio, accident_year;
