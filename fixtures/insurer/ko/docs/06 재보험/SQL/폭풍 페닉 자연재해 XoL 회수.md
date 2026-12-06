---
title: 폭풍 페닉 자연재해 XoL 레이어·재보험자별 회수
path: 06 재보험/SQL/폭풍 페닉 자연재해 XoL 회수.sql
original: 06 Reinsurance/SQL/Storm Fennick catastrophe recovery.md
render: sql
dialect: tsql
author: Fergal Dunleavy, 재보험팀장
date: 2026-01-20
audience: Declan Moynihan 재무총괄(CFO), Brian Treacy 재무관리팀장
facts:
  - events.stormFennick.grossUltimate
  - events.stormFennick.perRiskRecovery
  - events.stormFennick.catastropheLayers
  - reinsurance.programme.catastrophe
  - reinsurance.programme.panel
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: 폭풍 페닉(Storm Fennick, 2025년 2월 3일~4일)의 2025년 재물 자연재해
-- 초과손해액재보험(CAT-2025) 회수, 2025년 말 기준
--
-- 목적      장부상 사고 손해액에서 출발해 자연재해 회수를 다시 계산한다. 레이어별 손해, 회수액, 복원보험료,
--           재보험자별 몫, 손해통지 금액 대비 받은 현금. 결과는 재무총괄의 연말 재보험자산 산정과 2026년 갱신
--           자료에 쓴다.
-- 작성자    Fergal Dunleavy, 재보험팀장
-- 작성일    2026-01-20
-- 서버      KMFIN01 (SQL Server), 데이터베이스 KMFIN, 스키마 ri
-- 원천      ri.treaty(CAT-2025 레이어 1~3), ri.treaty_share(특약 인수 비율), ri.reinsurer(재보험자),
--           ri.recovery(손해통지와 현금 수령)
-- 적재 대상 없음. 계산과 대사만 하는 조회 전용 스크립트.
--
-- 특약      레이어 3개, 모두 사고당(any one event) 기준이며 풍수해에는 72시간 조항(hours clause)을 적용한다.
--           추가보험료 100%로 1회 복원, 금액 비례만 적용하고 기간 비례는 하지 않는다. 위험당 특약(PRX-2025)은
--           자연재해 프로그램보다 먼저 적용되므로(inuring), 사고 손해액에서 위험당 회수를 뺀 뒤 보유액과
--           비교한다. 이번에는 위험당 특약의 attachment 100만 유로에 이른 폭풍 사고가 없어 차감액이 0이지만,
--           다음 사고에 대비해 쿼리에 남겨 둔다.
--
-- 변경 이력
--   2025-02-20  FD  재보험자 손해통지용 최초 작성. 모델 추정 손해, 레이어 계산만.
--   2025-04-04  FD  모델 대신 장부상 손해 사용. 복원보험료 추가. 회수 청구.
--   2025-10-02  FD  재보험자별 배분과 수령 확인 추가(Vantaa Mutual Re가 3분기에 레이어 2를 늦게 지급).
--   2026-01-20  FD  2026년 1월 12일 보상 부서의 연말 손해통지에 따른 2025년 말 장부상 손해 반영.
--
-- 유의사항  KMFIN01에는 사고 데이터가 없어 장부상 손해는 보상 부서의 통지를 보고 아래에 직접 입력한다.
--           보상시스템의 폭풍 발생손해액이 바뀌면 레이어 2 회수액이 1유로 단위까지 그대로 따라 움직인다.
--           레이어 1은 소진되었고 레이어 3에는 닿지 않는다.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @event_code      NVARCHAR(20)   = N'STORM-FENNICK';
DECLARE @treaty_id       CHAR(12)       = 'CAT-2025';
DECLARE @gross_event_loss DECIMAL(18, 2) = 42360799.00;   -- 장부상 원수 최종손해액, 주택종합과 기업재산
DECLARE @reinstatement_rate DECIMAL(5, 4) = 1.0000;       -- 1회 복원, 100%

-- 1. 폭풍 사고의 위험당 회수. 자연재해 레이어에 앞서 손해액에서 뺀다.
DECLARE @per_risk_recovery DECIMAL(18, 2) =
    (SELECT ISNULL(SUM(r.recovery_eur), 0) FROM ri.recovery AS r
     WHERE r.event_code = @event_code AND r.treaty_id LIKE 'PRX-%');
DECLARE @net_event_loss DECIMAL(18, 2) = @gross_event_loss - @per_risk_recovery;

-- 2. 레이어별: 레이어 손해 = 순손해 중 attachment를 넘는 부분, 한도까지.
--    복원보험료 = 레이어 보험료 × (회수액 / 한도) × 100%.
DROP TABLE IF EXISTS #layer;
SELECT t.layer_no, t.attachment_eur, t.limit_eur, t.deposit_premium_eur, t.rate_on_line,
       l.loss_to_layer AS recovery_eur,
       CAST(t.deposit_premium_eur * l.loss_to_layer / t.limit_eur * @reinstatement_rate AS DECIMAL(18, 2)) AS reinstatement_premium_eur,
       CAST(l.loss_to_layer / t.limit_eur AS DECIMAL(9, 6)) AS share_of_limit_used
