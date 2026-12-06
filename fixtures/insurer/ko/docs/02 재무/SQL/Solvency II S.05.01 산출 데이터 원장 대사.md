---
title: Solvency II S.05.01.02 산출 데이터 원장 대사(2025년 12월 31일)
path: 02 재무/SQL/Solvency II S.05.01 산출 데이터 원장 대사.sql
original: 02 Finance/SQL/Solvency II S.05.01 feed QA against the ledger.md
render: sql
dialect: tsql
statement: select
author: Aisling Grennan, 감독보고 담당
date: 2026-03-12
audience: Deirdre Folan 재무보고팀장
facts:
  - premiumsClaimsExpensesByLob.2025.motorVehicleLiabilityShareOfMotorPremium
  - premiumsClaimsExpensesByLob.2025.motorVehicleLiabilityShareOfMotorClaims
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: S.05.01.02 산출 데이터(sii.qrt_s0501)의 총계정원장 대비 품질 검증, 행·열 코드별,
-- 2025년 12월 31일
--
-- 목적      연간 S.05.01.02를 제출하고 SFCR에 공시하기 전의 이중 점검. 산출 데이터의 모든 셀을 원장에서 따로 다시
--           계산해 행·열 코드별 차이를 보고, 적재된 데이터로 서식 자체의 산식(보유 행, C0200 합계)을 검증한다.
-- 작성자    Aisling Grennan, 재무보고팀(Deirdre Folan 팀) 감독보고 담당
-- 작성일    2026-03-12
-- 서버      KMFIN01 (SQL Server), 데이터베이스 KMFIN
-- 원천      sii.qrt_s0501(S.05.01 산출 데이터), gl.journal_line(전표 행), gl.journal_header(전표 머리),
--           gl.account(계정과목)
-- 분석 질문  S.05.01.02의 셀마다 반올림 범위 안에서 근거 원장과 맞는가. 데이터 자체의 합계는 맞는가.
--
-- 대응 기준 열은 산출 데이터와 같다: MOT는 C0040과 C0050(자동차 배상책임이 보험료·사업비의 55%, 보험금의
--           67.74%), MAR C0060, HHD와 COM C0070, LIA C0080(Solvency II 위임규정(Delegated Regulation (EU)
--           2015/35) 부속서 I, 4~8번 보종). 행은 원장에서 가져오며 서식 요건대로 모두 양수:
--             R0110  계약 시스템(PAS, LARCH)이 전기한 2100 대변 - 차변: 원수보험료, 부과금 제외
--             R0140  5500 재보험료 배분액(원장 기준. 산출 데이터는 특약 보험료에 복원보험료를 더해 쓰므로 MQS의
--                    시기 차이가 여기 나타난다. 고치지 않고 설명한다)
--             R0210  4000 보험수익                  R0240  5500, R0140과 같음(XoL은 당해 연도에 경과)
--             R0310  5000 발생손해액                R0340  5600 재보험 회수액
--             R0550  5100, 5200, 5300 사업비        R0200, R0300, R0400 보유 = 원수 - 재보험자 부담분
--           금액은 천 유로 단위(시행규정(Implementing Regulation (EU) 2023/895)). 셀별 허용오차는 반올림 몫인
--           1(천 유로). C0200은 유로 합계에서 반올림하므로 보종 열의 합과 2까지 다를 수 있다.
--
-- 변경 이력
--   2025-03-13  AG  2024 회계연도 QRT용 최초 작성.
--   2026-03-12  AG  2025 회계연도: 재보험자 부담 행을 5500, 5600에서 산출. 산출 데이터 산식 검증 추가.
--
-- 유의사항  MAR의 재보험자 부담 원수보험료(R0140)는 쿼터셰어를 분기 정산서로 정산하므로 차이가 나는 것이 정상이다.
--           기간은 2025-01~2025-13: 감사수정분도 서식에 들어간다.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @reporting_date DATE          = DATEFROMPARTS(2025, 12, 31);
DECLARE @tolerance_k    DECIMAL(18, 0) = 1;

