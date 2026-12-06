-- =====================================================================================================================
-- 최초 개시연도 코호트별 계약 생애가치, 2021~2025년 코호트, 2025년 12월 31일까지
--
-- 목적      계약이 처음 인수된 뒤 지금까지 당사에 남긴 가치: 모든 보험기간에 계상한 보험료에서 지급한 수수료, 그
--           계약의 사고에 지급한 보험금과 남은 개별추산액을 뺀 금액. 계약이 처음 개시된 연도와 보종별로 본다. 요율팀은
--           할인 요율로 들여온 2021·2022년 코호트가 결국 회수되었는지를 보고, 사업계획은 2025년 계획의 일률 금액 대신
--           보종별 신계약 1건당 가치를 쓸 수 있다.
-- 작성자    Tadhg Conneely, 고객분석 담당(Fionnuala Ward 팀장 요청)
-- 작성일    2026-01-14
-- 서버      KMDW01 (Delta 기반 Spark SQL), 읽기 전용
-- 원천      silver.policy(계약), silver.premium_transaction(보험료 거래), silver.claim(사고),
--           silver.claim_payment(보험금 지급), silver.claim_reserve_movement(개별추산액 변동)
--
-- 분석 질문  최초 개시연도 코호트·보종별로 계약 1건의 현재까지 가치는 얼마인가, 보험기간을 몇 번 이어 가는가, 가치 중
--           얼마가 아직 미지급 개별추산액에 묶여 있는가.
--
-- 변경 이력
--   2025-05-20  TC  최초 작성: 보험료 - 지급보험금, 자동차·주택보험만.
--   2025-09-29  TC  보험료 거래의 수수료 반영, 전 보종, 준비금 유형별 최근 변동 기준 미지급 개별추산액 추가.
--   2026-01-14  TC  연말 실행. 유지한 보험기간 수, 계약연도당 가치, 폭풍 페닉 분리.
--
-- 유의사항  - 수수료 외 사업비, 투자수익, 할인은 없다. 이익이 아니라 공헌이익이며 요율팀이 요청한 것이 이것이다.
--           - 코호트는 해당 증권번호의 silver.policy 중 가장 이른 inception_date의 연도. 이관 계약의 Larch 보험기간은
--             기존 보험기간 순번을 이어받으므로(silver_policy 적재) 코호트가 유지된다.
--           - 미지급액은 사고·준비금 유형별 최근 new_reserve다. IBNR이 없어 가장 최근 코호트는 실제보다 좋게 보인다.
-- =====================================================================================================================

