-- =====================================================================================================================
-- 2025년 민원 처리기한 준수, 보상팀·담당자 직무별(레이크하우스)
--
-- 목적      12월 판 처리기한 점검(KMCLM01의 CLM.COMPLAINT)은 민원 유형별로 답했다. Ronan 보상총괄은 그 뒤를
--           물었다. 소비자보호규정의 두 기한(5영업일 안에 서면 접수 확인, 40영업일 안에 해결 또는 사유 설명)을
--           넘긴 민원은 어느 보상팀, 어느 직무의 담당자에게 있는가? 민원, 관련 사고, 사고의 팀, 담당자 직무가
--           이미 정합화된 레이크하우스에서 답하고, 규정이 주시하라고 요구하는 취약 금융소비자 표시를 더한다.
-- 작성자    Róisín Kehoe, 준법감시 분석 담당(Eimear Gaskin 준법감시인 요청)
-- 작성일    2026-01-19
-- 서버      KMDW01 (Delta 기반 Spark SQL), 카탈로그 kmdw01
-- 원천      silver.complaint(민원), silver.claim(사고), silver.employee(가명처리: 직무와 직급만, 이름 없음),
--           silver.customer(취약 금융소비자 표시)
-- 적재 대상 없음
--
-- 분석 질문  접수 확인과 최종 회신 기한을 넘기는 보상팀과 담당자 직무는 어디이며, 취약 금융소비자의 민원은 더
--           늦게 처리되는가?
--
-- 규칙      - 달력과 기한 계산은 12월 점검과 같다. 영업일은 월~금에서 아일랜드 공휴일을 뺀 날(성금요일은
--             영업일), 기한은 접수 다음 영업일부터 세며, 접수일은 received_date 당일 또는 그 전 마지막 영업일.
--           - 위반: 처리일이 기한보다 늦거나, 처리일이 없고 기준일(2026-01-16) 현재 기한이 지난 경우. 처리일이
--             없고 기한이 남은 건은 진행 중으로 보고 비율에서 뺀다.
--           - 팀과 직무: 사고의 claims_team과 그 담당자의 현재 business_function. 사고가 아니라 계약에 관한
--             민원은 팀 '(no claim)'으로 보인다.
--           - 합계는 CLM.COMPLAINT 기준 12월 점검(2025년 접수 민원)과 맞아야 한다. 차이가 나면 레이크하우스
--             적재 누락이므로 Shane Mullarkey에게 넘긴다.
--
-- 변경 이력
--   2025-12-01  RK  KMCLM01 기준 유형·월별 판(2025년 민원 처리기한 준수).
--   2026-01-19  RK  이 판: 보상팀·담당자 직무별. 취약 금융소비자 분리.
--
-- 유의사항  팀은 민원 접수 당시가 아니라 지금의 사고 팀이다. 폭풍 전담반 사고는 4월 30일 이후 일반팀으로
--           옮겨져 그쪽에 잡힌다. silver.employee는 직원마다 직무를 하나(현재 직무)만 갖는다.
--           개인정보: 이름과 연락처는 쓰지 않는다. silver.employee와 silver.customer는 가명처리되어 있고 결과는
--           팀·직무별 건수다. 취약 금융소비자 표시는 규정이 요구하는 대로 서비스 수준 비교에만 쓴다. 처리 근거는
--           GDPR 제6조 제1항 (c)호.
-- =====================================================================================================================

WITH cal AS (
    SELECT explode(sequence(DATE'2025-01-01', DATE'2026-03-31', INTERVAL 1 DAY)) AS d
),
holiday AS (
    SELECT h.d
    FROM VALUES (DATE'2025-01-01'), (DATE'2025-02-03'), (DATE'2025-03-17'), (DATE'2025-04-21'), (DATE'2025-05-05'),
                (DATE'2025-06-02'), (DATE'2025-08-04'), (DATE'2025-10-27'), (DATE'2025-12-25'), (DATE'2025-12-26'),
                (DATE'2026-01-01'), (DATE'2026-02-02'), (DATE'2026-03-17') AS h(d)
),
bday AS (
    SELECT c.d, row_number() OVER (ORDER BY c.d) AS bd_no
    FROM cal AS c
    LEFT ANTI JOIN holiday AS h ON h.d = c.d
    WHERE dayofweek(c.d) BETWEEN 2 AND 6
),
received AS (
    SELECT k.complaint_reference, max(b.bd_no) AS start_bd
    FROM silver.complaint AS k
    INNER JOIN bday AS b ON b.d <= k.received_date
    WHERE k.received_date BETWEEN DATE'2025-01-01' AND DATE'2025-12-31'
    GROUP BY k.complaint_reference
),
tested AS (
    SELECT k.complaint_reference,
           coalesce(c.claims_team, '(no claim)')                         AS claims_team,
           coalesce(e.business_function, CASE WHEN c.claim_number IS NULL THEN '(no claim)'
                                              ELSE '(handler unknown)' END) AS handler_function,
           coalesce(cu.vulnerable_flag, false)                           AS vulnerable,
           datediff(k.final_response_date, k.received_date)              AS days_to_final,
           CASE WHEN k.acknowledged_date > a5.d THEN 'BREACH'
                WHEN k.acknowledged_date IS NULL AND a5.d < DATE'2026-01-16' THEN 'BREACH'
                WHEN k.acknowledged_date IS NULL THEN 'PENDING' ELSE 'MET' END AS ack_result,
           CASE WHEN k.final_response_date > a40.d THEN 'BREACH'
                WHEN k.final_response_date IS NULL AND a40.d < DATE'2026-01-16' THEN 'BREACH'
                WHEN k.final_response_date IS NULL THEN 'PENDING' ELSE 'MET' END AS final_result
    FROM silver.complaint AS k
    INNER JOIN received AS r ON r.complaint_reference = k.complaint_reference
    LEFT JOIN bday AS a5 ON a5.bd_no = r.start_bd + 5
    LEFT JOIN bday AS a40 ON a40.bd_no = r.start_bd + 40
    LEFT JOIN silver.claim AS c ON c.claim_number = k.claim_number
    LEFT JOIN silver.employee AS e ON e.employee_id = c.handler_id
    LEFT JOIN silver.customer AS cu ON cu.customer_id = k.customer_id
)
SELECT t.claims_team,
       t.handler_function,
       count(*)                                                                             AS received,
       count_if(t.ack_result = 'BREACH')                                                    AS ack_breaches,
       round(100.0 * count_if(t.ack_result = 'BREACH') / nullif(count_if(t.ack_result <> 'PENDING'), 0), 1)
                                                                                            AS ack_breach_pct,
       count_if(t.final_result = 'BREACH')                                                  AS final_breaches,
       round(100.0 * count_if(t.final_result = 'BREACH') / nullif(count_if(t.final_result <> 'PENDING'), 0), 1)
                                                                                            AS final_breach_pct,
       percentile_approx(t.days_to_final, 0.5)                                              AS median_days_to_final,
       count_if(t.vulnerable)                                                               AS from_vulnerable,
       count_if(t.vulnerable AND t.final_result = 'BREACH')                                 AS vulnerable_final_breaches,
       count_if(t.final_result = 'PENDING')                                                 AS still_open
FROM tested AS t
GROUP BY ROLLUP (t.claims_team, t.handler_function)
ORDER BY t.claims_team NULLS LAST, t.handler_function NULLS LAST;
