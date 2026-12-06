---
title: Larch 이관 후 고객 연락처 데이터 완전성
path: 07 리스크관리와 준법/SQL/Larch 연락처 데이터 완전성.sql
original: 07 Risk and compliance/SQL/Larch contact data completeness.md
render: sql
dialect: postgres
statement: select
author: Cathal Rooney, 개인정보보호 분석 담당
date: 2025-12-08
audience: Nuala Freyne 개인정보 보호책임자(DPO), Saoirse Quigley Larch 프로젝트 총괄(PD)
---
-- =====================================================================================================================
-- 계약관리 차세대 시스템 구축 사업(Larch 프로젝트): 이관 후 고객 연락처를 기존 고객 기록과 비교
--
-- 목적      6월 개인정보 유출(BN-2025-0611)은 연락처 데이터의 문제였다. 안내문이 엉뚱한 주소로 갔다. 개인정보
--           보호책임자가 아일랜드 개인정보보호위원회(DPC)에 한 약속에는 Tessellate로의 이관이 다음 사고를 만들지
--           않는지 확인하는 일이 들어 있다. LARCH01에 유효 계약이 있는 이관 계약자마다 core.party_contact의 현재
--           연락처를 그 당사자의 원천인 기존 PAS.CUSTOMER 기록과 비교해, 이관에서 어떤 항목이 유지·소실·추가·
--           변경되었는지 본다. 판단 기준은 정확성 원칙(GDPR 제5조 제1항 (d)호)이다. 이메일이나 Eircode가
--           사라지면 갱신 안내문이 전달되지 않거나, 더 나쁘게는 옛 주소로 간다.
-- 작성자    Cathal Rooney, 개인정보보호 분석 담당, 개인정보 보호책임자실(Nuala Freyne 개인정보 보호책임자 요청)
-- 작성일    2025-12-08
-- 서버      LARCH01 (PostgreSQL 15), 데이터베이스 tessellate. pas.customer는 KMPAS01을 가리키는 외부 테이블
--           (db2_fdw, IMPORT FOREIGN SCHEMA "PAS" ... INTO pas, 조회 전용 사용자 LARCH_DPO_RO)
-- 원천      core.party(당사자), core.party_contact(연락처), core.policy(계약), pas.customer(외부 테이블, 기존 고객)
-- 적재 대상 없음
--
-- 분석 질문  이관 고객의 Larch 연락처는 항목별·보종별로 기존 시스템만큼 빠짐없고 최신인가?
--
-- 규칙      - 이관 계약자: legacy_customer_no가 있고 status가 'LIVE'인 core.policy를 가진 core.party.
--           - 현재 연락처: 기준일 현재 유효한 core.party_contact 행(valid_from이 기준일 이전, valid_to가 null
--             또는 기준일 이후). PRIMARY 행을 먼저, 그다음 가장 최근 행.
--           - 정규화한 뒤 비교: 이메일은 소문자·공백 제거, 휴대전화는 숫자만, Eircode와 우편번호는 대문자·공백
--             제거, 주소 1행은 대문자·앞뒤 공백 제거.
--           - 구분: 유지(양쪽 있음, 같음), 변경(양쪽 있음, 다름), 소실(기존에만 있음), 추가(Larch에만 있음),
--             없음(양쪽 다 없음). 지적 사항은 소실이다. 변경은 전환(cut-over) 뒤 이사한 고객이라면 예상되는 결과다.
--
-- 변경 이력
--   2025-08-25  CR  1차 모의 이관 데이터로 최초 작성. 이메일과 Eircode만.
--   2025-12-08  CR  다섯 항목 전부로 확대. 주택종합·기업재산 전환분 반영. 소실 항목이 있는 고객 목록 추가.
--
-- 유의사항  외부 테이블은 PAS를 실시간으로 읽으므로 18:00 이후에 돌린다. 자동차보험 고객은 2026년에야 이관된다.
--           개인정보: 고객 개인정보는 쿼리 안에서 비교만 하고 결과로 내보내지 않는다. 결과는 건수이며, 쿼리 2는
--           이관팀이 재적재할 수 있도록 당사자 번호와 기존 고객번호, 소실된 항목의 값이 아닌 이름만 보인다.
--           처리 근거는 GDPR 제6조 제1항 (c)호, 제5조 제1항 (d)호와 제2항(정확성과 책임성).
-- =====================================================================================================================

