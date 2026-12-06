-- =====================================================================================================================
-- 보험료 누수: 사고 후 60일 이내 해지, 2025년 1월~10월 31일
--
-- 목적      당사 약관상 보험금을 지급했거나 처리 중인 보험기간은 해지해도 환급보험료가 없다. 여름에 내부감사 표본
--           점검에서 이 규정을 어긴 환급이 나와, 전체 계약으로 규모를 잰다. 2025년에 계상한 해지 중 해지 효력일 전
--           60일 이내에 사고가 접수된 보험기간을 골라 환급보험료, 수수료 환수액, 그 사고의 지급보험금을 본다.
--           지급 사고가 있는 보험기간의 환급은 누수다. 면책 또는 무지급 종결 사고가 있는 보험기간의 환급은 허용되며,
--           둘이 섞이지 않도록 따로 보인다.
-- 작성자    Aisling Noonan, 고객분석 선임
-- 작성일    2025-11-25
-- 서버      KMDW01 (Delta 기반 Spark SQL), 읽기 전용
-- 원천      silver.premium_transaction(보험료 거래), silver.policy(계약), silver.broker(중개사), silver.claim(사고),
--           silver.claim_payment(보험금 지급)
--
-- 분석 질문  2025년에 이미 보험금을 지급한 보험기간에서 돌려준 보험료는 보종·채널별로 얼마인가.
--
-- 변경 이력
--   2025-08-18  AN  내부감사 후속 점검용 최초 작성: 자동차보험, 1월~7월 해지.
--   2025-11-25  AN  전 보종, 10월 31일까지 확대. 해지일까지의 사고 지급액, 중개·직판 구분 추가. Hawthorn 조사
--                   이후 해지한 계약 9건은 누수로 읽지 않도록 표시(환급 대상이 아니었고 환급이 나와서도 안 됨).
--
-- 유의사항  - 해지는 transaction_type 'CN'. 보험료는 음수(환급), 수수료도 음수(환수)로 들어 있다. 여기서는 환급액을
--             양수로 보인다.
--           - 60일은 사고 접수일부터 해지 효력일까지로 센다.
--           - SIU 대상 사고는 silver에서 구분되지 않는다. Hawthorn 관련 해지는 사고의 원인과 담당 팀으로 대신 찾으므로
--             근사치다.
-- =====================================================================================================================

WITH cancellations AS (
    SELECT x.transaction_id, x.policy_number, x.term_seq, x.effective_date, x.transaction_date,
           -x.gross_written_premium   AS refund,
           -x.commission              AS clawback
    FROM silver.premium_transaction AS x
    WHERE x.transaction_type = 'CN'
      AND x.transaction_date >= DATE'2025-01-01' AND x.transaction_date < DATE'2025-11-01'
),
claim_before AS (
    -- 해지 효력일 전 60일 이내에 접수된 같은 보험기간의 사고
    SELECT n.transaction_id, c.claim_number, c.status, c.claims_team, c.notification_date,
           datediff(n.effective_date, c.notification_date) AS days_claim_to_cancel
    FROM cancellations AS n
    JOIN silver.claim AS c
      ON c.policy_number = n.policy_number
     AND c.term_seq = n.term_seq
    WHERE c.notification_date BETWEEN date_sub(n.effective_date, 60) AND n.effective_date
),
paid_before AS (
    SELECT cb.transaction_id, SUM(cp.amount) AS paid_before_cancel
    FROM claim_before AS cb
    JOIN silver.claim_payment AS cp
      ON cp.claim_number = cb.claim_number
    JOIN cancellations AS n
      ON n.transaction_id = cb.transaction_id
    WHERE cp.payment_date <= n.effective_date
    GROUP BY cb.transaction_id
),
flagged AS (
    SELECT n.transaction_id, n.refund, n.clawback, p.line_of_business,
           CASE WHEN p.broker_code IS NULL THEN 'DIRECT' ELSE b.broker_name END   AS channel,
           COUNT(cb.claim_number)                                                 AS claims_in_window,
           MIN(cb.days_claim_to_cancel)                                           AS days_since_last_claim,
           COALESCE(MAX(pb.paid_before_cancel), 0)                                AS paid_before_cancel,
           MAX(CASE WHEN cb.claims_team = 'LIT' AND p.line_of_business = 'MOT' THEN 1 ELSE 0 END) AS possible_hawthorn
    FROM cancellations AS n
    JOIN silver.policy AS p
      ON p.policy_number = n.policy_number
     AND p.term_seq = n.term_seq
    LEFT JOIN silver.broker AS b
      ON b.broker_code = p.broker_code
    LEFT JOIN claim_before AS cb
      ON cb.transaction_id = n.transaction_id
    LEFT JOIN paid_before AS pb
      ON pb.transaction_id = n.transaction_id
    GROUP BY n.transaction_id, n.refund, n.clawback, p.line_of_business,
             CASE WHEN p.broker_code IS NULL THEN 'DIRECT' ELSE b.broker_name END
)
SELECT f.line_of_business,
       f.channel,
       CASE WHEN f.claims_in_window = 0                        THEN '1 no claim in 60 days'
            WHEN f.possible_hawthorn = 1                       THEN '4 SIU cancellation (check)'
            WHEN f.paid_before_cancel > 0 AND f.refund > 0     THEN '3 LEAKAGE: refund after paid claim'
            ELSE '2 claim, nothing paid' END                   AS segment,
       COUNT(*)                                                AS cancellations,
       SUM(f.refund)                                           AS refund,
       SUM(f.clawback)                                         AS commission_clawed_back,
       SUM(f.refund) - SUM(f.clawback)                         AS net_refund,
       SUM(f.paid_before_cancel)                               AS claims_paid_before_cancel,
       round(AVG(f.days_since_last_claim), 1)                  AS avg_days_claim_to_cancel,
       round(100 * SUM(f.refund) / SUM(SUM(f.refund)) OVER (PARTITION BY f.line_of_business), 1) AS pct_of_line_refunds
FROM flagged AS f
GROUP BY f.line_of_business, f.channel, 3
ORDER BY f.line_of_business, 3 DESC, 5 DESC;
