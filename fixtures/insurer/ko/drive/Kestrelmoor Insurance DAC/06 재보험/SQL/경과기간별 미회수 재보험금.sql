-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: 손해통지 후 아직 받지 못한 재보험금, 재보험자별·경과기간별
--
-- 목적      재보험자에게서 받을 돈의 분기말 경과기간 분석. 채권 관리(이번 주에 누구를 독촉할지), 재무관리팀장의
--           재보험자산 검토, 위험관리책임자의 거래상대방 보고에 쓴다.
-- 작성자    Fergal Dunleavy, 재보험팀장
-- 작성일    2025-09-30
-- 서버      KMFIN01 (SQL Server), 데이터베이스 KMFIN, 스키마 ri
-- 원천      ri.recovery(재보험 회수), ri.treaty_share(특약 인수 비율), ri.reinsurer(재보험자)
-- 분석 질문  재보험자마다 아직 얼마를 갚아야 하고, 손해통지 후 얼마나 지났으며, 특약 문언이 정한 정산 기한
--           30일을 넘긴 손해통지는 어느 것인가?
--
-- 규칙      - 손해통지별 미회수액 = 회수액 - 상계한 복원보험료 - 받은 현금. 100% 기준으로 구한 뒤 재보험자별
--             특약 인수 비율을 곱한다(인수 비율은 특약의 모든 레이어에 똑같이 적용).
--           - 경과일수 = advised_date부터 분기말까지 일수. 구간은 0-30(기한 내), 31-60, 61-90, 90 초과. 90일
--             초과분은 재보험자 이름을 붙여 위험관리책임자에게 올리고, 보유 재보험계약의 불이행위험 반영
--             (IFRS 17 문단 63) 여부를 검토한다.
--           - 전액 회수한 손해통지(미회수액 0 이하)는 뺀다. 초과 수령은 두 번째 결과에 보인다. 다른 재보험자의
--             채무를 줄이는 것이 아니라 그 재보험자에게 돌려줄 부채이기 때문이다.
--
-- 변경 이력
--   2025-04-30  FD  4월 4일 폭풍 페닉 손해통지 뒤 최초 작성.
--   2025-07-01  FD  특약이 순액으로 정산하므로 복원보험료 상계 반영.
--   2025-09-30  FD  3분기: 손해통지별 90일 초과 목록. Vantaa Mutual Re의 레이어 2 지연 지급.
--
-- 유의사항  받은 현금은 손해통지에 100% 기준으로 기록되므로, 재보험자 한 곳이 늦게 내면 현금출납부에서
--           배분할 때까지 재보험자 전체에 나뉘어 부족액으로 보인다. 이것만 보고 독촉하지 말고 은행 대사부터
--           확인한다.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @as_at DATE = DATEFROMPARTS(2025, 9, 30);

-- 1. 재보험자별 경과기간 분석. 구간을 열로 펼친다.
WITH outstanding AS (
    SELECT r.recovery_id, r.treaty_id, r.layer_no, r.event_code, r.advised_date,
           ts.reinsurer_id, ts.share,
           DATEDIFF(DAY, r.advised_date, @as_at) AS age_days,
           (r.recovery_eur - ISNULL(r.reinstatement_premium_eur, 0) - ISNULL(r.collected_eur, 0)) * ts.share AS due_eur
    FROM ri.recovery AS r
    JOIN ri.treaty_share AS ts ON ts.treaty_id = r.treaty_id
    WHERE r.advised_date <= @as_at
)
SELECT rs.reinsurer_name, rs.credit_quality_step,
       COUNT(*)                                                                    AS advices,
       SUM(CASE WHEN o.age_days <= 30 THEN o.due_eur ELSE 0 END)                   AS days_0_30,
       SUM(CASE WHEN o.age_days BETWEEN 31 AND 60 THEN o.due_eur ELSE 0 END)       AS days_31_60,
       SUM(CASE WHEN o.age_days BETWEEN 61 AND 90 THEN o.due_eur ELSE 0 END)       AS days_61_90,
       SUM(CASE WHEN o.age_days > 90 THEN o.due_eur ELSE 0 END)                    AS over_90,
       SUM(o.due_eur)                                                              AS total_due,
       CAST(SUM(o.due_eur * o.age_days) / NULLIF(SUM(o.due_eur), 0) AS DECIMAL(9, 1)) AS weighted_age_days,
       CAST(SUM(CASE WHEN o.age_days > 90 THEN o.due_eur ELSE 0 END) / NULLIF(SUM(o.due_eur), 0) AS DECIMAL(6, 4)) AS over_90_share
FROM outstanding AS o
JOIN ri.reinsurer AS rs ON rs.reinsurer_id = o.reinsurer_id
WHERE o.due_eur > 0
GROUP BY GROUPING SETS ((rs.reinsurer_name, rs.credit_quality_step), ())
ORDER BY GROUPING(rs.reinsurer_name), SUM(o.due_eur) DESC;

-- 2. 기한을 넘겼거나 초과 수령한 손해통지 전부와 재보험자. 독촉 목록용.
SELECT rs.reinsurer_name, r.recovery_id, r.treaty_id, r.layer_no, r.event_code, r.claim_number, r.advised_date,
       DATEDIFF(DAY, r.advised_date, @as_at)                                                    AS age_days,
       r.recovery_eur, r.reinstatement_premium_eur, r.collected_eur, ts.share,
       CAST((r.recovery_eur - ISNULL(r.reinstatement_premium_eur, 0) - ISNULL(r.collected_eur, 0)) * ts.share
            AS DECIMAL(18, 2))                                                                  AS due_eur,
       CASE WHEN r.recovery_eur - ISNULL(r.reinstatement_premium_eur, 0) - ISNULL(r.collected_eur, 0) < 0
                THEN N'Overpaid: refund or set off'
            WHEN DATEDIFF(DAY, r.advised_date, @as_at) > 90 THEN N'Over 90 days: to the CRO'
            ELSE N'Past terms: chase' END                                                       AS action
FROM ri.recovery AS r
JOIN ri.treaty_share AS ts ON ts.treaty_id = r.treaty_id
JOIN ri.reinsurer AS rs ON rs.reinsurer_id = ts.reinsurer_id
WHERE r.advised_date <= @as_at
  AND (   (DATEDIFF(DAY, r.advised_date, @as_at) > 30
           AND r.recovery_eur - ISNULL(r.reinstatement_premium_eur, 0) - ISNULL(r.collected_eur, 0) > 0)
       OR r.recovery_eur - ISNULL(r.reinstatement_premium_eur, 0) - ISNULL(r.collected_eur, 0) < 0)
ORDER BY rs.reinsurer_name, age_days DESC, r.recovery_id;
