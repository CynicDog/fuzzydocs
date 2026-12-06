---
title: Solvency II S.05.01.02 산출 데이터(2025년 12월 31일)
path: 02 재무/SQL/2025 Solvency II S.05.01 산출 데이터.sql
original: 02 Finance/SQL/Solvency II S.05.01 feed 2025.md
render: sql
dialect: tsql
author: Aisling Grennan, 감독보고 담당
date: 2026-03-10
audience: Deirdre Folan 재무보고팀장, Dr Padraig Lennon 계리책임자
facts:
  - premiumsClaimsExpensesByLob.2025.motorVehicleLiabilityShareOfMotorPremium
  - premiumsClaimsExpensesByLob.2025.motorVehicleLiabilityShareOfMotorClaims
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: Solvency II 서식 S.05.01.02(보종별 보험료, 보험금, 사업비) 산출 데이터,
-- 2025년 12월 31일 연간 QRT와 SFCR용
--
-- 목적      보고기준일의 sii.qrt_s0501을 채운다. 총계정원장(원수보험료, 경과보험료, 발생손해액, 사업비)과 재보험
--           원장(재보험자 부담분)에서 Solvency II 보종별로, 천 유로 단위(시행규정(Implementing Regulation (EU)
--           2023/895))로 산출한다. 원수 계약만 대상.
-- 작성자    Aisling Grennan, 재무보고팀(Deirdre Folan 팀) 감독보고 담당
-- 작성일    2026-03-10
-- 서버      KMFIN01 (SQL Server), 데이터베이스 KMFIN
-- 원천      gl.journal_line(전표 행), gl.journal_header(전표 머리), gl.account(계정과목); ri.treaty(재보험 특약),
--           ri.recovery(재보험 회수)
-- 적재 대상 sii.qrt_s0501(보고기준일 행을 지우고 다시 적재)
--
-- 대응 기준 포트폴리오와 보종(Solvency II 위임규정(Delegated Regulation (EU) 2015/35) 부속서 I), S.05.01.02 열:
--             MOT  4번 자동차 배상책임 C0040, 5번 기타 자동차 C0050. 아래 비율로 나눔
--             MAR  6번 해상·항공·운송 C0060
--             HHD, COM  7번 화재 및 기타 재물 C0070
--             LIA  8번 일반배상책임 C0080
--           원장에서 자동차는 포트폴리오 하나다. 보험료(사업비는 보험료를 따른다)는 요율 엔진이 산출한 보험료 중
--           대인·대물 배상책임 부분의 비중인 55%로, 보험금은 보상 시스템의 자동차 발생손해액 중 배상책임(대인,
--           대물) 비중인 67.74%로 나눈다.
--           행: R0110 원수보험료(계약 시스템이 전기한 2100 대변), R0140 재보험자 부담 원수보험료(특약 보험료와
--           복원보험료), R0210 원수 경과보험료(4000), R0240 재보험자 부담 경과보험료, R0310 원수 발생손해액(5000),
--           R0340 재보험자 부담 발생손해액(당해 연도에 통지된 회수액, 하향 재통지 포함), R0550 발생 사업비(5100,
--           5200, 5300). 보유 행 R0200, R0300, R0400은 계산값이며 손으로 입력하지 않는다. 보험료에는 서식 요건대로
--           보험부과금(levy)과 보험보상기금(ICF) 분담금을 넣지 않는다. 원장은 이 둘을 다른 계정에 둔다.
--
-- 변경 이력
--   2025-03-06  AG  2024 회계연도 QRT용 최초 작성. 스프레드시트 작업을 대체.
--   2025-05-20  AG  R0140, R0240에 복원보험료 추가(폭풍 페닉(Storm Fennick) 때문. 2024년에는 없었음).
--   2026-03-10  AG  2025 회계연도: 특약을 계열(CAT, PRX, MXL, LXL, MQS)로 대응해, 과거 연도 특약의 재통지가 해당
--                   보종으로 들어가게 함. 합계 열 C0200은 반올림 전 합계에서 반올림.
--
-- 유의사항  반올림: 셀마다 따로 반올림하므로 보종 열의 합이 C0200과 천 유로 단위에서 어긋날 수 있다. 합계는 서식
--           검증 규칙이 기대하는 대로 유로 금액에서 반올림한다. 보험계약에 귀속되지 않는 비용(7000 계정)은 보험손익
--           밖이므로 R0550에 넣지 않는다.
-- =====================================================================================================================

SET NOCOUNT ON;
SET XACT_ABORT ON;

