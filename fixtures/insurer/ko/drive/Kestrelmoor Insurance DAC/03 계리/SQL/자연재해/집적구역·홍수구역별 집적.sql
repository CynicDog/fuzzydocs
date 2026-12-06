-- =====================================================================================================================
-- Kestrelmoor 레이크하우스(KMDW01): 집적구역·홍수구역별 재산 보험가입금액과 2025년 풍수해 사고
--
-- 목적      2026년 자연재해 XoL 갱신용 익스포저 명세. 2025년 11월 30일 유효계약 기준 주택보험·기업재산보험의
--           건물·동산 보험가입금액을 집적구역(자연재해 모델이 쓰는 Eircode 라우팅 키 묶음)과 홍수구역별로 집계하고,
--           칸마다 2025년 폭풍·홍수 사고의 건수와 발생손해액을 붙인다. 중개사 모델링팀이 이 파일로 모델을 다시 돌린다.
-- 작성자    Rachel Dempsey, 리스크 분석 선임(Fergal Dunleavy 재보험팀장 요청)
-- 작성일    2025-11-12
-- 서버      KMDW01 (Delta 기반 Spark SQL), 리스크 워크스페이스
-- 원천      silver.property_risk(소재지별 재산 위험), silver.policy(증권), silver.claim(사고 기본),
--           silver.claim_financial(사고별 금액, 2025-10-31 월말 기준)
--
-- 분석 질문  보험가입금액이 어디에 쌓이고 있는가. 폭풍 페닉(Storm Fennick)은 당사 보유가 가장 많은 구역을 덮쳤는가.
--           서해안 구역이 커졌다면 보유액을 지금 수준에 둘 이유가 무엇이냐고 재보험자가 물을 것이다.
--
-- 방법      - 보험료가 아니라 보험가입금액 기준. 자연재해가 앗아가는 것은 가치이고, 모델 입력도 소재지별 가치다.
--             건물과 동산은 손상 곡선이 달라 따로 둔다.
--           - 갱신 제안서 기준일인 2025년 11월 30일의 유효계약(보험시기가 그날 이전, 보험종기가 그날 이후). 증권의
--             위험은 해당 계약기간의 property_risk 행이다.
--           - 풍수해 사고: 2025년 발생분 중 사건코드가 붙었거나 원인이 폭풍·홍수(STRM, FLOD)인 사고. 현재 계약기간이
--             아니라 사고가 난 계약기간의 위험 구역에 배정하므로, 갱신 때 구역이 바뀐 주택은 피해 당시 구역에
--             잡힌다. 사고에는 위험 순번이 없어, 소재지가 여럿인 기업 사고는 그 계약기간의 첫 위험(risk_seq 1)에
--             배정한다.
--           - 보험가입금액 순으로 구역 순위를 매기고 구역별 비중과 누적 비중을 낸다. 상위 10개 구역의 비중이
--             위험관리위원회가 지켜보는 집중도 지표다.
--
-- 변경 이력
--   2024-11-19  RD  2025년 갱신용 최초 작성(주택만, 주 단위).
--   2025-11-12  RD  silver.property_risk의 집적구역·홍수구역 반영, 기업재산 추가, 칸별 풍수해 사고 건수와
--                   발생손해액, 순위와 누적 비중 추가.
--
-- 유의사항  홍수구역 A는 고위험, B는 중위험, C는 저위험(OPW 홍수지도). null은 주소가 라우팅 키로 지오코딩되지 않은
--           경우로, 'U' 구역으로 표시한다. 집적구역이 없는 기업 위험은 대부분 네덜란드 지점 위험이며 모델에는
--           우편번호로 따로 넘긴다.
-- =====================================================================================================================

