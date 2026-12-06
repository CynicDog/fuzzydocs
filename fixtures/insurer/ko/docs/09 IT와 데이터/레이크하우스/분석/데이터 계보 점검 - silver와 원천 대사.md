---
title: 데이터 계보 점검 - silver와 원천 시스템 대사
path: 09 IT와 데이터/레이크하우스/분석/데이터 계보 점검 - silver와 원천 대사.sql
original: 09 IT and data/Lakehouse/Analytics/Lineage check - silver against sources.md
render: sql
dialect: spark
statement: select
author: Rachel Dempsey, 리스크 분석 담당
date: 2026-01-09
audience: Shane Mullarkey 데이터거버넌스 담당, Marieke van Dalen 위험관리책임자(CRO), Dr Padraig Lennon 계리책임자
---
-- =====================================================================================================================
-- 2025년 말 데이터 계보 점검: silver 건수와 원천 시스템 대사
--
-- 목적      Solvency II 데이터 품질 평가(Solvency II 위임규정(Delegated Regulation (EU) 2015/35) 제19조, 계리기능의
--           데이터 보고서)에는 연말 수치의 출처인 레이크하우스 테이블이 원장 시스템을 빠짐없이, 정확하게 복사한
--           것이라는 근거가 필요하다. 데이터 카탈로그에 정의된 복사 관계에 따라 silver 테이블마다 원천과 대사한다:
--           사고는 보상시스템, 기존 계약 기간과 고객은 계약관리시스템, 중개사는 중개사 마스터, 직원은 인사시스템.
--           테이블당 한 행으로 양쪽에 다 있는 행, 한쪽에만 있는 행, 주요 속성이 다른 행을 센다.
-- 작성자    Rachel Dempsey, 위험관리부문 리스크 분석 담당(Shane Mullarkey의 데이터 품질 보고서용)
-- 작성일    2026-01-09
-- 서버      KMDW01 (Delta 기반 Spark SQL), 읽기 전용. 원천은 kmclm01, kmpas01, kmhr01 카탈로그로 읽음(매일 밤
--           적재되는 bronze 미러)
-- 원천      silver.claim, silver.policy, silver.customer, silver.broker, silver.employee;
--           kmclm01.CLM.CLAIM, kmpas01.PAS.POLICY_HDR, kmpas01.PAS.CUSTOMER, kmpas01.PAS.BROKER, kmhr01.hr.EMPLOYEE
--
-- 분석 질문  원천의 모든 행이 silver에 정확히 한 번씩 있는가? 원천에 없는 행이 silver에 있지는 않은가? 연말 수치가
--           기대는 속성(보종, 상태, 보험료, 일자)이 일치하는가?
--
-- 변경 이력
--   2025-06-27  RD  반기 데이터 품질 보고서용 최초 작성. 사고와 계약, 건수만.
--   2025-10-01  RD  속성 검사 추가: 사고의 보종·상태, 계약의 보험료·개시일. 고객과 중개사 추가.
--   2026-01-09  RD  연말 실행. 직원(가명처리본) 추가. Larch 원천의 silver 행은 예상된 차이로 따로 뺌.
--
-- 유의사항  - Larch가 넘겨받은 계약 기간과 고객은 silver에는 있지만 PAS의 원장 기록이 아니다(또는 더 이상 아니다).
--             source_system이 'LARCH'인 silver 행은 제외하고, 이관된 PAS 계약 기간(설계상 silver에서 빠짐)은
--             '원천에만 있음(source only)'으로 세어 Larch 대사에서 설명한다.
--           - 사고 상태는 silver의 코드 변환(OP, CL, RO → OPEN, CLOSED, REOPENED) 후 값으로 비교한다.
--           - 보험료 허용 오차는 1유로. PAS의 유로 외 통화 계약 기간은 적재되지 않으므로 원천에만 있음으로 나온다.
-- =====================================================================================================================

SELECT 'silver.claim <- kmclm01.CLM.CLAIM'                                   AS lineage,
       SUM(CASE WHEN s.claim_number IS NOT NULL AND k.CLM_NO IS NOT NULL THEN 1 ELSE 0 END) AS on_both,
       SUM(CASE WHEN s.claim_number IS NULL THEN 1 ELSE 0 END)               AS source_only,
       SUM(CASE WHEN k.CLM_NO IS NULL THEN 1 ELSE 0 END)                     AS silver_only,
       SUM(CASE WHEN s.claim_number IS NOT NULL AND k.CLM_NO IS NOT NULL
                 AND (s.policy_number <> k.POL_NO
                      OR s.occurrence_date <> k.OCRD_DT
                      OR s.status <> CASE k.CLM_STAT_CD WHEN 'OP' THEN 'OPEN' WHEN 'CL' THEN 'CLOSED'
                                                        WHEN 'RO' THEN 'REOPENED' END) THEN 1 ELSE 0 END) AS attribute_mismatch
