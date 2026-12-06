-- =====================================================================================================================
-- Kestrelmoor 레이크하우스(KMDW01): 보종·보상팀별 접수 후 30일·90일·365일 이내 종결률
--
-- 목적      보종, 보상팀, 접수 반기별 처리 속도와 담당자의 근무지·근속기간. 2025년 9월 코크 보상조직 개편 이후의
--           지급 패턴을 준비금 검토에서 논의하기 위한 자료다. 종결이 빨라지면 지급 진전이 앞당겨져, 과거 연도로 산출한
--           지급 기준 체인래더 진전계수가 너무 높아진다.
-- 작성자    Niamh Cleary, 계리 분석 담당(Dr Padraig Lennon 계리책임자 요청)
-- 작성일    2025-12-04
-- 서버      KMDW01 (Delta 기반 Spark SQL), 계리 워크스페이스
-- 원천      silver.claim(사고 기본), silver.employee(직원, 가명처리: 근무지·직급·입사일만 있고 이름 없음)
--
-- 분석 질문  난이도별 팀 체계(간이처리 FST, 일반 COR, 고액·복합 CLL, 소송 LIT)로 바꾼 뒤 의도대로 단순 사고는 빨라지고
--           복잡한 사고는 느려졌는가, 그리고 얼마나 달라졌는가. Michelle Kearns 센터장의 운영 대시보드는 월별 종결
--           건수를 세지만, 준비금 산출에는 경과기간별 종결률이 필요하다.
--
-- 방법      - N일 이내 종결률은 N일이 지난 사고만 센다. 11월 1일 접수 사고는 11월 30일까지 90일 이내에 종결될 수
--             없는데, 이를 미종결로 세면 최근 접수분이 모두 느려 보인다. 그래서 비율마다 분모가 따로 있다.
--           - 종결: closed_date가 있고 상태가 CL. 재개 사고(RO)는 개별추산액이 되살아났으므로 첫 종결을 종결로 보지
--             않는다.
--           - 접수 시점의 담당자 근속기간을 silver.employee.hire_date로 구해 세 구간으로 나눈다.
--           - 폭풍 전담반(STM)이 맡은 폭풍 페닉(Storm Fennick) 사고는 별도 팀으로 표시. 전담반은 4월에 해산.
--
-- 변경 이력
--   2025-10-21  NC  최초 작성. 보종별 30일·90일 이내 종결.
--   2025-12-04  NC  팀·반기별 집계, 365일, 담당자 근무지·근속 구간, 경과기간에 따른 중도절단 처리 추가.
--
-- 유의사항  9월에 팀을 옮긴 사고는 새 팀으로 잡히므로, 2025년 상반기 COR·CLL 접수분에는 처리 기간 대부분을 옛
--           체계에서 보낸 사고가 섞여 있다. 상반기 행은 혼합 집단으로 읽는다. 담당자는 최초 담당자가 아니라 현재
--           담당자다.
-- =====================================================================================================================

