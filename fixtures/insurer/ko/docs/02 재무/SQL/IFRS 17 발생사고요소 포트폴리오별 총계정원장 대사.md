---
title: IFRS 17 발생사고요소와 총계정원장 2200 계정의 포트폴리오별 대사
path: 02 재무/SQL/IFRS 17 발생사고요소 포트폴리오별 총계정원장 대사.sql
original: 02 Finance/SQL/IFRS 17 LIC to ledger by portfolio.md
render: sql
dialect: tsql
statement: select
author: Ciara Nolan, 재무보고 담당
date: 2026-01-21
audience: Brian Treacy 재무관리팀장, Deirdre Folan 재무보고팀장
facts:
  - ifrs17.lic.2025
  - balanceSheet.2025.lic
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: IFRS 17 발생사고요소(ifrs17.lic_balance)와 총계정원장(2200 계정)의 포트폴리오별 대사,
-- 2025년 분기말 기준
--
-- 목적      분기마다 발생사고요소 전표를 전기한 뒤 돌리는 대사. 보조원장의 포트폴리오별 발생사고요소(현재가치 +
--           위험조정)를 포트폴리오별 2200 잔액과 모든 분기말에 맞춰 본다. 차이를 연말이 아니라 생긴 분기에 잡기
--           위해서다.
-- 작성자    Ciara Nolan, 재무보고 담당, 재무보고팀(Deirdre Folan 팀)
-- 작성일    2026-01-21
-- 서버      KMFIN01 (SQL Server), 데이터베이스 KMFIN
-- 원천      ifrs17.lic_balance(발생사고요소 잔액), ifrs17.contract_group(보험계약집합), gl.journal_line(전표 행),
--           gl.journal_header(전표 머리), gl.account(계정과목)
-- 분석 질문  분기말마다 원장의 발생사고요소가 IFRS 17 보조원장과 포트폴리오별로 일치하는가?
--
-- 회계 처리
--   - 2200은 총액 기준 발생사고요소만 담는다. 재보험자 몫은 1300(보유 재보험계약, IFRS 17 문단 98, 조정표 별도)에
--     있으며 여기서 상계하지 않는다.
--   - 원장은 분기 마지막 회계기간(연말은 2025-13)까지 회계기간 기준으로 읽는다. 분기 발생사고요소 전표는 분기말
--     이후 그 기간으로 소급해 전기하기 때문이다.
--   - 잔액 = 대변 - 차변. 부채가 양수.
--   - 보조원장의 포트폴리오는 보험계약집합의 것, 원장의 포트폴리오는 전표 행의 것. 둘 다 같은 보종 코드(MOT, HHD,
--     COM, LIA, MAR)를 쓴다.
--
-- 변경 이력
--   2025-04-23  CN  2025년 1분기분 최초 작성. 한 시점, 합계만.
--   2025-10-15  CN  그해 모든 분기말을 한 번에. 포트폴리오별로 분해.
--   2026-01-21  CN  연말: 4분기에 13기간 포함, 1월 20일 전표 반영.
--
-- 유의사항  센트 단위 차이는 적재 시 집합·사고연도별 반올림이다. 1유로를 넘으면 전기가 빠졌거나 두 번 된 전표다.
--           포트폴리오 없이 2200에 들어간 행(포트폴리오를 입력하지 않은 수기 정정)은 따로 한 줄로 나온다.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @tolerance DECIMAL(18, 2) = 1.00;

WITH quarter_end AS (
    SELECT CAST(valuation_date AS DATE) AS valuation_date, last_period
    FROM (VALUES ('2025-03-31', '2025-03'), ('2025-06-30', '2025-06'),
                 ('2025-09-30', '2025-09'), ('2025-12-31', '2025-13')) AS v (valuation_date, last_period)
), subledger AS (
    SELECT cg.portfolio_code, lb.valuation_date,
           SUM(lb.pv_future_cash_flows)                       AS pv_future_cash_flows,
           SUM(lb.risk_adjustment)                            AS risk_adjustment,
           SUM(lb.pv_future_cash_flows + lb.risk_adjustment)  AS lic
    FROM ifrs17.lic_balance AS lb
    JOIN ifrs17.contract_group AS cg ON cg.group_id = lb.group_id
    WHERE lb.valuation_date BETWEEN DATEFROMPARTS(2025, 3, 31) AND DATEFROMPARTS(2025, 12, 31)
    GROUP BY cg.portfolio_code, lb.valuation_date
), ledger AS (
    SELECT ISNULL(jl.portfolio_code, '---') AS portfolio_code, q.valuation_date,
           SUM(jl.credit_amount - jl.debit_amount) AS balance_2200,
           MAX(jh.posting_date)                    AS last_posting
    FROM quarter_end AS q
    JOIN gl.journal_header AS jh ON jh.fiscal_period <= q.last_period
    JOIN gl.journal_line AS jl ON jl.journal_id = jh.journal_id
    JOIN gl.account AS a ON a.account_code = jl.account_code
    WHERE a.account_code = '2200'
    GROUP BY ISNULL(jl.portfolio_code, '---'), q.valuation_date
)
SELECT COALESCE(s.valuation_date, g.valuation_date)  AS valuation_date,
       COALESCE(s.portfolio_code, g.portfolio_code)  AS portfolio_code,
       s.pv_future_cash_flows, s.risk_adjustment, s.lic AS lic_subledger,
       g.balance_2200                                AS lic_ledger,
       ISNULL(g.balance_2200, 0) - ISNULL(s.lic, 0)  AS difference,
       g.last_posting,
       CASE WHEN s.lic IS NULL THEN N'Ledger only: manual line or wrong portfolio'
            WHEN g.balance_2200 IS NULL THEN N'Subledger only: journal not posted'
            WHEN ABS(g.balance_2200 - s.lic) <= @tolerance THEN N'Agreed'
            ELSE N'Investigate' END                  AS status
FROM subledger AS s
FULL OUTER JOIN ledger AS g ON g.portfolio_code = s.portfolio_code AND g.valuation_date = s.valuation_date
ORDER BY valuation_date, portfolio_code;

-- 분기말별 회사 합계. 재무상태표 본문에 나오는 금액.
SELECT lb.valuation_date,
       SUM(lb.pv_future_cash_flows + lb.risk_adjustment) AS lic_subledger,
       COUNT(DISTINCT cg.group_id)                       AS groups,
       COUNT(DISTINCT cg.cohort_year)                    AS cohorts
FROM ifrs17.lic_balance AS lb
JOIN ifrs17.contract_group AS cg ON cg.group_id = lb.group_id
WHERE lb.valuation_date BETWEEN DATEFROMPARTS(2025, 3, 31) AND DATEFROMPARTS(2025, 12, 31)
GROUP BY lb.valuation_date
ORDER BY lb.valuation_date;
