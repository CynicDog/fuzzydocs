-- =====================================================================================================================
-- Kestrelmoor 레이크하우스(KMDW01): 폭풍 페닉 주택보험 손해액과 보험가입금액 비교, 주별
--
-- 목적      폭풍 페닉(Storm Fennick)이 주택보험 계약에 남긴 피해율을 주별로 낸다. 사고가 난 주택의
--           보험가입금액 대비 손해액, 그리고 2025년 2월 3일 유효 주택 전체의 보험가입금액 대비 손해액 두 가지다.
--           2026년 재보험 제출 전에 자연재해 모델을 점검하는 실측 취약도다.
-- 작성자    Rachel Dempsey, 리스크 분석 선임(Marieke van Dalen 위험관리책임자 요청)
-- 작성일    2025-10-20
-- 서버      KMDW01 (Delta 기반 Spark SQL), 리스크 워크스페이스
-- 원천      silver.claim(사고 기본), silver.claim_financial(사고별 금액, 2025-09-30 월말 기준), silver.policy(증권),
--           silver.property_risk(소재지별 재산 위험)
--
-- 분석 질문  2월 5일 모델 중앙 추정치는 합계로는 사고 기반 추정치에 가까웠지만, 주별로도 맞았는가. 모델의 손상 곡선이
--           대서양 연안 주에는 너무 완만하고 내륙에는 너무 가파르다면, 합계가 맞았더라도 ORSA가 기대는 200년 빈도
--           손해가 엉뚱한 곳에 놓여 있는 셈이다.
--
-- 방법      - 비율은 두 가지. 사고 피해율(사고가 난 주택의 건물·가재도구 보험가입금액 대비 발생손해액)은 모델의
--             취약도, 곧 피해를 입은 주택이 얼마나 크게 부서지는지다. 천분율 손해원가(주 안의 유효 주택 전체
--             보험가입금액 대비 발생손해액)는 위험도와 취약도를 합친 것으로, 모델의 주별 손해액이 바로 이것이다.
--           - 2025년 2월 3일 유효계약: 보험시기가 그날 이전, 보험종기가 그날 이후. 주택 한 채는 해당 계약기간 재산
--             위험의 합이며, 주택보험 계약기간은 거의 다 위험이 하나다.
--           - 발생손해액은 2025년 9월 30일 기준. 폭풍 사고는 181건을 빼고 모두 종결되었고, 남은 개별추산액은
--             골웨이주·클레어주의 대형사고 몇 건에 몰려 있다. 90백분위수를 함께 보이는 이유다.
--
-- 변경 이력
--   2025-03-04  RD  2월 28일 월말 기준 최초 작성. 사고 건수와 발생손해액만.
--   2025-07-15  RD  silver.property_risk의 보험가입금액 반영, 사고 피해율 추가.
--   2025-10-20  RD  유효계약 기준 천분율 손해원가, 백분위수 추가, 9월 30일 평가로 변경.
--
-- 유의사항  사고의 주는 사고 장소의 주이고 익스포저의 주는 위험 소재지의 주다. 주 경계에서 약 30건이 서로 다르며,
--           사고 피해율은 처음부터 끝까지 위험 소재지의 주를 쓴다. 가재도구만 가입한 계약(아파트)은 건물
--           보험가입금액이 0이라, 사고에 건물 피해가 섞이면 사고 피해율을 부풀린다. 그 피해는 건물주의 보험사가
--           부담할 몫이므로 제외한다.
-- =====================================================================================================================

WITH in_force AS (
    SELECT pr.county,
           COUNT(DISTINCT pr.policy_number)                                    AS homes_in_force,
           SUM(pr.buildings_sum_insured)                                       AS buildings_sum_insured,
           SUM(pr.contents_sum_insured)                                        AS contents_sum_insured,
           SUM(pr.buildings_sum_insured + pr.contents_sum_insured)             AS total_sum_insured
    FROM silver.property_risk AS pr
    JOIN silver.policy AS p
      ON p.policy_number = pr.policy_number
     AND p.term_seq      = pr.term_seq
    WHERE p.line_of_business = 'HHD'
      AND p.inception_date <= DATE '2025-02-03'
      AND p.expiry_date    >  DATE '2025-02-03'
    GROUP BY pr.county
),
storm_claims AS (
    SELECT pr.county,
           c.claim_number,
           f.incurred,
           f.paid_to_date,
           SUM(pr.buildings_sum_insured + pr.contents_sum_insured)              AS claimed_sum_insured
    FROM silver.claim AS c
    JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date   = DATE '2025-09-30'
    JOIN silver.policy AS p
      ON p.policy_number = c.policy_number
     AND p.term_seq      = c.term_seq
    JOIN silver.property_risk AS pr
      ON pr.policy_number = p.policy_number
     AND pr.term_seq      = p.term_seq
    WHERE c.event_code = 'STORM-FENNICK'
      AND c.line_of_business = 'HHD'
      AND pr.buildings_sum_insured > 0
    GROUP BY pr.county, c.claim_number, f.incurred, f.paid_to_date
)
SELECT i.county,
       i.homes_in_force,
       COUNT(s.claim_number)                                                    AS claims,
       ROUND(COUNT(s.claim_number) / i.homes_in_force, 4)                       AS claim_rate,
       ROUND(SUM(s.incurred), 0)                                                AS gross_incurred,
       ROUND(SUM(s.incurred) / NULLIF(SUM(s.claimed_sum_insured), 0), 4)        AS claimed_damage_ratio,
       ROUND(percentile_approx(s.incurred / s.claimed_sum_insured, 0.5), 4)     AS median_claimed_damage_ratio,
       ROUND(percentile_approx(s.incurred / s.claimed_sum_insured, 0.9), 4)     AS p90_claimed_damage_ratio,
       ROUND(1000 * SUM(s.incurred) / i.total_sum_insured, 3)                   AS loss_cost_per_mille,
       ROUND(SUM(s.paid_to_date) / NULLIF(SUM(s.incurred), 0), 4)               AS paid_to_incurred,
       -- 폭풍 손해의 주별 비중. 모델의 주별 배분과 대조용
       ROUND(SUM(s.incurred) / SUM(SUM(s.incurred)) OVER (), 4)                 AS share_of_storm_loss,
       ROUND(i.total_sum_insured / SUM(i.total_sum_insured) OVER (), 4)         AS share_of_household_sum_insured
FROM in_force AS i
LEFT JOIN storm_claims AS s
  ON s.county = i.county
GROUP BY i.county, i.homes_in_force, i.total_sum_insured
ORDER BY gross_incurred DESC NULLS LAST;
