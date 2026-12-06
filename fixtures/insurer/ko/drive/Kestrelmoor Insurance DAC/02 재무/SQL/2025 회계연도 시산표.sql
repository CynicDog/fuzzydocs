-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: 2025년 12월 31일 시산표와 검증, IFRS 17 재무제표 항목 대응
--
-- 목적      총계정원장 기준 연말 시산표. 계정별 차변·대변·잔액, 잔액 합계 0 검증, 전표별 대차 일치 검증,
--           2025 회계연도 재무제표 초안의 근거가 되는 계정별 IFRS 17 재무제표 항목(재무상태표, 손익계산서) 대응.
-- 작성자    Brian Treacy, 재무관리팀장
-- 작성일    2026-01-09
-- 서버      KMFIN01 (SQL Server), 데이터베이스 KMFIN
-- 원천      gl.journal_line(전표 행), gl.journal_header(전표 머리), gl.account(계정과목)
-- 적재 대상 없음. 세션용 임시 테이블 #tb만 만든다.
--
-- 규칙      - 재무상태표 계정(분류 Asset, Liability, Equity): 2025년 12월 31일까지의 모든 전기분.
--           - 손익 계정(Income, Expense): 2025 회계연도 기간만. 2025-01~2025-12와 감사수정 기간 2025-13
--             (12월 31일자). 2024 회계연도 마감 전표로 2024년 손익을 이익잉여금(3200)에 대체했으므로 3200은
--             배당 후 기초잔액이다.
--           - 잔액 = 차변 - 대변. 자산·비용은 양수, 부채·자본·수익은 음수.
--           - 재무제표 항목은 IFRS 17로 개정된 IAS 1 문단 82가 요구하는 것: 보험수익, 보험서비스비용, 보유
--             재보험계약 손익, 보험금융수익(비용), 보유 재보험계약 금융수익(비용). 잔여보장요소와 발생사고요소
--             (2100, 2200)는 합쳐서 보험계약부채로 표시한다.
--
-- 변경 이력
--   2025-01-10  BT  2024 회계연도 결산용 최초 작성. 원장 자체 시산표 보고서(13기간 누락)를 대체.
--   2025-07-08  BT  5월 IFRS 17 인터페이스 전표의 대차 불일치 이후 전표별 대차 검증 추가.
--   2026-01-09  BT  2025 회계연도: 항목 대응을 이 스크립트에 두고 gl.account.ifrs_line과 비교. 보유 재보험
--                   금융수익 계정 6200을 신설하면서 ifrs_line이 어긋난 일이 있었음.
--
-- 유의사항  확정 시산표는 1월 20일 발생사고요소 전표를 전기한 뒤 다시 돌린다. 1월 9일 이번 실행분은 마감 전
--           시산표로, 3분기 발생사고요소가 반영되어 있다.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @period_end DATE    = DATEFROMPARTS(2025, 12, 31);
DECLARE @fy_first   CHAR(7) = '2025-01';
DECLARE @fy_last    CHAR(7) = '2025-13';

-- 1. 계정별 전기 금액. 재무상태표 계정과 손익 계정의 기간 규칙을 각각 적용.
DROP TABLE IF EXISTS #tb;
SELECT a.account_code, a.account_name, a.account_class, a.ifrs_line,
       SUM(jl.debit_amount)                         AS debit_total,
       SUM(jl.credit_amount)                        AS credit_total,
       SUM(jl.debit_amount - jl.credit_amount)      AS balance
INTO #tb
FROM gl.journal_line AS jl
JOIN gl.journal_header AS jh ON jh.journal_id = jl.journal_id
JOIN gl.account AS a ON a.account_code = jl.account_code
WHERE jh.posting_date <= @period_end
  AND (a.account_class IN ('Asset', 'Liability', 'Equity')
       OR jh.fiscal_period BETWEEN @fy_first AND @fy_last)
GROUP BY a.account_code, a.account_name, a.account_class, a.ifrs_line;

-- 2. 시산표. 감사인이 받는 형식대로 차변 잔액과 대변 잔액을 나눈다.
SELECT account_code, account_name, account_class,
       IIF(balance > 0, balance, 0)   AS debit_balance,
       IIF(balance < 0, -balance, 0)  AS credit_balance
FROM #tb
ORDER BY account_code;

