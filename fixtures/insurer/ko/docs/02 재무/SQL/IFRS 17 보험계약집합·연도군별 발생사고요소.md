---
title: IFRS 17 보험계약집합·연도군별 발생사고요소(전분기 대비)
path: 02 재무/SQL/IFRS 17 보험계약집합·연도군별 발생사고요소.sql
original: 02 Finance/SQL/IFRS 17 LIC by group and cohort.md
render: sql
dialect: tsql
statement: select
author: Ciara Nolan, 재무보고 담당
date: 2025-10-21
audience: Deirdre Folan 재무보고팀장, Dr Padraig Lennon 계리책임자
facts:
  - ifrs17.riskAdjustmentConfidenceLevel
  - ifrs17.riskAdjustmentShareOfPv
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: IFRS 17 발생사고요소(LIC)의 보험계약집합·연도군별 전분기 대비 변동과 위험조정 비중
--
-- 목적      2200 계정 전표를 전기하기 전에 분기 발생사고요소 적재분을 검토한다. 집합별 미래현금흐름의 현재가치와
--           위험조정을 전분기와 비교하고, 변동이 큰 집합을 가려내며, 위험조정 비중을 계리팀이 포트폴리오별로 준
--           모수와 대조한다.
-- 작성자    Ciara Nolan, 재무보고 담당, 재무보고팀(Deirdre Folan 팀)
-- 작성일    2025-10-21
-- 서버      KMFIN01 (SQL Server), 데이터베이스 KMFIN
-- 원천      ifrs17.lic_balance(발생사고요소 잔액), ifrs17.contract_group(보험계약집합)
-- 분석 질문  집합·연도군별로 발생사고요소가 전분기 대비 어떻게 움직였는가, 위험조정이 여전히 75백분위수 기준의
--           현재가치 대비 비중에 맞는가?
--
-- IFRS 17   - 보험계약집합 = 포트폴리오 × 연간 연도군 × 수익성 구분(문단 14~24). 연도군은 사고연도가 아니라 계약
--             발행연도다. 2024년 자동차 계약에서 2025년 사고가 날 수 있으므로 여기서는 accident_year를 집합 안에서
--             합산하고, 두 번째 결과에서 사고연도별로 나눈다.
--           - 발생사고요소는 발생한 사고에 대한 이행현금흐름: 미래현금흐름의 현재가치 + 비금융위험에 대한
--             위험조정(문단 40(b)). 문단 100에 따라 둘을 구분해 표시한다.
--           - 위험조정 비중 = RA / PV. 계리팀 모수(MOT 7.5%, HHD 4.5%, COM 6.5%, LIA 10%, MAR 6%)는 아래에 둔다.
--             모수와 0.5%p 넘게 차이 나는 집합은 계리팀에 문의하며, 여기서 고치지 않는다.
--
-- 변경 이력
--   2025-04-24  CN  2025년 1분기분 최초 작성. 폭풍으로 2025년 가계성 주택·기업재산 집합이 크게 쌓인 뒤.
--   2025-07-22  CN  두 번 돌려 나란히 붙이던 방식을 평가일 기준 LAG로 바꿔 전분기 대비 산출.
--   2025-10-21  CN  3분기: 사고연도별 분해, 위험조정 모수 점검 추가.
--
-- 유의사항  2024년 말 행은 2025년 3월 확정 할인율 곡선으로 다시 적재했다. 여기의 2024년 4분기 금액은 재적재분이며
--           2024 회계연도 재무제표의 금액과 다르다. 분기 중 발생사고요소가 없는 집합은 나오지 않는다.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @valuation_date DATE = DATEFROMPARTS(2025, 9, 30);
DECLARE @from_date      DATE = DATEFROMPARTS(2024, 12, 31);
DECLARE @ra_tolerance   DECIMAL(6, 4) = 0.0050;

