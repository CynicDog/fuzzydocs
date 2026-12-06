---
title: Larch 이관 고객의 이관 전후 비교
path: 09 IT와 데이터/레이크하우스/분석/Larch 이관 고객 이관 전후 비교.sql
original: 09 IT and data/Lakehouse/Analytics/Larch against legacy - migrated customers.md
render: sql
dialect: spark
statement: select
author: Lorcan Hegarty, 전략기획 담당
date: 2026-01-30
audience: Saoirse Quigley Larch 프로젝트 총괄(PD), Tomás Brannock IT총괄(CIO), Kevin Lally 영업총괄
---
-- =====================================================================================================================
-- 이관 후 Larch와 기존 시스템 비교: 이관 고객의 보험료, 사고, 유지율
--
-- 목적      Larch 사업계획서는 계약을 Tessellate로 옮겨도 고객 눈에 달라지는 것은 서류뿐이라고 약속했다. 시범
--           차수(기업재산, 이어서 주택)가 이제 Larch에서 한 번씩 갱신을 거쳤다. 이관 계약마다 기존 시스템의 마지막
--           계약 기간(이관 대응표로 계약관리시스템에서 읽음)과 Larch의 첫 계약 기간(silver.policy)을 비교한다:
--           부과한 보험료, 접수된 사고, 고객 유지 여부. 차수와 대사 상태별로 나누어, 'ACCEPTED' 차이(고치지 않고
--           승인으로 마감한 보험료 차이)가 깨끗한 'MATCHED'와 다르게 움직이는지 프로젝트 운영위원회가 볼 수 있게
--           한다.
-- 작성자    Lorcan Hegarty, 전략기획 담당(Saoirse Quigley와 Larch 프로젝트 운영위원회 요청)
-- 작성일    2026-01-30
-- 서버      KMDW01 (Delta 기반 Spark SQL), 읽기 전용. larch01과 kmpas01은 각 카탈로그로 읽음
-- 원천      larch01.migration.policy_xref(이관 대응표), larch01.core.policy(Larch 계약), larch01.core.party
--           (Larch 거래 당사자), kmpas01.PAS.POLICY_HDR(기존 계약 기본), silver.policy, silver.customer, silver.claim
--
-- 분석 질문  이관 뒤 고객의 보험료가 요율 산출로 설명되는 폭 이상으로 움직였는가? 사고 양상이 달라졌는가? 고객이
--           남았는가?
--
-- 변경 이력
--   2025-10-27  LH  최초 작성. 1차 기업재산, 보험료만.
--   2026-01-30  LH  2차 주택 추가. 두 계약 기간의 사고, 유지 고객(2025년 12월 31일 현재 Larch 유효 계약 기간 보유),
--                   취약 금융소비자 수 추가. 이관 고객 전원이 새 양식의 증권과 갱신 안내문을 받았으므로 준법감시팀
--                   요청으로 넣음.
--
-- 유의사항  - silver.policy는 기존 계약 기간이 이관되면 그 기간을 뺀다(silver_policy 적재, 2025-09-22). 그래서 기존
--             시스템의 마지막 계약 기간은 silver가 아니라 이관 대응표를 거쳐 kmpas01.PAS.POLICY_HDR에서 읽는다.
--           - 기존 계약 기간의 사고는 silver.claim에서 여전히 기존 키로 남아 있다. silver.policy를 거치지 않고
--             대응표의 기존 증권번호와 계약 기간으로 찾는다.
--           - ROLLED_BACK 이관은 제외한다. 해당 계약은 기존 시스템으로 돌아갔다.
--           - Larch의 첫 계약 기간은 기존 계약 기간 순번에 1을 더한 값이다(silver_policy 적재의 순번 규칙).
-- =====================================================================================================================

