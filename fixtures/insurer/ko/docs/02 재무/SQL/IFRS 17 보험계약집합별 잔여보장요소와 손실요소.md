---
title: IFRS 17 보험계약집합별 잔여보장요소·손실요소와 손실부담 징후
path: 02 재무/SQL/IFRS 17 보험계약집합별 잔여보장요소와 손실요소.sql
original: 02 Finance/SQL/IFRS 17 LRC and loss component by group.md
render: sql
dialect: tsql
statement: select
author: Ciara Nolan, 재무보고 담당
date: 2025-08-12
audience: Deirdre Folan 재무보고팀장, Dr Padraig Lennon 계리책임자
facts:
  - motorRateIncrease
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: 보험계약집합별 IFRS 17 잔여보장요소(LRC)와 손실요소, 손실부담 표시 및 집합의
-- 발생사고요소와의 비교
--
-- 목적      반기 손실부담계약 검토. 보험료배분접근법에서는 사실과 상황이 달리 나타내지 않는 한 집합이 손실부담이
--           아니라고 본다(IFRS 17 문단 18). 3월 이후 자동차보험의 보험금 인플레이션이 바로 그런 사실이다. 집합별
--           잔여보장요소, 손실요소, 이연 보험취득현금흐름, 집합의 손실부담 표시, 표시와 잔액이 어긋남을 알리는
--           징후를 뽑는다.
-- 작성자    Ciara Nolan, 재무보고 담당, 재무보고팀(Deirdre Folan 팀)
-- 작성일    2025-08-12
-- 서버      KMFIN01 (SQL Server), 데이터베이스 KMFIN
-- 원천      ifrs17.lrc_balance(잔여보장요소 잔액), ifrs17.contract_group(보험계약집합), ifrs17.lic_balance(발생사고요소 잔액)
-- 분석 질문  손실요소가 있는 집합은 어디이고 모두 손실부담으로 표시되어 있는가, 표시되지 않은 집합 중 손실부담으로
--           바뀔 조짐이 보이는 것은 어디인가?
--
-- IFRS 17   - 손실요소: 잔여보장에 대한 이행현금흐름이 잔여보장요소 장부금액을 넘으면 초과분을 당기손익의 손실과
--             잔여보장요소의 손실요소로 인식한다(문단 57, 58). 별도 열로 관리하고 보장기간이 지나면서 환입한다.
--           - 당사는 보험취득현금흐름을 이연해 보장기간에 걸쳐 상각하므로(59(a) 미선택) deferred_acquisition이
--             잔여보장요소를 줄인다. 이연액이 잔여보장요소의 5분의 1을 넘으면 따로 들여다본다.
--           - 손실부담 표시는 집합 단위로 정하고(최초 인식 시 문단 16 평가, 이후 재평가), 잔액은 분기 잔여보장요소
--             산출에서 온다. 둘을 따로 관리하므로 서로 어긋날 수 있다.
--
-- 징후 지표   A  손실요소가 있는데 손실부담 표시가 없는 집합: 표시나 산출 중 하나가 틀렸다.
--             B  손실부담 표시가 있는데 손실요소가 없는 집합: 너무 일찍 환입했거나 처음부터 인식하지 않았다.
--             C  손실요소가 전분기보다 늘어난 집합: 손실이 소멸하지 않고 커지고 있다.
--             D  연도군의 발생사고요소가 손실요소를 뺀 잔여보장요소를 넘는 집합: 보험금이 앞으로 경과할 보험료보다
--                빨리 늘고 있다. 2025년 자동차보험에서 가장 먼저 보인 징후다.
--
-- 변경 이력
--   2025-05-06  CN  2025년 1분기분 최초 작성. 지표 A, B만.
--   2025-08-12  CN  2025년 상반기: 자동차보험 요율 검토 이후 지표 C, D 추가. 이연액 비중 추가.
--
-- 유의사항  지표 D는 연도군의 발생사고요소를 미경과보험료와 비교하는 거친 점검이다. 손실부담 여부의 판단 자체는 이
--           쿼리가 아니라 계리팀의 잔여보장 예상 합산비율에 근거한다. 7월 1일 요율 인상은 계약이 갱신되는 만큼만
--           2025년 자동차보험 연도군에 반영된다.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @valuation_date DATE = DATEFROMPARTS(2025, 6, 30);
DECLARE @prior_date     DATE = EOMONTH(@valuation_date, -3);

