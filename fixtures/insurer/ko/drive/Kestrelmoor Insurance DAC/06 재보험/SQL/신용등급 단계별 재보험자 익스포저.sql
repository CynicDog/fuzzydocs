-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: 신용등급 단계별 재보험자 익스포저. 특약별 인수 비율, 부담하는 한도,
-- 당사에 갚아야 할 재보험금
--
-- 목적      2026년 갱신 자료와 위험관리위원회의 거래상대방 보고용. 재보험자마다 각 특약·레이어를 얼마나
--           인수했는지, 그 재보험자가 무너지면 무엇이 위험에 놓이는지(한도와 받을 재보험금), 신용등급
--           단계별 합계를 본다. 특약마다 인수 비율 합이 100%인지, 2단계 미만 재보험자가 특약에 없는지도
--           확인한다.
-- 작성자    Fergal Dunleavy, 재보험팀장
-- 작성일    2025-12-08
-- 서버      KMFIN01 (SQL Server), 데이터베이스 KMFIN, 스키마 ri
-- 원천      ri.treaty_share(특약 인수 비율), ri.reinsurer(재보험자), ri.treaty(특약·레이어), ri.recovery(재보험 회수)
-- 분석 질문  재보험자가 무너지면 당사는 얼마를 잃는가? 각자 인수한 한도와 아직 갚지 않은 재보험금 기준으로,
--           재보험자별·신용등급 단계별로.
--
-- 규칙      - 인수 비율은 그 특약의 모든 레이어에 적용되므로, 재보험자의 한도는 레이어 한도 합계 × 인수 비율.
--             자동차 최상위 레이어는 무한도(limit_eur NULL)라 따로 센다.
--           - 받을 재보험금 = 통지된 회수액 - 복원보험료(같은 정산서에서 순액 정산) - 받은 현금. 100% 기준으로
--             구한 뒤 인수 비율을 곱한다. 받은 현금도 100% 기준으로 기록되어 있다.
--           - 신용등급 단계(CQS)는 Solvency II가 신용등급을 대응시키는 방식을 따른다(Directive 2009/138/EC
--             제109a조). 재보험 거래상대방 기준은 1·2단계만 허용하며, 그 밖의 단계는 위반으로 표시한다.
--           - IFRS 17 문단 63: 재보험자산은 재보험자의 불이행위험을 반영한다. 이 익스포저가 그 반영액을 재는
--             기준이다.
--
-- 변경 이력
--   2025-01-09  FD  2025년 갱신용 최초 작성. 인수 비율과 한도, 재보험금 제외.
--   2025-06-03  FD  폭풍 페닉 이후 받을 재보험금 추가. 인수 비율 합계 확인.
--   2025-12-08  FD  2026년 갱신용: 두 해의 특약 모두 포함. 무한도 레이어 분리.
--
-- 유의사항  받은 현금은 인수 비율대로 재보험자에게 배분한다. Vantaa Mutual Re는 3분기에 레이어 2 몫을 늦게
--           냈으므로, 현금출납부와 맞출 때까지 실제 수령액이 인수 비율로 나눈 금액과 다르다.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @as_at DATE = DATEFROMPARTS(2025, 11, 30);

-- 1. 특약별 재보험자: 인수 비율, 인수 한도, 출재보험료, 받을 재보험금.
WITH treaty_terms AS (
    SELECT t.treaty_id, MIN(t.treaty_type) AS treaty_type, MIN(t.inception_date) AS inception_date,
           COUNT(*)                                           AS layers,
           SUM(t.limit_eur)                                   AS limit_eur,
           SUM(CASE WHEN t.limit_eur IS NULL THEN 1 ELSE 0 END) AS unlimited_layers,
           SUM(t.deposit_premium_eur)                         AS deposit_premium_eur
    FROM ri.treaty AS t
    WHERE t.inception_date <= @as_at
    GROUP BY t.treaty_id
), due AS (
    SELECT r.treaty_id,
           SUM(r.recovery_eur)                                                        AS advised_eur,
           SUM(ISNULL(r.reinstatement_premium_eur, 0))                                AS reinstatement_eur,
           SUM(ISNULL(r.collected_eur, 0))                                            AS collected_eur
    FROM ri.recovery AS r
    JOIN ri.treaty AS t ON t.treaty_id = r.treaty_id AND t.layer_no = r.layer_no
    WHERE r.advised_date <= @as_at
    GROUP BY r.treaty_id
)
SELECT rs.credit_quality_step, rs.reinsurer_name, rs.country_code, tt.treaty_id, tt.treaty_type, tt.layers,
       ts.share,
       CAST(tt.limit_eur * ts.share AS DECIMAL(18, 2))                                            AS limit_written_eur,
       tt.unlimited_layers,
       CAST(tt.deposit_premium_eur * ts.share AS DECIMAL(18, 2))                                  AS premium_eur,
       CAST((ISNULL(d.advised_eur, 0) - ISNULL(d.reinstatement_eur, 0) - ISNULL(d.collected_eur, 0)) * ts.share
            AS DECIMAL(18, 2))                                                                    AS recoveries_due_eur,
       SUM(ts.share) OVER (PARTITION BY tt.treaty_id)                                             AS panel_total,
       CASE WHEN rs.credit_quality_step > 2 THEN N'Below security policy' ELSE N'' END            AS security_check
