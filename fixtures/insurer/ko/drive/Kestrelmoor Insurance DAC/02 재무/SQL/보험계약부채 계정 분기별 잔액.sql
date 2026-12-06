-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: 보험계약부채 계정의 2025년 분기말 잔액
--
-- 목적      재무상태표 "보험계약부채"를 이루는 원장 계정(2100 잔여보장요소, 2200 발생사고요소)과 그에 대응하는
--           재보험계약자산(1300)의 잔액 추이. 2024년 말 잔액에서 출발해 분기별 변동과 포트폴리오별 분해를 함께
--           본다. 3분기 관리회계 분석적 검토에 쓰고, 연말 문단 100 조정표의 틀로도 쓴다.
-- 작성자    Ciara Nolan, 재무보고 담당, 재무보고팀(Deirdre Folan 팀)
-- 작성일    2025-11-04
-- 서버      KMFIN01 (SQL Server), 데이터베이스 KMFIN
-- 원천      gl.journal_line(전표 행), gl.journal_header(전표 머리), gl.account(계정과목)
-- 분석 질문  2025년 잔여보장요소, 발생사고요소, 재보험자산이 분기마다 어떻게 움직였고, 발생사고요소 변동은 어느
--           포트폴리오에서 나왔는가?
--
-- 회계 처리
--   - 잔액은 최초 전기부터의 누적. 분기는 회계기간의 분기이므로 13기간은 4분기에 넣는다. 부채는 대변 - 차변,
--     자산은 차변 - 대변으로 둘 다 양수로 표시한다.
--   - 보험료배분접근법의 잔여보장요소는 보험료를 받으면 늘고, 보험수익이 경과하고 보험취득현금흐름을 이연해
--     차감하면 줄어든다(IFRS 17 문단 55). 발생사고요소는 발생손해액으로 늘고 지급보험금으로 준다. 폭풍
--     페닉(Storm Fennick)으로 1분기에 발생사고요소가 크게 늘었고 3분기까지 지급으로 줄었다.
--   - 1300은 IFRS 17 문단 78이 보유 재보험계약을 표시하는 방식대로 순액으로 둔다. 재보험 자산·부채는
--     보험계약부채와 상계하지 않는다.
--
-- 변경 이력
--   2025-07-15  CN  2025년 2분기, 반기 검토용 최초 작성.
--   2025-11-04  CN  3분기: 2200의 포트폴리오별 분해와 전분기 대비 변동 추가. 2024년 말 잔액을 Q0 행으로.
--
-- 유의사항  발생사고요소는 분기말에만 재평가한다(IFRS 17 적재 전표, 대략 영업일 6일째 전기). 그 전표가 들어온 뒤에야
--           분기 잔액을 믿을 수 있다. 포트폴리오가 없는 행(6월까지 회사 단위로 전기한 발생사고요소 할인 상각)은
--           포트폴리오 '---'로 나온다.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @first_period CHAR(7) = '2025-01';
DECLARE @last_period  CHAR(7) = '2025-13';

-- 1. 계정·분기별 잔액: 2024년 말 잔액을 Q0으로 두고, 분기별 변동과 기말 잔액.
WITH movement AS (
    SELECT a.account_code, a.account_name,
           CASE WHEN jh.fiscal_period < @first_period THEN 0
                WHEN jh.fiscal_period = '2025-13'     THEN 4
                ELSE (CAST(RIGHT(jh.fiscal_period, 2) AS INT) + 2) / 3 END AS fiscal_quarter,
           SUM(CASE WHEN a.account_class = N'Asset' THEN jl.debit_amount - jl.credit_amount
                    ELSE jl.credit_amount - jl.debit_amount END) AS amount
    FROM gl.journal_line AS jl
    JOIN gl.journal_header AS jh ON jh.journal_id = jl.journal_id
    JOIN gl.account AS a ON a.account_code = jl.account_code
    WHERE a.account_code IN ('1300', '2100', '2200')
      AND jh.fiscal_period <= @last_period
    GROUP BY a.account_code, a.account_name,
             CASE WHEN jh.fiscal_period < @first_period THEN 0
                  WHEN jh.fiscal_period = '2025-13'     THEN 4
                  ELSE (CAST(RIGHT(jh.fiscal_period, 2) AS INT) + 2) / 3 END
)
SELECT account_code, account_name, fiscal_quarter,
       CASE fiscal_quarter WHEN 0 THEN N'2024 closing' ELSE CONCAT(N'2025 Q', fiscal_quarter) END AS label,
       IIF(fiscal_quarter = 0, NULL, amount)                                                AS movement,
       SUM(amount) OVER (PARTITION BY account_code ORDER BY fiscal_quarter
                         ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)                  AS closing_balance,
       CAST(amount / NULLIF(SUM(amount) OVER (PARTITION BY account_code ORDER BY fiscal_quarter
                         ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0) AS DECIMAL(7, 4)) AS movement_on_opening
FROM movement
ORDER BY account_code, fiscal_quarter;

-- 2. 포트폴리오·분기별 발생사고요소(2200). 전분기 대비 변동과 포트폴리오별 비중.
WITH lic AS (
    SELECT ISNULL(jl.portfolio_code, '---') AS portfolio_code,
           CASE WHEN jh.fiscal_period < @first_period THEN 0
                WHEN jh.fiscal_period = '2025-13'     THEN 4
                ELSE (CAST(RIGHT(jh.fiscal_period, 2) AS INT) + 2) / 3 END AS fiscal_quarter,
           SUM(jl.credit_amount - jl.debit_amount) AS amount
    FROM gl.journal_line AS jl
    JOIN gl.journal_header AS jh ON jh.journal_id = jl.journal_id
    JOIN gl.account AS a ON a.account_code = jl.account_code
    WHERE a.account_code = '2200' AND jh.fiscal_period <= @last_period
    GROUP BY ISNULL(jl.portfolio_code, '---'),
             CASE WHEN jh.fiscal_period < @first_period THEN 0
                  WHEN jh.fiscal_period = '2025-13'     THEN 4
                  ELSE (CAST(RIGHT(jh.fiscal_period, 2) AS INT) + 2) / 3 END
), balance AS (
    SELECT portfolio_code, fiscal_quarter,
           SUM(amount) OVER (PARTITION BY portfolio_code ORDER BY fiscal_quarter
                             ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS closing_balance
    FROM lic
)
SELECT portfolio_code, fiscal_quarter, closing_balance,
       closing_balance - LAG(closing_balance) OVER (PARTITION BY portfolio_code ORDER BY fiscal_quarter) AS change_on_quarter,
       CAST(closing_balance / NULLIF(SUM(closing_balance) OVER (PARTITION BY fiscal_quarter), 0) AS DECIMAL(6, 4)) AS share_of_lic
FROM balance
ORDER BY fiscal_quarter, portfolio_code;
