---
title: 레이크하우스 silver_policy 적재
path: 09 IT와 데이터/레이크하우스/silver_policy 적재.sql
original: 09 IT and data/Lakehouse/silver_policy load.md
render: sql
dialect: spark
author: Priya Raghunathan, 선임 데이터 엔지니어
date: 2025-11-03
audience: 데이터 엔지니어링팀, Shane Mullarkey 데이터거버넌스 담당, Nuala Freyne 개인정보 보호책임자(DPO)
---
-- =====================================================================================================================
-- Kestrelmoor 레이크하우스(KMDW01): silver_policy 적재
--
-- 목적      계약이 두 시스템에 나뉘어 있는 동안 계약 기간을 하나의 표준 테이블 silver.policy로 모은다. 두 시스템은
--           기존 계약관리시스템(KMPAS01, Db2)과 Larch 프로젝트(LARCH01, PostgreSQL 기반 Tessellate). Larch 이관으로
--           넘어간 계약 기간은 Larch에서만 읽고 기존 시스템의 사본은 뺀다.
-- 작성자    Priya Raghunathan, 데이터·분석팀 선임 데이터 엔지니어
-- 작성일    2025-11-03
-- 서버      KMDW01 (Delta 기반 Spark SQL). 매일 밤 02:45, silver_claim 다음에 실행.
-- 원천      kmpas01.PAS.POLICY_HDR(계약 기본), kmpas01.PAS.CUSTOMER(고객); larch01.core.policy(계약),
--           larch01.core.policy_version(계약 버전), larch01.core.party(거래 당사자), larch01.core.party_contact
--           (당사자 연락처), larch01.migration.policy_xref(이관 대응표)
-- 적재 대상 silver.policy(INSERT OVERWRITE. 이관된 계약 기간이 기존 시스템 쪽에서 빠져야 하므로 전체 재생성)
--
-- 변경 이력
--   2024-03-18  PR  최초 작성. 기존 시스템 계약만.
--   2025-05-12  PR  시범 이관(1차 기업재산)에 맞춰 Larch 계약 추가.
--   2025-09-22  PR  migration.policy_xref에 이관으로 기록된 기존 계약 기간 제외(ROLLED_BACK은 예외). 그전에는 2차
--                   주택 계약 기간이 원수보험료 대시보드에 두 번 잡혔음.
--   2025-11-03  PR  Larch 계약 기간 보험료를 버전 합계로 산출(Larch에서는 중도 배서가 증감분으로 기록되고,
--                   POLICY_HDR에는 계약 기간 총액이 있음). customer_id를 두 시스템에 걸쳐 일관되게 유지.
--
-- 유의사항  - 개인정보 보호 미해결 과제(DPO에게 DPD-2025-07로 등록): contact_ref 컬럼에 계약자의 이메일 주소가
--             들어 있다. 원래 연락처 참조 키로 만든 컬럼인데 2023년에 갱신 안내 메일 발송용으로 이메일을 채워
--             넣었다. 이름만 보아서는 알 수 없는 개인정보여서 마스킹 정책에 걸리지 않는다. Larch 운영 개시
--             릴리스에서 email_address로 이름을 바꾸고 마스킹하기 전까지는 어떤 gold 테이블이나 추출 파일에도
--             넣지 말고, silver.policy의 읽기 권한도 넓히지 않는다.
--           - Larch 증권번호는 20자, 기존 증권번호는 16자까지다. 이관 계약은 15자 기존 번호를 그대로 쓰므로 조인
--             키가 맞는다.
--           - county는 위험 소재지가 아니라 계약자 우편물 주소의 주다(PAS.PROPERTY_RISK 참조).
--           - 보험료는 두 시스템 모두 3% 보험부과금(levy)과 보험보상기금(ICF) 분담금을 뺀 금액이다.
-- =====================================================================================================================

-- 1. 아직 원장 기록인 기존 계약 기간: 이관 대응표에 행이 없거나, 이관이 원복(rolled back)된 것. 대응표에는
--    이관된 모든 계약 기간이 대사 상태와 함께 들어 있다.
CREATE OR REPLACE TEMPORARY VIEW legacy_policy AS
SELECT TRIM(h.POL_NO)                     AS policy_number,
       CAST(h.TERM_SEQ AS INT)            AS term_seq,
       'PAS'                              AS source_system,
       UPPER(TRIM(h.LOB_CD))              AS line_of_business,
       TRIM(h.CUST_NO)                    AS customer_id,
       NULLIF(TRIM(h.BRKR_CD), '')        AS broker_code,   -- 직급 계약은 공란
       h.INCPT_DT                         AS inception_date,
       COALESCE(h.CNCL_DT, h.EXPRY_DT)    AS expiry_date,   -- 해지된 계약 기간은 해지일에 끝남
       CAST(h.GWP_AMT AS DECIMAL(15,2))   AS gross_written_premium,
       INITCAP(TRIM(c.CNTY_NM))           AS county,
       LOWER(TRIM(c.EMAIL_ADDR))          AS contact_ref    -- 이메일 주소. 위의 개인정보 보호 미해결 과제 참조
FROM kmpas01.PAS.POLICY_HDR AS h
JOIN kmpas01.PAS.CUSTOMER   AS c ON c.CUST_NO = h.CUST_NO
LEFT ANTI JOIN larch01.migration.policy_xref AS x
       ON x.legacy_policy_no = h.POL_NO AND x.legacy_term_seq = h.TERM_SEQ AND x.recon_status <> 'ROLLED_BACK'
