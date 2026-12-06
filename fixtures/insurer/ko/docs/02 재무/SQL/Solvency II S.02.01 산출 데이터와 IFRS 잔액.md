---
title: Solvency II S.02.01.02 산출 데이터와 행별 IFRS 잔액
path: 02 재무/SQL/Solvency II S.02.01 산출 데이터와 IFRS 잔액.sql
original: 02 Finance/SQL/Solvency II S.02.01 feed with IFRS balances.md
render: sql
dialect: tsql
statement: select
author: Aisling Grennan, 감독보고 담당
date: 2026-03-17
audience: Deirdre Folan 재무보고팀장, Dr Padraig Lennon 계리책임자
facts:
  - solvency.2025.balanceSheet
  - balanceSheet.2025
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: S.02.01.02 재무상태표 산출 데이터(sii.qrt_s0201)를 각 행의 출발점인 IFRS 원장
-- 잔액, 둘 사이의 평가 조정액과 나란히 놓은 목록, 2025년 12월 31일
--
-- 목적      지급여력·재무상태보고서(SFCR)의 '지급여력 목적 평가' 절은 Solvency II 평가액이 재무제표와 어떻게
--           다른지 항목별로 설명한다. 산출 데이터의 모든 행을 원장의 IFRS 잔액, 그 차이와 나란히 놓아 이 설명의
--           출발점으로 삼고, SFCR 감사인이 요청하는 조정표의 근거로도 쓴다.
-- 작성자    Aisling Grennan, 재무보고팀(Deirdre Folan 팀) 감독보고 담당
-- 작성일    2026-03-17
-- 서버      KMFIN01 (SQL Server), 데이터베이스 KMFIN
-- 원천      sii.qrt_s0201(S.02.01 산출 데이터), gl.journal_line(전표 행), gl.journal_header(전표 머리),
--           gl.account(계정과목)
-- 분석 질문  S.02.01.02의 각 행은 어떤 IFRS 잔액에서 출발하며, Solvency II 평가액까지의 평가 조정액은 얼마인가.
--
-- 대응 기준 행과 원장 계정의 대응(C0010 Solvency II 평가액, 단위 천 유로):
--             R0030 1500 무형자산: 분리 가능하고 활성시장이 있는 경우가 아니면 Solvency II에서는 0(Solvency II
--                   위임규정(Delegated Regulation (EU) 2015/35) 제12조). 잔액 전체가 조정액이다.
--             R0060 1600   R0070 1100, 1150   R0130 1100   R0180 1150   R0410 1000   R0420 1800
--             R0140, R0150 1100을 국공채와 회사채로 나눈 행. 원장에는 계정이 하나뿐이어서 두 행의 IFRS 열은
--                   비워 두고 R0130에서 비교한다.
--             R0270~R0290 1300 재보험계약자산(IFRS 17)과 재보험 회수 예정액
--             R0510, R0520 2100, 2200(IFRS 17 잔여보장요소, 발생사고요소)과 기술적준비금. R0540, R0550
--                   (최선추정부채, 위험마진)에 대응하는 원장 계정은 없다.
--             R0810 2700 리스부채   R0880 2600   R0780 이연법인세: 원장 계정 없음(IFRS에서는 0)
--             R0500, R0900, R1000 합계: 전체 Asset 계정, 전체 Liability 계정, 그 차이
--           원장 잔액은 13기간 반영 후 2025년 12월 31일 기준. 부호는 자산 차변 - 대변, 부채 대변 - 차변으로
--           둘 다 양수.
--
-- 변경 이력
--   2025-03-18  AG  2024 회계연도 SFCR용 최초 작성.
--   2026-03-17  AG  2025 회계연도: Larch 프로젝트 자본화로 무형자산 증가. R0140, R0150은 대응하지 않고 둠.
--
-- 유의사항  기술적준비금과 IFRS 17 부채의 차이는 측정 방식만의 차이가 아니다. Solvency II 최선추정부채는 계약
--           경계 안의 장래 보험료를 반영하고, 보험료배분접근법을 쓰는 IFRS 17은 반영하지 않는다. 여기의 조정액은
--           합계일 뿐 원인 분석이 아니다.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @reporting_date DATE = DATEFROMPARTS(2025, 12, 31);

