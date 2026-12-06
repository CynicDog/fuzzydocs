-- =====================================================================================================================
-- Kestrelmoor 레이크하우스(KMDW01): gold.claim_triangle 기준 진전계수와 그 산포
--
-- 목적      2025년 말 준비금 검토용 진전계수 자료. 보종·기준(지급·발생)·진전기간별로 각 사고연도의 개별
--           진전계수(link ratio), 가중평균과 단순평균, 최근 3개 연도 가중평균, 최고·최저, Mack 시그마를 내고
--           전년도 선택 진전계수와 나란히 놓는다. 선택은 준비금 모형에서 Dr Lennon 계리책임자가 한다.
-- 작성자    Eoin Rafter, 선임 계리분석가(Dr Padraig Lennon 계리책임자 요청)
-- 작성일    2026-01-10
-- 서버      KMDW01 (Delta 기반 Spark SQL), 계리 작업공간
-- 원천      gold.claim_triangle(손해진전삼각형, 폭풍 제외본). 보종·기준·사고연도로 자기 조인
--
-- 분석 질문  진전계수별로 얼마나 안정적인가, 최근 대각선이 계수를 움직이는가. 자동차보험 발생 기준 DY1→DY2가
--           자동차 IBNR의 대부분을 좌우하고, 배상책임 DY1→DY2는 전 보종에서 가장 크면서 가장 불안정한 계수다.
--
-- 방법      - 사고연도 i의 진전연도 d→d+1 개별 진전계수: C(i, d+1) / C(i, d). 보종·기준·사고연도가 같고
--             진전연도가 1 차이 나는 행끼리 삼각형을 자기 조인한다.
--           - 가중평균 진전계수: C(i, d+1)의 합 / C(i, d)의 합. 연도별 규모로 가중되며 체인래더법의 추정량
--             그 자체다. 단순평균과 산포를 보면 특정 연도 하나가 계수를 얼마나 끌고 가는지 알 수 있다.
--           - 진전기간별 Mack 시그마 제곱: C(i, d) (f(i, d) - f(d))^2 의 합 / (n - 1). 체인래더 표준오차의 분산
--             모수다. 연도가 하나뿐인 마지막 진전기간에서는 정의되지 않으므로 null로 둔다(Mack은 외삽하며
--             준비금 모형도 그렇게 한다).
--           - 개별 진전계수의 변동계수: 초기 진전기간에서 5%를 넘으면 가중평균을 쓰기 전에 연도별 값을 먼저
--             본다.
--
-- 변경 이력
--   2025-01-09  ER  2024년 말 검토용 최초 작성.
--   2026-01-10  ER  최근 3개 연도 진전계수, Mack 시그마, 전년도 선택 계수 비교 추가.
--
-- 유의사항  사고연도가 5개이므로 개별 진전계수는 4, 3, 2, 1개씩이다. 후반 진전계수는 관측치가 한두 개뿐이라는
--           점을 감안해 읽는다. 가계성 재산보험의 DY2 이후 진전계수는 구조상 1.0000이다.
-- =====================================================================================================================

WITH links AS (
    SELECT a.portfolio,
           a.basis,
           a.accident_year,
           a.development_year                                                       AS from_dy,
           a.cumulative_amount                                                      AS c_from,
           b.cumulative_amount                                                      AS c_to,
           b.cumulative_amount / NULLIF(a.cumulative_amount, 0)                     AS link_ratio
    FROM gold.claim_triangle AS a
    JOIN gold.claim_triangle AS b
      ON b.portfolio        = a.portfolio
     AND b.basis            = a.basis
     AND b.accident_year    = a.accident_year
     AND b.excludes_event   = a.excludes_event
     AND b.development_year = a.development_year + 1
    WHERE a.excludes_event = 'STORM-FENNICK'
),
factors AS (
    SELECT portfolio, basis, from_dy,
           COUNT(*)                                                                 AS years_used,
           SUM(c_to) / SUM(c_from)                                                  AS volume_weighted,
           AVG(link_ratio)                                                          AS simple_average,
           MIN(link_ratio)                                                          AS low,
           MAX(link_ratio)                                                          AS high,
           stddev_samp(link_ratio) / AVG(link_ratio)                                AS coefficient_of_variation,
           SUM(CASE WHEN accident_year >= 2026 - from_dy - 3 THEN c_to END)
             / SUM(CASE WHEN accident_year >= 2026 - from_dy - 3 THEN c_from END)   AS latest_3_volume_weighted
    FROM links
    GROUP BY portfolio, basis, from_dy
),
mack AS (
    SELECT l.portfolio, l.basis, l.from_dy,
           CASE WHEN COUNT(*) > 1
                THEN SUM(l.c_from * power(l.link_ratio - f.volume_weighted, 2)) / (COUNT(*) - 1) END AS sigma_squared
    FROM links AS l
    JOIN factors AS f
      ON f.portfolio = l.portfolio AND f.basis = l.basis AND f.from_dy = l.from_dy
    GROUP BY l.portfolio, l.basis, l.from_dy
),
prior_selected AS (
    -- 2024년 말 선택 진전계수, 발생 기준(2024년 준비금 보고서 부록 B)
    SELECT * FROM VALUES
        ('MOT', 1, 1.1106), ('MOT', 2, 1.0212), ('MOT', 3, 1.0001),
        ('HHD', 1, 1.0171), ('HHD', 2, 1.0000), ('HHD', 3, 1.0000),
        ('COM', 1, 1.0090), ('COM', 2, 1.0028), ('COM', 3, 0.9960),
        ('LIA', 1, 1.6346), ('LIA', 2, 1.0324), ('LIA', 3, 0.9813),
        ('MAR', 1, 1.0295), ('MAR', 2, 0.9993), ('MAR', 3, 1.0000)
        AS v(portfolio, from_dy, selected_2024)
)
SELECT f.portfolio,
       f.basis,
       f.from_dy,
       f.from_dy + 1                                                                AS to_dy,
       f.years_used,
       ROUND(f.volume_weighted, 4)                                                  AS volume_weighted,
       ROUND(f.simple_average, 4)                                                   AS simple_average,
       ROUND(f.latest_3_volume_weighted, 4)                                         AS latest_3_volume_weighted,
       ROUND(f.low, 4)                                                              AS low,
       ROUND(f.high, 4)                                                             AS high,
       ROUND(f.coefficient_of_variation, 4)                                         AS coefficient_of_variation,
       ROUND(sqrt(m.sigma_squared), 2)                                              AS mack_sigma,
       ps.selected_2024,
       ROUND(f.volume_weighted - ps.selected_2024, 4)                               AS change_on_2024_selection,
       -- 최종 관측 진전연도까지의 누적 진전계수(체인래더 경과 진전계수)
       ROUND(exp(SUM(ln(f.volume_weighted)) OVER (PARTITION BY f.portfolio, f.basis ORDER BY f.from_dy DESC
                                                   ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)), 4) AS cumulative_to_latest,
       CASE WHEN f.coefficient_of_variation > 0.05 AND f.from_dy <= 2 THEN 'Review individual years' ELSE '' END AS flag
FROM factors AS f
JOIN mack AS m
  ON m.portfolio = f.portfolio AND m.basis = f.basis AND m.from_dy = f.from_dy
LEFT JOIN prior_selected AS ps
  ON ps.portfolio = f.portfolio AND ps.from_dy = f.from_dy AND f.basis = 'INCURRED'
ORDER BY f.portfolio, f.basis, f.from_dy;