DECLARE @reporting_date DATE = DATEFROMPARTS(2025, 12, 31);
DECLARE @year_start     DATE = DATEFROMPARTS(YEAR(@reporting_date), 1, 1);

-- 1. 포트폴리오와 열 대응. 자동차는 비율로 나눔(보험료·사업비는 보험료 비중, 보험금은 보험금 비중).
DROP TABLE IF EXISTS #lob_map;
CREATE TABLE #lob_map (portfolio_code CHAR(3) NOT NULL, column_code CHAR(5) NOT NULL,
                       premium_share DECIMAL(6, 4) NOT NULL, claims_share DECIMAL(6, 4) NOT NULL);
INSERT INTO #lob_map (portfolio_code, column_code, premium_share, claims_share)
VALUES ('MOT', 'C0040', 0.5500, 0.6774), ('MOT', 'C0050', 0.4500, 0.3226), ('MAR', 'C0060', 1, 1),
       ('HHD', 'C0070', 1, 1), ('COM', 'C0070', 1, 1), ('LIA', 'C0080', 1, 1);

-- 2. 포트폴리오별 원장 연간 금액. 유로 단위, 부호는 서식 요건대로 모두 양수.
DROP TABLE IF EXISTS #gl;
SELECT jl.portfolio_code,
       SUM(CASE WHEN jl.account_code = '2100' AND jh.source_system IN ('PAS', 'LARCH')
                THEN jl.credit_amount - jl.debit_amount ELSE 0 END)                   AS written_gross,
       SUM(CASE WHEN jl.account_code = '4000' THEN jl.credit_amount - jl.debit_amount ELSE 0 END) AS earned_gross,
       SUM(CASE WHEN jl.account_code = '5000' THEN jl.debit_amount - jl.credit_amount ELSE 0 END) AS claims_gross,
       SUM(CASE WHEN jl.account_code IN ('5100', '5200', '5300')
                THEN jl.debit_amount - jl.credit_amount ELSE 0 END)                   AS expenses
INTO #gl
FROM gl.journal_line AS jl
JOIN gl.journal_header AS jh ON jh.journal_id = jl.journal_id
WHERE jh.posting_date BETWEEN @year_start AND @reporting_date
  AND jl.currency_code = 'EUR'
  AND jl.portfolio_code IS NOT NULL
GROUP BY jl.portfolio_code;

-- 3. 특약 계열별 재보험자 부담분. 초과손해액재보험(XoL) 특약은 1월 1일에 개시해 연말까지 전액 경과하므로
--    보험료와 경과보험료가 같다. 해상 쿼터셰어의 보험료는 분기 정산서대로 출재 경과보험료에서 출재수수료를 뺀
--    금액이다. 자연재해 계열은 주택 행에, 위험별(per risk) 계열은 기업재산 행에 붙지만 둘 다 C0070으로 가므로
--    어느 쪽에 붙든 상관없다.
DROP TABLE IF EXISTS #ri;
WITH treaty_family AS (
    SELECT family, portfolio_code
    FROM (VALUES ('CAT', 'HHD'), ('PRX', 'COM'), ('MXL', 'MOT'), ('LXL', 'LIA'), ('MQS', 'MAR')) AS v (family, portfolio_code)
), premium AS (
    SELECT LEFT(t.treaty_id, 3) AS family, SUM(t.deposit_premium_eur) AS amount
    FROM ri.treaty AS t
    WHERE t.inception_date BETWEEN @year_start AND @reporting_date
    GROUP BY LEFT(t.treaty_id, 3)
), recovery AS (
    SELECT LEFT(r.treaty_id, 3) AS family, SUM(r.recovery_eur) AS recovered,
           SUM(ISNULL(r.reinstatement_premium_eur, 0)) AS reinstatement
    FROM ri.recovery AS r
    WHERE r.advised_date BETWEEN @year_start AND @reporting_date
    GROUP BY LEFT(r.treaty_id, 3)
)
SELECT f.portfolio_code,
       ISNULL(p.amount, 0) + ISNULL(rc.reinstatement, 0) AS ri_premium,
       ISNULL(rc.recovered, 0)                           AS ri_claims
INTO #ri
FROM treaty_family AS f
LEFT JOIN premium  AS p  ON p.family = f.family
LEFT JOIN recovery AS rc ON rc.family = f.family;

