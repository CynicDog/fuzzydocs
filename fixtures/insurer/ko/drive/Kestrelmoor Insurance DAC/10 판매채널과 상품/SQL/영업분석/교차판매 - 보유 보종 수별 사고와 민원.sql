-- =====================================================================================================================
-- 교차판매: 보유 보종 수별 고객과 그 고객의 사고·민원
--
-- 목적      2026년 사업계획은 자동차보험과 주택보험을 모두 당사에 가입한 직판 고객이 단일 보종 고객보다 유지 비용이
--           적고 사고도 더 많지 않다고 가정한다. 영업 부서가 이 가정 위에 자동차→주택 교차판매 캠페인을 짜기 전에
--           당사 계약으로 검증한다. 2025년 10월 31일 기준 보유 보종 수별 고객, 보험료, 가입 담보, 1년간 사고빈도와
--           민원 비율.
-- 작성자    Fionnuala Ward, 고객분석팀장
-- 작성일    2025-11-18
-- 서버      KMDW01 (Delta 기반 Spark SQL), 읽기 전용
-- 원천      silver.customer(고객), silver.policy(계약), silver.policy_coverage(계약 담보), silver.claim(사고),
--           silver.complaint(민원)
--
-- 분석 질문  여러 보종을 가진 고객은 단일 보종 고객보다 고객당 사고와 민원이 적은가, 적법하게 접촉할 수 있는 단일 보종
--           고객은 몇 명인가.
--
-- 변경 이력
--   2025-06-23  FW  최초 작성: 보유 보종 수와 보험료, 개인 고객만.
--   2025-11-18  FW  10월 31일까지 12개월간 사고와 민원, 보험기간당 담보 수, 캠페인 대상군(마케팅 동의, 취약 금융소비자
--                   아님, 미결 민원 없음) 추가. Nuala Freyne 요청.
--
-- 유의사항  - 보유 보종 수는 계약 건수가 아니라 유효한 보험기간이 있는 보종 수다. 자동차 두 대를 두 계약으로 가입해도
--             한 보종이다.
--           - 법인 고객은 따로 본다(party_type). 재물보험 다섯 건을 가진 임대사업자는 교차판매 사례가 아니기 때문이다.
--           - 여기의 사고빈도는 위험노출 연수가 아니라 고객당 사고 건수다. 다보종 고객은 위험노출이 더 크므로, 고객당
--             비율이 더 높지 않다는 것만으로도 좋은 신호다.
--           - 캠페인 대상군은 건수만 낸다. 이름은 캠페인 도구가 발송 당일의 동의 상태를 확인해 뽑는다.
-- =====================================================================================================================

WITH live_terms AS (
    SELECT p.customer_id, p.policy_number, p.term_seq, p.line_of_business, p.gross_written_premium
    FROM silver.policy AS p
    WHERE p.inception_date <= DATE'2025-10-31'
      AND p.expiry_date > DATE'2025-10-31'
),
covers AS (
    SELECT v.policy_number, v.term_seq, COUNT(*) AS covers
    FROM silver.policy_coverage AS v
    JOIN silver.policy AS p
      ON p.policy_number = v.policy_number
     AND p.term_seq = v.term_seq
    WHERE p.inception_date <= DATE'2025-10-31'
      AND p.expiry_date > DATE'2025-10-31'
    GROUP BY v.policy_number, v.term_seq
),
holdings AS (
    SELECT l.customer_id,
           COUNT(DISTINCT l.line_of_business)                      AS lines_held,
           concat_ws('+', sort_array(collect_set(l.line_of_business))) AS line_mix,
           SUM(l.gross_written_premium)                            AS gwp,
           AVG(cv.covers)                                          AS covers_per_term
    FROM live_terms AS l
    LEFT JOIN covers AS cv
      ON cv.policy_number = l.policy_number
     AND cv.term_seq = l.term_seq
    GROUP BY l.customer_id
),
claims_12m AS (
    SELECT p.customer_id, COUNT(*) AS claims
    FROM silver.claim AS c
    JOIN silver.policy AS p
      ON p.policy_number = c.policy_number
     AND p.term_seq = c.term_seq
    WHERE c.occurrence_date > DATE'2024-10-31' AND c.occurrence_date <= DATE'2025-10-31'
    GROUP BY p.customer_id
),
complaints_12m AS (
    SELECT k.customer_id,
           COUNT(*)                                                   AS complaints,
           SUM(CASE WHEN k.final_response_date IS NULL THEN 1 ELSE 0 END) AS complaints_open
    FROM silver.complaint AS k
    WHERE k.received_date > DATE'2024-10-31' AND k.received_date <= DATE'2025-10-31'
    GROUP BY k.customer_id
),
profile AS (
    SELECT cu.customer_id, cu.party_type, cu.vulnerable_flag, cu.marketing_consent,
           h.lines_held, h.line_mix, h.gwp, h.covers_per_term,
           COALESCE(cl.claims, 0)          AS claims,
           COALESCE(k.complaints, 0)       AS complaints,
           COALESCE(k.complaints_open, 0)  AS complaints_open
    FROM silver.customer AS cu
    JOIN holdings AS h         ON h.customer_id = cu.customer_id
    LEFT JOIN claims_12m AS cl ON cl.customer_id = cu.customer_id
    LEFT JOIN complaints_12m AS k ON k.customer_id = cu.customer_id
)
-- 한 번에 두 가지로 자른다(GROUPING SETS): 보유 보종 수 구간별, 정확한 보종 조합별. 캠페인 대상군은 마케팅에
-- 동의했고 취약 금융소비자 표시가 없으며 미결 민원이 없는 단일 보종 개인 고객이다.
SELECT f.party_type,
       CASE WHEN grouping(f.line_mix) = 0 THEN 'LINE MIX' ELSE 'LINES HELD' END     AS cut,
       CASE WHEN f.lines_held >= 3 THEN '3+' ELSE CAST(f.lines_held AS STRING) END  AS lines_held_band,
       f.line_mix,
       COUNT(*)                                                                    AS customers,
       round(AVG(f.gwp), 2)                                                        AS avg_premium,
       round(AVG(f.covers_per_term), 2)                                            AS avg_covers_per_term,
       round(SUM(f.claims) / COUNT(*), 3)                                          AS claims_per_customer,
       round(1000 * SUM(f.complaints) / COUNT(*), 1)                               AS complaints_per_1000,
       round(100 * AVG(CASE WHEN f.claims > 0 THEN 1 ELSE 0 END), 1)               AS pct_with_a_claim,
       round(100 * AVG(CASE WHEN f.vulnerable_flag THEN 1 ELSE 0 END), 1)          AS pct_vulnerable,
       SUM(CASE WHEN f.lines_held = 1 AND f.party_type = 'P' AND f.marketing_consent
                 AND NOT f.vulnerable_flag AND f.complaints_open = 0 THEN 1 ELSE 0 END) AS eligible_for_campaign
FROM profile AS f
GROUP BY GROUPING SETS (
    (f.party_type, CASE WHEN f.lines_held >= 3 THEN '3+' ELSE CAST(f.lines_held AS STRING) END),
    (f.party_type, CASE WHEN f.lines_held >= 3 THEN '3+' ELSE CAST(f.lines_held AS STRING) END, f.line_mix)
)
ORDER BY 1, 2 DESC, 3, 5 DESC;
