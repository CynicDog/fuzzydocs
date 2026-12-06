-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: 2025 회계연도, 기간이 마감된 뒤 그 기간으로 전기된 전표
--
-- 목적      감사위원회 연말 보고자료에 들어가는 결산 마감 준수 현황. 전기 기간의 마감일보다 전기일이 늦은 전표를
--           모두 뽑아 원천 시스템별·작성자 적요별로 묶고, 며칠 늦었는지, 금액이 얼마인지, 어느 계정을 건드렸는지를
--           함께 보인다.
-- 작성자    Brian Treacy, 재무관리팀장
-- 작성일    2026-02-03
-- 서버      KMFIN01 (SQL Server), 데이터베이스 KMFIN
-- 원천      gl.journal_header(전표 머리), gl.journal_line(전표 행), gl.account(계정과목)
-- 분석 질문  마감된 기간에 들어온 전표는 어느 시스템에서, 어떤 사유로 들어왔는가. 월 실적이 이사회에 보고된 뒤
--           손익을 바꾼 전표가 있는가.
--
-- 규칙      - 마감일은 재무 결산 일정 기준: 월말은 5영업일, 분기말은 8영업일(그 사이에 IFRS 17 적재가 돈다),
--             12월은 2026년 1월 23일, 감사수정 기간 2025-13은 2026년 2월 27일. 공휴일은 아래 일정표에서 직접 뺐다.
--           - 지연 = posting_date가 마감일보다 늦은 경우. 인터페이스 재실행 때문에 기간 잠금을 열어 두므로 원장이
--             이를 막지 못한다. 이 보고서가 재는 통제 공백이 바로 이것이다.
--           - 손익 영향 = Income·Expense 계정의 대변 - 차변. 손익 영향이 없는 지연 전표는 재무상태표 안에서
--             재분류만 한 것이어서 보고 실적에는 덜 중요하다.
--           - 적요는 작성자가 입력한 그대로 묶되 앞뒤 공백을 지우고 대문자로 바꿔, "Accrual reversal"과
--             "ACCRUAL REVERSAL "이 한 묶음이 되게 한다.
--
-- 변경 이력
--   2025-05-14  BT  2025년 1분기 최초 작성. 폭풍 페닉(Storm Fennick) 준비금 전표가 4월 14일에 3월 기간으로
--                   들어온 일이 계기.
--   2025-10-16  BT  일정표를 2025-13까지 확장. 손익 영향 열 추가. 원천 시스템과 함께 적요별로도 묶음.
--   2026-02-03  BT  연말 기준: 12월 마감일은 1월 20일 발생사고요소 전표 뒤인 1월 23일.
--
-- 유의사항  마감 후 인터페이스(CLM, IFRS17)를 재실행하면 그날 전표 전체가 역분개와 함께 다시 전기된다. 한 쌍의
--           합은 0이지만 여기에는 두 번 나온다. 건수보다 순액을 먼저 볼 것.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @fy_first CHAR(7) = '2025-01';
DECLARE @fy_last  CHAR(7) = '2025-13';

