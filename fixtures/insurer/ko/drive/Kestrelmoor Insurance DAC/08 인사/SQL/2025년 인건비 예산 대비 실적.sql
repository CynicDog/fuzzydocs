-- =====================================================================================================================
-- 2025년 부문별·월별 인건비와 연간 예산 대비 실적, 급여와 총계정원장 대사
--
-- 목적      연말 인사 보고 자료의 인건비 항목. 2025년 급여기간별로 부문마다 든 인건비(기본급·수당, 연장근로수당,
--           변동급, 회사 부담 PRSI·연금), 월 예산, 당월·누계 차이를 낸다. 이어서 급여기간별 급여를 총계정원장의
--           급여 전표와 대사해 인사 보고 자료와 재무제표의 인건비가 같은지 확인한다.
-- 작성자    Orlaith Breen, 인사 분석 담당(Gráinne Hollis 인사총괄 요청, Brian Treacy 재무관리팀장 팀과 공동)
-- 작성일    2026-01-16
-- 서버      KMHR01 (SQL Server), 데이터베이스 KMHR, 스키마 hr. 원장은 연결된 서버 KMFIN01로 조회
--           (KMFIN01.KMFIN.gl, 서버.데이터베이스.스키마.개체의 4단계 이름)
-- 원천      hr.PAYROLL_LINE(급여 내역), hr.EMPLOYEE(직원), hr.ORG_UNIT(조직), KMFIN01.KMFIN.gl.journal_line(전표 행),
--           gl.journal_header(전표 머리), gl.account(계정과목)
-- 적재 대상 없음
--
-- 분석 질문  2025년 인건비 예산을 넘긴 부문은 어디이고 어느 달인가. 급여와 원장이 급여기간마다 일치하는가.
--
-- 규칙      - 비용 항목: BASIC, ALLOWANCE, SHIFT, OVERTIME, BONUS, ER_PRSI, ER_PENSION. 직원 공제분(PAYE, USC,
--             EE_PRSI, EE_PENSION)은 총급여 안에 있으므로 다시 더하지 않는다. 3번 쿼리는 어느 목록에도 없는
--             항목을 나열하며, 10월에 새 REDUNDANCY 항목을 찾아낸 것도 이 쿼리다.
--           - 부문: 직원의 현재 소속 기준(EMPLOYEE에 이력이 없음). 부서 이동자는 1년 치 전부가 현재 부문에 잡힌다.
--           - 예산: 2024년 12월 승인한 예산 자료의 부문별 2025년 인건비 예산을 아래에 직접 입력하고 12개월에 고르게
--             나눈다. 코크 구조조정의 법정 해고수당과 위로금은 보상 부문이 아니라 전사 공통으로 편성했으므로
--             REDUNDANCY 항목은 1번 쿼리에서 빼고, 2번 쿼리에는 두며(원장에 있으므로), 3번 쿼리에 따로 보인다.
--           - 원장: source_system이 'PAYROLL'인 전표 중 Expense 계정, 차변 - 대변, 회계기간별.
--
-- 변경 이력
--   2025-04-14  OB  1분기용 최초 작성. 폭풍 전담반 연장근로 문의 대응으로 보상 부문만.
--   2025-07-21  OB  전 부문으로 확대. 누계 차이 추가. 비용에서 빠져 있던 회사 부담 연금 추가.
--   2026-01-16  OB  연말 실행. 연결된 서버로 급여·원장 대사 추가. 미확인 급여 항목 나열.
--
-- 유의사항  급여기간은 달력상의 월('2025-01')이며 12월 상여금은 12월 급여기간에 지급한다.
--           개인정보: 급여는 개인정보다. 합계를 내려고 사번 단위로 금액을 읽을 뿐 한 사람에 관한 결과 행은 없고,
--           이름, 급여 계좌, PPS 번호는 읽지 않는다. 처리 근거: GDPR 제6조 제1항 (b)호·(c)호(급여 지급과 회계
--           처리). 직원이 5명 미만인 부문(2025년에는 없음)은 자료가 인사·재무 밖으로 나가기 전에 몇 달씩 묶어야
--           한다.
-- =====================================================================================================================