FROM ri.treaty_share AS ts
JOIN ri.reinsurer AS rs ON rs.reinsurer_id = ts.reinsurer_id
JOIN treaty_terms AS tt ON tt.treaty_id = ts.treaty_id
LEFT JOIN due AS d ON d.treaty_id = ts.treaty_id
ORDER BY rs.credit_quality_step, rs.reinsurer_name, tt.treaty_id;

-- 2. 신용등급 단계·재보험자별 거래상대방 현황과 받을 재보험금 중 각자의 비중.
WITH due AS (
    SELECT r.treaty_id,
           SUM(r.recovery_eur - ISNULL(r.reinstatement_premium_eur, 0) - ISNULL(r.collected_eur, 0)) AS net_due_eur
    FROM ri.recovery AS r
    WHERE r.advised_date <= @as_at
    GROUP BY r.treaty_id
), written AS (
    SELECT t.treaty_id, SUM(t.limit_eur) AS limit_eur
    FROM ri.treaty AS t
    WHERE t.inception_date <= @as_at
    GROUP BY t.treaty_id
)
SELECT rs.credit_quality_step, rs.reinsurer_name,
       COUNT(DISTINCT ts.treaty_id)                                                   AS treaties,
       SUM(w.limit_eur * ts.share)                                                    AS limit_written_eur,
       SUM(ISNULL(d.net_due_eur, 0) * ts.share)                                       AS recoveries_due_eur,
       -- 분모는 윈도 함수가 아니라 100% 기준 합계: 윈도로 구하면 ROLLUP 소계 행까지 더해진다
       CAST(SUM(ISNULL(d.net_due_eur, 0) * ts.share)
            / NULLIF((SELECT SUM(x.recovery_eur - ISNULL(x.reinstatement_premium_eur, 0) - ISNULL(x.collected_eur, 0))
                      FROM ri.recovery AS x WHERE x.advised_date <= @as_at), 0) AS DECIMAL(6, 4)) AS share_of_recoveries_due
FROM ri.treaty_share AS ts
JOIN ri.reinsurer AS rs ON rs.reinsurer_id = ts.reinsurer_id
JOIN written AS w ON w.treaty_id = ts.treaty_id
LEFT JOIN due AS d ON d.treaty_id = ts.treaty_id
GROUP BY ROLLUP (rs.credit_quality_step, rs.reinsurer_name)
ORDER BY GROUPING(rs.credit_quality_step), rs.credit_quality_step, GROUPING(rs.reinsurer_name), rs.reinsurer_name;

-- 3. 인수 비율 합이 100%가 아닌 특약. 한 행이라도 나오면 위의 배분이 모두 틀린다.
SELECT t.treaty_id, COUNT(DISTINCT t.layer_no) AS layers, p.reinsurers, ISNULL(p.panel_total, 0) AS panel_total
FROM ri.treaty AS t
LEFT JOIN (SELECT ts.treaty_id, COUNT(*) AS reinsurers, SUM(ts.share) AS panel_total
           FROM ri.treaty_share AS ts
           GROUP BY ts.treaty_id) AS p ON p.treaty_id = t.treaty_id
GROUP BY t.treaty_id, p.reinsurers, p.panel_total
HAVING ISNULL(p.panel_total, 0) <> 1.0000;
