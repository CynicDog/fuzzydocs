---
title: gold 손해진전삼각형 적재, 2025년 말
path: 03 계리/SQL/gold_claim_triangle 적재.sql
original: 03 Actuarial/SQL/gold_claim_triangle build.md
render: sql
dialect: spark
author: Hannah Brophy, 계리분석가
date: 2026-01-09
audience: Dr Padraig Lennon 계리책임자, 준비금 산출 담당
facts:
  - reserves.2024.motor.factors
---
-- =====================================================================================================================
-- Kestrelmoor 레이크하우스(KMDW01): gold.claim_triangle, 2025년 말 적재
--
-- 목적      2025년 12월 31일 준비금 검토용 지급·발생 손해진전삼각형. 포트폴리오, 사고연도 2021~2025,
--           진전연도별 누적 금액이며 각 셀은 어느 해 12월 31일 시점의 금액이다. 폭풍 페닉(Storm Fennick)은
--           제외한다. 준비금 보고서의 체인래더법·BF법 추정과 IFRS 17용으로 재무팀에 넘기는 IBNR이 이 삼각형에서
--           나온다.
-- 작성자    Hannah Brophy, 계리분석가(Dr Padraig Lennon 계리책임자 요청)
-- 작성일    2026-01-09
-- 서버      KMDW01 (Delta 기반 Spark SQL), 계리 작업공간에서 실행
-- 원천      silver.claim(사고일, 포트폴리오, 이벤트 코드), silver.claim_financial(월말 지급보험금·발생손해액)
-- 적재 대상 gold.claim_triangle(STORM-FENNICK 제외 빌드만 교체, 다른 빌드는 그대로 둠)
--
-- 규칙      - 사고연도: occurrence_date의 연도. 진전연도 1은 사고연도 그 해이므로 (AY 2023, DY 2) 셀은
--             2024년 12월 31일 시점 금액이다.
--           - 지급: paid_to_date. 재보험 회수 전, 잔존물·구상 회수 전 금액. 발생: 지급보험금 + 개별추산액, 역시
--             회수 전. 정의상 삼각형에는 IBNR이 없다.
--           - 폭풍 페닉(event_code STORM-FENNICK)은 뺀다. 몇 주 만에 접수·종결된 자연재해가 들어가면 가계성·
--             기업성 재산보험 진전계수가 몇 년 동안 휜다. 페닉은 보상팀이 산정한 이벤트 추정액으로 따로 적립한다.
--             로테르담항 컨테이너 화재는 12월 준비금 회의에서 Dr Lennon 계리책임자와 합의한 대로 대형사고 조정을
--             거쳐 적하보험에 남긴다.
--           - 사고는 접수된 뒤에야 대각선에 들어간다. 2024년에 접수된 2023년 사고는 DY 1에 아무것도 더하지
--             않는다. 이렇게 늦게 접수되는 몫을 IBNR로 적립한다.
--
-- 변경 이력
--   2025-01-10  HB  2024년 말 검토용 최초 작성(자동차·가계성 재산보험만).
--   2025-07-08  HB  5개 포트폴리오 전체로 확대. silver_claim 적재의 6월 추산액 변동 수정에 따라 AY 2023-2024 재실행.
--   2025-10-06  HB  제외한 이벤트를 빌드에 표시(excludes_event). 폭풍 검토용 전체 사고 빌드를 나란히 둘 수
--                   있게 함.
--   2026-01-09  HB  2025년 말 실행. 사고연도 2025 추가, 원장 대비 대각선 확인 추가.
--
-- 유의사항  silver.claim_financial은 최근 3개 월말만 재작성한다. 2025년 12월 31일 대각선은 2026-01-08 1월
--           적재가 끝나야 확정된다. 삼각형을 넘기기 전에 4단계를 확인한다.
-- =====================================================================================================================

-- 1. 사고별로 사고연도부터 2025년까지 각 연말 시점 금액을 월말 테이블에서 가져온다. 4단계 확인에서 다시
--    읽으므로 뷰로 둔다.
CREATE OR REPLACE TEMPORARY VIEW claim_year_end AS
SELECT c.line_of_business                  AS portfolio,
       year(c.occurrence_date)              AS accident_year,
       ye.valuation_year - year(c.occurrence_date) + 1 AS development_year,
       c.claim_number,
       f.paid_to_date,
       f.incurred