-- 1. 보종별로 각 항목이 이관에서 어떻게 되었는가
WITH contact AS (
    SELECT DISTINCT ON (pc.party_id)
           pc.party_id, pc.email_address, pc.mobile_number, pc.address_line_1, pc.county, pc.postal_code
    FROM core.party_contact AS pc
    WHERE pc.valid_from <= DATE '2025-12-05'
      AND (pc.valid_to IS NULL OR pc.valid_to > DATE '2025-12-05')
    ORDER BY pc.party_id, (pc.contact_type = 'PRIMARY') DESC, pc.valid_from DESC
),
migrated AS (
    SELECT DISTINCT p.party_id, p.legacy_customer_no, pol.line_of_business
    FROM core.party AS p
    JOIN core.policy AS pol ON pol.policyholder_party_id = p.party_id
    WHERE p.legacy_customer_no IS NOT NULL
      AND pol.status = 'LIVE'
),
pair AS (
    SELECT m.party_id, m.legacy_customer_no, m.line_of_business,
           lower(trim(c.email_address))                         AS larch_email,
           lower(trim(lc.email_addr))                           AS legacy_email,
           regexp_replace(c.mobile_number, '[^0-9]', '', 'g')   AS larch_mobile,
           regexp_replace(lc.mbl_no, '[^0-9]', '', 'g')         AS legacy_mobile,
           upper(trim(c.address_line_1))                        AS larch_address,
           upper(trim(lc.addr_ln1))                             AS legacy_address,
           upper(trim(c.county))                                AS larch_county,
           upper(trim(lc.cnty_nm))                              AS legacy_county,
           upper(replace(c.postal_code, ' ', ''))               AS larch_eircode,
           upper(replace(lc.eircode, ' ', ''))                  AS legacy_eircode
    FROM migrated AS m
    JOIN core.party AS p ON p.party_id = m.party_id
    LEFT JOIN contact AS c ON c.party_id = p.party_id
    LEFT JOIN pas.customer AS lc ON lc.cust_no = p.legacy_customer_no
),
attr AS (
    SELECT pr.party_id, pr.legacy_customer_no, pr.line_of_business, v.attribute, v.larch_value, v.legacy_value
    FROM pair AS pr
    CROSS JOIN LATERAL (VALUES ('email',     pr.larch_email,   pr.legacy_email),
                               ('mobile',    pr.larch_mobile,  pr.legacy_mobile),
                               ('address 1', pr.larch_address, pr.legacy_address),
                               ('county',    pr.larch_county,  pr.legacy_county),
                               ('eircode',   pr.larch_eircode, pr.legacy_eircode)) AS v (attribute, larch_value, legacy_value)
)
SELECT a.line_of_business,
       a.attribute,
       count(*)                                                                                   AS customers,
       count(*) FILTER (WHERE nullif(a.larch_value, '') = nullif(a.legacy_value, ''))              AS kept,
       count(*) FILTER (WHERE nullif(a.larch_value, '') <> nullif(a.legacy_value, ''))             AS changed,
       count(*) FILTER (WHERE nullif(a.larch_value, '') IS NULL AND nullif(a.legacy_value, '') IS NOT NULL) AS lost,
       count(*) FILTER (WHERE nullif(a.larch_value, '') IS NOT NULL AND nullif(a.legacy_value, '') IS NULL) AS gained,
       count(*) FILTER (WHERE nullif(a.larch_value, '') IS NULL AND nullif(a.legacy_value, '') IS NULL)     AS missing,
       round(100.0 * count(*) FILTER (WHERE nullif(a.larch_value, '') IS NOT NULL) / count(*), 1) AS larch_complete_pct,
       round(100.0 * count(*) FILTER (WHERE nullif(a.legacy_value, '') IS NOT NULL) / count(*), 1) AS legacy_complete_pct
FROM attr AS a
GROUP BY a.line_of_business, a.attribute
ORDER BY a.line_of_business, a.attribute;

-- 2. 소실된 항목이 있는 고객: 식별번호와 항목 이름만, 값은 보이지 않는다
WITH contact AS (
    SELECT DISTINCT ON (pc.party_id)
           pc.party_id, pc.email_address, pc.mobile_number, pc.address_line_1, pc.postal_code
    FROM core.party_contact AS pc
    WHERE pc.valid_from <= DATE '2025-12-05'
      AND (pc.valid_to IS NULL OR pc.valid_to > DATE '2025-12-05')
    ORDER BY pc.party_id, (pc.contact_type = 'PRIMARY') DESC, pc.valid_from DESC
)
SELECT p.party_id,
       p.legacy_customer_no,
       string_agg(DISTINCT pol.line_of_business, ', ')                                      AS portfolios,
       concat_ws(', ',
                 CASE WHEN c.email_address IS NULL AND lc.email_addr IS NOT NULL THEN 'email' END,
                 CASE WHEN c.mobile_number IS NULL AND lc.mbl_no IS NOT NULL THEN 'mobile' END,
                 CASE WHEN c.address_line_1 IS NULL AND lc.addr_ln1 IS NOT NULL THEN 'address 1' END,
                 CASE WHEN c.postal_code IS NULL AND lc.eircode IS NOT NULL THEN 'eircode' END)  AS attributes_lost,
       CASE WHEN c.party_id IS NULL THEN 'no current contact row' ELSE 'contact row incomplete' END AS problem
FROM core.party AS p
JOIN core.policy AS pol ON pol.policyholder_party_id = p.party_id AND pol.status = 'LIVE'
JOIN pas.customer AS lc ON lc.cust_no = p.legacy_customer_no
LEFT JOIN contact AS c ON c.party_id = p.party_id
WHERE (c.email_address IS NULL AND lc.email_addr IS NOT NULL)
   OR (c.mobile_number IS NULL AND lc.mbl_no IS NOT NULL)
   OR (c.address_line_1 IS NULL AND lc.addr_ln1 IS NOT NULL)
   OR (c.postal_code IS NULL AND lc.eircode IS NOT NULL)
GROUP BY p.party_id, p.legacy_customer_no, c.party_id, c.email_address, c.mobile_number, c.address_line_1,
         c.postal_code, lc.email_addr, lc.mbl_no, lc.addr_ln1, lc.eircode
ORDER BY p.party_id;