WITH exposure AS (
    SELECT p.line_of_business,
           COALESCE(pr.accumulation_zone, 'U')                 AS accumulation_zone,
           COALESCE(pr.flood_zone, 'U')                        AS flood_zone,
           COUNT(*)                                            AS risks,
           SUM(pr.buildings_sum_insured)                       AS buildings_sum_insured,
           SUM(pr.contents_sum_insured)                        AS contents_sum_insured
    FROM silver.property_risk AS pr
    JOIN silver.policy AS p
      ON p.policy_number = pr.policy_number
     AND p.term_seq      = pr.term_seq
    WHERE p.line_of_business IN ('HHD', 'COM')
      AND p.inception_date <= DATE '2025-11-30'
      AND p.expiry_date    >  DATE '2025-11-30'
    GROUP BY p.line_of_business, COALESCE(pr.accumulation_zone, 'U'), COALESCE(pr.flood_zone, 'U')
),
storm_claims AS (
    SELECT c.line_of_business,
           COALESCE(pr.accumulation_zone, 'U')                                              AS accumulation_zone,
           COALESCE(pr.flood_zone, 'U')                                                     AS flood_zone,
           COUNT(DISTINCT c.claim_number)                                                   AS storm_claims,
           COUNT(DISTINCT CASE WHEN c.event_code = 'STORM-FENNICK' THEN c.claim_number END) AS fennick_claims,
           SUM(f.incurred)                                                                  AS storm_incurred
    FROM silver.claim AS c
    JOIN silver.policy AS p
      ON p.policy_number = c.policy_number
     AND p.term_seq      = c.term_seq
    JOIN silver.property_risk AS pr
      ON pr.policy_number = p.policy_number
     AND pr.term_seq      = p.term_seq
     AND pr.risk_seq      = 1
    LEFT JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date   = DATE '2025-10-31'
    WHERE c.line_of_business IN ('HHD', 'COM')
      AND year(c.occurrence_date) = 2025
      AND (c.event_code = 'STORM-FENNICK' OR c.cause IN ('STRM', 'FLOD'))
    GROUP BY c.line_of_business, COALESCE(pr.accumulation_zone, 'U'), COALESCE(pr.flood_zone, 'U')
),
cells AS (
    SELECT x.line_of_business, x.accumulation_zone, x.flood_zone, x.risks,
           x.buildings_sum_insured, x.contents_sum_insured,
           x.buildings_sum_insured + x.contents_sum_insured                     AS total_sum_insured,
           COALESCE(s.storm_claims, 0)                                          AS storm_claims,
           COALESCE(s.fennick_claims, 0)                                        AS fennick_claims,
           COALESCE(s.storm_incurred, 0)                                        AS storm_incurred
    FROM exposure AS x
    LEFT JOIN storm_claims AS s
      ON s.line_of_business  = x.line_of_business
     AND s.accumulation_zone = x.accumulation_zone
     AND s.flood_zone        = x.flood_zone
),
zones AS (
    SELECT accumulation_zone,
           SUM(total_sum_insured)                                                AS zone_sum_insured,
           SUM(storm_incurred)                                                   AS zone_storm_incurred,
           dense_rank() OVER (ORDER BY SUM(total_sum_insured) DESC)              AS zone_rank
    FROM cells
    GROUP BY accumulation_zone
)
SELECT z.zone_rank,
       k.accumulation_zone,
       k.flood_zone,
       k.line_of_business,
       k.risks,
       ROUND(k.buildings_sum_insured / 1e6, 2)                                   AS buildings_sum_insured_m,
       ROUND(k.contents_sum_insured / 1e6, 2)                                    AS contents_sum_insured_m,
       ROUND(z.zone_sum_insured / SUM(k.total_sum_insured) OVER (), 4)           AS zone_share_of_sum_insured,
       ROUND(SUM(k.total_sum_insured) OVER (ORDER BY z.zone_rank, k.accumulation_zone
                                            RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)
             / SUM(k.total_sum_insured) OVER (), 4)                              AS running_share_of_sum_insured,
       k.storm_claims,
       k.fennick_claims,
       ROUND(1000 * k.storm_claims / k.risks, 2)                                 AS storm_claims_per_1000_risks,
       ROUND(1000 * k.storm_incurred / NULLIF(k.total_sum_insured, 0), 3)        AS storm_loss_per_mille,
       CASE WHEN k.flood_zone = 'A' AND z.zone_rank <= 10 THEN 'High flood zone in a top-ten accumulation'
            WHEN k.flood_zone = 'U' THEN 'Not geocoded: send by postcode'
            ELSE '' END                                                          AS note
FROM cells AS k
JOIN zones AS z
  ON z.accumulation_zone = k.accumulation_zone
ORDER BY z.zone_rank, k.flood_zone, k.line_of_business;