INTO #layer
FROM ri.treaty AS t
CROSS APPLY (SELECT CASE WHEN @net_event_loss <= t.attachment_eur THEN 0
                         WHEN @net_event_loss - t.attachment_eur >= t.limit_eur THEN t.limit_eur
                         ELSE @net_event_loss - t.attachment_eur END AS loss_to_layer) AS l
WHERE t.treaty_id = @treaty_id;

-- 프로그램 전체: 보유한 손해, 레이어별 회수, 이 사고로 당사가 진 순비용.
SELECT layer_no, attachment_eur, limit_eur, recovery_eur, share_of_limit_used, reinstatement_premium_eur,
       recovery_eur - reinstatement_premium_eur AS net_recovery_eur
FROM #layer
UNION ALL
SELECT NULL, NULL, NULL, SUM(recovery_eur), NULL, SUM(reinstatement_premium_eur),
       SUM(recovery_eur) - SUM(reinstatement_premium_eur)
FROM #layer
ORDER BY layer_no;

SELECT @gross_event_loss AS gross_event_loss, @per_risk_recovery AS per_risk_recovery, @net_event_loss AS net_event_loss,
       SUM(recovery_eur) AS catastrophe_recovery, SUM(reinstatement_premium_eur) AS reinstatement_premium,
       @net_event_loss - SUM(recovery_eur) + SUM(reinstatement_premium_eur) AS net_cost_of_event
FROM #layer;

-- 3. 재보험자별 몫: 모든 재보험자가 각 레이어를 같은 비율로 인수한다(특약별 ri.treaty_share).
--    회수액과 복원보험료는 재보험자마다 정산서 하나에서 순액으로 정산한다.
SELECT rs.reinsurer_name, rs.credit_quality_step, ts.share, l.layer_no,
       CAST(l.recovery_eur * ts.share AS DECIMAL(18, 2))                                  AS recovery_due_eur,
       CAST(l.reinstatement_premium_eur * ts.share AS DECIMAL(18, 2))                     AS reinstatement_premium_eur,
       CAST((l.recovery_eur - l.reinstatement_premium_eur) * ts.share AS DECIMAL(18, 2))  AS net_due_eur,
       SUM(CAST((l.recovery_eur - l.reinstatement_premium_eur) * ts.share AS DECIMAL(18, 2)))
           OVER (PARTITION BY rs.reinsurer_id)                                            AS net_due_all_layers_eur
FROM ri.treaty_share AS ts
JOIN ri.reinsurer AS rs ON rs.reinsurer_id = ts.reinsurer_id
CROSS JOIN #layer AS l
WHERE ts.treaty_id = @treaty_id AND l.recovery_eur > 0
ORDER BY ts.share DESC, rs.reinsurer_name, l.layer_no;

-- 인수 비율 합은 100%여야 한다. 아니면 위의 배분은 처음부터 틀렸다.
IF (SELECT SUM(share) FROM ri.treaty_share WHERE treaty_id = @treaty_id) <> 1.0000
    THROW 50201, 'CAT-2025 panel shares do not add to 100%', 1;

-- 4. 현금: 레이어별 손해통지 금액과 받은 현금을 이 계산과 비교한다. 손해통지가 계산과 다르면 재통지를
--    보내야 하고, 통지액 - 수령액이 미수금이다.
WITH advised AS (
    SELECT r.layer_no, COUNT(*) AS advices, MIN(r.advised_date) AS first_advised, MAX(r.advised_date) AS last_advised,
           SUM(r.recovery_eur) AS advised_recovery_eur, SUM(ISNULL(r.reinstatement_premium_eur, 0)) AS advised_reinstatement_eur,
           SUM(ISNULL(r.collected_eur, 0)) AS collected_eur
    FROM ri.recovery AS r
    WHERE r.treaty_id = @treaty_id AND r.event_code = @event_code
    GROUP BY r.layer_no
)
SELECT l.layer_no, l.recovery_eur AS calculated_recovery_eur, a.advised_recovery_eur,
       l.recovery_eur - ISNULL(a.advised_recovery_eur, 0)                AS re_advice_needed_eur,
       l.reinstatement_premium_eur - ISNULL(a.advised_reinstatement_eur, 0) AS reinstatement_difference_eur,
       a.collected_eur,
       ISNULL(a.advised_recovery_eur, 0) - ISNULL(a.advised_reinstatement_eur, 0) - ISNULL(a.collected_eur, 0) AS outstanding_net_eur,
       a.advices, a.first_advised, a.last_advised,
       DATEDIFF(DAY, a.last_advised, DATEFROMPARTS(2025, 12, 31))       AS days_since_last_advice
FROM #layer AS l
LEFT JOIN advised AS a ON a.layer_no = l.layer_no
ORDER BY l.layer_no;
