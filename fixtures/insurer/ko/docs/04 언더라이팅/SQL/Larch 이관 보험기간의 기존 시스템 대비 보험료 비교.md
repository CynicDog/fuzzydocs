---
title: Larch 이관 보험기간의 기존 시스템 대비 보험료 비교
path: 04 언더라이팅/SQL/Larch 이관 보험기간의 기존 시스템 대비 보험료 비교.sql
original: 04 Underwriting/SQL/Larch against legacy premium for migrated terms.md
render: sql
dialect: postgres
statement: select
author: Ultan Brereton, Larch 프로젝트 데이터 이관 책임자
date: 2026-01-20
audience: Aoife Carrabine 언더라이팅총괄(CUO), Saoirse Quigley Larch 프로젝트 총괄(PD)
---
-- =====================================================================================================================
-- Larch 프로젝트: 이관된 보험기간별 Tessellate 보험료와 기존 계약관리시스템(PAS)의 같은 보험기간 보험료 대조
--
-- 목적      이관 계약의 언더라이팅 승인에서 가장 먼저 묻는 것은 하나다. 모든 고객이 Tessellate에서 PAS와 같은
--           보험료를 내는가. 적재 프로그램은 교차참조에 자체 premium_difference를 기록하지만 이 쿼리는 그 값을
--           믿지 않는다. 외부 테이블로 KMPAS01의 기존 보험기간을 읽어 보험기간·보험료·부과금을 담은 Tessellate
--           버전과 나란히 놓고, 날짜, 보종, 계약자도 함께 확인한다.
-- 분석 질문  지금까지 이관된 보험기간마다 Tessellate의 보험료(와 부과금)가 PAS의 보험료와 같은가. 다르다면 적재
--           프로그램 자체의 대사 상태가 그렇다고 표시하고 있는가.
-- 작성자    Ultan Brereton, Larch 프로젝트 데이터 이관 책임자(Aoife Carrabine 언더라이팅총괄, Saoirse Quigley
--           Larch 프로젝트 총괄 요청)
-- 작성일    2026-01-20
-- 서버      LARCH01 (PostgreSQL 15), 데이터베이스 tessellate. PAS.POLICY_HDR는 postgres_fdw로 KMPAS01에서 읽음
-- 원천      migration.policy_xref(이관 교차참조), core.policy(계약), core.policy_version(계약 버전),
--           core.party(관계자), PAS.POLICY_HDR(외부 테이블)
--
-- 규칙
--   - ROLLED_BACK을 뺀 모든 교차참조 행, 전 보종.
--   - 기존 보험기간에 대응하는 Tessellate 버전: 해당 계약의 버전 중 inception_date가 기존 INCPT_DT와 같은 것,
--     그중 version_no가 가장 큰 것(이관 뒤 Tessellate에서 입력한 중도 배서는 적재된 버전을 대체하며, 같은
--     배서를 PAS에도 입력했을 때만 같은 조건으로 비교된다).
--   - 허용오차: 보험료 1.00유로, 부과금 0.05유로. 가계성 재산보험 대사와 같다.
--   - 숨은 불일치: 적재 프로그램이 MATCHED나 ACCEPTED로 표시한 보험기간에서 허용오차를 넘는 차이.
--   - 계약자 확인: Tessellate 계약자의 core.party.legacy_customer_no가 기존 CUST_NO와 같아야 한다.
--
-- 변경 이력
--   2025-10-15  UB  3차 모의 이관용 최초 작성, 가계성 재산보험만.
--   2026-01-20  UB  전 보종, 부과금, 날짜·보종, 계약자 확인, 숨은 불일치, 차이 구간 추가.
--
-- 유의사항  외부 테이블은 PAS를 실시간으로 읽는다. PAS 배치 시간대가 끝난 뒤(07:00 이후)에 돌려야 쿼리 도중
--           기존 시스템 쪽 값이 바뀌지 않는다. 이관 대상 보종은 모두 양쪽 통화가 유로다.
-- =====================================================================================================================