WITH row_map AS (
    SELECT row_code, account_code
    FROM (VALUES ('R0030', '1500'), ('R0060', '1600'), ('R0070', '1100'), ('R0070', '1150'), ('R0130', '1100'),
                 ('R0180', '1150'), ('R0270', '1300'), ('R0280', '1300'), ('R0290', '1300'), ('R0410', '1000'),
                 ('R0420', '1800'), ('R0510', '2100'), ('R0510', '2200'), ('R0520', '2100'), ('R0520', '2200'),
                 ('R0810', '2700'), ('R0880', '2600')) AS v (row_code, account_code)
), balance AS (
    SELECT a.account_code, a.account_name, a.account_class,
           SUM(CASE WHEN a.account_class = N'Asset' THEN jl.debit_amount - jl.credit_amount
                    ELSE jl.credit_amount - jl.debit_amount END) AS balance_eur
    FROM gl.journal_line AS jl
    JOIN gl.journal_header AS jh ON jh.journal_id = jl.journal_id
    JOIN gl.account AS a ON a.account_code = jl.account_code
    WHERE jh.fiscal_period <= '2025-13'
      AND a.account_class IN (N'Asset', N'Liability')
    GROUP BY a.account_code, a.account_name, a.account_class
), ifrs_by_row AS (
    SELECT m.row_code, SUM(b.balance_eur) AS ifrs_eur,
           STRING_AGG(b.account_code, N' + ') WITHIN GROUP (ORDER BY b.account_code) AS accounts
    FROM row_map AS m
    JOIN balance AS b ON b.account_code = m.account_code
    GROUP BY m.row_code
    UNION ALL
    SELECT 'R0500', SUM(balance_eur), N'all Asset accounts' FROM balance WHERE account_class = N'Asset'
    UNION ALL
    SELECT 'R0900', SUM(balance_eur), N'all Liability accounts' FROM balance WHERE account_class = N'Liability'
    UNION ALL
    SELECT 'R1000', SUM(CASE WHEN account_class = N'Asset' THEN balance_eur ELSE -balance_eur END), N'R0500 less R0900'
    FROM balance
)
SELECT s.row_code, s.solvency_ii_value_eur_k,
       ib.accounts,
       CAST(ROUND(ib.ifrs_eur / 1000.0, 0) AS DECIMAL(18, 0))                              AS ifrs_value_eur_k,
       s.solvency_ii_value_eur_k - CAST(ROUND(ib.ifrs_eur / 1000.0, 0) AS DECIMAL(18, 0))  AS valuation_adjustment_eur_k,
       CASE
           WHEN s.row_code = 'R0030'                    THEN N'Intangibles at nil (Article 12)'
           WHEN s.row_code IN ('R0270', 'R0280', 'R0290') THEN N'Recoverables on SII basis, counterparty default adjusted'
           WHEN s.row_code IN ('R0510', 'R0520')        THEN N'Best estimate plus risk margin against IFRS 17 LRC and LIC'
           WHEN s.row_code IN ('R0540', 'R0550')        THEN N'No IFRS counterpart'
           WHEN s.row_code = 'R0780'                    THEN N'Deferred tax on the valuation differences'
           WHEN s.row_code IN ('R0140', 'R0150')        THEN N'Split of 1100 by holding, compared at R0130'
           WHEN ib.row_code IS NULL                     THEN N'Not mapped'
           ELSE N'Same basis: fair value or carrying amount' END                           AS basis
FROM sii.qrt_s0201 AS s
LEFT JOIN ifrs_by_row AS ib ON ib.row_code = s.row_code
WHERE s.reporting_date = @reporting_date
ORDER BY s.row_code;

-- 서식 합계 검증: 부채를 초과하는 자산(R1000) = 자산 총계 - 부채 총계.
SELECT a.solvency_ii_value_eur_k AS total_assets_k, l.solvency_ii_value_eur_k AS total_liabilities_k,
       e.solvency_ii_value_eur_k AS excess_k,
       a.solvency_ii_value_eur_k - l.solvency_ii_value_eur_k - e.solvency_ii_value_eur_k AS difference_k
FROM sii.qrt_s0201 AS a
JOIN sii.qrt_s0201 AS l ON l.reporting_date = a.reporting_date AND l.row_code = 'R0900'
JOIN sii.qrt_s0201 AS e ON e.reporting_date = a.reporting_date AND e.row_code = 'R1000'
WHERE a.reporting_date = @reporting_date AND a.row_code = 'R0500';
