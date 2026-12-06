---
title: Larch 계약 버전과 변경 사유
path: 04 언더라이팅/SQL/Larch 계약 버전과 변경 사유.sql
original: 04 Underwriting/SQL/Larch policy versions and reasons for change.md
render: sql
dialect: postgres
statement: select
author: Clodagh Mernagh, 기업재산 언더라이팅 보조
date: 2025-12-09
audience: Niall Rafferty, 기업재산 언더라이팅팀장
---
-- =====================================================================================================================
-- Tessellate(Larch 프로젝트): 버전 수별 계약과 버전별 생성 사유
--
-- 목적      2025년 11월 사용자 인수 테스트(UAT)에서 언더라이터가 실제 중도 배서를 PAS와 함께 Tessellate에도
--           입력했다. Niall 팀장이 Tessellate가 이를 어떻게 기록하는지 물었다. 계약 하나에 버전이 몇 개 쌓이는지,
--           어떤 사유로 쌓이는지, 버전 사이에 보험료와 담보가 얼마나 움직이는지, 그리고 언더라이팅 규칙상
--           예상하지 못한 패턴(해지 뒤 변경, 보험료도 담보도 바뀌지 않은 버전, 한 보험기간 안의 잦은 변경)을
--           가진 계약이 어디인지 본다.
-- 분석 질문  언더라이터가 Tessellate에서 계약을 변경하면 버전 이력에 무슨 일이 있었는지 남는가, 아니면 아무것도
--           바꾸지 않은 버전만 쌓이는가.
-- 작성자    Clodagh Mernagh, 기업재산 언더라이팅 보조(Niall Rafferty 기업재산 언더라이팅팀장 요청)
-- 작성일    2025-12-09
-- 서버      LARCH01 (PostgreSQL 15), 데이터베이스 tessellate
-- 원천      core.policy(계약), core.policy_version(계약 버전), core.coverage(담보)
--
-- 규칙
--   - 전 보종, 견적과 임시저장을 뺀 모든 상태(status NOT IN ('QUOTED', 'DRAFT')). 견적의 버전은 재견적이지
--     변경이 아니다.
--   - 사유는 Tessellate가 기록한 transaction_reason 그대로: NEW_BUSINESS, RENEWAL, MTA, CANCELLATION,
--     REINSTATEMENT, PAS에서 적재한 보험기간은 MIGRATION. 그 밖의 값은 있는 그대로 보인다.
--   - 버전은 version_no 순. 버전의 변경분은 직전 버전 대비 보험료와 담보 수(계약 버전 단위 LAG).
--   - "빈" 버전: 보험료 변동이 없고 담보 수와 총 보험가입금액도 같은 MTA.
--
-- 변경 이력
--   2025-10-01  CM  최초 작성. 보종별 버전 수.
--   2025-12-09  CM  계약별 사유 경로, 버전별 보험료·담보 변동, 빈 버전, 해지 뒤 MTA 추가.
--
-- 유의사항  오픈 전까지 Tessellate에는 UAT 데이터와 이관 데이터가 함께 있다. 증권번호가 'KM-'으로 시작하면
--           PAS에서 이관된 것이고, 나머지는 Tessellate에서 만든 것이다.
-- =====================================================================================================================

