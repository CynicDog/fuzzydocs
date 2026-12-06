---
title: Larch 자동이체 출금동의 확보 현황
path: 10 판매채널과 상품/SQL/Larch 자동이체 출금동의 확보 현황.sql
original: 10 Distribution and products/SQL/Larch direct debit mandate coverage.md
render: sql
dialect: postgres
statement: select
author: Peadar Lyne, 수납 분석 담당
date: 2025-10-21
audience: Kevin Lally, 영업총괄; Saoirse Quigley, Larch 프로젝트 총괄(PD)
---
-- =====================================================================================================================
-- Tessellate(Larch 프로젝트): 유효한 SEPA 자동이체 출금동의가 없는 분납 계약자
--
-- 목적      월 분납 고객은 시스템 오픈 후 첫 출금 전에 Tessellate에 유효한 SEPA 자동이체 출금동의(mandate)가 있어야
--           한다. 가진 출금동의가 모두 해지·정지·소멸된 계약자는 보험료가 출금되지 않아 연체되고, 미납 처리
--           절차에 따라 보장이 끊길 수 있다. 이런 계약자를 보종별·사유별(출금동의가 유효하지 않은 사유)로 뽑아,
--           출금 시스템 전환 전에 Kevin Lally 영업총괄 조직이 진행하는 고객 안내 캠페인에 넘긴다.
-- 분석 질문  Tessellate의 분납 고객 중 오늘 출금을 돌리면 출금되지 않을 고객은 몇 명이고, 사유는 무엇인가.
-- 작성자    Peadar Lyne, 수납 분석 담당(Kevin Lally 영업총괄, Saoirse Quigley 프로젝트 총괄 요청)
-- 작성일    2025-10-21
-- 서버      LARCH01 (PostgreSQL 15), 데이터베이스 tessellate. PAS.BROKER는 KMPAS01에서 postgres_fdw로 읽는다.
-- 원천      core.policy(계약), core.party(고객), billing.direct_debit_mandate(자동이체 출금동의),
--           PAS.BROKER(중개사, 외부 테이블)
--
-- 규칙
--   - 유지계약(status = 'IN_FORCE') 중 직판 계약(broker_code가 NULL)만 대상. 중개사는 자기 고객의 보험료를
--     직접 수납하고 수수료를 공제한 금액을 당사에 송금하므로, 중개사 고객은 당사와 출금동의를 맺지 않는다.
--   - 납입 방법은 수납 엔진의 계좌 테이블에 있으나 아직 보고용 스키마에 복제되지 않았다. 복제 전까지는 당사와
--     출금동의를 한 번이라도 맺은 계약자를 분납 계약자로 본다. 출금동의가 아예 없는 계약자(카드 연납자, 또는
--     출금동의를 받지 못한 계약자)도 집계하지만 여기서는 둘을 구분할 수 없다.
--   - 유효: status가 'ACTIVE'인 출금동의. SEPA 규칙상 36개월간 쓰지 않은 출금동의는 소멸하므로, 서명일로부터
--     36개월이 지난 ACTIVE 출금동의는 누락으로 집계하지 않고 출금 이력 확인 대상으로 표시한다.
--   - 유효한 출금동의가 없는 사유는 가장 최근 출금동의(signed_date 기준)의 상태로 판단한다.
--
-- 변경 이력
--   2025-08-27  PL  최초 작성: ACTIVE 출금동의가 없는 계약자.
--   2025-10-21  PL  직판만 대상으로 변경, 사유를 최근 출금동의 상태로 판단, 36개월 점검 추가, 당사가 출금동의를
--                   보유한 중개사 고객 추가.
--
-- 유의사항  계좌번호는 조회하지 않는다. 캠페인 도구에는 party id만 넘긴다. 중복 고객 정리 작업에서 병합된 고객의
--           출금동의는 존속 고객으로 넘어가므로, 주간 병합 작업이 끝난 뒤에 실행한다.
-- =====================================================================================================================

WITH holder AS (
    SELECT DISTINCT p.policyholder_party_id AS party_id, p.line_of_business
    FROM core.policy p
    JOIN core.party pa ON pa.party_id = p.policyholder_party_id
    WHERE p.status = 'IN_FORCE'
      AND p.broker_code IS NULL
),
mandate AS (
    SELECT m.party_id, m.status, m.signed_date,
           row_number() OVER (PARTITION BY m.party_id ORDER BY m.signed_date DESC, m.mandate_reference) AS recency,
           bool_or(m.status = 'ACTIVE') OVER (PARTITION BY m.party_id)                             AS has_active,
           count(*) OVER (PARTITION BY m.party_id)                                                 AS mandates
    FROM billing.direct_debit_mandate m
    JOIN core.party pa ON pa.party_id = m.party_id
),
latest AS (
    SELECT * FROM mandate WHERE recency = 1
),
classed AS (
    SELECT h.party_id, h.line_of_business, l.status AS latest_status, l.signed_date AS latest_signed, l.mandates,
           CASE WHEN l.party_id IS NULL THEN 'NO MANDATE EVER'
                WHEN l.has_active AND l.signed_date < current_date - interval '36 months' THEN 'ACTIVE, CHECK USE'
                WHEN l.has_active THEN 'ACTIVE'
                ELSE 'NOT ACTIVE: ' || l.status END                                                AS position
    FROM holder h
    LEFT JOIN latest l ON l.party_id = h.party_id
)
-- 1. 직판 유지계약 계약자의 보종별·출금동의 상태별 현황
SELECT c.line_of_business, c.position,
       count(*)                                                                                    AS policyholders,
       round(100.0 * count(*) / sum(count(*)) OVER (PARTITION BY c.line_of_business), 1)           AS pct_of_line,
       CASE WHEN c.position <> 'NO MANDATE EVER' THEN
           round(100.0 * count(*) / nullif(sum(count(*)) FILTER (WHERE c.position <> 'NO MANDATE EVER')
                                               OVER (PARTITION BY c.line_of_business), 0), 1) END  AS pct_of_instalment_payers,
       min(c.latest_signed)                                                                        AS oldest_latest_mandate
FROM classed c
GROUP BY c.line_of_business, c.position
ORDER BY c.line_of_business, c.position;

-- 2. 안내 대상 목록: 유효한 출금동의가 없는 분납 계약자(ID만 추출, 최근에 끊긴 순)
SELECT c.party_id, c.line_of_business, c.latest_status, c.latest_signed, c.mandates,
       current_date - c.latest_signed                                                              AS days_since_signed
FROM classed c
WHERE c.position LIKE 'NOT ACTIVE%'
ORDER BY c.latest_signed DESC, c.party_id;

-- 3. 당사가 유효한 출금동의를 보유한 중개사 고객: 당사가 출금해서는 안 되는 고객
SELECT b.BRKR_CD, b.BRKR_NM, p.line_of_business,
       count(DISTINCT p.policyholder_party_id)                                                     AS clients_with_our_mandate
FROM core.policy p
JOIN PAS.BROKER b                    ON b.BRKR_CD = p.broker_code
JOIN core.party pa                   ON pa.party_id = p.policyholder_party_id
JOIN billing.direct_debit_mandate m  ON m.party_id = pa.party_id AND m.status = 'ACTIVE'
WHERE p.status = 'IN_FORCE'
GROUP BY b.BRKR_CD, b.BRKR_NM, p.line_of_business
ORDER BY clients_with_our_mandate DESC;