WITH claims AS (
    SELECT c.claim_number,
           c.line_of_business,
           c.claims_team,
           concat(CAST(year(c.notification_date) AS STRING),
                  CASE WHEN month(c.notification_date) <= 6 THEN ' H1' ELSE ' H2' END)   AS notification_half,
           e.location_code                                                              AS handler_office,
           CASE WHEN months_between(c.notification_date, e.hire_date) < 12 THEN 'Under 1 year'
                WHEN months_between(c.notification_date, e.hire_date) < 36 THEN '1 to 3 years'
                ELSE 'Over 3 years' END                                                 AS handler_service,
           datediff(DATE '2025-11-30', c.notification_date)                             AS age_days,
           CASE WHEN c.status = 'CL' AND c.closed_date IS NOT NULL
                THEN datediff(c.closed_date, c.notification_date) END                   AS days_to_close
    FROM silver.claim AS c
    LEFT JOIN silver.employee AS e
      ON e.employee_id = c.handler_id
    WHERE c.notification_date >= DATE '2024-01-01'
      AND c.notification_date <= DATE '2025-11-30'
)
SELECT line_of_business,
       claims_team,
       notification_half,
       COUNT(*)                                                                         AS claims_notified,
       ROUND(SUM(CASE WHEN age_days >= 30 AND days_to_close <= 30 THEN 1 ELSE 0 END)
             / NULLIF(SUM(CASE WHEN age_days >= 30 THEN 1 ELSE 0 END), 0), 4)          AS closed_within_30_days,
       ROUND(SUM(CASE WHEN age_days >= 90 AND days_to_close <= 90 THEN 1 ELSE 0 END)
             / NULLIF(SUM(CASE WHEN age_days >= 90 THEN 1 ELSE 0 END), 0), 4)          AS closed_within_90_days,
       ROUND(SUM(CASE WHEN age_days >= 365 AND days_to_close <= 365 THEN 1 ELSE 0 END)
             / NULLIF(SUM(CASE WHEN age_days >= 365 THEN 1 ELSE 0 END), 0), 4)         AS closed_within_365_days,
       SUM(CASE WHEN age_days >= 365 THEN 1 ELSE 0 END)                                 AS claims_old_enough_for_365,
       percentile_approx(days_to_close, 0.5)                                            AS median_days_to_close_closed_only,
       ROUND(AVG(CASE WHEN handler_office = 'ORK' THEN 1.0 ELSE 0.0 END), 4)             AS share_handled_in_cork,
       ROUND(AVG(CASE WHEN handler_service = 'Under 1 year' THEN 1.0 ELSE 0.0 END), 4)   AS share_new_handlers
FROM claims
GROUP BY line_of_business, claims_team, notification_half
ORDER BY line_of_business, claims_team, notification_half;

-- 조직 개편 전후를 담당자 근무지·근속기간별로 비교. 차이가 새 팀 체계 때문인지, 간이처리팀을 코크의 신규
-- 입사자로 채웠기 때문인지 가린다. 9월 이후 접수분은 경과기간이 짧아 30일 이내 종결만 본다.
SELECT c.line_of_business,
       c.claims_team,
       CASE WHEN c.notification_date >= DATE '2025-09-01' THEN 'After restructuring' ELSE 'Before restructuring' END AS structure,
       e.location_code                                                                   AS handler_office,
       CASE WHEN months_between(c.notification_date, e.hire_date) < 12 THEN 'Under 1 year'
            WHEN months_between(c.notification_date, e.hire_date) < 36 THEN '1 to 3 years'
            ELSE 'Over 3 years' END                                                      AS handler_service,
       COUNT(DISTINCT e.employee_id)                                                     AS handlers,
       COUNT(*)                                                                          AS claims,
       ROUND(AVG(CASE WHEN c.status = 'CL' AND datediff(c.closed_date, c.notification_date) <= 30 THEN 1.0 ELSE 0.0 END), 4)
                                                                                         AS closed_within_30_days
FROM silver.claim AS c
JOIN silver.employee AS e
  ON e.employee_id = c.handler_id
WHERE c.notification_date >= DATE '2025-06-01'
  AND c.notification_date <= DATE '2025-10-31'
  AND c.line_of_business IN ('MOT', 'HHD')
GROUP BY c.line_of_business, c.claims_team,
         CASE WHEN c.notification_date >= DATE '2025-09-01' THEN 'After restructuring' ELSE 'Before restructuring' END,
         e.location_code,
         CASE WHEN months_between(c.notification_date, e.hire_date) < 12 THEN 'Under 1 year'
              WHEN months_between(c.notification_date, e.hire_date) < 36 THEN '1 to 3 years'
              ELSE 'Over 3 years' END
HAVING COUNT(*) >= 50
ORDER BY c.line_of_business, c.claims_team, structure, handler_office, handler_service;