WITH version_cover AS (
    SELECT c.policy_version_id, count(*) AS covers, coalesce(sum(c.sum_insured), 0) AS total_si
    FROM core.coverage c
    GROUP BY c.policy_version_id
),
versions AS (
    SELECT p.policy_id, p.line_of_business, p.status, p.policy_number,
           pv.version_no, pv.transaction_reason, pv.effective_date, pv.gross_written_premium,
           coalesce(vc.covers, 0)                                                                 AS covers,
           coalesce(vc.total_si, 0)                                                               AS total_si,
           pv.gross_written_premium
             - lag(pv.gross_written_premium) OVER w                                               AS premium_change,
           coalesce(vc.covers, 0) - lag(coalesce(vc.covers, 0)) OVER w                            AS cover_change,
           coalesce(vc.total_si, 0) - lag(coalesce(vc.total_si, 0)) OVER w                        AS si_change,
           bool_or(pv.transaction_reason = 'CANCELLATION') OVER (w ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING)
                                                                                                  AS after_cancellation
    FROM core.policy p
    JOIN core.policy_version pv      ON pv.policy_id = p.policy_id
    LEFT JOIN version_cover vc       ON vc.policy_version_id = pv.policy_version_id
    WHERE p.status NOT IN ('QUOTED', 'DRAFT')
    WINDOW w AS (PARTITION BY p.policy_id ORDER BY pv.version_no)
),
per_policy AS (
    SELECT v.policy_id, v.line_of_business, v.status,
           v.policy_number LIKE 'KM-%'                                                            AS migrated,
           count(*)                                                                               AS versions,
           count(*) FILTER (WHERE v.transaction_reason = 'MTA')                                   AS mtas,
           count(*) FILTER (WHERE v.transaction_reason = 'MTA' AND v.premium_change = 0
                              AND v.cover_change = 0 AND v.si_change = 0)                         AS empty_mtas,
           count(*) FILTER (WHERE v.after_cancellation AND v.transaction_reason <> 'REINSTATEMENT') AS changes_after_cancel,
           string_agg(v.transaction_reason, ' > ' ORDER BY v.version_no)                          AS reason_path,
           max(v.gross_written_premium) FILTER (WHERE v.version_no = 1)                           AS first_premium,
           (array_agg(v.gross_written_premium ORDER BY v.version_no DESC))[1]                     AS latest_premium
    FROM versions v
    GROUP BY v.policy_id, v.line_of_business, v.status, v.policy_number
)
-- 1. 보종·버전 수별 계약 수, 빈 버전과 해지 뒤 버전 포함
SELECT pp.line_of_business, pp.migrated,
       CASE WHEN pp.versions >= 6 THEN '6+' ELSE pp.versions::text END                            AS versions,
       count(*)                                                                                   AS policies,
       sum(pp.mtas)                                                                               AS mtas,
       sum(pp.empty_mtas)                                                                         AS empty_mtas,
       sum(pp.changes_after_cancel)                                                               AS changes_after_cancel,
       round(avg(100.0 * (pp.latest_premium / nullif(pp.first_premium, 0) - 1)), 1)               AS avg_premium_move_pct,
       round(100.0 * count(*) / sum(count(*)) OVER (PARTITION BY pp.line_of_business), 1)         AS pct_of_line
FROM per_policy pp
GROUP BY pp.line_of_business, pp.migrated, CASE WHEN pp.versions >= 6 THEN '6+' ELSE pp.versions::text END
ORDER BY pp.line_of_business, pp.migrated, 3;

-- 2. 보종별로 가장 흔한 사유 경로: Tessellate에서 계약 한 건이 거치는 모습
SELECT pp.line_of_business, pp.reason_path, count(*) AS policies,
       rank() OVER (PARTITION BY pp.line_of_business ORDER BY count(*) DESC) AS rank_in_line
FROM per_policy pp
GROUP BY pp.line_of_business, pp.reason_path
ORDER BY pp.line_of_business, rank_in_line
LIMIT 60;

-- 3. 사유별 버전: 보험료·담보 변동, 아무것도 바꾸지 않은 버전 수
SELECT v.line_of_business, v.transaction_reason,
       count(*)                                                                                   AS versions,
       count(*) FILTER (WHERE v.premium_change > 0)                                               AS premium_up,
       count(*) FILTER (WHERE v.premium_change < 0)                                               AS premium_down,
       count(*) FILTER (WHERE v.premium_change = 0 AND v.cover_change = 0 AND v.si_change = 0)    AS no_change,
       sum(v.premium_change)                                                                      AS net_premium_change,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY abs(v.premium_change))                         AS median_abs_change
FROM versions v
WHERE v.version_no > 1
GROUP BY v.line_of_business, v.transaction_reason
ORDER BY v.line_of_business, versions DESC;
