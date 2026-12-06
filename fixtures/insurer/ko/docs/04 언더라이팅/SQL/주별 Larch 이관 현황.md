---
title: 주별 Larch 이관 현황
path: 04 언더라이팅/SQL/주별 Larch 이관 현황.sql
original: 04 Underwriting/SQL/Larch migration status by county.md
render: sql
dialect: postgres
statement: select
author: Ultan Brereton, Larch 프로젝트 데이터 이관 책임자
date: 2025-11-26
audience: Aoife Carrabine, 언더라이팅총괄(CUO)
---
-- =====================================================================================================================
-- Larch 프로젝트: 피보험 건물 소재 주별 재산보험 계약의 이관·대사·예외 현황
--
-- 목적      Aoife Carrabine 언더라이팅총괄은 오픈 전에 이관 계약을 보종별로 언더라이팅 승인한다. 재산보험은
--           주별로 보기를 원한다. 폭풍 피해 주에 상위 승인 요청(referral) 규칙과 자연재해 익스포저가 걸려 있어,
--           클레어주에서 예외로 묶인 계약이 롱퍼드주의 계약보다 중요하기 때문이다. 주별로 이관 적재된 보험기간,
--           대사 완료 건수, 예외 건수, 각각의 건물 보험가입금액을 내고, 적재되었지만 위치를 특정할 수 없는
--           건물(주 또는 좌표 없음)도 함께 낸다.
-- 분석 질문  재산보험 계약이 주별로 언더라이팅 승인을 받을 준비가 되었는가. 예외는 중요한 익스포저와 비교해
--           어디에 몰려 있는가.
-- 작성자    Ultan Brereton, Larch 프로젝트 데이터 이관 책임자(Aoife Carrabine 언더라이팅총괄 요청)
-- 작성일    2025-11-26
-- 서버      LARCH01 (PostgreSQL 15), 데이터베이스 tessellate. PAS.PROPERTY_RISK는 postgres_fdw로 KMPAS01에서 읽음
-- 원천      migration.policy_xref(이관 교차참조), core.policy(계약), core.policy_version(계약 버전),
--           core.insured_property(피보험 건물), PAS.PROPERTY_RISK(외부 테이블)
--
-- 규칙
--   - 재산보험만: core.policy.line_of_business IN ('HHD', 'COM').
--   - 상태는 적재 프로그램의 recon_status 기준. MATCHED, TOLERANCE, ACCEPTED는 대사 완료, BREAK와 REJECTED는
--     예외, PENDING은 적재되었으나 대사 전. ROLLED_BACK 보험기간은 제외한다(다시 PAS에만 있음).
--   - 주는 계약 최신 버전의 insured_property 주를 공백 제거·대문자로 바꾼 값. 건물이 여럿인 계약은 건물마다
--     해당 주에서 세고 보험가입금액도 그에 맞춰 나눈다.
--   - 폭풍 피해 주: 골웨이주, 메이요주, 클레어주, 케리주, 코크주, 리머릭주, 슬라이고주(인수지침 v2.1).
--   - 위치 특정 불가: 주가 null이거나 위도·경도가 null(자연재해 모델이 해당 건물을 쓸 수 없음).
--
-- 변경 이력
--   2025-09-26  UB  2차 모의 이관 뒤 최초 작성. recon_status·주별 건수.
--   2025-11-26  UB  3차 모의 이관 뒤 기업성 추가. 보험가입금액, 폭풍 피해 주, 위치 특정 불가 건물, 기존
--                   PROPERTY_RISK 주와의 비교 추가.
--
-- 유의사항  쿼리 1의 건수는 계약 수가 아니라 이관 보험기간 안의 건물 수다. PAS와 주가 다르다고 Tessellate 쪽이
--           반드시 틀린 것은 아니다. PAS에 자유 입력된 주가 있던 경우 이관 때 Eircode 조회 결과의 주를 썼다.
-- =====================================================================================================================

