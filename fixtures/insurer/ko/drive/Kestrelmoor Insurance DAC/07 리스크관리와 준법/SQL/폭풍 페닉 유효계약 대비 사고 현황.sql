-- =====================================================================================================================
-- 폭풍 페닉(Storm Fennick): 피해가 가장 컸던 주의 유효 재산 위험과 그 위험에 접수된 폭풍 사고 대비
--
-- 목적      ORSA의 폭풍 항목과 자연재해 모델 검증에 쓸, 폭풍이 실제로 낸 피해율 산출. 2025년 2월 3일 현재 주별로
--           당사가 인수하고 있던 건물 중 몇 건에서 사고가 났는지, 보험가입금액 대비 손해액은 얼마인지, 지붕 경과
--           연수·건물 구조·홍수 구역에 따라 사고 발생 가능성이 달라졌는지를 본다. 모델 공급사의 취약도 곡선은
--           건물 구조 등급별 피해율을 가정하고 있어, 이 쿼리 결과를 당사 자체 근거로 맞대어 본다.
-- 작성자    Rachel Dempsey, 위험관리부문 리스크 분석 담당(Marieke van Dalen 요청)
-- 작성일    2025-09-04
-- 서버      KMDW01 (Delta 기반 Spark SQL), 읽기 전용
-- 원천      silver.policy(계약), silver.property_risk(재산 위험·건물), silver.claim(사고), silver.claim_financial
--           (사고별 손해액), gold.storm_event_claims(재해 사고 집계)
--
-- 분석 질문  골웨이주, 메이요주, 클레어주, 케리주, 코크주, 리머릭주, 슬라이고주에서 폭풍 페닉 이후 보험 가입 건물
--           중 사고가 난 비율과 피해율은 얼마이며, 사고율을 끌어올린 위험 특성은 무엇인가?
--
-- 변경 이력
--   2025-03-12  RD  임시 이사회 후속 보고용 최초 작성. 주별 사고 건수를 계약 건수와 비교.
--   2025-06-02  RD  분모를 건물 단위(silver.property_risk)로 변경하고, 계약자 우편물 주소의 주가 아니라 위험 소재지의
--                   주로 집계. 기존 방식은 더블린 거주 임대인의 서부 주택을 더블린으로 잡았음.
--   2025-09-04  RD  8월 31일 기준 발생손해액 반영. 지붕 점검 경과연수·건물 구조 등급·홍수 구역별 구분 추가. ORSA
--                   부록용으로 주별 gold.storm_event_claims와 대사.
--
-- 유의사항  - 사고는 계약 기간(term)을 거쳐 위험에 연결한다. 한 주에 건물이 여러 채인 기업 계약은 분모에서 건물마다
--             세지만 사고는 한 번만 세므로, 기업 계약의 사고율은 건물 기준이고 다소 낮게 나온다.
--           - 사고의 주(silver.claim.county)는 사고 장소다. 한 계약의 건물이 여러 주에 걸쳐 있으면 이 값으로 해당
--             주의 건물에 사고를 붙인다.
--           - 발생손해액은 2025년 8월 31일 월말 기준. 그 뒤에도 추산액은 계속 움직였다.
-- =====================================================================================================================