FROM silver.claim AS c
CROSS JOIN (SELECT explode(sequence(2021, 2025)) AS valuation_year) AS ye
JOIN silver.claim_financial AS f
  ON f.claim_number = c.claim_number
 AND f.as_of_date = make_date(ye.valuation_year, 12, 31)
WHERE year(c.occurrence_date) BETWEEN 2021 AND 2025
  AND ye.valuation_year >= year(c.occurrence_date)
  AND COALESCE(c.event_code, '') <> 'STORM-FENNICK';

-- 2. 셀: 포트폴리오·사고연도·진전연도별 누적 금액을 두 기준(지급·발생)으로 언피벗.
CREATE OR REPLACE TEMPORARY VIEW triangle_cells AS
SELECT portfolio, b.basis, accident_year, development_year, CAST(b.amount AS DECIMAL(18,2)) AS cumulative_amount
FROM (SELECT portfolio, accident_year, development_year,
             SUM(paid_to_date) AS paid, SUM(incurred) AS incurred
      FROM claim_year_end
      GROUP BY portfolio, accident_year, development_year) AS agg
LATERAL VIEW stack(2, 'PAID', paid, 'INCURRED', incurred) b AS basis, amount;

-- 3. 이 빌드만 교체한다. 다른 빌드의 행(전체 사고 빌드는 excludes_event가 null)은 남긴다.
DELETE FROM gold.claim_triangle WHERE excludes_event = 'STORM-FENNICK';

INSERT INTO gold.claim_triangle
SELECT portfolio, basis, accident_year, development_year, cumulative_amount, 'STORM-FENNICK' AS excludes_event
FROM triangle_cells;

-- 4. 넘기기 전 확인.
-- 4a. 최근 대각선은 2025년 12월 31일 사고 원장(같은 제외 조건)과 같아야 한다. 결과가 한 행이라도 나오면
--     삼각형을 준비금 모형에 넣기 전에 원인을 밝혀야 하는 불일치다.
SELECT t.portfolio, t.basis, t.accident_year, t.cumulative_amount AS triangle_amount, reg.register_amount,
       t.cumulative_amount - reg.register_amount AS difference
FROM gold.claim_triangle AS t
JOIN (SELECT portfolio, accident_year, r.register_basis, r.register_amount
      FROM (SELECT c.line_of_business AS portfolio, year(c.occurrence_date) AS accident_year,
                   SUM(f.paid_to_date) AS register_paid, SUM(f.incurred) AS register_incurred
            FROM silver.claim AS c
            JOIN silver.claim_financial AS f
              ON f.claim_number = c.claim_number AND f.as_of_date = DATE '2025-12-31'
            WHERE year(c.occurrence_date) BETWEEN 2021 AND 2025
              AND COALESCE(c.event_code, '') <> 'STORM-FENNICK'
            GROUP BY c.line_of_business, year(c.occurrence_date)) AS by_ay
      LATERAL VIEW stack(2, 'PAID', register_paid, 'INCURRED', register_incurred) r AS register_basis, register_amount
     ) AS reg
  ON reg.portfolio = t.portfolio AND reg.accident_year = t.accident_year AND reg.register_basis = t.basis
WHERE t.excludes_event = 'STORM-FENNICK'
  AND t.accident_year + t.development_year - 1 = 2025
  AND abs(t.cumulative_amount - reg.register_amount) > 0.5;

-- 4b. 가중평균 진전계수. 전년도 선택 계수와 1차 비교용(2024년 말 자동차보험 발생 기준 DY1→DY2 선택 계수는
--     1.1106). 누적 지급보험금이 전년보다 줄면 표시한다. 음수 지급으로 잡힌 회수에서만 생기는 일이므로 매번
--     들여다볼 만하다.
SELECT portfolio, basis, development_year AS from_dy, development_year + 1 AS to_dy,
       SUM(next_amount) / SUM(cumulative_amount) AS volume_weighted_factor,
       COUNT(*) AS accident_years_used,
       SUM(CASE WHEN next_amount < cumulative_amount AND basis = 'PAID' THEN 1 ELSE 0 END) AS paid_decreases
FROM (SELECT portfolio, basis, accident_year, development_year, cumulative_amount,
             lead(cumulative_amount) OVER (PARTITION BY portfolio, basis, accident_year ORDER BY development_year) AS next_amount
      FROM gold.claim_triangle
      WHERE excludes_event = 'STORM-FENNICK') AS d
WHERE next_amount IS NOT NULL
GROUP BY portfolio, basis, development_year
ORDER BY portfolio, basis, from_dy;
