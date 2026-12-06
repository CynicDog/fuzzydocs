---
title: Larch 중복 고객 후보
path: 10 판매채널과 상품/SQL/Larch 중복 고객 후보.sql
original: 10 Distribution and products/SQL/Larch duplicate party candidates.md
render: sql
dialect: postgres
statement: select
author: Caoimhe Nestor, 고객 데이터 관리 담당
date: 2025-06-04
audience: Shane Mullarkey 데이터거버넌스 담당, Ultan Brereton Larch 프로젝트 데이터 이관 책임자
---
-- =====================================================================================================================
-- Tessellate(Larch 프로젝트): 중복 고객 후보. 이름과 생년월일이 같은데 party id가 다른 고객
--
-- 목적      주택보험 고객을 이관하기 전에 Tessellate에 이미 두 번 등록된 사람을 찾는다. 이름, 성, 생년월일이 같은
--           party 행 두 개가 대상이다. 그 밖에 겹치는 정보(우편번호, 이메일, 기존 고객번호)로 쌍마다 강도를 매겨,
--           고객 데이터팀이 강한 쌍은 일괄 병합하고 나머지는 하나씩 검토하게 한다. 고객 한 명이 party 두 개로
--           있으면 갱신 안내문도 두 번, 마케팅 동의도 두 건이고, 개인정보 유출 대응에서는 한 사람이 두 사람으로 잡힌다.
-- 분석 질문  개인 고객 중 Tessellate에 두 번 이상 등록된 고객은 몇 명이고, 사람이 보지 않고 병합해도 되는 쌍은 어느
--           것인가.
-- 작성자    Caoimhe Nestor, 고객 데이터 관리 담당(Shane Mullarkey 데이터거버넌스 담당, Ultan Brereton 요청)
-- 작성일    2025-06-04
-- 서버      LARCH01 (PostgreSQL 15), 데이터베이스 tessellate. PAS.CUSTOMER는 KMPAS01에서 postgres_fdw로 읽는다.
-- 원천      core.party(고객), core.party_contact(고객 연락처), PAS.CUSTOMER(기존 고객, 외부 테이블)
--
-- 규칙
--   - 개인만(party_type = 'INDIVIDUAL'). 법인은 LEI로 대조하며 별도 스크립트에서 다룬다.
--   - 이름 대조: 소문자로 바꾸고 아일랜드어 장음 부호(fada)를 없애며(á는 a 등) 아포스트로피, 하이픈, 공백을
--     지운다. 그래서 "Ó Briain"과 "O'Briain"이 같게 나온다. 생년월일은 같아야 하고 null이면 안 된다.
--   - 강도(현재 유효한 연락처 기준, valid_to가 null이거나 미래):
--       STRONG    우편번호가 같거나 이메일 주소가 같음
--       LEGACY    두 행의 legacy_customer_no가 같음(실제 중복이 아니라 이관 중복 적재)
--       WEAK      이름과 생년월일만 같음
--   - legacy_customer_no를 PAS.CUSTOMER와 대조한다. PAS에서 더는 찾을 수 없는 번호는 따로 보고한다.
--
-- 변경 이력
--   2025-03-12  CN  최초 작성: 이름과 생년월일 완전 일치.
--   2025-06-04  CN  이름 정규화, 연락처 기준 강도, 기존 고객번호 중복 적재, 기존 고객번호 대조 추가.
--
-- 유의사항  이름과 생년월일은 비교만 하고 조회하지 않는다. 결과에는 party id와 일치 강도만 나온다. 이름이 같은
--           쌍둥이는 실제로 없다고 본다. 이름이 같은 부모와 자녀는 생년월일이 달라 후보에 들지 않는다.
-- =====================================================================================================================