-- 1. 2024년 말 이후 분기말마다 집합별 잔액과 전분기 대비 변동.
WITH ra_parameter AS (
    SELECT portfolio_code, ra_share_of_pv
    FROM (VALUES ('MOT', 0.0750), ('HHD', 0.0450), ('COM', 0.0650), ('LIA', 0.1000), ('MAR', 0.0600))
         AS v (portfolio_code, ra_share_of_pv)
), by_group AS (
    SELECT cg.portfolio_code, cg.group_id, cg.cohort_year, cg.onerous_flag, lb.valuation_date,
           SUM(lb.pv_future_cash_flows)                             AS pv_future_cash_flows,
           SUM(lb.risk_adjustment)                                  AS risk_adjustment,
           SUM(lb.pv_future_cash_flows + lb.risk_adjustment)        AS lic,
           COUNT(DISTINCT lb.accident_year)                         AS accident_years,
           MAX(lb.discount_rate)                                    AS discount_rate
    FROM ifrs17.lic_balance AS lb
    JOIN ifrs17.contract_group AS cg ON cg.group_id = lb.group_id
    WHERE lb.valuation_date BETWEEN @from_date AND @valuation_date
      AND cg.measurement_model = 'PAA'
    GROUP BY cg.portfolio_code, cg.group_id, cg.cohort_year, cg.onerous_flag, lb.valuation_date
), with_prior AS (
    SELECT b.portfolio_code, b.group_id, b.cohort_year, b.onerous_flag, b.valuation_date, b.pv_future_cash_flows,
           b.risk_adjustment, b.lic, b.accident_years, b.discount_rate,
           LAG(b.lic) OVER (PARTITION BY b.group_id ORDER BY b.valuation_date)                    AS prior_lic,
           LAG(b.risk_adjustment) OVER (PARTITION BY b.group_id ORDER BY b.valuation_date)        AS prior_risk_adjustment
    FROM by_group AS b
)
SELECT w.portfolio_code, w.group_id, w.cohort_year, w.valuation_date, w.accident_years,
       w.pv_future_cash_flows, w.risk_adjustment, w.lic, w.prior_lic,
       w.lic - ISNULL(w.prior_lic, 0)                                                   AS lic_change,
       CAST((w.lic - w.prior_lic) / NULLIF(w.prior_lic, 0) AS DECIMAL(9, 4))             AS lic_change_pct,
       CAST(w.risk_adjustment / NULLIF(w.pv_future_cash_flows, 0) AS DECIMAL(6, 4))     AS ra_share_of_pv,
       CAST(w.risk_adjustment / NULLIF(w.lic, 0) AS DECIMAL(6, 4))                      AS ra_share_of_lic,
       p.ra_share_of_pv                                                                 AS ra_parameter,
       CASE WHEN ABS(w.risk_adjustment / NULLIF(w.pv_future_cash_flows, 0) - p.ra_share_of_pv) > @ra_tolerance
            THEN N'Query with Actuarial' ELSE N'' END                                   AS ra_check,
       DENSE_RANK() OVER (PARTITION BY w.valuation_date ORDER BY ABS(w.lic - ISNULL(w.prior_lic, 0)) DESC) AS mover_rank
FROM with_prior AS w
LEFT JOIN ra_parameter AS p ON p.portfolio_code = w.portfolio_code
ORDER BY w.valuation_date DESC, mover_rank, w.group_id;

-- 2. 당분기와 전분기, 연도군·사고연도별: 변동이 계약의 어느 부분에서 생겼는지.
WITH quarter_pair AS (
    SELECT cg.portfolio_code, cg.cohort_year, lb.accident_year,
           SUM(CASE WHEN lb.valuation_date = @valuation_date
                    THEN lb.pv_future_cash_flows + lb.risk_adjustment ELSE 0 END)              AS lic_this_quarter,
           SUM(CASE WHEN lb.valuation_date = EOMONTH(@valuation_date, -3)
                    THEN lb.pv_future_cash_flows + lb.risk_adjustment ELSE 0 END)              AS lic_last_quarter,
           SUM(CASE WHEN lb.valuation_date = @valuation_date THEN lb.risk_adjustment ELSE 0 END) AS ra_this_quarter
    FROM ifrs17.lic_balance AS lb
    JOIN ifrs17.contract_group AS cg ON cg.group_id = lb.group_id
    WHERE lb.valuation_date IN (@valuation_date, EOMONTH(@valuation_date, -3))
    GROUP BY cg.portfolio_code, cg.cohort_year, lb.accident_year
)
SELECT portfolio_code, cohort_year, accident_year, lic_last_quarter, lic_this_quarter,
       lic_this_quarter - lic_last_quarter AS change,
       CAST(ra_this_quarter / NULLIF(lic_this_quarter, 0) AS DECIMAL(6, 4)) AS ra_share_of_lic,
       SUM(lic_this_quarter - lic_last_quarter) OVER (PARTITION BY portfolio_code)  AS portfolio_change,
       CASE WHEN accident_year > cohort_year THEN N'Later accident on an earlier cohort' ELSE N'' END AS note
FROM quarter_pair
ORDER BY portfolio_code, cohort_year, accident_year;
