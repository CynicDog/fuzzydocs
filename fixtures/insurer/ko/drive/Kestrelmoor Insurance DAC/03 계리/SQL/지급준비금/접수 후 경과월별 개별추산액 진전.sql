-- =====================================================================================================================
-- Kestrelmoor 레이크하우스(KMDW01): 접수 후 경과월별 미결 사고 건당 평균 개별추산액
--
-- 목적      사고가 경과하면서 개별추산액이 어떻게 움직이는지 본다. 보종·접수연도별로 접수 후 각 경과월의 미결
--           사고 건당 평균 보험금·비용 추산액과, 그 평균을 접수 시점 평균으로 나눈 비율을 낸다. 비율이 오르면
--           접수 후 추산액을 증액한 것이고, 그 오름세가 접수연도마다 다르면 추산 관행이 바뀐 것이다. 발생
--           기준 체인래더는 이를 진전 패턴의 변화로 읽는다.
-- 작성자    Eoin Rafter, 선임 계리분석가(Dr Padraig Lennon 계리책임자 요청)
-- 작성일    2025-11-05
-- 서버      KMDW01 (Delta 기반 Spark SQL), 계리 작업공간
-- 원천      silver.claim(사고 기본), silver.claim_reserve_movement(추산액 변동)
--
-- 분석 질문  자동차 대인 추산액은 접수 때 낮게 잡고 변호사가 선임되면서 올린다. 9월에 난이도별 팀 체계로 바뀐
--           뒤 처음 몇 달의 추산액이 달라졌는가. 달라졌다면 2025년 발생손해액은 같은 경과 시점의 이전 연도와
--           기준이 다르므로, 자동차보험 첫 진전계수를 선택하기 전에 조정해야 한다.
--
-- 방법      - 월말 추산액은 추산액 유형(IN 보험금, EX 비용)별로 그날 이전 마지막 변동의 new_reserve. 해당 유형의
--             변동이 없는 사고는 그 유형의 추산액이 없다.
--           - 월말 미결: 그날까지 접수되었고 아직 종결되지 않은 사고(closed_date가 null이거나 이후). 재개 사고는
--             재개 변동 시점부터 미결로 보며, 상태 RO로 근사한다.
--           - 접수 후 경과월 0~36. 0개월은 접수월의 월말이다.
--           - 폭풍 페닉(Storm Fennick)은 제외한다. 폭풍 전담반이 건당 표준 금액으로 추산액을 잡았으므로
--             넣으면 2025년 가계성 재산보험 수치가 페닉에 묻힌다.
--
-- 변경 이력
--   2025-03-18  ER  최초 작성. 자동차보험만, 보험금 추산액만.
--   2025-11-05  ER  전 보종, 비용 추산액, 0개월 대비 비율 추가. 2025년 접수분을 2025년 9월 1일 보상조직 개편
--                   전후로 구분.
--
-- 유의사항  사고×경과월 격자가 크다(자동차보험만 약 400만 행). 대형 클러스터에서 돌린다. 접수일보다 앞선
--           날짜의 변동(입력 시 소급한 몇 건)은 접수 시점에 일어난 것으로 본다.
-- =====================================================================================================================