WITH person AS (
    SELECT p.party_id, p.date_of_birth, p.legacy_customer_no, p.created_at,
           translate(regexp_replace(lower(p.given_name),  '[\s''-]', '', 'g'), 'áéíóú', 'aeiou')  AS given_key,
           translate(regexp_replace(lower(p.family_name), '[\s''-]', '', 'g'), 'áéíóú', 'aeiou')  AS family_key
    FROM core.party p
    WHERE p.party_type = 'INDIVIDUAL'
      AND p.date_of_birth IS NOT NULL
),
contact AS (
    SELECT pc.party_id,
           upper(replace(pc.postal_code, ' ', ''))                                                AS postal_key,
           lower(pc.email_address)                                                                AS email_key
    FROM core.party_contact pc
    JOIN core.party p ON p.party_id = pc.party_id
    WHERE p.party_type = 'INDIVIDUAL'
      AND (pc.valid_to IS NULL OR pc.valid_to > current_date)
),
pair AS (
    SELECT a.party_id AS party_id_a, b.party_id AS party_id_b,
           a.legacy_customer_no AS legacy_a, b.legacy_customer_no AS legacy_b,
           greatest(a.created_at, b.created_at)::date                                             AS later_created
    FROM person a
    JOIN person b
      ON b.date_of_birth = a.date_of_birth
     AND b.given_key = a.given_key
     AND b.family_key = a.family_key
     AND b.party_id > a.party_id
),
scored AS (
    SELECT pr.*,
           EXISTS (SELECT 1 FROM contact ca JOIN contact cb ON cb.postal_key = ca.postal_key
                    WHERE ca.party_id = pr.party_id_a AND cb.party_id = pr.party_id_b
                      AND ca.postal_key IS NOT NULL)                                              AS same_postcode,
           EXISTS (SELECT 1 FROM contact ca JOIN contact cb ON cb.email_key = ca.email_key
                    WHERE ca.party_id = pr.party_id_a AND cb.party_id = pr.party_id_b
                      AND ca.email_key IS NOT NULL)                                               AS same_email,
           CASE WHEN pr.legacy_a IS NOT NULL AND pr.legacy_a = pr.legacy_b THEN 'LEGACY'
                WHEN pr.legacy_a IS NOT NULL AND pr.legacy_b IS NOT NULL THEN 'TWO LEGACY CUSTOMERS'
                WHEN coalesce(pr.legacy_a, pr.legacy_b) IS NOT NULL THEN 'ONE LEGACY'
                ELSE 'LARCH ONLY' END                                                             AS legacy_shape
    FROM pair pr
),
graded AS (
    SELECT s.*,
           CASE WHEN s.legacy_shape = 'LEGACY' THEN 'LEGACY'
                WHEN s.same_postcode OR s.same_email THEN 'STRONG'
                ELSE 'WEAK' END                                                                   AS strength
    FROM scored s
)
-- 1. 요약: 강도별, 두 레코드의 출처별 쌍 건수
SELECT g.strength, g.legacy_shape,
       count(*)                                                                                   AS pairs,
       count(*) FILTER (WHERE g.same_postcode)                                                    AS same_postcode,
       count(*) FILTER (WHERE g.same_email)                                                       AS same_email,
       count(*) FILTER (WHERE g.later_created >= date '2025-01-01')                               AS second_record_in_2025,
       round(100.0 * count(*) / sum(count(*)) OVER (), 1)                                         AS pct_of_pairs
FROM graded g
GROUP BY ROLLUP (g.strength, g.legacy_shape)
ORDER BY g.strength NULLS LAST, g.legacy_shape NULLS LAST;

-- 2. 병합 목록: ID만, 먼저 생성된 party를 존속 고객으로 남긴다
SELECT g.party_id_a AS survivor_party_id, g.party_id_b AS merge_party_id, g.strength, g.legacy_shape,
       g.legacy_a, g.legacy_b,
       (ca.CUST_NO IS NOT NULL OR g.legacy_a IS NULL)                                             AS legacy_a_resolves,
       (cb.CUST_NO IS NOT NULL OR g.legacy_b IS NULL)                                             AS legacy_b_resolves
FROM graded g
JOIN core.party pa ON pa.party_id = g.party_id_a
JOIN core.party pb ON pb.party_id = g.party_id_b
LEFT JOIN PAS.CUSTOMER ca ON ca.CUST_NO = pa.legacy_customer_no
LEFT JOIN PAS.CUSTOMER cb ON cb.CUST_NO = pb.legacy_customer_no
WHERE g.strength IN ('STRONG', 'LEGACY')
ORDER BY g.strength, g.party_id_a;
