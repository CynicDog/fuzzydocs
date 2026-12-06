-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: 2025 회계연도 검토 기준금액 이상 수기 전표의 행·계정 명세와 감사인이 검사하는
-- 위험 특성
--
-- 목적      재무총괄 검토와 외부감사인의 분개 테스트에 쓰는 연말 수기 전표 모집단. 원천 시스템 인터페이스를 거치지
--           않고 전기된 전표 중 차변 합계가 기준금액 이상인 것을 행 단위로 계정과 함께 뽑고, 다시 볼 만한 특성마다
--           표시를 단다. 두 번째 결과는 같은 모집단의 계정별 합계.
-- 작성자    Brian Treacy, 재무관리팀장
-- 작성일    2026-01-26
-- 서버      KMFIN01 (SQL Server), 데이터베이스 KMFIN
-- 원천      gl.journal_header(전표 머리), gl.journal_line(전표 행), gl.account(계정과목)
-- 분석 질문  2025 회계연도 100,000유로 이상 수기 전표가 어느 계정을 건드렸는가. 그중 증빙을 확인해야 할 표지,
--           곧 13기간, 주말 전기, 딱 떨어지는 금액, 보험계약부채, 자본, 정정을 뜻하는 적요가 붙은 전표는 무엇인가.
--
-- 규칙      - 수기 전표: source_system이 빈 값, NULL 또는 MANUAL. 인터페이스(PAS, LARCH, CLM, IFRS17, RI, INV, AP,
--             PAYROLL) 전표는 따로 대사하므로 이 모집단에서 뺀다.
--           - 기준금액은 행이 아니라 전표의 차변 합계에 적용한다. 작은 행이 모인 큰 전표도 들어온다.
--           - 표시: P13 감사수정 기간. WKD 토·일요일 전기(월요일인 1900년 1월 1일부터 센 일수로 판정하므로 서버의
--             DATEFIRST 설정과 무관). RND 모든 행이 1,000유로의 배수. TP 2100, 2200, 1300 계정 포함(IFRS 17
--             추정치로, 판단이 가장 많이 들어가는 잔액). EQ 자본 계정(3000~3999) 포함, 연말 마감 전표 말고는
--             없어야 함. TXT 적요에 correct, reclass, revers, adjust가 들어 있음. UNB 차변과 대변 불일치.
--
-- 변경 이력
--   2025-01-27  BT  2024 회계연도 감사용 최초 작성. 기준금액 250,000유로.
--   2025-07-29  BT  반기: 감사위원회 요청으로 기준금액을 100,000유로로 낮춤. TP, EQ 표시 추가.
--   2026-01-26  BT  2025 회계연도: DATEFIRST와 무관한 주말 판정. 계정별 요약 추가.
--
-- 유의사항  폭풍 페닉(Storm Fennick) 초기 준비금 전표는 보상 인터페이스가 따라잡기 전인 2월에 수기로 입력했다.
--           TP 표시가 붙어 나오며, 폭풍 전담반이 통보한 추산액이 증빙이다.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @threshold DECIMAL(18, 2) = 100000.00;
DECLARE @fy_first  CHAR(7)        = '2025-01';
DECLARE @fy_last   CHAR(7)        = '2025-13';

