---
title: gold IFRS 17 발생사고요소 입력 자료, 2025년 12월 31일
path: 03 계리/SQL/gold_ifrs17_lic_input 적재.sql
original: 03 Actuarial/SQL/gold_ifrs17_lic_input.md
render: sql
dialect: spark
author: Hannah Brophy, 계리분석가
date: 2026-01-14
audience: Dr Padraig Lennon 계리책임자, Deirdre Folan 재무보고팀장
facts:
  - ifrs17.lic.2025
---
-- =====================================================================================================================
-- Kestrelmoor 레이크하우스(KMDW01): gold.ifrs17_lic_input, 2025년 12월 31일 기준
--
-- 목적      IFRS 17 발생사고요소(LIC)의 계리 입력 자료. 할인 전 미지급 보험금(개별추산액과 IBNR)과 재보험자 몫을
--           보험계약집합(포트폴리오와 연도별 코호트)·사고연도별로 낸다. 재무팀이 KMFIN01에서 할인하고 위험조정을
--           더한다(IFRS 17 LIC 적재).
-- 작성자    Hannah Brophy, 계리분석가(Dr Padraig Lennon 계리책임자 요청)
-- 작성일    2026-01-14
-- 서버      KMDW01 (Delta 기반 Spark SQL), 계리 작업공간
-- 원천      silver.claim(사고 기본), silver.claim_financial(2025-12-31 개별추산액, 재보험 회수 예정액),
--           silver.policy(코호트 결정용, 사고를 담보하는 보험기간), 계리책임자가 승인한 IBNR 파일(임시 뷰로 읽음)
-- 적재 대상 gold.ifrs17_lic_input(집합, 평가일, 사고연도 기준 MERGE)
--
-- 규칙      - 보험계약집합: 포트폴리오와 연도별 코호트(IFRS 17 문단 22). 코호트는 사고를 담보하는 보험기간의
--             책임개시 연도다. 2024년 7월에 인수한 보험기간의 2025년 사고는 KM-MOT-2024에 속한다. 평가일
--             현재 손실부담 집합이 없으므로 키에 수익성 구분 접미사를 붙이지 않는다.
--           - IBNR은 포트폴리오·사고연도 단위로만 들어온다. 사고연도 안의 코호트에는 평가일 발생손해액 비례로
--             나눈다. 오래된 사고연도는 개별추산액이 몇 건에 불과할 수 있어 발생손해액 쪽이 안정적이다.
--           - 개별추산액의 재보험자 몫: 사고별 통지 회수 예정액 × 발생손해액 중 미지급 비율. 폭풍 페닉(Storm
--             Fennick)의 자연재해 XoL 회수는 사고별이 아니라 이벤트 단위로 통지되므로 IBNR 파일의 ri 컬럼으로
--             들어온다(Fergal Dunleavy 재보험팀장과 합의). IBNR의 재보험자 몫도 같다.
--           - 폭풍 페닉은 포함한다. 삼각형과 달리 LIC는 발생한 모든 사고를 담는다.
--
-- 변경 이력
--   2025-04-11  HB  2025년 1분기 결산용 최초 작성(개별추산액만, IBNR은 재무팀이 수기 입력).
--   2025-10-09  HB  IBNR 파일 직접 읽기. 2분기 파일이 승인 없이 넘어간 일이 있어 승인 확인 장치 추가.
--   2026-01-14  HB  2025년 말 결산: 코호트를 사고연도 대신 담보 보험기간에서 결정. Larch 보험기간은
--                   silver.policy로 찾음. 준비금 보고서와 통제 합계 비교.
--
-- 유의사항  보험기간이 silver.policy에 없는 사고(40건가량, 대부분 기존 시스템에서 삭제된 보험기간의 2021년
--           자동차 사고)는 사고연도를 코호트로 쓴다. 6단계에서 목록을 낸다.
-- =====================================================================================================================

-- 1. 승인된 IBNR 파일. Dr Lennon 계리책임자가 준비금 검토 결과 파일에 승인한다. 승인되지 않았거나 평가일이
--    다른 파일이면 작업이 멈춘다(2단계).
CREATE OR REPLACE TEMPORARY VIEW actuarial_ibnr
  (portfolio STRING, accident_year INT, ibnr_gross DECIMAL(18,2), ibnr_ri_share DECIMAL(18,2),
   valuation_date DATE, signed_off_by STRING, signed_off_date DATE, model_version STRING)
USING csv
OPTIONS (path '/mnt/actuarial/reserving/2025-12-31/ibnr_by_portfolio_ay_signed.csv', header 'true', dateFormat 'yyyy-MM-dd');

-- 2. 확인 장치: 모든 행이 이번 평가일 기준으로 계리책임자의 승인을 받았는지.
SELECT raise_error(concat('IBNR file not signed off for 2025-12-31: ', portfolio, ' AY ', CAST(accident_year AS STRING)))
FROM actuarial_ibnr
WHERE valuation_date <> DATE '2025-12-31'
   OR signed_off_by IS NULL OR signed_off_by NOT LIKE '%Padraig Lennon%'
   OR signed_off_date IS NULL;