-- 1. 지연 전표. 전표당 한 행, 행 금액 합계와 건드린 계정 범위.
WITH close_calendar AS (
    SELECT fiscal_period, CAST(close_date AS DATE) AS close_date
    FROM (VALUES ('2025-01', '2025-02-07'), ('2025-02', '2025-03-07'), ('2025-03', '2025-04-10'),
                 ('2025-04', '2025-05-08'), ('2025-05', '2025-06-09'), ('2025-06', '2025-07-10'),
                 ('2025-07', '2025-08-08'), ('2025-08', '2025-09-05'), ('2025-09', '2025-10-10'),
                 ('2025-10', '2025-11-07'), ('2025-11', '2025-12-05'), ('2025-12', '2026-01-23'),
                 ('2025-13', '2026-02-27')) AS v (fiscal_period, close_date)
), late AS (
    SELECT jh.journal_id, jh.fiscal_period, jh.posting_date, cc.close_date,
           ISNULL(jh.source_system, N'MANUAL')                       AS source_system,
           UPPER(LTRIM(RTRIM(jh.description)))                       AS description_key,
           DATEDIFF(DAY, cc.close_date, jh.posting_date)             AS days_late,
           COUNT(*)                                                  AS lines,
           SUM(jl.debit_amount)                                      AS debits,
           SUM(CASE WHEN a.account_class IN (N'Income', N'Expense')
                    THEN jl.credit_amount - jl.debit_amount ELSE 0 END) AS pnl_impact,
           MIN(a.account_code)                                       AS first_account,
           MAX(a.account_code)                                       AS last_account
    FROM gl.journal_header AS jh
    JOIN close_calendar AS cc ON cc.fiscal_period = jh.fiscal_period
    JOIN gl.journal_line AS jl ON jl.journal_id = jh.journal_id
    JOIN gl.account AS a ON a.account_code = jl.account_code
    WHERE jh.fiscal_period BETWEEN @fy_first AND @fy_last
      AND jh.posting_date > cc.close_date
    GROUP BY jh.journal_id, jh.fiscal_period, jh.posting_date, cc.close_date, jh.source_system, jh.description
)
SELECT source_system, description_key,
       COUNT(*)                                                      AS journals,
       SUM(lines)                                                    AS lines,
       MIN(fiscal_period)                                            AS first_period,
       MAX(fiscal_period)                                            AS last_period,
       MAX(days_late)                                                AS most_days_late,
       CAST(AVG(CAST(days_late AS DECIMAL(9, 2))) AS DECIMAL(9, 1))  AS average_days_late,
       SUM(debits)                                                   AS gross_debits,
       SUM(pnl_impact)                                               AS pnl_impact,
       SUM(CASE WHEN pnl_impact <> 0 THEN 1 ELSE 0 END)              AS journals_moving_pnl,
       STRING_AGG(CAST(journal_id AS VARCHAR(20)), ', ') WITHIN GROUP (ORDER BY journal_id) AS journal_ids
FROM late
GROUP BY ROLLUP (source_system, description_key)
ORDER BY GROUPING(source_system), source_system, GROUPING(description_key), SUM(debits) DESC;

-- 2. 기간별 집계. 마감마다 통과한 지연 전표 건수와 그 기간 전체 전표 중 비중.
WITH close_calendar AS (
    SELECT fiscal_period, CAST(close_date AS DATE) AS close_date
    FROM (VALUES ('2025-01', '2025-02-07'), ('2025-02', '2025-03-07'), ('2025-03', '2025-04-10'),
                 ('2025-04', '2025-05-08'), ('2025-05', '2025-06-09'), ('2025-06', '2025-07-10'),
                 ('2025-07', '2025-08-08'), ('2025-08', '2025-09-05'), ('2025-09', '2025-10-10'),
                 ('2025-10', '2025-11-07'), ('2025-11', '2025-12-05'), ('2025-12', '2026-01-23'),
                 ('2025-13', '2026-02-27')) AS v (fiscal_period, close_date)
)
SELECT jh.fiscal_period, cc.close_date,
       COUNT(DISTINCT jh.journal_id)                                                        AS journals,
       COUNT(DISTINCT CASE WHEN jh.posting_date > cc.close_date THEN jh.journal_id END)     AS late_journals,
       CAST(COUNT(DISTINCT CASE WHEN jh.posting_date > cc.close_date THEN jh.journal_id END) * 1.0
            / NULLIF(COUNT(DISTINCT jh.journal_id), 0) AS DECIMAL(6, 4))                    AS late_share,
       SUM(CASE WHEN jh.posting_date > cc.close_date THEN jl.debit_amount ELSE 0 END)       AS late_debits
FROM gl.journal_header AS jh
JOIN gl.journal_line AS jl ON jl.journal_id = jh.journal_id
JOIN close_calendar AS cc ON cc.fiscal_period = jh.fiscal_period
GROUP BY jh.fiscal_period, cc.close_date
ORDER BY jh.fiscal_period;
