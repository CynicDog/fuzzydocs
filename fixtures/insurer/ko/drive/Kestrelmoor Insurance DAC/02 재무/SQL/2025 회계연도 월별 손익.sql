-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: 2025 회계연도 월별·재무제표 항목별 손익
--
-- 목적      총계정원장 기준 월별 손익. IFRS 17로 개정된 IAS 1 문단 82가 요구하는 항목별로 누계와 함께 보이고, 월별
--           보험서비스결과와 합산비율을 낸다. 월간 경영보고자료와 재무총괄의 이사회 보고에 쓴다.
-- 작성자    Brian Treacy, 재무관리팀장
-- 작성일    2026-01-14
-- 서버      KMFIN01 (SQL Server), 데이터베이스 KMFIN
-- 원천      gl.journal_line(전표 행), gl.journal_header(전표 머리), gl.account(계정과목)
-- 분석 질문  2025년 매월 재무제표 항목별로 얼마가 발생했고, 월말마다 누계는 얼마였는가.
--
-- 회계 처리
--   - 손익 계정은 4000~8000(분류 Income, Expense). 월은 posting_date가 아니라 fiscal_period 기준: 1월 6일에
--     2025-12로 전기한 전표는 12월분이다. 2025-13 기간은 12월 31일자 감사수정분이며 따로 한 열로 보인다.
--   - 부호는 표시 방향대로: 수익은 양수, 비용은 음수(모두 대변 - 차변).
--   - 보험료배분접근법(PAA)에서 보험수익은 기대 보험료 수취액을 시간 경과에 따라 배분한 금액이어서(IFRS 17
--     B126) 고르게 움직인다. 보험금에는 2월과 3월에 폭풍 페닉(Storm Fennick)이 들어 있다.
--   - 보유 재보험계약 손익(5500 재보험료 배분액, 5600 재보험 회수액)은 보험서비스비용과 구분해 표시한다
--     (IFRS 17 문단 82, 86).
--   - 합산비율은 경영보고자료의 정의를 따른다: 보험서비스비용에서 보유 재보험계약 순손익을 뺀 금액 ÷ 보험수익.
--
-- 변경 이력
--   2025-02-11  BT  2025년 1월 경영보고자료용 최초 작성. 원장 자체 손익 보고서를 대체.
--   2025-04-09  BT  폭풍 페닉: 이사회 보고용으로 재보험을 재보험료 배분액과 회수액으로 나눠 표시.
--   2026-01-14  BT  13기간을 따로 표시. 누계는 집계를 한 번 더 돌리지 않고 윈도 함수로 계산.
--
-- 유의사항  발생사고요소는 분기말에만 재평가하므로(IFRS 17 적재) 나머지 달의 발생손해액에는 지급보험금과
--           개별추산액 변동만 들어 있다. 보험금은 분기 단위로 볼 것. 7000과 8000에는 포트폴리오가 없다.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @fy_first CHAR(7) = '2025-01';
DECLARE @fy_last  CHAR(7) = '2025-13';

