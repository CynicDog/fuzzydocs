---
title: IFRS 17 발생사고요소 적재(2025년 12월 31일)
path: 02 재무/SQL/IFRS 17 발생사고요소 적재.sql
original: 02 Finance/SQL/IFRS 17 LIC load.md
render: sql
dialect: tsql
author: Ciara Nolan, 재무보고 담당
date: 2026-01-20
audience: Deirdre Folan 재무보고팀장, Brian Treacy 재무관리팀장
facts:
  - ifrs17.discountRateFlatEquivalent.2025
  - ifrs17.riskAdjustmentConfidenceLevel
  - ifrs17.riskAdjustmentShareOfPv
  - ifrs17.lic.2025
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: IFRS 17 발생사고요소(LIC) 2025년 12월 31일 적재
--
-- 목적      계리팀이 산출한 할인 전 미지급보험금(레이크하우스 gold.ifrs17_lic_input)을 ifrs17.lic_balance의
--           발생사고요소로 바꿔 적재한다. 보험계약집합·사고연도별 미래현금흐름의 현재가치와 비금융위험에 대한
--           위험조정. 연말 발생사고요소 전표는 이 테이블을 근거로 2200 계정에 전기한다.
-- 작성자    Ciara Nolan, 재무보고 담당, 재무보고팀(Deirdre Folan 팀)
-- 작성일    2026-01-20
-- 서버      KMFIN01 (SQL Server), 데이터베이스 KMFIN. 레이크하우스는 연결된 서버 KMDW01로 조회
-- 원천      KMDW01.spark_catalog.gold.ifrs17_lic_input(#lic_input에 임시 적재), ifrs17.contract_group(보험계약집합)
-- 적재 대상 ifrs17.lic_balance(발생사고요소 잔액, 평가일 단위 MERGE)
--
-- IFRS 17   - 문단 59(b): 보험료배분접근법에서는 1년 안에 지급될 것으로 예상되는 보험금의 발생사고요소를 할인하지
--             않을 수 있다. 당사는 계약 전체에 한 가지 방법을 쓰기 위해 가계성 주택을 포함한 모든 포트폴리오를
--             할인한다(2023 회계연도 회계정책 주석).
--           - 문단 100: 조정표에 발생사고요소의 미래현금흐름 현재가치와 위험조정을 구분해 표시한다. 그래서 한 열이
--             아니라 두 열로 둔다.
--           - 문단 119: 위험조정의 신뢰수준을 공시한다. 신뢰수준은 75백분위수이며, 아래 포트폴리오별 현재가치 대비
--             비중은 계리팀 부트스트랩 결과 그 수준에 해당하는 값이다. 매년 말 계리책임자가 검토한다.
--           - 할인: 상향식 할인율(무위험금리 + 비유동성 프리미엄). 2.45%는 2025년 곡선을 당사 부채 듀레이션에서 단일
--             할인율로 환산한 값이다. 듀레이션은 예상 지급액의 평균 기간이다.
--           - 재보험자 몫(ri_share)은 총액 기준 발생사고요소에 넣지 않는다. 별도의 재보험 작업이 보유 재보험계약
--             자산으로 적재한다(문단 98에 따라 조정표도 따로 만든다).
--
-- 변경 이력
--   2025-04-17  CN  2025년 1분기분 최초 작성. 계리팀 스프레드시트의 입력값을 스테이징 테이블에 직접 입력.
--   2025-10-14  CN  입력을 연결된 서버로 레이크하우스에서 읽음. 집합을 contract_group과 대조.
--   2026-01-20  CN  2025년 말: 2025년 할인율과 듀레이션 반영. 전표 전기 후 2200 계정과의 대사 추가.
--
-- 유의사항  연결된 서버 조회가 느리다(약 4분). #lic_input에 한 번만 받아 두고 연결 너머로 조인하지 않는다. 같은
--           평가일로 다시 돌리면 그 평가일의 행만 바뀐다.
-- =====================================================================================================================

SET NOCOUNT ON;
SET XACT_ABORT ON;

DECLARE @valuation_date DATE          = DATEFROMPARTS(2025, 12, 31);
DECLARE @discount_rate  DECIMAL(7, 5) = 0.02450;     -- 2025년 할인율 곡선의 단일 할인율 환산치

-- 1. 레이크하우스 입력값을 한 번만 받아 둔다.
DROP TABLE IF EXISTS #lic_input;
SELECT CAST(g.group_id AS CHAR(12)) AS group_id, g.valuation_date, CAST(g.accident_year AS SMALLINT) AS accident_year,
       CAST(g.case_reserve AS DECIMAL(18, 2)) AS case_reserve, CAST(g.ibnr AS DECIMAL(18, 2)) AS ibnr,
       CAST(g.ri_share AS DECIMAL(18, 2)) AS ri_share
INTO #lic_input
FROM KMDW01.spark_catalog.gold.ifrs17_lic_input AS g
WHERE g.valuation_date = @valuation_date;

IF @@ROWCOUNT = 0
    THROW 50101, 'No lakehouse LIC input for the valuation date: has Actuarial run gold_ifrs17_lic_input?', 1;

-- 2. 모든 집합이 등록된 PAA 집합이어야 한다. 모르는 집합은 contract_group에 아직 만들지 않은 신규 연도군이다.
IF EXISTS (SELECT 1 FROM #lic_input AS i
           LEFT JOIN ifrs17.contract_group AS cg ON cg.group_id = i.group_id
           WHERE cg.group_id IS NULL OR cg.measurement_model <> 'PAA')
    THROW 50102, 'LIC input holds a group that is not a PAA group in ifrs17.contract_group', 1;

-- 3. 포트폴리오별 모수(듀레이션은 연 단위, 위험조정은 현재가치 대비 비중)로 현재가치와 위험조정 산출.
DROP TABLE IF EXISTS #lic;
WITH portfolio_param AS (
    SELECT portfolio_code, duration_years, ra_share_of_pv
    FROM (VALUES ('MOT', CAST(1.90 AS DECIMAL(5, 2)), CAST(0.0750 AS DECIMAL(6, 4))),   -- 대인 사고는 종결이 늦다
                 ('HHD', 0.40, 0.0450),                                                  -- 1년 이내 지급이나 59(b) 미적용
                 ('COM', 0.90, 0.0650),
                 ('LIA', 3.10, 0.1000),                                                  -- 꼬리가 가장 길어 위험조정도 가장 큼
                 ('MAR', 0.60, 0.0600)) AS v (portfolio_code, duration_years, ra_share_of_pv)
)
SELECT i.group_id, i.valuation_date, i.accident_year, cg.portfolio_code,
       i.case_reserve + i.ibnr                                                     AS undiscounted,
       CAST(POWER(CAST(1 + @discount_rate AS FLOAT), -CAST(p.duration_years AS FLOAT)) AS DECIMAL(12, 10)) AS discount_factor,
       p.ra_share_of_pv
INTO #lic
FROM #lic_input AS i
JOIN ifrs17.contract_group AS cg ON cg.group_id = i.group_id
JOIN portfolio_param AS p ON p.portfolio_code = cg.portfolio_code;

-- 4. 적재. 이 평가일의 행 중 입력에 더는 없는 행(다른 집합으로 합쳐진 집합)은 지운다.
BEGIN TRANSACTION;

MERGE ifrs17.lic_balance AS t
USING (SELECT group_id, valuation_date, accident_year,
              ROUND(undiscounted * discount_factor, 2)                   AS pv_future_cash_flows,
              ROUND(undiscounted * discount_factor * ra_share_of_pv, 2)  AS risk_adjustment
       FROM #lic) AS s
   ON t.group_id = s.group_id AND t.valuation_date = s.valuation_date AND t.accident_year = s.accident_year
WHEN MATCHED THEN
    UPDATE SET t.pv_future_cash_flows = s.pv_future_cash_flows, t.risk_adjustment = s.risk_adjustment,
               t.discount_rate = @discount_rate
WHEN NOT MATCHED BY TARGET THEN
    INSERT (group_id, valuation_date, accident_year, pv_future_cash_flows, risk_adjustment, discount_rate)
    VALUES (s.group_id, s.valuation_date, s.accident_year, s.pv_future_cash_flows, s.risk_adjustment, @discount_rate)
WHEN NOT MATCHED BY SOURCE AND t.valuation_date = @valuation_date THEN
    DELETE;

COMMIT TRANSACTION;

-- 5. 검토: 포트폴리오별 할인 전 금액, 할인 효과, 현재가치, 위험조정, 현재가치와 위험조정의 연간 변동(문단 100
--    조정표의 발생사고요소 항목이 여기서 출발한다). 역산한 위험조정 비중으로 타당성도 본다.
WITH closing AS (
    SELECT l.portfolio_code, SUM(l.undiscounted) AS undiscounted,
           SUM(b.pv_future_cash_flows) AS pv, SUM(b.risk_adjustment) AS ra
    FROM #lic AS l
    JOIN ifrs17.lic_balance AS b
      ON b.group_id = l.group_id AND b.valuation_date = l.valuation_date AND b.accident_year = l.accident_year
    GROUP BY l.portfolio_code
), opening AS (
    SELECT cg.portfolio_code, SUM(b.pv_future_cash_flows) AS pv, SUM(b.risk_adjustment) AS ra
    FROM ifrs17.lic_balance AS b
    JOIN ifrs17.contract_group AS cg ON cg.group_id = b.group_id
    WHERE b.valuation_date = DATEFROMPARTS(2024, 12, 31)
    GROUP BY cg.portfolio_code
)
SELECT c.portfolio_code, c.undiscounted, c.undiscounted - c.pv AS discount_effect, c.pv, c.ra,
       c.pv + c.ra AS lic, c.pv - ISNULL(o.pv, 0) AS pv_movement, c.ra - ISNULL(o.ra, 0) AS ra_movement,
       CAST(c.ra / NULLIF(c.pv, 0) AS DECIMAL(6, 4)) AS ra_share_check
FROM closing AS c
LEFT JOIN opening AS o ON o.portfolio_code = c.portfolio_code
ORDER BY c.portfolio_code;

-- 6. 대사(연말 발생사고요소 전표 전기 후): 2200 계정의 대변 잔액이 테이블의 현재가치 + 위험조정과 센트 단위까지
--    일치해야 한다.
SELECT b.lic_table, g.lic_ledger, b.lic_table - g.lic_ledger AS difference
FROM (SELECT SUM(pv_future_cash_flows + risk_adjustment) AS lic_table
      FROM ifrs17.lic_balance WHERE valuation_date = @valuation_date) AS b
CROSS JOIN (SELECT SUM(jl.credit_amount - jl.debit_amount) AS lic_ledger
            FROM gl.journal_line AS jl
            JOIN gl.journal_header AS jh ON jh.journal_id = jl.journal_id
            WHERE jl.account_code = '2200' AND jh.posting_date <= @valuation_date) AS g;