WITH latest AS (
    SELECT DISTINCT ON (pv.policy_id) pv.policy_id, pv.policy_version_id
    FROM core.policy_version pv
    ORDER BY pv.policy_id, pv.version_no DESC
),
migrated AS (
    SELECT x.legacy_policy_no, x.legacy_term_seq, x.recon_status, p.policy_id, p.line_of_business, l.policy_version_id,
           CASE WHEN x.recon_status IN ('MATCHED', 'TOLERANCE', 'ACCEPTED') THEN 'RECONCILED'
                WHEN x.recon_status IN ('BREAK', 'REJECTED') THEN 'EXCEPTION'
                ELSE 'PENDING' END                                                                  AS state
    FROM migration.policy_xref x
    JOIN core.policy p      ON p.policy_id = x.policy_id
    JOIN latest l           ON l.policy_id = p.policy_id
    WHERE p.line_of_business IN ('HHD', 'COM')
      AND x.recon_status <> 'ROLLED_BACK'
),
building AS (
    SELECT m.*, ip.insured_property_id,
           coalesce(upper(trim(ip.county)), '(NONE)')                                               AS county,
           coalesce(ip.buildings_sum_insured, 0)                                                    AS bldg_si,
           (ip.county IS NULL OR ip.latitude IS NULL OR ip.longitude IS NULL)                       AS unplaceable,
           count(*) OVER (PARTITION BY m.policy_id)                                                 AS buildings_on_policy
    FROM migrated m
    JOIN core.policy_version pv     ON pv.policy_version_id = m.policy_version_id
    JOIN core.insured_property ip   ON ip.policy_version_id = pv.policy_version_id
)
-- 1. 주별: 적재·대사 완료·예외·대기 건물 수, 보험가입금액. 폭풍 피해 주 먼저
SELECT b.county,
       b.county IN ('GALWAY', 'MAYO', 'CLARE', 'KERRY', 'CORK', 'LIMERICK', 'SLIGO')                AS storm_county,
       count(*)                                                                                     AS buildings,
       count(DISTINCT b.policy_id)                                                                  AS policies,
       count(*) FILTER (WHERE b.state = 'RECONCILED')                                               AS reconciled,
       count(*) FILTER (WHERE b.state = 'EXCEPTION')                                                AS exceptions,
       count(*) FILTER (WHERE b.state = 'PENDING')                                                  AS pending,
       count(*) FILTER (WHERE b.unplaceable)                                                        AS unplaceable,
       sum(b.bldg_si)                                                                               AS buildings_si,
       sum(b.bldg_si) FILTER (WHERE b.state = 'EXCEPTION')                                          AS exception_si,
       round(100.0 * count(*) FILTER (WHERE b.state = 'RECONCILED') / count(*), 1)                  AS reconciled_pct,
       sum(count(*) FILTER (WHERE b.state = 'EXCEPTION')) OVER (ORDER BY count(*) FILTER (WHERE b.state = 'EXCEPTION') DESC
                                                                ROWS UNBOUNDED PRECEDING)           AS cumulative_exceptions
FROM building b
GROUP BY b.county
ORDER BY storm_county DESC, exception_si DESC NULLS LAST;

-- 2. 보종·상태별, 각각에서 폭풍 피해 주가 차지하는 비중 포함
SELECT b.line_of_business, b.state,
       count(DISTINCT b.policy_id)                                                                  AS policies,
       count(*)                                                                                     AS buildings,
       sum(b.bldg_si)                                                                               AS buildings_si,
       round(100.0 * sum(b.bldg_si) FILTER (WHERE b.county IN ('GALWAY', 'MAYO', 'CLARE', 'KERRY', 'CORK',
                                                               'LIMERICK', 'SLIGO'))
             / nullif(sum(b.bldg_si), 0), 1)                                                        AS storm_county_si_pct
FROM building b
GROUP BY ROLLUP (b.line_of_business, b.state)
ORDER BY b.line_of_business NULLS LAST, b.state NULLS LAST;

-- 3. Tessellate의 주와 PAS의 주 비교. 건물이 하나뿐인 보험기간만(건물이 분명한 경우)
SELECT upper(trim(r.CNTY_NM)) AS pas_county, b.county AS larch_county, count(*) AS buildings
FROM building b
JOIN PAS.PROPERTY_RISK r
  ON r.POL_NO = b.legacy_policy_no
 AND r.TERM_SEQ = b.legacy_term_seq
WHERE b.buildings_on_policy = 1
  AND r.RISK_SEQ = 1
  AND upper(trim(r.CNTY_NM)) IS DISTINCT FROM b.county
GROUP BY upper(trim(r.CNTY_NM)), b.county
ORDER BY buildings DESC;