-- 1. 기간별 재무제표 항목 금액과 누계. 계정과목표의 ifrs_line과 비교해 대응을 검증.
WITH movement AS (
    SELECT jh.fiscal_period, a.account_code, a.ifrs_line,
           SUM(jl.credit_amount - jl.debit_amount) AS amount
    FROM gl.journal_line AS jl
    JOIN gl.journal_header AS jh ON jh.journal_id = jl.journal_id
    JOIN gl.account AS a ON a.account_code = jl.account_code
    WHERE jh.fiscal_period BETWEEN @fy_first AND @fy_last
      AND a.account_class IN (N'Income', N'Expense')
    GROUP BY jh.fiscal_period, a.account_code, a.ifrs_line
), mapped AS (
    SELECT m.fiscal_period, m.account_code, m.ifrs_line, m.amount,
           CASE
               WHEN m.account_code = '4000'                  THEN N'Insurance revenue'
               WHEN m.account_code BETWEEN '5000' AND '5399' THEN N'Insurance service expenses'
               WHEN m.account_code IN ('5500', '5600')       THEN N'Income or expenses from reinsurance contracts held'
               WHEN m.account_code = '6000'                  THEN N'Net investment income'
               WHEN m.account_code = '6100'                  THEN N'Insurance finance income or expenses'
               WHEN m.account_code = '6200'                  THEN N'Finance income or expenses from reinsurance contracts held'
               WHEN m.account_code = '7000'                  THEN N'Other operating expenses'
               WHEN m.account_code = '8000'                  THEN N'Income tax'
               ELSE N'UNMAPPED' END AS statement_line,
           CASE
               WHEN m.account_code BETWEEN '4000' AND '5699' THEN 1     -- 보험서비스결과
               WHEN m.account_code BETWEEN '6000' AND '6299' THEN 2     -- 순금융손익
               WHEN m.account_code = '7000'                  THEN 3
               ELSE 4 END AS sort_key
    FROM movement AS m
)
SELECT fiscal_period, sort_key, statement_line,
       SUM(amount) AS amount,
       SUM(SUM(amount)) OVER (PARTITION BY statement_line ORDER BY fiscal_period
                              ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS year_to_date,
       SUM(CASE WHEN ISNULL(ifrs_line, N'') <> statement_line THEN 1 ELSE 0 END) AS chart_differences
FROM mapped
GROUP BY fiscal_period, sort_key, statement_line
ORDER BY fiscal_period, sort_key, statement_line;

-- 2. 경영보고자료 표: 월별 실적과 합산비율. 13기간도 별도 행으로.
WITH monthly AS (
    SELECT jh.fiscal_period,
           SUM(CASE WHEN a.account_code = '4000' THEN jl.credit_amount - jl.debit_amount ELSE 0 END)                  AS insurance_revenue,
           SUM(CASE WHEN a.account_code BETWEEN '5000' AND '5399' THEN jl.credit_amount - jl.debit_amount ELSE 0 END) AS insurance_service_expenses,
           SUM(CASE WHEN a.account_code = '5000' THEN jl.credit_amount - jl.debit_amount ELSE 0 END)                  AS of_which_claims_incurred,
           SUM(CASE WHEN a.account_code IN ('5500', '5600') THEN jl.credit_amount - jl.debit_amount ELSE 0 END)       AS net_reinsurance_result,
           SUM(CASE WHEN a.account_code BETWEEN '6000' AND '6299' THEN jl.credit_amount - jl.debit_amount ELSE 0 END) AS net_financial_result,
           SUM(CASE WHEN a.account_code = '7000' THEN jl.credit_amount - jl.debit_amount ELSE 0 END)                  AS other_operating_expenses,
           SUM(CASE WHEN a.account_code = '8000' THEN jl.credit_amount - jl.debit_amount ELSE 0 END)                  AS income_tax
    FROM gl.journal_header AS jh
    JOIN gl.journal_line AS jl ON jl.journal_id = jh.journal_id
    JOIN gl.account AS a ON a.account_code = jl.account_code
    WHERE jh.fiscal_period BETWEEN @fy_first AND @fy_last
      AND a.account_class IN (N'Income', N'Expense')
    GROUP BY jh.fiscal_period
)
SELECT fiscal_period, insurance_revenue, insurance_service_expenses, of_which_claims_incurred, net_reinsurance_result,
       insurance_revenue + insurance_service_expenses + net_reinsurance_result                      AS insurance_service_result,
       net_financial_result,
       insurance_revenue + insurance_service_expenses + net_reinsurance_result
           + net_financial_result + other_operating_expenses                                        AS profit_before_tax,
       income_tax,
       CAST(-(insurance_service_expenses + net_reinsurance_result) / NULLIF(insurance_revenue, 0) AS DECIMAL(7, 4)) AS combined_ratio,
       CAST(-SUM(insurance_service_expenses + net_reinsurance_result) OVER (ORDER BY fiscal_period)
            / NULLIF(SUM(insurance_revenue) OVER (ORDER BY fiscal_period), 0) AS DECIMAL(7, 4))     AS combined_ratio_ytd
FROM monthly
ORDER BY fiscal_period;