-- 4. 행·열별 셀 금액(유로)을 세로로 펼침. 보유 행은 원수 행과 출재 행에서 계산.
DROP TABLE IF EXISTS #cell;
SELECT x.row_code, m.column_code, SUM(x.amount) AS amount_eur
INTO #cell
FROM #lob_map AS m
LEFT JOIN #gl AS g ON g.portfolio_code = m.portfolio_code
LEFT JOIN #ri AS r ON r.portfolio_code = m.portfolio_code
CROSS APPLY (VALUES ('R0110', ISNULL(g.written_gross, 0) * m.premium_share),
                    ('R0140', ISNULL(r.ri_premium, 0)    * m.premium_share),
                    ('R0210', ISNULL(g.earned_gross, 0)  * m.premium_share),
                    ('R0240', ISNULL(r.ri_premium, 0)    * m.premium_share),
                    ('R0310', ISNULL(g.claims_gross, 0)  * m.claims_share),
                    ('R0340', ISNULL(r.ri_claims, 0)     * m.claims_share),
                    ('R0550', ISNULL(g.expenses, 0)      * m.premium_share)) AS x (row_code, amount)
GROUP BY x.row_code, m.column_code;

INSERT INTO #cell (row_code, column_code, amount_eur)
SELECT n.net_row, gr.column_code, gr.amount_eur - ce.amount_eur
FROM (VALUES ('R0200', 'R0110', 'R0140'), ('R0300', 'R0210', 'R0240'), ('R0400', 'R0310', 'R0340'),
             ('R1300', 'R0550', NULL)) AS n (net_row, gross_row, ceded_row)
JOIN #cell AS gr ON gr.row_code = n.gross_row
CROSS APPLY (SELECT ISNULL(SUM(c.amount_eur), 0) AS amount_eur FROM #cell AS c
             WHERE c.row_code = n.ceded_row AND c.column_code = gr.column_code) AS ce;

-- 5. 보고기준일 데이터 교체. 보종 열은 천 유로로 반올림, C0200은 유로 합계에서 반올림.
BEGIN TRANSACTION;

DELETE FROM sii.qrt_s0501 WHERE reporting_date = @reporting_date;

INSERT INTO sii.qrt_s0501 (reporting_date, row_code, column_code, amount_eur_k)
SELECT @reporting_date, row_code, column_code, ROUND(amount_eur / 1000.0, 0)
FROM #cell
UNION ALL
SELECT @reporting_date, row_code, 'C0200', ROUND(SUM(amount_eur) / 1000.0, 0)
FROM #cell
GROUP BY row_code
UNION ALL
SELECT @reporting_date, 'R1200', 'C0200', 0;   -- 기타 사업비: 없음

COMMIT TRANSACTION;

-- 6. 검토용 표. 서식과 같은 배치.
SELECT q.row_code,
       SUM(CASE WHEN q.column_code = 'C0040' THEN q.amount_eur_k END) AS C0040,
       SUM(CASE WHEN q.column_code = 'C0050' THEN q.amount_eur_k END) AS C0050,
       SUM(CASE WHEN q.column_code = 'C0060' THEN q.amount_eur_k END) AS C0060,
       SUM(CASE WHEN q.column_code = 'C0070' THEN q.amount_eur_k END) AS C0070,
       SUM(CASE WHEN q.column_code = 'C0080' THEN q.amount_eur_k END) AS C0080,
       SUM(CASE WHEN q.column_code = 'C0200' THEN q.amount_eur_k END) AS C0200
FROM sii.qrt_s0501 AS q
WHERE q.reporting_date = @reporting_date
GROUP BY q.row_code
ORDER BY q.row_code;

-- 7. 원수 행과 근거 원장 계정의 대사(C0200과 계정의 연간 변동액).
SELECT a.account_code, a.account_name, a.ifrs_line, v.row_code,
       ROUND(SUM(CASE WHEN a.account_class IN ('Income', 'Liability')
                      THEN jl.credit_amount - jl.debit_amount
                      ELSE jl.debit_amount - jl.credit_amount END) / 1000.0, 0) AS ledger_eur_k,
       MAX(q.amount_eur_k) AS template_eur_k
FROM gl.account AS a
JOIN (VALUES ('4000', 'R0210'), ('5000', 'R0310')) AS v (account_code, row_code) ON v.account_code = a.account_code
JOIN gl.journal_line AS jl ON jl.account_code = a.account_code
JOIN gl.journal_header AS jh ON jh.journal_id = jl.journal_id AND jh.posting_date BETWEEN @year_start AND @reporting_date
LEFT JOIN sii.qrt_s0501 AS q ON q.reporting_date = @reporting_date AND q.row_code = v.row_code AND q.column_code = 'C0200'
GROUP BY a.account_code, a.account_name, a.ifrs_line, v.row_code;