WHERE h.CCY_CD = 'EUR';

-- 2. Larch 계약 기간. 개시일이 같은 버전의 묶음을 한 계약 기간으로 본다. 보험료는 버전별 보험료(신계약 또는
--    갱신, 이어서 중도 배서 증감분)의 합계, 만료일은 최신 버전의 만료일. 이관 계약은 계약 기간 순번이 기존
--    순번에 이어지므로, Db2의 4번 계약 기간 다음이 Larch의 5번이 되어 같은 키 공간에 적재된다.
CREATE OR REPLACE TEMPORARY VIEW larch_term AS
SELECT v.policy_id, v.inception_date,
       SUM(v.gross_written_premium)                                         AS gross_written_premium,
       max_by(v.expiry_date, v.version_no)                                  AS expiry_date,
       dense_rank() OVER (PARTITION BY v.policy_id ORDER BY v.inception_date) AS larch_term_no
FROM larch01.core.policy_version AS v
WHERE v.currency_code = 'EUR'
GROUP BY v.policy_id, v.inception_date;

-- 3. 계약자의 현재 우편물 연락처: 당사자당 한 행, 아직 유효한 것 중 최신. 4단계에서 Larch 쪽 county와
--    (안타깝게도) contact_ref에 쓴다.
CREATE OR REPLACE TEMPORARY VIEW larch_contact AS
SELECT party_id, county, email_address
FROM (SELECT pc.party_id, pc.county, pc.email_address,
             row_number() OVER (PARTITION BY pc.party_id ORDER BY pc.valid_from DESC, pc.party_contact_id DESC) AS rn
      FROM larch01.core.party_contact AS pc
      WHERE pc.contact_type = 'CORRESPOND'
        AND (pc.valid_to IS NULL OR pc.valid_to > current_date())) AS ranked
WHERE rn = 1;

-- 4. Larch 계약. UNION 전에 기존 시스템 코드로 표준화한다. customer_id는 Larch에 기존 고객번호가 있으면 그
--    번호를 써서 이관 고객이 식별자 하나를 유지하게 하고, Larch에서 새로 생긴 당사자는 앞에 L을 붙인다.
CREATE OR REPLACE TEMPORARY VIEW larch_policy AS
SELECT TRIM(p.policy_number)                                              AS policy_number,
       CAST(COALESCE(mx.first_term_seq, 1) + t.larch_term_no - 1 AS INT)  AS term_seq,
       'LARCH'                                                            AS source_system,
       UPPER(TRIM(p.line_of_business))                                    AS line_of_business,
       COALESCE(TRIM(pt.legacy_customer_no), concat('L', CAST(pt.party_id AS STRING))) AS customer_id,
       p.broker_code,
       t.inception_date,
       t.expiry_date,
       CAST(t.gross_written_premium AS DECIMAL(15,2))                     AS gross_written_premium,
       INITCAP(TRIM(lc.county))                                           AS county,
       LOWER(TRIM(lc.email_address))                                      AS contact_ref
FROM larch01.core.policy AS p
JOIN larch_term          AS t  ON t.policy_id = p.policy_id
JOIN larch01.core.party  AS pt ON pt.party_id = p.policyholder_party_id
LEFT JOIN larch_contact  AS lc ON lc.party_id = pt.party_id
LEFT JOIN (SELECT policy_id, MIN(legacy_term_seq) + 1 AS first_term_seq
           FROM larch01.migration.policy_xref
           WHERE recon_status <> 'ROLLED_BACK'
           GROUP BY policy_id) AS mx ON mx.policy_id = p.policy_id
WHERE p.status NOT IN ('QUOTED', 'DRAFT');    -- 견적은 계약이 아님

-- 5. 재생성. 읽는 쪽이 반쯤 적재된 테이블을 보지 않도록 한 문장으로 silver.policy에 쓴다.
INSERT OVERWRITE TABLE silver.policy
SELECT policy_number, term_seq, source_system, line_of_business, customer_id, broker_code,
       inception_date, expiry_date, gross_written_premium, county, contact_ref
FROM legacy_policy
UNION ALL
SELECT policy_number, term_seq, source_system, line_of_business, customer_id, broker_code,
       inception_date, expiry_date, gross_written_premium, county, contact_ref
FROM larch_policy;

-- 6. 검증(오케스트레이션이 결과를 읽음). 두 쿼리 모두 결과가 없어야 하며, 행이 나오면 실행을 실패로 처리하고
--    직전 Delta 버전으로 되돌린다. (a) 두 시스템에 모두 있는 계약 기간, (b) Larch 보험료가 기존 보험료와 대사
--    허용 오차 1유로를 넘게 차이 나는데 아직 해소되지 않은 이관 계약 기간.
SELECT policy_number, term_seq, COUNT(*) AS copies, collect_set(source_system) AS systems
FROM silver.policy
GROUP BY policy_number, term_seq
HAVING COUNT(*) > 1;

SELECT x.legacy_policy_no, x.legacy_term_seq, x.recon_status, x.premium_difference, x.migrated_at
FROM larch01.migration.policy_xref AS x
WHERE x.recon_status NOT IN ('MATCHED', 'ACCEPTED', 'ROLLED_BACK')
  AND abs(x.premium_difference) > 1
ORDER BY abs(x.premium_difference) DESC;