-- 3. 검증. (a) 잔액 합계 0, (b) 당기 모든 전표의 대차 일치, (c) 계정과목표에 없는 계정의 전표 행 없음
--    (위의 조인은 그런 행을 소리 없이 빠뜨린다).
DECLARE @net DECIMAL(18, 2) = (SELECT SUM(balance) FROM #tb);
IF ABS(@net) >= 0.01
    THROW 50301, 'Trial balance does not net to zero at 31 December 2025', 1;

SELECT jh.journal_id, jh.posting_date, jh.fiscal_period, jh.source_system, jh.description,
       SUM(jl.debit_amount) AS debits, SUM(jl.credit_amount) AS credits
FROM gl.journal_header AS jh
JOIN gl.journal_line AS jl ON jl.journal_id = jh.journal_id
WHERE jh.fiscal_period BETWEEN @fy_first AND @fy_last
GROUP BY jh.journal_id, jh.posting_date, jh.fiscal_period, jh.source_system, jh.description
HAVING SUM(jl.debit_amount) <> SUM(jl.credit_amount);

SELECT jl.account_code, COUNT(*) AS lines, SUM(jl.debit_amount - jl.credit_amount) AS amount
FROM gl.journal_line AS jl
LEFT JOIN gl.account AS a ON a.account_code = jl.account_code
WHERE a.account_code IS NULL
GROUP BY jl.account_code;

-- 4. IFRS 17 재무제표 항목 대응. 대응표는 계정 범위로 이 스크립트에 두고 계정과목표의 ifrs_line과 비교한다.
--    차이는 계정과목표 오류이거나 신설 계정이며, 어느 쪽이든 재무제표 초안 작성 전에 판단이 필요하다.
--    부호는 재무제표에 표시되는 방향으로 바꾼다.
WITH mapped AS (
    SELECT t.account_code, t.account_name, t.ifrs_line, t.balance, m.statement, m.statement_line, m.sort_key
    FROM #tb AS t
    CROSS APPLY (SELECT
        CASE WHEN t.account_code < '4000' THEN 'Financial position' ELSE 'Profit or loss' END AS statement,
        CASE
            WHEN t.account_code = '1000'                  THEN 'Cash and cash equivalents'
            WHEN t.account_code IN ('1100', '1150')       THEN 'Financial investments'
            WHEN t.account_code = '1300'                  THEN 'Reinsurance contract assets'
            WHEN t.account_code = '1500'                  THEN 'Intangible assets'
            WHEN t.account_code = '1600'                  THEN 'Property, equipment and right-of-use assets'
            WHEN t.account_code = '1800'                  THEN 'Other assets'
            WHEN t.account_code IN ('2100', '2200')       THEN 'Insurance contract liabilities'
            WHEN t.account_code IN ('2600', '2700')       THEN 'Other liabilities, including leases'
            WHEN t.account_code BETWEEN '3000' AND '3999' THEN 'Equity'
            WHEN t.account_code = '4000'                  THEN 'Insurance revenue'
            WHEN t.account_code BETWEEN '5000' AND '5399' THEN 'Insurance service expenses'
            WHEN t.account_code IN ('5500', '5600')       THEN 'Income or expenses from reinsurance contracts held'
            WHEN t.account_code = '6000'                  THEN 'Net investment income'
            WHEN t.account_code = '6100'                  THEN 'Insurance finance income or expenses'
            WHEN t.account_code = '6200'                  THEN 'Finance income or expenses from reinsurance contracts held'
            WHEN t.account_code = '7000'                  THEN 'Other operating expenses'
            WHEN t.account_code = '8000'                  THEN 'Income tax'
            ELSE 'UNMAPPED' END AS statement_line,
        LEFT(t.account_code, 2) AS sort_key) AS m
)
SELECT statement, statement_line,
       SUM(CASE WHEN statement = 'Financial position' AND account_code < '2000' THEN balance ELSE -balance END) AS amount,
       STRING_AGG(account_code, ', ') WITHIN GROUP (ORDER BY account_code) AS accounts,
       SUM(CASE WHEN ISNULL(ifrs_line, '') <> statement_line THEN 1 ELSE 0 END) AS chart_differences
FROM mapped
GROUP BY ROLLUP (statement, statement_line)
ORDER BY statement, MIN(sort_key), statement_line;

-- 5. 재무총괄이 가장 먼저 보는 두 결과: 보험서비스결과와 법인세비용차감전순이익.
SELECT -SUM(CASE WHEN account_code BETWEEN '4000' AND '5399' THEN balance ELSE 0 END)                  AS insurance_service_result,
       -SUM(CASE WHEN account_code IN ('5500', '5600') THEN balance ELSE 0 END)                         AS net_reinsurance_result,
       -SUM(CASE WHEN account_code BETWEEN '6000' AND '6299' THEN balance ELSE 0 END)                   AS net_financial_result,
       -SUM(CASE WHEN account_code BETWEEN '4000' AND '7999' THEN balance ELSE 0 END)                   AS profit_before_tax
FROM #tb;