-- 모든 집계는 보험기간 단위로 만들어 보험기간의 전체 키로 조인한다. 계약은 보험기간의 합이다.
WITH premium AS (
    SELECT t.policy_number, t.term_seq,
           SUM(t.gross_written_premium)  AS gwp,
           SUM(t.commission)             AS commission
    FROM silver.premium_transaction AS t
    WHERE t.transaction_date <= DATE'2025-12-31'
    GROUP BY t.policy_number, t.term_seq
),
paid AS (
    SELECT c.policy_number, c.term_seq,
           SUM(cp.amount)                                                             AS paid,
           SUM(CASE WHEN c.event_code = 'STORM-FENNICK' THEN cp.amount ELSE 0 END)    AS storm_paid
    FROM silver.claim AS c
    JOIN silver.claim_payment AS cp
      ON cp.claim_number = c.claim_number
    WHERE cp.payment_date <= DATE'2025-12-31'
    GROUP BY c.policy_number, c.term_seq
),
outstanding AS (
    -- 사고별 준비금 유형마다 최근 개별추산액을 보험기간 단위로 합산
    SELECT c.policy_number, c.term_seq, SUM(m.new_reserve) AS outstanding
    FROM silver.claim AS c
    JOIN (SELECT r.claim_number, r.reserve_type, r.new_reserve,
                 row_number() OVER (PARTITION BY r.claim_number, r.reserve_type
                                    ORDER BY r.movement_date DESC, r.movement_seq DESC) AS rn
          FROM silver.claim_reserve_movement AS r
          WHERE r.movement_date <= DATE'2025-12-31') AS m
      ON m.claim_number = c.claim_number
    WHERE m.rn = 1
    GROUP BY c.policy_number, c.term_seq
),
term_value AS (
    SELECT p.policy_number, p.term_seq, p.line_of_business, p.inception_date, p.expiry_date,
           year(MIN(p.inception_date) OVER (PARTITION BY p.policy_number))                    AS cohort_year,
           datediff(least(p.expiry_date, DATE'2025-12-31'), p.inception_date) / 365.25        AS policy_years,
           COALESCE(pr.gwp, 0)          AS gwp,
           COALESCE(pr.commission, 0)   AS commission,
           COALESCE(pd.paid, 0)         AS paid,
           COALESCE(pd.storm_paid, 0)   AS storm_paid,
           COALESCE(o.outstanding, 0)   AS outstanding
    FROM silver.policy AS p
    LEFT JOIN premium AS pr
      ON pr.policy_number = p.policy_number AND pr.term_seq = p.term_seq
    LEFT JOIN paid AS pd
      ON pd.policy_number = p.policy_number AND pd.term_seq = p.term_seq
    LEFT JOIN outstanding AS o
      ON o.policy_number = p.policy_number AND o.term_seq = p.term_seq
    WHERE p.inception_date <= DATE'2025-12-31'
),
value AS (
    SELECT tv.policy_number,
           MIN(tv.cohort_year)                          AS cohort_year,
           MIN(tv.line_of_business)                     AS line_of_business,
           COUNT(*)                                     AS terms,
           MAX(tv.expiry_date) > DATE'2025-12-31'       AS still_live,
           SUM(tv.policy_years)                         AS policy_years,
           SUM(tv.gwp)                                  AS gwp,
           SUM(tv.commission)                           AS commission,
           SUM(tv.paid)                                 AS paid,
           SUM(tv.storm_paid)                           AS storm_paid,
           SUM(tv.outstanding)                          AS outstanding,
           SUM(tv.gwp - tv.commission - tv.paid - tv.outstanding) AS lifetime_value
    FROM term_value AS tv
    GROUP BY tv.policy_number
)
SELECT v.cohort_year,
       v.line_of_business,
       COUNT(*)                                                                AS policies,
       round(AVG(v.terms), 2)                                                  AS avg_terms,
       round(100 * AVG(CASE WHEN v.still_live THEN 1 ELSE 0 END), 1)           AS pct_still_live,
       SUM(v.gwp)                                                              AS gwp,
       SUM(v.commission)                                                       AS commission,
       SUM(v.paid)                                                             AS paid,
       SUM(v.outstanding)                                                      AS outstanding,
       SUM(v.lifetime_value)                                                   AS lifetime_value,
       round(SUM(v.lifetime_value) / COUNT(*), 2)                              AS value_per_policy,
       round(SUM(v.lifetime_value) / NULLIF(SUM(v.policy_years), 0), 2)        AS value_per_policy_year,
       round(100 * SUM(v.lifetime_value) / NULLIF(SUM(v.gwp), 0), 1)           AS value_margin_pct,
       round(100 * SUM(v.outstanding) / NULLIF(SUM(v.paid) + SUM(v.outstanding), 0), 1) AS pct_of_claims_unpaid,
       round(SUM(v.lifetime_value + v.storm_paid) / COUNT(*), 2)               AS value_per_policy_ex_storm_paid,
       -- 같은 보종의 직전 코호트 대비 계약 1건당 가치 변동
       round(SUM(v.lifetime_value) / COUNT(*)
             - LAG(SUM(v.lifetime_value) / COUNT(*)) OVER (PARTITION BY v.line_of_business ORDER BY v.cohort_year), 2)
                                                                               AS change_on_prior_cohort
FROM value AS v
WHERE v.cohort_year >= 2021
GROUP BY v.cohort_year, v.line_of_business
ORDER BY v.line_of_business, v.cohort_year;
