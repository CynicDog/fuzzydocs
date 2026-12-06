-- =====================================================================================================================
-- 사고 후 갱신율: 2025년 만기 보험기간의 사고 유무별·보종별 갱신율
--
-- 목적      보상은 고객이 회사를 판단하는 순간이며, 코크 보상센터 조직개편(2025년 9월) 때 그 때문에 고객을 잃지는
--           않겠다고 했다. 그것을 잰다. 2025년에 만기가 된 연간 보험기간 중 같은 계약의 다음 보험기간이 이어진 건수를
--           만기 보험기간의 사고 유무, 사고 규모, 갱신 시점 미결 여부로 나눠 본다. 사고 실적은 만기 전달 말일 기준으로
--           읽는다. 갱신 안내문을 받았을 때 고객이 알고 있던 상태가 그것이기 때문이다.
-- 작성자    Tadhg Conneely, 고객분석 담당(Fionnuala Ward 팀장 요청)
-- 작성일    2026-01-26
-- 서버      KMDW01 (Delta 기반 Spark SQL), 읽기 전용
-- 원천      silver.policy(계약, 만기 보험기간과 다음 보험기간 두 번 조인), silver.claim(사고),
--           silver.claim_financial(사고별 금액)
--
-- 분석 질문  사고가 나면 갱신율이 보종별로 얼마나 떨어지는가, 고객을 잃게 하는 것은 사고 규모인가 갱신 시점의 미결
--           사고인가.
--
-- 변경 이력
--   2025-04-14  TC  최초 작성: 자동차보험만, 2025년 1분기 만기 보험기간.
--   2025-09-01  TC  전 보종, 만기 전달 말일 claim_financial 기준 사고 규모 구간 추가.
--   2026-01-26  TC  2025년 연간 전체, 갱신 시점 미결 구간, 보상 조직개편 전후 구분(만기일이 2025년 10월 1일 전인지
--                   후인지) 추가.
--
-- 유의사항  - 다음 보험기간은 같은 policy_number에 term_seq가 하나 크고 만기 후 30일 이내에 개시한 것. 떠났다가 새
--             증권번호로 돌아온 고객은 이탈로 센다.
--           - 분모는 1년짜리 보험기간(11개월 이상)만이다. 중도에 끝난 보험기간은 갱신 판단이 아니라 해지이며, 보험료
--             누수 쿼리에서 다룬다.
--           - 2025년 12월 31일 이후 만기는 포함하지 않는다. 12월 만기분은 아직 30일 유예기간 안에 있을 수 있다.
-- =====================================================================================================================

WITH expiring AS (
    SELECT p.policy_number, p.term_seq, p.line_of_business, p.expiry_date, p.gross_written_premium,
           n.term_seq IS NOT NULL                                   AS renewed,
           n.gross_written_premium / NULLIF(p.gross_written_premium, 0) - 1 AS premium_change
    FROM silver.policy AS p
    LEFT JOIN silver.policy AS n
      ON n.policy_number = p.policy_number
     AND n.term_seq = p.term_seq + 1
     AND n.inception_date BETWEEN p.expiry_date AND date_add(p.expiry_date, 30)
    WHERE p.expiry_date >= DATE'2025-01-01' AND p.expiry_date < DATE'2026-01-01'
      AND months_between(p.expiry_date, p.inception_date) >= 11
),
term_claims AS (
    -- 만기 보험기간별 사고, 만기 전달 말일 기준 금액
    SELECT e.policy_number, e.term_seq,
           COUNT(*)                                                        AS claims,
           SUM(f.incurred)                                                 AS incurred,
           MAX(CASE WHEN c.closed_date IS NULL OR c.closed_date > e.expiry_date THEN 1 ELSE 0 END) AS open_at_renewal
    FROM expiring AS e
    JOIN silver.claim AS c
      ON c.policy_number = e.policy_number
     AND c.term_seq = e.term_seq
    JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date = last_day(add_months(e.expiry_date, -1))
    GROUP BY e.policy_number, e.term_seq
),
segmented AS (
    SELECT e.line_of_business, e.renewed, e.premium_change,
           CASE WHEN e.expiry_date < DATE'2025-10-01' THEN 'before restructuring' ELSE 'after restructuring' END AS period,
           CASE WHEN k.claims IS NULL                THEN '1 no claim'
                WHEN k.open_at_renewal = 1           THEN '5 claim open at renewal'
                WHEN COALESCE(k.incurred, 0) <= 0    THEN '2 claim closed at nil'
                WHEN k.incurred < 2500               THEN '3 claim under 2,500'
                ELSE '4 claim 2,500 and over' END                            AS claim_segment
    FROM expiring AS e
    LEFT JOIN term_claims AS k
      ON k.policy_number = e.policy_number
     AND k.term_seq = e.term_seq
)
SELECT s.line_of_business,
       s.claim_segment,
       s.period,
       COUNT(*)                                                                    AS terms_expiring,
       SUM(CASE WHEN s.renewed THEN 1 ELSE 0 END)                                  AS renewed,
       round(100 * AVG(CASE WHEN s.renewed THEN 1 ELSE 0 END), 1)                  AS renewal_rate_pct,
       round(100 * AVG(CASE WHEN s.renewed THEN s.premium_change END), 1)          AS avg_premium_change_on_renewal_pct,
       -- 같은 보종·기간의 무사고 갱신율 대비 %p
       round(100 * (AVG(CASE WHEN s.renewed THEN 1 ELSE 0 END)
                    - first_value(AVG(CASE WHEN s.renewed THEN 1 ELSE 0 END))
                        OVER (PARTITION BY s.line_of_business, s.period ORDER BY s.claim_segment)), 1) AS pts_vs_no_claim
FROM segmented AS s
GROUP BY s.line_of_business, s.claim_segment, s.period
ORDER BY s.line_of_business, s.period DESC, s.claim_segment;