WITH lic_by_group AS (
    SELECT lb.group_id, lb.valuation_date,
           SUM(lb.pv_future_cash_flows + lb.risk_adjustment) AS lic
    FROM ifrs17.lic_balance AS lb
    WHERE lb.valuation_date IN (@valuation_date, @prior_date)
    GROUP BY lb.group_id, lb.valuation_date
), lrc AS (
    SELECT cg.portfolio_code, cg.group_id, cg.cohort_year, cg.measurement_model, cg.onerous_flag,
           lr.valuation_date, lr.lrc_excl_loss_component,
           ISNULL(lr.loss_component, 0)                    AS loss_component,
           ISNULL(lr.deferred_acquisition, 0)              AS deferred_acquisition,
           ISNULL(lg.lic, 0)                               AS lic,
           LAG(ISNULL(lr.loss_component, 0)) OVER (PARTITION BY lr.group_id ORDER BY lr.valuation_date) AS prior_loss_component
    FROM ifrs17.lrc_balance AS lr
    JOIN ifrs17.contract_group AS cg ON cg.group_id = lr.group_id
    LEFT JOIN lic_by_group AS lg ON lg.group_id = lr.group_id AND lg.valuation_date = lr.valuation_date
    WHERE lr.valuation_date IN (@valuation_date, @prior_date)
)
SELECT portfolio_code, group_id, cohort_year, measurement_model, onerous_flag,
       lrc_excl_loss_component, loss_component,
       lrc_excl_loss_component + loss_component                                          AS lrc_total,
       CAST(loss_component / NULLIF(lrc_excl_loss_component + loss_component, 0) AS DECIMAL(6, 4)) AS loss_component_share,
       deferred_acquisition,
       CAST(deferred_acquisition / NULLIF(lrc_excl_loss_component, 0) AS DECIMAL(6, 4))  AS deferral_share,
       loss_component - ISNULL(prior_loss_component, 0)                                  AS loss_component_change,
       lic,
       CONCAT_WS(N' ',
           CASE WHEN loss_component > 0 AND onerous_flag = 0 THEN N'A' END,
           CASE WHEN onerous_flag = 1 AND loss_component = 0 THEN N'B' END,
           CASE WHEN loss_component > ISNULL(prior_loss_component, 0) AND prior_loss_component IS NOT NULL THEN N'C' END,
           CASE WHEN onerous_flag = 0 AND lic > lrc_excl_loss_component AND lrc_excl_loss_component > 0 THEN N'D' END) AS indicators,
       CASE WHEN measurement_model <> 'PAA' THEN N'Not PAA: outside this review' ELSE N'' END AS model_note
FROM lrc
WHERE valuation_date = @valuation_date
ORDER BY CASE WHEN loss_component > 0 OR onerous_flag = 1 THEN 0 ELSE 1 END, portfolio_code, cohort_year, group_id;

-- 포트폴리오별 합계. 문단 100 조정표의 손실요소 열에 쓴다.
SELECT cg.portfolio_code,
       SUM(CASE WHEN lr.valuation_date = @prior_date THEN ISNULL(lr.loss_component, 0) ELSE 0 END)      AS loss_component_opening,
       SUM(CASE WHEN lr.valuation_date = @valuation_date THEN ISNULL(lr.loss_component, 0) ELSE 0 END)  AS loss_component_closing,
       SUM(CASE WHEN lr.valuation_date = @valuation_date THEN lr.lrc_excl_loss_component ELSE 0 END)    AS lrc_excl_loss_component,
       SUM(CASE WHEN lr.valuation_date = @valuation_date AND cg.onerous_flag = 1 THEN 1 ELSE 0 END)     AS onerous_groups
FROM ifrs17.contract_group AS cg
JOIN ifrs17.lrc_balance AS lr ON lr.group_id = cg.group_id
WHERE lr.valuation_date IN (@valuation_date, @prior_date)
GROUP BY ROLLUP (cg.portfolio_code)
ORDER BY GROUPING(cg.portfolio_code), cg.portfolio_code;