-- 1. 행·열 코드별로 원장에서 다시 계산한 셀과 산출 데이터의 셀 비교.
WITH lob_map AS (
    SELECT portfolio_code, column_code, CAST(premium_share AS DECIMAL(6, 4)) AS premium_share,
           CAST(claims_share AS DECIMAL(6, 4)) AS claims_share
    FROM (VALUES ('MOT', 'C0040', 0.5500, 0.6774), ('MOT', 'C0050', 0.4500, 0.3226), ('MAR', 'C0060', 1, 1),
                 ('HHD', 'C0070', 1, 1), ('COM', 'C0070', 1, 1), ('LIA', 'C0080', 1, 1))
         AS v (portfolio_code, column_code, premium_share, claims_share)
), ledger AS (
    SELECT jl.portfolio_code,
           SUM(CASE WHEN a.account_code = '2100' AND jh.source_system IN (N'PAS', N'LARCH')
                    THEN jl.credit_amount - jl.debit_amount ELSE 0 END)                                       AS written_gross,
           SUM(CASE WHEN a.account_code = '4000' THEN jl.credit_amount - jl.debit_amount ELSE 0 END)          AS earned_gross,
           SUM(CASE WHEN a.account_code = '5000' THEN jl.debit_amount - jl.credit_amount ELSE 0 END)          AS claims_gross,
           SUM(CASE WHEN a.account_code IN ('5100', '5200', '5300') THEN jl.debit_amount - jl.credit_amount ELSE 0 END) AS expenses,
           SUM(CASE WHEN a.account_code = '5500' THEN jl.debit_amount - jl.credit_amount ELSE 0 END)          AS ri_premium,
           SUM(CASE WHEN a.account_code = '5600' THEN jl.credit_amount - jl.debit_amount ELSE 0 END)          AS ri_claims
    FROM gl.journal_line AS jl
    JOIN gl.journal_header AS jh ON jh.journal_id = jl.journal_id
    JOIN gl.account AS a ON a.account_code = jl.account_code
    WHERE jh.fiscal_period BETWEEN '2025-01' AND '2025-13' AND jl.portfolio_code IS NOT NULL
    GROUP BY jl.portfolio_code
), cell AS (
    SELECT r.row_code, m.column_code,
           SUM(CASE r.row_code
                   WHEN 'R0110' THEN g.written_gross * m.premium_share
                   WHEN 'R0140' THEN g.ri_premium * m.premium_share
                   WHEN 'R0200' THEN (g.written_gross - g.ri_premium) * m.premium_share
                   WHEN 'R0210' THEN g.earned_gross * m.premium_share
                   WHEN 'R0240' THEN g.ri_premium * m.premium_share
                   WHEN 'R0300' THEN (g.earned_gross - g.ri_premium) * m.premium_share
                   WHEN 'R0310' THEN g.claims_gross * m.claims_share
                   WHEN 'R0340' THEN g.ri_claims * m.claims_share
                   WHEN 'R0400' THEN (g.claims_gross - g.ri_claims) * m.claims_share
                   WHEN 'R0550' THEN g.expenses * m.premium_share
                   WHEN 'R1300' THEN g.expenses * m.premium_share END) AS amount_eur
    FROM lob_map AS m
    JOIN ledger AS g ON g.portfolio_code = m.portfolio_code
    CROSS JOIN (VALUES ('R0110'), ('R0140'), ('R0200'), ('R0210'), ('R0240'), ('R0300'), ('R0310'), ('R0340'),
                       ('R0400'), ('R0550'), ('R1300')) AS r (row_code)
    GROUP BY r.row_code, m.column_code
), expected AS (
    SELECT row_code, column_code, ROUND(amount_eur / 1000.0, 0) AS amount_eur_k FROM cell
    UNION ALL
    SELECT row_code, 'C0200', ROUND(SUM(amount_eur) / 1000.0, 0) FROM cell GROUP BY row_code
)
SELECT COALESCE(q.row_code, e.row_code) AS row_code, COALESCE(q.column_code, e.column_code) AS column_code,
       q.amount_eur_k                                AS feed_eur_k,
       e.amount_eur_k                                AS ledger_eur_k,
       ISNULL(q.amount_eur_k, 0) - ISNULL(e.amount_eur_k, 0) AS difference_eur_k,
       CASE WHEN q.row_code IS NULL THEN N'Missing from the feed'
            WHEN e.row_code IS NULL THEN N'In the feed only'
            WHEN ABS(q.amount_eur_k - e.amount_eur_k) <= @tolerance_k THEN N'Agreed'
            WHEN q.row_code IN ('R0140', 'R0200') AND q.column_code IN ('C0060', 'C0200') THEN N'Expected: quota share timing'
            ELSE N'Investigate' END                  AS status
FROM (SELECT s.row_code, s.column_code, s.amount_eur_k
      FROM sii.qrt_s0501 AS s WHERE s.reporting_date = @reporting_date) AS q
FULL OUTER JOIN expected AS e ON e.row_code = q.row_code AND e.column_code = q.column_code
ORDER BY row_code, column_code;

-- 2. 산출 데이터 자체의 산식: 보유 행과 원수·출재 행, C0200과 보종 열 합계.
SELECT n.row_code AS net_row, n.column_code, n.amount_eur_k AS net_eur_k,
       g.amount_eur_k - c.amount_eur_k AS gross_less_ceded_eur_k,
       n.amount_eur_k - (g.amount_eur_k - c.amount_eur_k) AS difference_eur_k
FROM sii.qrt_s0501 AS n
JOIN (VALUES ('R0200', 'R0110', 'R0140'), ('R0300', 'R0210', 'R0240'), ('R0400', 'R0310', 'R0340'))
     AS rule_ (net_row, gross_row, ceded_row) ON rule_.net_row = n.row_code
JOIN sii.qrt_s0501 AS g ON g.reporting_date = n.reporting_date AND g.column_code = n.column_code AND g.row_code = rule_.gross_row
JOIN sii.qrt_s0501 AS c ON c.reporting_date = n.reporting_date AND c.column_code = n.column_code AND c.row_code = rule_.ceded_row
WHERE n.reporting_date = @reporting_date
  AND ABS(n.amount_eur_k - (g.amount_eur_k - c.amount_eur_k)) > @tolerance_k
UNION ALL
SELECT t.row_code, 'C0200', t.amount_eur_k, SUM(l.amount_eur_k), t.amount_eur_k - SUM(l.amount_eur_k)
FROM sii.qrt_s0501 AS t
JOIN sii.qrt_s0501 AS l ON l.reporting_date = t.reporting_date AND l.row_code = t.row_code AND l.column_code <> 'C0200'
WHERE t.reporting_date = @reporting_date AND t.column_code = 'C0200'
GROUP BY t.row_code, t.amount_eur_k
HAVING ABS(t.amount_eur_k - SUM(l.amount_eur_k)) > 2;