-- 1. 부문별·월별 인건비와 예산 대비 실적
WITH budget AS (
    SELECT b.function_name, b.annual_budget
    FROM (VALUES (N'Underwriting', 7050000.00), (N'Claims', 13900000.00),
                 (N'Distribution and customer service', 6300000.00), (N'Finance', 3800000.00),
                 (N'Actuarial', 2150000.00), (N'Risk, compliance and internal audit', 2250000.00),
                 (N'Information technology', 9900000.00), (N'People', 1120000.00),
                 (N'Executive office', 2000000.00)) AS b (function_name, annual_budget)
),
cost AS (
    SELECT pl.PAY_PERIOD,
           ISNULL(ou.FUNCTION_NAME, N'Unassigned')                                                   AS function_name,
           SUM(CASE WHEN pl.PAY_ELEMENT IN ('BASIC', 'ALLOWANCE', 'SHIFT') THEN pl.AMOUNT ELSE 0 END) AS basic_pay,
           SUM(CASE WHEN pl.PAY_ELEMENT = 'OVERTIME' THEN pl.AMOUNT ELSE 0 END)                      AS overtime,
           SUM(CASE WHEN pl.PAY_ELEMENT = 'BONUS' THEN pl.AMOUNT ELSE 0 END)                         AS variable_pay,
           SUM(CASE WHEN pl.PAY_ELEMENT IN ('ER_PRSI', 'ER_PENSION') THEN pl.AMOUNT ELSE 0 END)      AS employer_costs,
           SUM(pl.AMOUNT)                                                                            AS total_cost,
           COUNT(DISTINCT pl.EMP_NO)                                                                 AS paid_staff
    FROM hr.PAYROLL_LINE AS pl
    INNER JOIN hr.EMPLOYEE AS e ON e.EMP_NO = pl.EMP_NO
    LEFT JOIN hr.ORG_UNIT AS ou ON ou.ORG_UNIT_CD = e.ORG_UNIT_CD
    WHERE pl.PAY_PERIOD BETWEEN '2025-01' AND '2025-12'
      AND pl.PAY_ELEMENT IN ('BASIC', 'ALLOWANCE', 'SHIFT', 'OVERTIME', 'BONUS', 'ER_PRSI', 'ER_PENSION')
    GROUP BY pl.PAY_PERIOD, ou.FUNCTION_NAME
)
SELECT c.function_name,
       c.PAY_PERIOD,
       c.paid_staff,
       c.basic_pay, c.overtime, c.variable_pay, c.employer_costs, c.total_cost,
       CAST(b.annual_budget / 12 AS DECIMAL(14, 2))                                             AS month_budget,
       CAST(c.total_cost - b.annual_budget / 12 AS DECIMAL(14, 2))                              AS month_variance,
       SUM(c.total_cost) OVER (PARTITION BY c.function_name ORDER BY c.PAY_PERIOD
                               ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)                AS ytd_cost,
       CAST(b.annual_budget * CAST(RIGHT(c.PAY_PERIOD, 2) AS INT) / 12 AS DECIMAL(14, 2))       AS ytd_budget,
       CAST(100.0 * (SUM(c.total_cost) OVER (PARTITION BY c.function_name ORDER BY c.PAY_PERIOD
                                             ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)
                     / NULLIF(b.annual_budget * CAST(RIGHT(c.PAY_PERIOD, 2) AS INT) / 12, 0) - 1)
            AS DECIMAL(6, 1))                                                                   AS ytd_variance_pct
FROM cost AS c
LEFT JOIN budget AS b ON b.function_name = c.function_name
ORDER BY c.function_name, c.PAY_PERIOD;

-- 2. 급여기간별 급여·원장 대사: 급여 비용 항목과 Expense 계정의 PAYROLL 전표 비교
WITH payroll AS (
    SELECT pl.PAY_PERIOD,
           SUM(pl.AMOUNT)                                              AS payroll_cost,
           SUM(CASE WHEN e.EMP_NO IS NULL THEN pl.AMOUNT ELSE 0 END)   AS paid_without_employee
    FROM hr.PAYROLL_LINE AS pl
    LEFT JOIN hr.EMPLOYEE AS e ON e.EMP_NO = pl.EMP_NO
    WHERE pl.PAY_PERIOD BETWEEN '2025-01' AND '2025-12'
      AND pl.PAY_ELEMENT IN ('BASIC', 'ALLOWANCE', 'SHIFT', 'OVERTIME', 'BONUS', 'ER_PRSI', 'ER_PENSION', 'REDUNDANCY')
    GROUP BY pl.PAY_PERIOD
),
ledger AS (
    SELECT jh.fiscal_period, SUM(jl.debit_amount - jl.credit_amount) AS ledger_cost
    FROM KMFIN01.KMFIN.gl.journal_line AS jl
    INNER JOIN KMFIN01.KMFIN.gl.journal_header AS jh ON jh.journal_id = jl.journal_id
    INNER JOIN KMFIN01.KMFIN.gl.account AS a ON a.account_code = jl.account_code
    WHERE jh.source_system = 'PAYROLL'
      AND a.account_class = 'Expense'
      AND jh.fiscal_period BETWEEN '2025-01' AND '2025-12'
    GROUP BY jh.fiscal_period
)
SELECT COALESCE(p.PAY_PERIOD, l.fiscal_period)                       AS period,
       p.payroll_cost,
       l.ledger_cost,
       ISNULL(p.payroll_cost, 0) - ISNULL(l.ledger_cost, 0)          AS difference,
       p.paid_without_employee
FROM payroll AS p
FULL JOIN ledger AS l ON l.fiscal_period = p.PAY_PERIOD
ORDER BY period;

-- 3. 2025년 급여 항목 중 비용 항목도, 알려진 공제 항목도 아닌 것
SELECT pl.PAY_ELEMENT, ISNULL(ou.FUNCTION_NAME, N'Unassigned') AS function_name,
       COUNT(*) AS lines, SUM(pl.AMOUNT) AS amount
FROM hr.PAYROLL_LINE AS pl
INNER JOIN hr.EMPLOYEE AS e ON e.EMP_NO = pl.EMP_NO
LEFT JOIN hr.ORG_UNIT AS ou ON ou.ORG_UNIT_CD = e.ORG_UNIT_CD
WHERE pl.PAY_PERIOD BETWEEN '2025-01' AND '2025-12'
  AND pl.PAY_ELEMENT NOT IN ('BASIC', 'ALLOWANCE', 'SHIFT', 'OVERTIME', 'BONUS', 'ER_PRSI', 'ER_PENSION',
                             'PAYE', 'USC', 'EE_PRSI', 'EE_PENSION')
GROUP BY pl.PAY_ELEMENT, ou.FUNCTION_NAME
ORDER BY amount DESC;