FROM silver.claim AS s
FULL OUTER JOIN kmclm01.CLM.CLAIM AS k
  ON s.claim_number = k.CLM_NO

UNION ALL

SELECT 'silver.policy <- kmpas01.PAS.POLICY_HDR',
       SUM(CASE WHEN s.policy_number IS NOT NULL AND h.POL_NO IS NOT NULL THEN 1 ELSE 0 END),
       SUM(CASE WHEN s.policy_number IS NULL THEN 1 ELSE 0 END),
       SUM(CASE WHEN h.POL_NO IS NULL THEN 1 ELSE 0 END),
       SUM(CASE WHEN s.policy_number IS NOT NULL AND h.POL_NO IS NOT NULL
                 AND (abs(s.gross_written_premium - h.GWP_AMT) > 1
                      OR s.inception_date <> h.INCPT_DT
                      OR s.line_of_business <> h.LOB_CD
                      OR s.customer_id <> h.CUST_NO) THEN 1 ELSE 0 END)
FROM (SELECT p.policy_number, p.term_seq, p.gross_written_premium, p.inception_date, p.line_of_business, p.customer_id
      FROM silver.policy AS p
      WHERE p.source_system = 'PAS') AS s
FULL OUTER JOIN kmpas01.PAS.POLICY_HDR AS h
  ON s.policy_number = h.POL_NO
 AND s.term_seq = h.TERM_SEQ

UNION ALL

SELECT 'silver.customer <- kmpas01.PAS.CUSTOMER',
       SUM(CASE WHEN s.customer_id IS NOT NULL AND c.CUST_NO IS NOT NULL THEN 1 ELSE 0 END),
       SUM(CASE WHEN s.customer_id IS NULL THEN 1 ELSE 0 END),
       SUM(CASE WHEN c.CUST_NO IS NULL THEN 1 ELSE 0 END),
       SUM(CASE WHEN s.customer_id IS NOT NULL AND c.CUST_NO IS NOT NULL
                 AND (s.county <> c.CNTY_NM
                      OR s.party_type <> c.CUST_TYP_CD
                      OR s.birth_year <> year(c.BRTH_DT)) THEN 1 ELSE 0 END)
FROM (SELECT cu.customer_id, cu.county, cu.party_type, cu.birth_year
      FROM silver.customer AS cu
      WHERE cu.source_system = 'PAS') AS s
FULL OUTER JOIN kmpas01.PAS.CUSTOMER AS c
  ON s.customer_id = c.CUST_NO

UNION ALL

SELECT 'silver.broker <- kmpas01.PAS.BROKER',
       SUM(CASE WHEN s.broker_code IS NOT NULL AND b.BRKR_CD IS NOT NULL THEN 1 ELSE 0 END),
       SUM(CASE WHEN s.broker_code IS NULL THEN 1 ELSE 0 END),
       SUM(CASE WHEN b.BRKR_CD IS NULL THEN 1 ELSE 0 END),
       SUM(CASE WHEN s.broker_code IS NOT NULL AND b.BRKR_CD IS NOT NULL
                 AND (s.regulator_ref <> b.CBI_REF OR s.agreement_start <> b.TOBA_DT) THEN 1 ELSE 0 END)
FROM silver.broker AS s
FULL OUTER JOIN kmpas01.PAS.BROKER AS b
  ON s.broker_code = b.BRKR_CD

UNION ALL

-- 직원: 복사본이 가명처리되어 있으므로 키와 일자만 비교
SELECT 'silver.employee <- kmhr01.hr.EMPLOYEE',
       SUM(CASE WHEN s.employee_id IS NOT NULL AND e.EMP_NO IS NOT NULL THEN 1 ELSE 0 END),
       SUM(CASE WHEN s.employee_id IS NULL THEN 1 ELSE 0 END),
       SUM(CASE WHEN e.EMP_NO IS NULL THEN 1 ELSE 0 END),
       SUM(CASE WHEN s.employee_id IS NOT NULL AND e.EMP_NO IS NOT NULL
                 AND (s.hire_date <> e.HIRE_DATE
                      OR COALESCE(s.termination_date, DATE'9999-12-31') <> COALESCE(e.LEAVE_DATE, DATE'9999-12-31'))
                THEN 1 ELSE 0 END)
FROM silver.employee AS s
FULL OUTER JOIN kmhr01.hr.EMPLOYEE AS e
  ON s.employee_id = e.EMP_NO
ORDER BY 1;