WITH counties AS (
    SELECT explode(array('Galway', 'Mayo', 'Clare', 'Kerry', 'Cork', 'Limerick', 'Sligo')) AS county
),
-- 폭풍이 도달한 날 유효했던 주택·기업 계약의 건물
risks AS (
    SELECT r.policy_number, r.term_seq, r.risk_seq, r.county, p.line_of_business,
           r.construction_class, r.flood_zone, r.accumulation_zone,
           r.buildings_sum_insured + COALESCE(r.contents_sum_insured, 0)   AS sum_insured,
           CASE WHEN r.roof_survey_date IS NULL                            THEN 'never surveyed'
                WHEN r.roof_survey_date < DATE'2020-02-03'                 THEN 'over 5 years'
                ELSE 'within 5 years' END                                  AS roof_survey_age
    FROM silver.property_risk AS r
    JOIN silver.policy AS p
      ON p.policy_number = r.policy_number
     AND p.term_seq = r.term_seq
    JOIN counties AS k
      ON k.county = r.county
    WHERE p.line_of_business IN ('HHD', 'COM')
      AND p.inception_date <= DATE'2025-02-03'
      AND p.expiry_date > DATE'2025-02-03'
),
storm_claims AS (
    SELECT c.policy_number, c.term_seq, c.county, c.claim_number, f.incurred
    FROM silver.claim AS c
    JOIN silver.policy AS p
      ON p.policy_number = c.policy_number
     AND p.term_seq = c.term_seq
    JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date = DATE'2025-08-31'
    WHERE c.event_code = 'STORM-FENNICK'
      AND p.line_of_business IN ('HHD', 'COM')   -- 폭풍 코드가 붙은 자동차 사고(차 위로 나무가 쓰러진 건)는 건물이 아니므로 제외
),
-- 사고 1건을 건물 1채에 연결: 사고 발생 주에 있는 해당 계약 기간 건물 중 risk_seq가 가장 작은 것
placed AS (
    SELECT s.claim_number, s.incurred, MIN(r.risk_seq) AS risk_seq, s.policy_number, s.term_seq, s.county
    FROM storm_claims AS s
    JOIN silver.property_risk AS r
      ON r.policy_number = s.policy_number
     AND r.term_seq = s.term_seq
     AND r.county = s.county
    GROUP BY s.claim_number, s.incurred, s.policy_number, s.term_seq, s.county
),
gold_tie AS (
    SELECT g.county, g.claims_reported, g.gross_incurred
    FROM gold.storm_event_claims AS g
    WHERE g.event_code = 'STORM-FENNICK'
      AND g.as_of_date = DATE'2025-08-31'
)
SELECT rk.county,
       rk.line_of_business,
       rk.roof_survey_age,
       rk.construction_class,
       COUNT(*)                                                                       AS buildings_in_force,
       SUM(rk.sum_insured)                                                            AS sum_insured,
       COUNT(pl.claim_number)                                                         AS storm_claims,
       round(1000 * COUNT(pl.claim_number) / COUNT(*), 1)                             AS claims_per_1000_buildings,
       SUM(pl.incurred)                                                               AS incurred,
       round(100 * SUM(pl.incurred) / NULLIF(SUM(rk.sum_insured), 0), 3)              AS damage_ratio_pct,
       round(SUM(pl.incurred) / NULLIF(COUNT(pl.claim_number), 0), 0)                 AS avg_claim,
       round(100 * AVG(CASE WHEN rk.flood_zone IN ('H', 'HIGH') THEN 1 ELSE 0 END), 1) AS pct_high_flood_zone,
       -- 이 구분의 사고율 ÷ 해당 주 전체 사고율. 1보다 크면 그 특성이 사고율을 높였다는 뜻
       round((COUNT(pl.claim_number) / COUNT(*))
             / NULLIF(SUM(COUNT(pl.claim_number)) OVER (PARTITION BY rk.county)
                      / SUM(COUNT(*)) OVER (PARTITION BY rk.county), 0), 2)            AS rate_vs_county,
       MAX(gt.claims_reported)                                                        AS gold_county_claims,
       MAX(gt.gross_incurred)                                                         AS gold_county_incurred
FROM risks AS rk
LEFT JOIN placed AS pl
  ON pl.policy_number = rk.policy_number
 AND pl.term_seq = rk.term_seq
 AND pl.risk_seq = rk.risk_seq
LEFT JOIN gold_tie AS gt
  ON gt.county = rk.county
GROUP BY rk.county, rk.line_of_business, rk.roof_survey_age, rk.construction_class
ORDER BY rk.county, rk.line_of_business, 8 DESC;