WITH migrated AS (
    SELECT x.legacy_policy_no, x.legacy_term_seq, x.policy_id, x.recon_status, x.premium_difference,
           date_trunc('MONTH', x.migrated_at)        AS wave_month,
           lp.policy_number                          AS larch_policy_number,
           lp.line_of_business,
           pt.legacy_customer_no,
           h.GWP_AMT                                 AS legacy_gwp,
           h.EXPRY_DT                                AS legacy_expiry
    FROM larch01.migration.policy_xref AS x
    JOIN larch01.core.policy AS lp
      ON lp.policy_id = x.policy_id
    JOIN larch01.core.party AS pt
      ON pt.party_id = lp.policyholder_party_id
    JOIN kmpas01.PAS.POLICY_HDR AS h
      ON h.POL_NO = x.legacy_policy_no
     AND h.TERM_SEQ = x.legacy_term_seq
    WHERE x.recon_status <> 'ROLLED_BACK'
),
larch_term AS (
    -- 이관 계약별 Larch 첫 계약 기간(silver에 표준화된 값)
    SELECT m.legacy_policy_no, s.gross_written_premium AS larch_gwp, s.expiry_date AS larch_expiry,
           s.customer_id
    FROM migrated AS m
    JOIN silver.policy AS s
      ON s.policy_number = m.larch_policy_number
     AND s.term_seq = m.legacy_term_seq + 1
    WHERE s.source_system = 'LARCH'
),
legacy_claims AS (
    SELECT m.legacy_policy_no, COUNT(c.claim_number) AS claims_legacy_term
    FROM migrated AS m
    JOIN silver.claim AS c
      ON c.policy_number = m.legacy_policy_no
     AND c.term_seq = m.legacy_term_seq
    GROUP BY m.legacy_policy_no
),
larch_claims AS (
    SELECT m.legacy_policy_no, COUNT(c.claim_number) AS claims_larch_term
    FROM migrated AS m
    JOIN silver.claim AS c
      ON c.policy_number = m.larch_policy_number
    JOIN silver.policy AS s
      ON s.policy_number = c.policy_number
     AND s.term_seq = c.term_seq
    WHERE s.source_system = 'LARCH'
    GROUP BY m.legacy_policy_no
)
SELECT m.line_of_business,
       m.wave_month,
       m.recon_status,
       COUNT(*)                                                                    AS policies_migrated,
       COUNT(DISTINCT m.legacy_customer_no)                                        AS customers,
       SUM(CASE WHEN cu.vulnerable_flag THEN 1 ELSE 0 END)                         AS vulnerable_customers,
       SUM(m.legacy_gwp)                                                           AS legacy_gwp,
       SUM(lt.larch_gwp)                                                           AS larch_gwp,
       round(100 * (SUM(lt.larch_gwp) / NULLIF(SUM(CASE WHEN lt.larch_gwp IS NOT NULL THEN m.legacy_gwp END), 0) - 1), 1)
                                                                                   AS premium_change_pct,
       SUM(abs(m.premium_difference))                                              AS recon_differences_abs,
       SUM(CASE WHEN lt.larch_gwp > 1.2 * m.legacy_gwp THEN 1 ELSE 0 END)          AS increases_over_20pct,
       SUM(COALESCE(lc.claims_legacy_term, 0))                                     AS claims_legacy_term,
       SUM(COALESCE(nc.claims_larch_term, 0))                                      AS claims_larch_term,
       SUM(CASE WHEN lt.larch_expiry > DATE'2025-12-31' THEN 1 ELSE 0 END)         AS live_on_larch_at_year_end,
       round(100 * SUM(CASE WHEN lt.larch_expiry > DATE'2025-12-31' THEN 1 ELSE 0 END)
                 / NULLIF(SUM(CASE WHEN m.legacy_expiry <= DATE'2025-12-31' THEN 1 ELSE 0 END), 0), 1)
                                                                                   AS retained_pct
FROM migrated AS m
LEFT JOIN larch_term AS lt     ON lt.legacy_policy_no = m.legacy_policy_no
LEFT JOIN legacy_claims AS lc  ON lc.legacy_policy_no = m.legacy_policy_no
LEFT JOIN larch_claims AS nc   ON nc.legacy_policy_no = m.legacy_policy_no
LEFT JOIN silver.customer AS cu
  ON cu.customer_id = m.legacy_customer_no
GROUP BY m.line_of_business, m.wave_month, m.recon_status
ORDER BY m.line_of_business, m.wave_month, m.recon_status;
