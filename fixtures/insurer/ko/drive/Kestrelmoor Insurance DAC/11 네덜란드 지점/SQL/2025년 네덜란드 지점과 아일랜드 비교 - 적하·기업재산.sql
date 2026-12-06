-- =====================================================================================================================
-- 2025년 네덜란드 지점과 아일랜드 비교: 적하보험과 기업재산보험의 보험료, 사고, 로테르담항 컨테이너 화재
--
-- 목적      Joost Verhagen 지점장이 대표이사에게 올리는 지점 실적 보고(2026년 2월)용. 지점의 두 보종을 더블린에서 인수한
--           같은 보종과 원수·보유 기준으로 비교하고, 8월 발하번 컨테이너 화재는 별도 행으로 보여 화재를 뺀 한 해의
--           모습을 보고서에 쓸 수 있게 한다. 적하보험 비례재보험(쿼터셰어, MQS-2025)과 기업재산보험 위험당 특약
--           (PRX-2025)은 silver.ri_recovery에서 사고 단위로 읽어 사고 금액의 재보험 회수 예정액과 맞춰 본다.
-- 작성자    Sander Kuijpers, 로테르담 지점 분석 담당(Joost Verhagen 지점장 요청)
-- 작성일    2026-01-16
-- 서버      KMDW01 (Delta 기반 Spark SQL), 읽기 전용
-- 원천      silver.policy(계약), silver.broker(중개사), silver.claim(사고), silver.claim_financial(사고별 금액),
--           silver.ri_recovery(재보험 회수)
--
-- 분석 질문  화재를 빼면 지점 계약이 같은 보종의 아일랜드 계약보다 나은가 못한가, 그리고 화재 손해 중 얼마를 비례재보험이
--           가져갔는가.
--
-- 변경 이력
--   2025-09-08  SK  화재 직후 최초 작성: 적하보험 사고와 재보험 회수만, 지점만.
--   2025-11-10  SK  아일랜드 병기, 기업재산보험 추가, 해당 연도 개시 보험기간 기준 원수보험료.
--   2026-01-16  SK  연말 실행. 사고를 화재와 기타로 구분, 재보험자 통지 회수액과 계상한 회수 예정액 비교, 보유 손해율.
--
-- 유의사항  - silver.policy에는 지점 구분이 없다. 보험기간의 지점은 중개사의 국가로 정한다. 지점 계약은 모두 네덜란드
--             중개사 계약이고, 아일랜드의 기업재산보험은 모두 아일랜드 중개사 계약이기 때문이다. 사고에는
--             자체 지점 값(silver.claim.branch)이 있다. 보험기간과 지점이 다른 사고는 불일치 건수로 집계하며 0이어야
--             한다.
--           - 원수보험료는 2025년 개시 보험기간 기준, 사고는 2025년 사고일 기준이며 발생손해액은 12월 31일 기준이다.
--             적하보험은 매월 보더로로 신고되므로 원수보험료가 사고보다 한 달 늦게 잡힌다.
--           - 보유 = 발생손해액 - 재보험 회수 예정액. 회수액(collected)은 재보험자가 실제로 지급한 금액이다.
-- =====================================================================================================================

WITH term AS (
    SELECT p.policy_number, p.term_seq, p.line_of_business, p.gross_written_premium, p.inception_date,
           CASE WHEN b.country_code = 'NL' THEN 'NL' ELSE 'IE' END   AS branch
    FROM silver.policy AS p
    JOIN silver.broker AS b
      ON b.broker_code = p.broker_code
    WHERE p.line_of_business IN ('MAR', 'COM')
),
written AS (
    SELECT t.branch, t.line_of_business, COUNT(*) AS terms, SUM(t.gross_written_premium) AS gwp
    FROM term AS t
    WHERE t.inception_date >= DATE'2025-01-01' AND t.inception_date < DATE'2026-01-01'
    GROUP BY t.branch, t.line_of_business
),
recoveries AS (
    SELECT rr.claim_number,
           SUM(rr.recovery_eur)                                    AS recovery_advised,
           SUM(rr.collected_eur)                                   AS recovery_collected,
           concat_ws(',', collect_set(rr.treaty_id))               AS treaties
    FROM silver.ri_recovery AS rr
    GROUP BY rr.claim_number
),
claims AS (
    SELECT t.branch, t.line_of_business,
           CASE WHEN c.event_code = 'RTM-CONTAINER-FIRE' THEN 'Container fire' ELSE 'Other claims' END AS claim_group,
           c.claim_number,
           c.branch <> t.branch                                    AS branch_mismatch,
           f.incurred, f.paid_to_date, f.ri_recoverable,
           COALESCE(r.recovery_advised, 0)                         AS recovery_advised,
           COALESCE(r.recovery_collected, 0)                       AS recovery_collected
    FROM silver.claim AS c
    JOIN term AS t
      ON t.policy_number = c.policy_number
     AND t.term_seq = c.term_seq
    JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date = DATE'2025-12-31'
    LEFT JOIN recoveries AS r
      ON r.claim_number = c.claim_number
    WHERE c.occurrence_date >= DATE'2025-01-01' AND c.occurrence_date < DATE'2026-01-01'
)
SELECT cl.branch,
       cl.line_of_business,
       COALESCE(cl.claim_group, 'All claims')                                      AS claim_group,
       MAX(w.terms)                                                                AS terms_written,
       MAX(w.gwp)                                                                  AS gwp,
       COUNT(*)                                                                    AS claims,
       SUM(cl.incurred)                                                            AS gross_incurred,
       SUM(cl.paid_to_date)                                                        AS paid,
       SUM(cl.ri_recoverable)                                                      AS ri_recoverable_booked,
       SUM(cl.recovery_advised)                                                    AS ri_recovery_advised,
       SUM(cl.recovery_collected)                                                  AS ri_recovery_collected,
       SUM(cl.incurred) - SUM(cl.ri_recoverable)                                   AS net_incurred,
       round(100 * SUM(cl.incurred) / NULLIF(MAX(w.gwp), 0), 1)                    AS gross_loss_ratio_on_written_pct,
       round(100 * (SUM(cl.incurred) - SUM(cl.ri_recoverable)) / NULLIF(MAX(w.gwp), 0), 1) AS net_loss_ratio_on_written_pct,
       round(100 * SUM(cl.ri_recoverable) / NULLIF(SUM(cl.incurred), 0), 1)       AS ceded_share_pct,
       SUM(cl.ri_recoverable) - SUM(cl.recovery_advised)                           AS recoverable_not_advised,
       SUM(CASE WHEN cl.branch_mismatch THEN 1 ELSE 0 END)                         AS branch_mismatches
FROM claims AS cl
LEFT JOIN written AS w
  ON w.branch = cl.branch
 AND w.line_of_business = cl.line_of_business
GROUP BY GROUPING SETS ((cl.branch, cl.line_of_business, cl.claim_group), (cl.branch, cl.line_of_business))
ORDER BY cl.line_of_business, cl.branch DESC, 3;
