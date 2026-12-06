-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: 2025년 상반기 보험금 현금흐름. 보상시스템(KMCLM01)의 월별·포트폴리오별 지급보험금과
-- 총계정원장의 지급보험금 대사
--
-- 목적      월별 보험금 현금 대사를 상반기 기간으로 실행. 보상시스템이 SEPA 계좌이체로 지급한 금액을 월별·포트폴리오별로
--           보상 인터페이스가 원장에 전기한 현금과 맞춰 보고, 누적 차이, 그 뒤에 있는 월말 지급 배치, 보상시스템에서
--           사고를 찾을 수 없는 지급 건을 함께 뽑는다.
-- 작성자    Brian Treacy, 재무관리팀장
-- 작성일    2025-07-22
-- 서버      KMFIN01 (SQL Server), 데이터베이스 KMFIN. 보상시스템은 연결된 서버 KMCLM01로 조회
-- 원천      KMCLM01.KMCLAIMS.CLM.PAYMENT(보험금 지급), KMCLM01.KMCLAIMS.CLM.CLAIM(사고 기본), gl.journal_line(전표 행),
--           gl.journal_header(전표 머리), gl.account(계정과목)
-- 분석 질문  보상시스템이 지급한 보험금을 원장이 월별·포트폴리오별로 빠짐없이 기록했는가?
--
-- 회계 처리
--   - 원장의 지급보험금: 보상 인터페이스 전표(source_system CLM)가 1000 은행 예금에 기록한 대변 - 차변. 이 전표의
--     차변은 2200이다(발생사고요소가 지급으로 정산됨. 발생손해액은 추산액을 쌓을 때 5000으로 이미 처리). 반환된
--     SEPA 지급은 예금 차변으로 돌아와 상계된다.
--   - 월 기준: 보상시스템은 PAY_DT, 원장은 회계기간. 인터페이스가 월 마지막 영업일 배치를 다음 날 아침에 지급한
--     달로 소급해 전기하기 때문이다.
--   - 두 지급 유형을 모두 포함: 'IN'은 보험금, 'EX'는 사고 처리에 쓴 수수료·비용(손해사정사, 기술사, 변호사).
--     둘 다 발생사고요소의 현금흐름이다.
--   - 유로만 대상. 보험금은 SEPA 계좌이체로 지급한다.
--
-- 변경 이력
--   2025-03-11  BT  2월분 최초 작성. 폭풍 전담반의 지급 건수가 기존 점검으로 감당이 안 되면서 만듦.
--   2025-07-22  BT  상반기로 확대. 월말 배치를 배치 ID로 원장과 대조, 사고 없는 지급 건 추가.
--
-- 유의사항  폭풍이 있던 달에는 연결된 서버 조회에 몇 분이 걸린다. 그래서 보상 쪽에서 먼저 집계한 뒤 조인한다.
--           보상시스템의 LOB_CD는 사고의 보종이며 원장의 포트폴리오 코드와 같다.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @first_month DATE = DATEFROMPARTS(2025, 1, 1);
DECLARE @last_month  DATE = DATEFROMPARTS(2025, 6, 1);