WITH claims AS (
    SELECT c.claim_number, c.line_of_business, c.notification_date, c.closed_date, c.status,
           CASE WHEN year(c.notification_date) < 2025 THEN CAST(year(c.notification_date) AS STRING)
                WHEN c.notification_date < DATE '2025-09-01' THEN '2025 Jan-Aug'
                ELSE '2025 Sep-Oct' END                                    AS notification_cohort
    FROM silver.claim AS c
    WHERE c.notification_date >= DATE '2022-01-01'
      AND c.notification_date <= DATE '2025-10-31'
      AND COALESCE(c.event_code, '') <> 'STORM-FENNICK'
),
grid AS (
    SELECT cl.claim_number, cl.line_of_business, cl.notification_cohort, k.months_since,
           last_day(add_months(cl.notification_date, k.months_since))     AS month_end
    FROM claims AS cl
    CROSS JOIN (SELECT explode(sequence(0, 36)) AS months_since) AS k
    WHERE last_day(add_months(cl.notification_date, k.months_since)) <= DATE '2025-10-31'
      AND (cl.closed_date IS NULL OR cl.closed_date > last_day(add_months(cl.notification_date, k.months_since))
           OR cl.status = 'RO')
),
reserve_at AS (
    SELECT g.claim_number, g.line_of_business, g.notification_cohort, g.months_since,
           m.reserve_type, m.new_reserve,
           row_number() OVER (PARTITION BY g.claim_number, g.months_since, m.reserve_type
                              ORDER BY m.movement_date DESC, m.movement_seq DESC)  AS latest
    FROM grid AS g
    JOIN silver.claim_reserve_movement AS m
      ON m.claim_number = g.claim_number
     AND m.movement_date <= g.month_end
),
per_claim AS (
    SELECT claim_number, line_of_business, notification_cohort, months_since,
           SUM(CASE WHEN reserve_type = 'IN' THEN new_reserve ELSE 0 END)  AS indemnity_reserve,
           SUM(CASE WHEN reserve_type = 'EX' THEN new_reserve ELSE 0 END)  AS expense_reserve
    FROM reserve_at
    WHERE latest = 1
    GROUP BY claim_number, line_of_business, notification_cohort, months_since
),
averages AS (
    SELECT line_of_business, notification_cohort, months_since,
           COUNT(*)                                                         AS open_claims,
           AVG(indemnity_reserve)                                           AS avg_indemnity_reserve,
           AVG(expense_reserve)                                             AS avg_expense_reserve,
           percentile_approx(indemnity_reserve, 0.9)                        AS p90_indemnity_reserve
    FROM per_claim
    GROUP BY line_of_business, notification_cohort, months_since
)
SELECT line_of_business,
       notification_cohort,
       months_since,
       open_claims,
       ROUND(avg_indemnity_reserve, 0)                                      AS avg_indemnity_reserve,
       ROUND(avg_expense_reserve, 0)                                        AS avg_expense_reserve,
       ROUND(p90_indemnity_reserve, 0)                                      AS p90_indemnity_reserve,
       -- 같은 코호트 안에서 해당 경과월 평균 / 접수 시점 평균: 추산액 증액 곡선
       ROUND(avg_indemnity_reserve
             / first_value(avg_indemnity_reserve) OVER (PARTITION BY line_of_business, notification_cohort
                                                        ORDER BY months_since), 3) AS ratio_to_month_0,
       ROUND(avg_indemnity_reserve
             / lag(avg_indemnity_reserve) OVER (PARTITION BY line_of_business, notification_cohort
                                                ORDER BY months_since) - 1, 4)     AS month_on_month_change
FROM averages
WHERE open_claims >= 30
ORDER BY line_of_business, notification_cohort, months_since;

-- 처음 3개월 동안 추산액이 움직이는 이유: 보종·코호트별 변동 사유 코드. 9월 이후 'INF'(새 정보)가 늘고
-- 'REV'(정기 점검)가 줄었다면 새 팀 체계가 의도한 대로다.
SELECT c.line_of_business,
       CASE WHEN c.notification_date < DATE '2025-09-01' THEN 'Before restructuring' ELSE 'After restructuring' END AS period,
       m.reason_code,
       COUNT(*)                                                             AS movements,
       ROUND(AVG(m.new_reserve - m.previous_reserve), 0)                    AS avg_change,
       ROUND(COUNT(*) / SUM(COUNT(*)) OVER (PARTITION BY c.line_of_business,
             CASE WHEN c.notification_date < DATE '2025-09-01' THEN 'Before restructuring' ELSE 'After restructuring' END), 4) AS share
FROM silver.claim AS c
JOIN silver.claim_reserve_movement AS m
  ON m.claim_number = c.claim_number
WHERE c.notification_date >= DATE '2025-03-01' AND c.notification_date <= DATE '2025-10-31'
  AND m.movement_date < add_months(c.notification_date, 3)
  AND m.reserve_type = 'IN'
GROUP BY c.line_of_business,
         CASE WHEN c.notification_date < DATE '2025-09-01' THEN 'Before restructuring' ELSE 'After restructuring' END,
         m.reason_code
ORDER BY c.line_of_business, period, movements DESC;
