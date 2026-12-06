-- =====================================================================================================================
-- 계약·사고 연계 보험사기 징후: 조기 사고, 담보 증액 직후 사고, 가입 기간이 짧은 고객의 반복 사고
--
-- 목적      보상시스템의 SIU 의뢰 규칙은 사고만 본다. SIU가 2025년 4월에 적발한 조직(Hawthorn 조사)은 여러
--           시스템을 함께 봐야만 패턴이 드러났다. 다이렉트로 산 신규 계약, 중도 배서, 몇 주 안의 사고, 동시에
--           새로 들어온 고객 여럿. 리스크 관리대장(2025년 4분기)의 보험사기 리스크는 계약과 사고를 함께 읽는
--           적발 통제를 요구하며, 이 쿼리가 그 시제품이다. 2025년 접수 사고마다 다섯 가지 징후로 점수를 매기고
--           2점 이상인 사고를 담당 팀과 함께 뽑아 SIU 선별 검토에 넘긴다. 그런 사고가 어느 팀에 가 있는지
--           Ciarán 팀장이 볼 수 있게 한다.
-- 작성자    Rachel Dempsey, 위험관리부서 리스크 분석 담당(Marieke van Dalen 위험관리책임자 요청)
-- 작성일    2025-12-15
-- 서버      KMDW01 (Delta 기반 Spark SQL), 조회 전용
-- 원천      silver.claim(사고), silver.policy(계약), silver.customer(고객), silver.premium_transaction(보험료 거래),
--           silver.employee(직원)
--
-- 분석 질문  Hawthorn 조직이 보인 징후를 두 가지 이상 가진 2025년 사고는 어느 것이고, 그런 사고가 SIU로 가고
--           있는가, 아니면 간이처리팀에서 처리되고 있는가?
--
-- 변경 이력
--   2025-06-30  RD  Ciarán 팀장과 함께 최초 작성. 계약 개시 후 30일 안의 사고, 자동차보험만. Hawthorn 사고
--                   14건에 시험해 11건을 찾음.
--   2025-12-15  RD  전 보종으로 확대. 사고 전 중도 담보 증액, 가입 기간이 짧은 고객의 반복 사고, 지연 접수,
--                   silver.employee의 담당자 팀·근무지 추가.
--
-- 유의사항  - 징후일 뿐 조사 결론이 아니다. 계약 첫 달의 사고는 대개 그냥 운이 나빴던 것이다. 판단은 SIU가
--             하며, 이 쿼리는 검토 순서만 정한다.
--           - 가입 기간은 silver.customer.customer_since 기준. Larch로 이관된 고객은 기존 시스템의 날짜를
--             그대로 갖는다.
--           - silver.employee에는 설계상 이름이 없다. 담당자는 팀과 근무지로만 보인다.
-- =====================================================================================================================

WITH claim_term AS (
    SELECT c.claim_number, c.line_of_business, c.occurrence_date, c.notification_date, c.claims_team, c.status,
           c.handler_id, p.policy_number, p.term_seq, p.customer_id, p.broker_code, p.inception_date,
           cu.customer_since, cu.party_type,
           datediff(c.occurrence_date, p.inception_date)                    AS days_from_inception,
           datediff(c.notification_date, c.occurrence_date)                 AS days_to_notify,
           months_between(c.occurrence_date, cu.customer_since)             AS tenure_months
    FROM silver.claim AS c
    JOIN silver.policy AS p
      ON p.policy_number = c.policy_number
     AND p.term_seq = c.term_seq
    JOIN silver.customer AS cu
      ON cu.customer_id = p.customer_id
    WHERE c.notification_date >= DATE'2025-01-01' AND c.notification_date < DATE'2026-01-01'
),
-- 사고 전 30일 안에 보험료를 올린(담보를 추가한) 중도 배서
cover_increase AS (
    SELECT ct.claim_number, MAX(x.effective_date) AS last_increase_date
    FROM claim_term AS ct
    JOIN silver.premium_transaction AS x
      ON x.policy_number = ct.policy_number
     AND x.term_seq = ct.term_seq
    WHERE x.transaction_type = 'MA'
      AND x.gross_written_premium > 0
      AND x.effective_date BETWEEN date_sub(ct.occurrence_date, 30) AND ct.occurrence_date
    GROUP BY ct.claim_number
),
scored AS (
    SELECT ct.claim_number, ct.line_of_business, ct.policy_number, ct.term_seq, ct.occurrence_date,
           ct.notification_date, ct.days_from_inception, ct.days_to_notify, ct.tenure_months, ct.claims_team,
           ct.handler_id, ct.status, ct.customer_id,
           ci.last_increase_date,
           -- 같은 고객의 12개월 내 사고 건수. 고객의 모든 계약을 합쳐 센다
           COUNT(*) OVER (PARTITION BY ct.customer_id ORDER BY ct.occurrence_date
                          RANGE BETWEEN INTERVAL 365 DAYS PRECEDING AND CURRENT ROW)          AS customer_claims_12m,
           CASE WHEN ct.days_from_inception <= 30 AND ct.term_seq = 1 THEN 1 ELSE 0 END     AS ind_early_claim,
           CASE WHEN ci.claim_number IS NOT NULL THEN 1 ELSE 0 END                          AS ind_cover_increase,
           CASE WHEN ct.days_to_notify > 60 THEN 1 ELSE 0 END                               AS ind_late_notice,
           CASE WHEN ct.broker_code IS NULL AND ct.tenure_months < 6 THEN 1 ELSE 0 END      AS ind_new_direct
    FROM claim_term AS ct
    LEFT JOIN cover_increase AS ci
      ON ci.claim_number = ct.claim_number
)
SELECT s.claim_number,
       s.line_of_business,
       s.policy_number,
       s.term_seq,
       s.occurrence_date,
       s.notification_date,
       s.days_from_inception,
       s.days_to_notify,
       round(s.tenure_months, 1)                                                    AS tenure_months,
       s.customer_claims_12m,
       s.last_increase_date,
       s.ind_early_claim, s.ind_cover_increase, s.ind_late_notice, s.ind_new_direct,
       CASE WHEN s.customer_claims_12m >= 2 AND s.tenure_months < 12 THEN 1 ELSE 0 END AS ind_repeat_short_tenure,
       s.ind_early_claim + s.ind_cover_increase + s.ind_late_notice + s.ind_new_direct
         + CASE WHEN s.customer_claims_12m >= 2 AND s.tenure_months < 12 THEN 1 ELSE 0 END AS score,
       s.claims_team,
       e.business_function                                                          AS handler_function,
       e.location_code                                                              AS handler_location,
       s.status,
       CASE WHEN s.claims_team = 'FST' THEN 'IN FAST TRACK: REVIEW BEFORE PAYMENT' ELSE '' END AS action
FROM scored AS s
LEFT JOIN silver.employee AS e
  ON e.employee_id = s.handler_id
WHERE s.ind_early_claim + s.ind_cover_increase + s.ind_late_notice + s.ind_new_direct
      + CASE WHEN s.customer_claims_12m >= 2 AND s.tenure_months < 12 THEN 1 ELSE 0 END >= 2
ORDER BY 17 DESC, s.notification_date;