-- 1. 모집단. 행 단위, 전표별 표시 포함.
WITH manual_journal AS (
    SELECT jh.journal_id, jh.posting_date, jh.fiscal_period, jh.description,
           SUM(jl.debit_amount)                                                        AS journal_debits,
           SUM(jl.credit_amount)                                                       AS journal_credits,
           COUNT(*)                                                                    AS lines,
           MIN(CASE WHEN (jl.debit_amount + jl.credit_amount) % 1000 = 0 THEN 1 ELSE 0 END) AS all_round,
           MAX(CASE WHEN a.account_code IN ('1300', '2100', '2200') THEN 1 ELSE 0 END)  AS touches_tp,
           MAX(CASE WHEN a.account_code BETWEEN '3000' AND '3999' THEN 1 ELSE 0 END)    AS touches_equity
    FROM gl.journal_header AS jh
    JOIN gl.journal_line AS jl ON jl.journal_id = jh.journal_id
    JOIN gl.account AS a ON a.account_code = jl.account_code
    WHERE jh.fiscal_period BETWEEN @fy_first AND @fy_last
      AND (jh.source_system IS NULL OR LTRIM(RTRIM(jh.source_system)) IN (N'', N'MANUAL'))
    GROUP BY jh.journal_id, jh.posting_date, jh.fiscal_period, jh.description
    HAVING SUM(jl.debit_amount) >= @threshold
), flagged AS (
    SELECT mj.journal_id, mj.posting_date, mj.fiscal_period, mj.description, mj.journal_debits, mj.lines,
           CONCAT_WS(N' ',
               CASE WHEN mj.fiscal_period = '2025-13' THEN N'P13' END,
               CASE WHEN DATEDIFF(DAY, '19000101', mj.posting_date) % 7 >= 5 THEN N'WKD' END,
               CASE WHEN mj.all_round = 1 THEN N'RND' END,
               CASE WHEN mj.touches_tp = 1 THEN N'TP' END,
               CASE WHEN mj.touches_equity = 1 THEN N'EQ' END,
               CASE WHEN mj.description LIKE N'%correct%' OR mj.description LIKE N'%reclass%'
                      OR mj.description LIKE N'%revers%' OR mj.description LIKE N'%adjust%' THEN N'TXT' END,
               CASE WHEN mj.journal_debits <> mj.journal_credits THEN N'UNB' END) AS flags
    FROM manual_journal AS mj
)
SELECT f.journal_id, f.posting_date, f.fiscal_period, f.description, f.journal_debits, f.flags,
       jl.line_no, a.account_code, a.account_name, a.account_class, jl.portfolio_code,
       jl.debit_amount, jl.credit_amount, jl.currency_code,
       CASE WHEN a.account_class IN (N'Income', N'Expense') THEN jl.credit_amount - jl.debit_amount ELSE 0 END AS pnl_effect
FROM flagged AS f
JOIN gl.journal_line AS jl ON jl.journal_id = f.journal_id
JOIN gl.account AS a ON a.account_code = jl.account_code
ORDER BY LEN(f.flags) DESC, f.journal_debits DESC, f.journal_id, jl.line_no;

-- 2. 계정별: 연간 발생액 중 수기 전표(금액 무관)로 들어온 몫.
SELECT a.account_code, a.account_name, a.account_class,
       COUNT(DISTINCT CASE WHEN m.is_manual = 1 THEN jl.journal_id END)                     AS manual_journals,
       SUM(CASE WHEN m.is_manual = 1 THEN jl.debit_amount + jl.credit_amount ELSE 0 END)     AS manual_turnover,
       SUM(jl.debit_amount + jl.credit_amount)                                              AS total_turnover,
       CAST(SUM(CASE WHEN m.is_manual = 1 THEN jl.debit_amount + jl.credit_amount ELSE 0 END)
            / NULLIF(SUM(jl.debit_amount + jl.credit_amount), 0) AS DECIMAL(6, 4))          AS manual_share
FROM gl.journal_line AS jl
JOIN (SELECT jh.journal_id,
             CASE WHEN jh.source_system IS NULL OR LTRIM(RTRIM(jh.source_system)) IN (N'', N'MANUAL') THEN 1 ELSE 0 END AS is_manual
      FROM gl.journal_header AS jh
      WHERE jh.fiscal_period BETWEEN @fy_first AND @fy_last) AS m ON m.journal_id = jl.journal_id
JOIN gl.account AS a ON a.account_code = jl.account_code
GROUP BY a.account_code, a.account_name, a.account_class
HAVING SUM(CASE WHEN m.is_manual = 1 THEN 1 ELSE 0 END) > 0
ORDER BY manual_share DESC, a.account_code;
