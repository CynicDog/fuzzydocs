-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: 월별·포트폴리오별 원수보험료, 총계정원장과 레이크하우스 보험료 거래의 대사,
-- 2025년 1월~9월
--
-- 목적      회사가 원수보험료를 읽는 두 곳의 보험료 대사. 하나는 원장(계약 시스템 인터페이스가 전기하는 2100 계정),
--           다른 하나는 언더라이팅 MI의 원천인 레이크하우스의 표준화된 보험료 거래(silver.premium_transaction,
--           기존 계약관리시스템과 Larch(차세대 계약관리시스템)에서 적재)다. 3분기 중 Larch 이관 배치로 계약이
--           옮겨 갔으므로 3분기 기준으로 돌린다.
-- 작성자    Ciara Nolan, 재무보고팀(Deirdre Folan 팀) 재무보고 담당
-- 작성일    2025-10-08
-- 서버      KMFIN01 (SQL Server), 데이터베이스 KMFIN. 레이크하우스는 연결된 서버 KMDW01로 읽음
-- 원천      gl.journal_line(전표 행), gl.journal_header(전표 머리), gl.account(계정과목),
--           KMDW01.spark_catalog.silver.premium_transaction(보험료 거래), KMDW01.spark_catalog.silver.policy(계약)
-- 분석 질문  원장의 원수보험료가 레이크하우스 보험료 거래와 월별, 포트폴리오별, 작성 시스템별로 맞는가.
--
-- 회계 처리
--   - 원장 원수보험료: 계약 시스템(source_system PAS 또는 LARCH) 전표의 2100 대변 - 차변, fiscal_period 기준.
--     보험료배분접근법에서 원수보험료는 잔여보장요소에 더해졌다가 보장기간에 걸쳐 보험수익으로 인식된다
--     (IFRS 17 문단 55). 원수보험료 자체는 수익이 아니다.
--   - 레이크하우스: 거래일 기준 gross_written_premium, 모든 거래 유형(신계약, 갱신, 중도 배서, 해지. 해지는
--     음수). 포트폴리오는 계약의 보종.
--   - 양쪽 모두 보험부과금(levy) 3%와 보험보상기금(ICF) 분담금을 뺀다. 원장은 이를 기타부채에, 레이크하우스는
--     별도 열에 둔다(참고용으로 표시).
--
-- 변경 이력
--   2025-05-07  CN  1분기용 최초 작성: 월별 합계.
--   2025-10-08  CN  8월 Larch 이관 배치 이후 포트폴리오별, 원천 시스템별 집계로 확장.
--
-- 유의사항  월 말일에 입력한 거래는 인터페이스가 실행을 놓치면 다음 기간 원장에 들어갈 수 있다. 이런 차이는 다음
--           달에 되돌아가며 누적 차이 열에서 확인된다. Larch로 이관한 계약의 과거 거래는 양쪽 모두 PAS로 남는다.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @first_date DATE = DATEFROMPARTS(2025, 1, 1);
DECLARE @last_date  DATE = DATEFROMPARTS(2025, 9, 30);

