-- =====================================================================================================================
-- Kestrelmoor 레이크하우스(KMDW01): 사고(이벤트)·특약 레이어별 재보험 회수액과 원수 발생손해액 비교
--
-- 목적      연말 준비금 검토용 원수-보유 연결표. 2025년 재보험 프로그램의 특약·레이어별로 통지된 회수액과 수령한
--           회수액을, 회수 대상인 사고 또는 이벤트의 원수 발생손해액과 레이어 한도 소진액에 맞대어 본다. 준비금
--           보고서의 보유 준비금은 원수에서 이 회수액을 빼고 IBNR의 재보험자 몫을 더한 금액이다.
-- 작성자    Hannah Brophy, 계리분석가(Dr Padraig Lennon 계리책임자 요청)
-- 작성일    2025-12-17
-- 서버      KMDW01 (Delta 기반 Spark SQL), 계리 작업공간. 특약 조건은 kmfin01 카탈로그를 거쳐 KMFIN01에서
--           읽는다.
-- 원천      silver.ri_recovery(재보험 회수), silver.claim(사고 기본), silver.claim_financial(2025-11-30 월말),
--           kmfin01.ri.treaty(재보험 특약)
--
-- 분석 질문  보유 준비금에 반영한 회수액마다 그것을 뒷받침하는 원수 손해가 있는가. 폭풍 페닉(Storm Fennick)의
--           자연재해 XoL 회수는 이벤트 단위로 통지되므로 이벤트의 원수 발생손해액에서 보유액을 뺀 금액으로
--           검증한다. 사고 단위 특약(자동차, 배상책임, 위험당 XoL, 적하 비례재보험)은 사고별로 검증한다. 원수에서
--           attachment를 뺀 금액보다 큰 회수액은 둘 중 한쪽의 오류다.
--
-- 방법      - 이벤트 회수(claim_number null, event_code 있음)는 이벤트 소속 사고 발생손해액 합계와 비교한다.
--             레이어별 회수 가능액 = min(한도, max(0, 원수 - attachment)).
--           - 사고 회수는 해당 사고 발생손해액에서 attachment를 넘는 금액과 비교한다. 적하 비례재보험(attachment
--             없음)은 발생손해액의 출재 비율 해당액과 비교한다.
--           - 통지 대비 수령은 재무팀이 챙기는 현금 현황이다. 미수령 잔액은 위험관리 부문이 재보험자별로 보는
--             신용위험 익스포저이며, 이 쿼리에서는 재보험자별로 나누지 않는다.
--
-- 변경 이력
--   2025-04-09  HB  폭풍 페닉 손해통지(loss advice)용 최초 작성(자연재해 레이어만).
--   2025-09-02  HB  사고 단위 특약 추가. 로테르담항 컨테이너 화재를 적하 비례재보험으로 반영.
--   2025-12-17  HB  특약 조건을 직접 입력한 표 대신 kmfin01.ri.treaty에서 읽음. 11월 평가 기준.
--
-- 유의사항  자연재해 레이어의 원수 금액은 가계성·기업성 재산보험의 이벤트 사고 전체이며, 같은 사고의 위험당
--           회수 전 금액이다(폭풍 페닉에는 위험당 회수 없음). 사고별 통지 회수액은 발생손해액보다 최대 한 달
--           늦으므로, 일부 자동차 사고에서 보이는 부족분은 오류가 아니라 시차다.
-- =====================================================================================================================

WITH event_gross AS (
    SELECT c.event_code,
           COUNT(*)                                                                 AS event_claims,
           SUM(f.incurred)                                                          AS gross_incurred,
           SUM(f.paid_to_date)                                                      AS gross_paid
    FROM silver.claim AS c
    JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date   = DATE '2025-11-30'
    WHERE c.event_code IS NOT NULL
    GROUP BY c.event_code
),
recoveries AS (
    SELECT r.treaty_id,
           r.layer_no,
           t.treaty_type,
           t.attachment_eur,
           t.limit_eur,
           r.event_code,
           r.claim_number,
           r.recovery_eur,
           r.collected_eur,
           f.incurred                                                               AS claim_incurred,
           c.line_of_business
    FROM silver.ri_recovery AS r
    JOIN kmfin01.ri.treaty AS t
      ON t.treaty_id = r.treaty_id
     AND t.layer_no  = r.layer_no
    LEFT JOIN silver.claim AS c
      ON c.claim_number = r.claim_number
    LEFT JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date   = DATE '2025-11-30'
    WHERE r.advised_date <= DATE '2025-11-30'
)
SELECT x.treaty_id,
       x.layer_no,
       x.treaty_type,
       COALESCE(x.event_code, 'Per claim')                                          AS event_or_claims,
       COUNT(x.claim_number)                                                        AS claims_recovered_on,
       ROUND(COALESCE(MAX(g.gross_incurred), SUM(x.claim_incurred)), 0)              AS gross_incurred,
       ROUND(SUM(x.recovery_eur), 0)                                                AS recovery_advised,
       ROUND(SUM(x.collected_eur), 0)                                               AS recovery_collected,
       ROUND(SUM(x.recovery_eur) - SUM(x.collected_eur), 0)                         AS uncollected,
       ROUND(SUM(x.recovery_eur) / NULLIF(COALESCE(MAX(g.gross_incurred), SUM(x.claim_incurred)), 0), 4)
                                                                                    AS recovery_to_gross,
       ROUND(SUM(x.recovery_eur) / NULLIF(MAX(x.limit_eur), 0), 4)                  AS limit_used,
       -- 원수 금액이 뒷받침하는 회수액: 이벤트는 이벤트 원수 손해 중 해당 레이어 몫, 사고 단위는 사고별 레이어
       -- 몫의 합(사고별로 계산한 뒤 합산)
       ROUND(CASE WHEN x.claim_number IS NULL
                  THEN least(MAX(x.limit_eur), greatest(0, MAX(g.gross_incurred) - MAX(x.attachment_eur)))
                  END, 0)                                                           AS event_recovery_supported,
       ROUND(SUM(CASE WHEN x.treaty_id = 'MQS-2025' THEN 0.4 * x.claim_incurred
                      WHEN x.claim_number IS NOT NULL
                      THEN least(x.limit_eur, greatest(0, x.claim_incurred - x.attachment_eur)) END), 0)
                                                                                    AS claim_recovery_supported
FROM recoveries AS x
LEFT JOIN event_gross AS g
  ON g.event_code = x.event_code
 AND x.claim_number IS NULL
GROUP BY x.treaty_id, x.layer_no, x.treaty_type, COALESCE(x.event_code, 'Per claim'), x.claim_number IS NULL
ORDER BY x.treaty_id, x.layer_no, event_or_claims;