-- 1. 월 × 포트폴리오: 보상시스템, 원장, 차이와 누적 차이.
WITH month_spine AS (
    SELECT @first_month AS month_start
    UNION ALL
    SELECT DATEADD(MONTH, 1, month_start) FROM month_spine WHERE month_start < @last_month
), portfolio AS (
    SELECT portfolio_code FROM (VALUES ('MOT'), ('HHD'), ('COM'), ('LIA'), ('MAR')) AS v (portfolio_code)
), claims_paid AS (
    SELECT c.LOB_CD, DATEFROMPARTS(YEAR(p.PAY_DT), MONTH(p.PAY_DT), 1)       AS month_start,
           SUM(p.PAY_AMT)                                                    AS paid_eur,
           SUM(CASE WHEN p.PAY_TYP_CD = 'IN' THEN p.PAY_AMT ELSE 0 END)       AS indemnity_eur,
           SUM(CASE WHEN p.PAY_TYP_CD = 'EX' THEN p.PAY_AMT ELSE 0 END)       AS fees_eur,
           COUNT(*)                                                          AS payments
    FROM KMCLM01.KMCLAIMS.CLM.PAYMENT AS p
    JOIN KMCLM01.KMCLAIMS.CLM.CLAIM AS c ON c.CLM_NO = p.CLM_NO
    WHERE p.PAY_DT >= @first_month AND p.PAY_DT < DATEADD(MONTH, 1, @last_month) AND p.CCY_CD = 'EUR'
    GROUP BY c.LOB_CD, DATEFROMPARTS(YEAR(p.PAY_DT), MONTH(p.PAY_DT), 1)
), ledger_paid AS (
    SELECT jl.portfolio_code,
           DATEFROMPARTS(CAST(LEFT(jh.fiscal_period, 4) AS INT), CAST(RIGHT(jh.fiscal_period, 2) AS INT), 1) AS month_start,
           SUM(jl.credit_amount - jl.debit_amount) AS paid_eur
    FROM gl.journal_header AS jh
    JOIN gl.journal_line AS jl ON jl.journal_id = jh.journal_id
    JOIN gl.account AS a ON a.account_code = jl.account_code
    WHERE a.account_code = '1000' AND jh.source_system = N'CLM'
      AND jh.fiscal_period BETWEEN FORMAT(@first_month, 'yyyy-MM') AND FORMAT(@last_month, 'yyyy-MM')
    GROUP BY jl.portfolio_code, jh.fiscal_period
)
SELECT s.month_start, pf.portfolio_code,
       ISNULL(cp.paid_eur, 0) AS claims_system_eur, cp.indemnity_eur, cp.fees_eur, cp.payments,
       ISNULL(lp.paid_eur, 0) AS ledger_eur,
       ISNULL(lp.paid_eur, 0) - ISNULL(cp.paid_eur, 0) AS difference_eur,
       SUM(ISNULL(lp.paid_eur, 0) - ISNULL(cp.paid_eur, 0))
           OVER (PARTITION BY pf.portfolio_code ORDER BY s.month_start
                 ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS cumulative_difference_eur
FROM month_spine AS s
CROSS JOIN portfolio AS pf
LEFT JOIN claims_paid AS cp ON cp.month_start = s.month_start AND cp.LOB_CD = pf.portfolio_code
LEFT JOIN ledger_paid AS lp ON lp.month_start = s.month_start AND lp.portfolio_code = pf.portfolio_code
ORDER BY pf.portfolio_code, s.month_start;

-- 2. 매월 마지막 3영업일의 지급 배치와 각 배치를 실은 인터페이스 전표
--    (인터페이스가 전표 적요에 배치 ID를 적는다).
SELECT p.PAY_RUN_ID, MIN(p.PAY_DT) AS paid_on, COUNT(*) AS payments, SUM(p.PAY_AMT) AS run_eur,
       MIN(jh.journal_id) AS journal_id, MIN(jh.posting_date) AS posted_on, MIN(jh.fiscal_period) AS fiscal_period,
       CASE WHEN MIN(jh.journal_id) IS NULL THEN N'Not in the ledger'
            WHEN MIN(jh.fiscal_period) <> FORMAT(MIN(p.PAY_DT), 'yyyy-MM') THEN N'Posted to another period'
            ELSE N'' END AS cut_off
FROM KMCLM01.KMCLAIMS.CLM.PAYMENT AS p
LEFT JOIN gl.journal_header AS jh ON jh.source_system = N'CLM' AND jh.description LIKE N'%' + p.PAY_RUN_ID + N'%'
WHERE p.PAY_DT >= @first_month AND p.PAY_DT < DATEADD(MONTH, 1, @last_month)
  AND p.PAY_DT > DATEADD(DAY, -5, EOMONTH(p.PAY_DT))
GROUP BY p.PAY_RUN_ID
ORDER BY paid_on;

-- 3. 포트폴리오별 집계에서 빠지는 지급 건: 사고가 없거나, 사고번호의 보종이 LOB_CD와 다른 건.
SELECT p.PAY_ID, p.CLM_NO, p.PAY_DT, p.PAY_AMT, p.PAY_TYP_CD, p.PAY_RUN_ID, c.LOB_CD,
       CASE WHEN c.CLM_NO IS NULL THEN N'No claim' ELSE N'Line in claim number differs' END AS issue
FROM KMCLM01.KMCLAIMS.CLM.PAYMENT AS p
LEFT JOIN KMCLM01.KMCLAIMS.CLM.CLAIM AS c ON c.CLM_NO = p.CLM_NO
WHERE p.PAY_DT >= @first_month AND p.PAY_DT < DATEADD(MONTH, 1, @last_month)
  AND (c.CLM_NO IS NULL OR SUBSTRING(p.CLM_NO, 4, 3) <> c.LOB_CD)
ORDER BY p.PAY_DT, p.PAY_ID;