-- 1. 월별·포트폴리오별.
WITH period_spine AS (
    SELECT fiscal_period
    FROM (VALUES ('2025-01'), ('2025-02'), ('2025-03'), ('2025-04'), ('2025-05'), ('2025-06'),
                 ('2025-07'), ('2025-08'), ('2025-09')) AS v (fiscal_period)
), portfolio AS (
    SELECT portfolio_code FROM (VALUES ('MOT'), ('HHD'), ('COM'), ('LIA'), ('MAR')) AS v (portfolio_code)
), ledger AS (
    SELECT jh.fiscal_period, jl.portfolio_code, SUM(jl.credit_amount - jl.debit_amount) AS written_eur
    FROM gl.journal_line AS jl
    JOIN gl.journal_header AS jh ON jh.journal_id = jl.journal_id
    JOIN gl.account AS a ON a.account_code = jl.account_code
    WHERE a.account_code = '2100' AND jh.source_system IN (N'PAS', N'LARCH')
      AND jh.fiscal_period BETWEEN '2025-01' AND '2025-09'
    GROUP BY jh.fiscal_period, jl.portfolio_code
), lakehouse AS (
    SELECT FORMAT(pt.transaction_date, 'yyyy-MM') AS fiscal_period, po.line_of_business,
           SUM(pt.gross_written_premium)                                                      AS written_eur,
           SUM(CASE WHEN pt.transaction_type IN ('NB', 'RN') THEN pt.gross_written_premium ELSE 0 END) AS new_and_renewal_eur,
           SUM(CASE WHEN pt.transaction_type IN ('MA', 'CN') THEN pt.gross_written_premium ELSE 0 END) AS adjustments_eur,
           SUM(pt.levy)                                                                       AS levy_eur
    FROM KMDW01.spark_catalog.silver.premium_transaction AS pt
    JOIN KMDW01.spark_catalog.silver.policy AS po ON po.policy_number = pt.policy_number AND po.term_seq = pt.term_seq
    WHERE pt.transaction_date BETWEEN @first_date AND @last_date
    GROUP BY FORMAT(pt.transaction_date, 'yyyy-MM'), po.line_of_business
)
SELECT s.fiscal_period, pf.portfolio_code,
       ISNULL(g.written_eur, 0) AS ledger_eur,
       ISNULL(l.written_eur, 0) AS lakehouse_eur, l.new_and_renewal_eur, l.adjustments_eur, l.levy_eur,
       ISNULL(g.written_eur, 0) - ISNULL(l.written_eur, 0) AS difference_eur,
       SUM(ISNULL(g.written_eur, 0) - ISNULL(l.written_eur, 0))
           OVER (PARTITION BY pf.portfolio_code ORDER BY s.fiscal_period
                 ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)  AS cumulative_difference_eur,
       CAST((ISNULL(g.written_eur, 0) - ISNULL(l.written_eur, 0)) / NULLIF(l.written_eur, 0) AS DECIMAL(9, 5)) AS difference_pct
FROM period_spine AS s
CROSS JOIN portfolio AS pf
LEFT JOIN ledger AS g ON g.fiscal_period = s.fiscal_period AND g.portfolio_code = pf.portfolio_code
LEFT JOIN lakehouse AS l ON l.fiscal_period = s.fiscal_period AND l.line_of_business = pf.portfolio_code
ORDER BY pf.portfolio_code, s.fiscal_period;

-- 2. 포트폴리오별·작성 시스템별 누계. Larch 이관 검증용.
WITH ledger_ytd AS (
    SELECT jl.portfolio_code, jh.source_system, SUM(jl.credit_amount - jl.debit_amount) AS written_eur
    FROM gl.journal_line AS jl
    JOIN gl.journal_header AS jh ON jh.journal_id = jl.journal_id
    WHERE jl.account_code = '2100' AND jh.source_system IN (N'PAS', N'LARCH')
      AND jh.fiscal_period BETWEEN '2025-01' AND '2025-09'
    GROUP BY jl.portfolio_code, jh.source_system
), lakehouse_ytd AS (
    SELECT po.line_of_business, po.source_system, SUM(pt.gross_written_premium) AS written_eur,
           COUNT(DISTINCT pt.policy_number) AS policies
    FROM KMDW01.spark_catalog.silver.premium_transaction AS pt
    JOIN KMDW01.spark_catalog.silver.policy AS po ON po.policy_number = pt.policy_number AND po.term_seq = pt.term_seq
    WHERE pt.transaction_date BETWEEN @first_date AND @last_date
    GROUP BY po.line_of_business, po.source_system
)
SELECT COALESCE(g.portfolio_code, l.line_of_business) AS portfolio_code,
       COALESCE(g.source_system, l.source_system)     AS source_system,
       g.written_eur AS ledger_eur, l.written_eur AS lakehouse_eur, l.policies,
       ISNULL(g.written_eur, 0) - ISNULL(l.written_eur, 0) AS difference_eur
FROM ledger_ytd AS g
FULL OUTER JOIN lakehouse_ytd AS l ON l.line_of_business = g.portfolio_code AND l.source_system = g.source_system
ORDER BY portfolio_code, source_system;