WITH larch_term AS (
    -- 기존 보험기간당 Tessellate 버전 하나: 기존 보험기간과 같은 날 시작한 버전 중 최신
    SELECT DISTINCT ON (x.legacy_policy_no, x.legacy_term_seq)
           x.legacy_policy_no, x.legacy_term_seq, x.recon_status, x.premium_difference, x.policy_id,
           p.line_of_business, p.policyholder_party_id,
           pv.version_no, pv.inception_date, pv.expiry_date, pv.gross_written_premium, pv.levy_amount,
           h.GWP_AMT, h.LEVY_AMT, h.INCPT_DT, h.EXPRY_DT, h.LOB_CD, h.CUST_NO
    FROM migration.policy_xref x
    JOIN core.policy p          ON p.policy_id = x.policy_id
    JOIN core.policy_version pv ON pv.policy_id = p.policy_id
    JOIN PAS.POLICY_HDR h       ON h.POL_NO = x.legacy_policy_no AND h.TERM_SEQ = x.legacy_term_seq
    WHERE x.recon_status <> 'ROLLED_BACK'
    ORDER BY x.legacy_policy_no, x.legacy_term_seq,
             (pv.inception_date = h.INCPT_DT) DESC NULLS LAST, pv.version_no DESC
),
side_by_side AS (
    SELECT t.legacy_policy_no, t.legacy_term_seq, t.policy_id, t.recon_status, t.line_of_business,
           t.GWP_AMT                                                                               AS pas_premium,
           t.gross_written_premium                                                                 AS larch_premium,
           t.gross_written_premium - t.GWP_AMT                                                     AS premium_diff,
           t.premium_difference                                                                    AS loader_diff,
           t.LEVY_AMT                                                                              AS pas_levy,
           t.levy_amount                                                                           AS larch_levy,
           (t.inception_date = t.INCPT_DT AND t.expiry_date = t.EXPRY_DT)                          AS dates_agree,
           (t.line_of_business = t.LOB_CD)                                                         AS line_agrees,
           (pa.legacy_customer_no = t.CUST_NO)                                                     AS holder_agrees
    FROM larch_term t
    JOIN core.party pa    ON pa.party_id = t.policyholder_party_id
),
judged AS (
    SELECT s.*,
           abs(s.premium_diff) > 1.00                                                              AS premium_break,
           abs(coalesce(s.larch_levy, 0) - coalesce(s.pas_levy, 0)) > 0.05                        AS levy_break,
           CASE WHEN abs(s.premium_diff) <= 1.00 THEN '0 within tolerance'
                WHEN abs(s.premium_diff) <= 10 THEN '1 up to 10'
                WHEN abs(s.premium_diff) <= 100 THEN '2 up to 100'
                ELSE '3 over 100' END                                                              AS diff_band
    FROM side_by_side s
)
-- 1. 보종·적재 프로그램 대사 상태별: 양쪽 보험료, 여기서 찾은 불일치, 숨은 불일치
SELECT j.line_of_business, j.recon_status,
       count(*)                                                                                    AS terms,
       sum(j.pas_premium)                                                                          AS pas_premium,
       sum(j.larch_premium)                                                                        AS larch_premium,
       sum(j.premium_diff)                                                                         AS net_difference,
       count(*) FILTER (WHERE j.premium_break)                                                     AS premium_breaks,
       count(*) FILTER (WHERE j.levy_break)                                                        AS levy_breaks,
       count(*) FILTER (WHERE j.premium_break AND j.recon_status IN ('MATCHED', 'ACCEPTED'))       AS silent_breaks,
       count(*) FILTER (WHERE abs(j.premium_diff + coalesce(j.loader_diff, 0)) > 0.01)             AS loader_diff_disagrees,
       count(*) FILTER (WHERE NOT j.dates_agree OR NOT j.line_agrees OR NOT j.holder_agrees)       AS other_mismatches
FROM judged j
GROUP BY ROLLUP (j.line_of_business, j.recon_status)
ORDER BY j.line_of_business NULLS LAST, j.recon_status NULLS LAST;

-- 2. 보종별 보험료 차이 분포, 어느 방향이든 허용오차를 넘는 것
SELECT j.line_of_business, j.diff_band,
       count(*) FILTER (WHERE j.premium_diff > 0)                                                  AS larch_higher,
       count(*) FILTER (WHERE j.premium_diff < 0)                                                  AS larch_lower,
       sum(abs(j.premium_diff))                                                                    AS absolute_difference
FROM judged j
GROUP BY j.line_of_business, j.diff_band
ORDER BY j.line_of_business, j.diff_band;

-- 3. 정제팀에 넘길 보험기간 목록. 숨은 불일치 먼저, 다음은 차이가 큰 순
SELECT j.legacy_policy_no, j.legacy_term_seq, j.policy_id, j.line_of_business, j.recon_status,
       j.pas_premium, j.larch_premium, j.premium_diff, j.loader_diff, j.pas_levy, j.larch_levy,
       j.dates_agree, j.line_agrees, j.holder_agrees
FROM judged j
WHERE j.premium_break OR j.levy_break OR NOT j.dates_agree OR NOT j.line_agrees OR NOT j.holder_agrees
ORDER BY (j.premium_break AND j.recon_status IN ('MATCHED', 'ACCEPTED')) DESC, abs(j.premium_diff) DESC
LIMIT 2000;