-- 3. 사고별 평가일 개별추산액과 미회수 재보험 회수 예정액, 소속 집합. 4단계와 6단계가 모두 읽으므로 뷰로
--    둔다.
CREATE OR REPLACE TEMPORARY VIEW claim_group AS
SELECT c.claim_number,
       c.line_of_business                                               AS portfolio,
       year(c.occurrence_date)                                          AS accident_year,
       COALESCE(year(p.inception_date), year(c.occurrence_date))        AS cohort_year,
       p.policy_number IS NULL                                          AS cohort_defaulted,
       f.case_reserve,
       f.incurred,
       CASE WHEN f.incurred > 0 THEN f.ri_recoverable * f.case_reserve / f.incurred ELSE 0 END AS ri_on_case
FROM silver.claim AS c
JOIN silver.claim_financial AS f
  ON f.claim_number = c.claim_number AND f.as_of_date = DATE '2025-12-31'
LEFT JOIN silver.policy AS p
  ON p.policy_number = c.policy_number
 AND c.occurrence_date >= p.inception_date AND c.occurrence_date < p.expiry_date;

-- 4. 집합·사고연도별 집계와 사고연도 IBNR을 코호트에 나누는 가중치.
CREATE OR REPLACE TEMPORARY VIEW group_ay AS
SELECT concat('KM-', portfolio, '-', CAST(cohort_year AS STRING)) AS group_id,
       portfolio, accident_year,
       SUM(case_reserve) AS case_reserve,
       SUM(ri_on_case)   AS ri_on_case,
       SUM(incurred) / NULLIF(SUM(SUM(incurred)) OVER (PARTITION BY portfolio, accident_year), 0) AS ibnr_weight
FROM claim_group
GROUP BY portfolio, cohort_year, accident_year;

-- 5. gold에 MERGE. 이번 평가일 행 중 다시 만들어지지 않은 행은 지우므로 재실행해도 깨끗하다.
MERGE INTO gold.ifrs17_lic_input AS t
USING (SELECT g.group_id, DATE '2025-12-31' AS valuation_date, g.accident_year,
              CAST(g.case_reserve AS DECIMAL(18,2))                                         AS case_reserve,
              CAST(COALESCE(i.ibnr_gross, 0) * COALESCE(g.ibnr_weight, 0) AS DECIMAL(18,2)) AS ibnr,
              CAST(g.ri_on_case + COALESCE(i.ibnr_ri_share, 0) * COALESCE(g.ibnr_weight, 0) AS DECIMAL(18,2)) AS ri_share
       FROM group_ay AS g
       LEFT JOIN actuarial_ibnr AS i ON i.portfolio = g.portfolio AND i.accident_year = g.accident_year) AS s
ON t.group_id = s.group_id AND t.valuation_date = s.valuation_date AND t.accident_year = s.accident_year
WHEN MATCHED THEN UPDATE SET t.case_reserve = s.case_reserve, t.ibnr = s.ibnr, t.ri_share = s.ri_share
WHEN NOT MATCHED THEN INSERT (group_id, valuation_date, accident_year, case_reserve, ibnr, ri_share)
                      VALUES (s.group_id, s.valuation_date, s.accident_year, s.case_reserve, s.ibnr, s.ri_share)
WHEN NOT MATCHED BY SOURCE AND t.valuation_date = DATE '2025-12-31' THEN DELETE;

-- 6. 통제. (a) 포트폴리오별 할인 전 LIC와 준비금 보고서 비교(개별추산액 + IBNR, 원수 기준. 재무팀도 맞추는
--    보고서 금액). (b) 받쳐 줄 사고가 없는 IBNR 행. 가중치 배분에서 소리 없이 빠진다. (c) 코호트를 사고연도로
--    대체한 사고.
SELECT substr(l.group_id, 4, 3) AS portfolio, SUM(l.case_reserve + l.ibnr) AS undiscounted_lic, c.report_lic,
       SUM(l.case_reserve + l.ibnr) - c.report_lic AS difference, SUM(l.ri_share) AS ri_share
FROM gold.ifrs17_lic_input AS l
JOIN (VALUES ('MOT', 115489803), ('HHD', 6178055), ('COM', 17926229), ('LIA', 43229956), ('MAR', 2904768))
     AS c(portfolio, report_lic) ON c.portfolio = substr(l.group_id, 4, 3)
WHERE l.valuation_date = DATE '2025-12-31'
GROUP BY substr(l.group_id, 4, 3), c.report_lic;

SELECT i.portfolio, i.accident_year, i.ibnr_gross
FROM actuarial_ibnr AS i
LEFT ANTI JOIN group_ay AS g ON g.portfolio = i.portfolio AND g.accident_year = i.accident_year
WHERE i.ibnr_gross <> 0;

SELECT portfolio, accident_year, COUNT(*) AS claims, SUM(case_reserve) AS case_reserve
FROM claim_group
WHERE cohort_defaulted
GROUP BY portfolio, accident_year
ORDER BY portfolio, accident_year;
