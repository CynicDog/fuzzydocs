-- =====================================================================================================================
-- 입사 1년 안에 퇴사한 직원: 부문별·입사분기별(2024년·2025년 입사자)
--
-- 목적      퇴직 면담에서 보상·영업 부문의 인력 유출 구간으로 지목된 입사 1년 내 퇴사 현황. 부문별로 분기마다
--           입사자 중 12개월 안에 퇴사한 인원, 그중 6개월 수습 기간 안에 퇴사한 인원, 재직 유지 비율을 낸다.
--           이어서 입사 당시 직급·근무지별로 본다. 채용 업무 점검과 2026년 신규 입사자 적응 지원 계획용.
-- 작성자    Orlaith Breen, 인사 분석 담당(Gráinne Hollis 인사총괄 요청)
-- 작성일    2026-01-21
-- 서버      KMHR01 (SQL Server), 데이터베이스 KMHR, 스키마 hr
-- 원천      hr.EMPLOYEE(직원: 입·퇴사일, 소속, 근무지), hr.POSITION(직위: 입사 당시 직급), hr.ORG_UNIT(조직: 부문)
-- 적재 대상 없음
--
-- 분석 질문  입사 첫해에 신규 입사자를 잃는 부문과 입사분기는 어디인가. 수습 기간 중인가, 수습 이후인가.
--
-- 규칙      - 입사 집단: HIRE_DATE가 2024년 또는 2025년인 직원, 역년 분기별. 같은 사번으로 재입사한 직원은
--             EMPLOYEE에 마지막 HIRE_DATE만 남으므로 그 분기 집단에 넣는다.
--           - 1년 내 퇴사자: LEAVE_DATE가 HIRE_DATE의 1주년 전인 직원. 수습 중 퇴사자: 입사 후 6개월이 되기 전.
--           - @as_at 시점에 12개월이 지나지 않은 집단은 진행 중(open)으로 표시한다. 이 집단의 비율은 앞으로
--             오르기만 하므로 보고 자료에서는 회색으로 표시한다.
--           - 입사 당시 직급: VALID_FROM이 가장 이른 POSITION 행.
--
-- 변경 이력
--   2025-05-19  OB  최초 작성. 2024년 입사자만, 부문별.
--   2025-10-13  OB  수습 기간 구분 추가. 폭풍 전담반 채용분(보상, 2025년 2월)을 별도 집단으로 볼 수 있게 함.
--   2026-01-21  OB  2025년 입사 집단 추가. 진행 중 집단 표시. 2번 쿼리에 입사 당시 직급·근무지별 집계 추가.
--
-- 유의사항  KMHR01에는 퇴사 사유가 없어 수습 중 해고와 자진 퇴사를 나눌 수 없다. 코크 보상 조직 개편 때의 희망퇴직
--           9명은 모두 근속이 길어 여기에는 나오지 않는다.
--           개인정보: 사번을 키로 고용 기간, 소속, 근무지, 직급만 읽고 결과는 인원수로만 낸다(GDPR 제5조 제1항
--           (c)호, 제6조 제1항 (f)호 인력 계획). 퇴사자가 5명 미만인 셀은 인사팀 밖에 인용하지 않는다.
-- =====================================================================================================================

DECLARE @as_at DATE = '2025-12-31';

-- 1. 부문별·입사분기별
WITH hire_position AS (
    SELECT p.EMP_NO, p.GRADE_CD,
           ROW_NUMBER() OVER (PARTITION BY p.EMP_NO ORDER BY p.VALID_FROM ASC) AS rn
    FROM hr.POSITION AS p
),
cohort AS (
    SELECT e.EMP_NO,
           ISNULL(ou.FUNCTION_NAME, N'Unassigned')                                          AS function_name,
           CONCAT(YEAR(e.HIRE_DATE), '-Q', DATEPART(QUARTER, e.HIRE_DATE))                  AS hire_quarter,
           e.LOCATION_CD,
           hp.GRADE_CD                                                                      AS grade_at_hire,
           CASE WHEN e.LEAVE_DATE < DATEADD(MONTH, 6, e.HIRE_DATE) THEN 1 ELSE 0 END        AS left_in_probation,
           CASE WHEN e.LEAVE_DATE < DATEADD(YEAR, 1, e.HIRE_DATE) THEN 1 ELSE 0 END         AS left_in_first_year,
           CASE WHEN DATEADD(YEAR, 1, e.HIRE_DATE) > @as_at THEN 1 ELSE 0 END               AS year_open
    FROM hr.EMPLOYEE AS e
    LEFT JOIN hr.ORG_UNIT AS ou ON ou.ORG_UNIT_CD = e.ORG_UNIT_CD
    LEFT JOIN hire_position AS hp ON hp.EMP_NO = e.EMP_NO AND hp.rn = 1
    WHERE e.HIRE_DATE BETWEEN '2024-01-01' AND @as_at
)
SELECT c.function_name,
       c.hire_quarter,
       COUNT(*)                                                                         AS hires,
       SUM(c.left_in_probation)                                                         AS left_in_probation,
       SUM(c.left_in_first_year) - SUM(c.left_in_probation)                             AS left_months_7_to_12,
       SUM(c.left_in_first_year)                                                        AS left_in_first_year,
       CAST(100.0 * SUM(c.left_in_first_year) / COUNT(*) AS DECIMAL(5, 1))              AS first_year_attrition_pct,
       CAST(100.0 - 100.0 * SUM(c.left_in_first_year) / COUNT(*) AS DECIMAL(5, 1))      AS retained_pct,
       CASE WHEN MAX(c.year_open) = 1 THEN 'open' ELSE 'complete' END                   AS cohort_status
FROM cohort AS c
GROUP BY c.function_name, c.hire_quarter
ORDER BY c.function_name, c.hire_quarter;

-- 2. 12개월이 지난 집단만(@as_at 1년 전까지 입사): 입사 당시 직급·근무지별
WITH hire_position AS (
    SELECT p.EMP_NO, p.GRADE_CD,
           ROW_NUMBER() OVER (PARTITION BY p.EMP_NO ORDER BY p.VALID_FROM ASC) AS rn
    FROM hr.POSITION AS p
)
SELECT ISNULL(ou.FUNCTION_NAME, N'Unassigned')                                          AS function_name,
       ISNULL(hp.GRADE_CD, 'N/K')                                                       AS grade_at_hire,
       CASE e.LOCATION_CD WHEN 'DUB' THEN 'Dublin' WHEN 'ORK' THEN 'Cork'
                          WHEN 'RTM' THEN 'Rotterdam' ELSE 'Other' END                  AS location,
       COUNT(*)                                                                         AS hires,
       SUM(CASE WHEN e.LEAVE_DATE < DATEADD(YEAR, 1, e.HIRE_DATE) THEN 1 ELSE 0 END)    AS left_in_first_year,
       CAST(100.0 * SUM(CASE WHEN e.LEAVE_DATE < DATEADD(YEAR, 1, e.HIRE_DATE) THEN 1 ELSE 0 END)
            / COUNT(*) AS DECIMAL(5, 1))                                                AS first_year_attrition_pct,
       AVG(CASE WHEN e.LEAVE_DATE < DATEADD(YEAR, 1, e.HIRE_DATE)
                THEN DATEDIFF(DAY, e.HIRE_DATE, e.LEAVE_DATE) END)                      AS avg_days_served_by_leavers
FROM hr.EMPLOYEE AS e
LEFT JOIN hr.ORG_UNIT AS ou ON ou.ORG_UNIT_CD = e.ORG_UNIT_CD
LEFT JOIN hire_position AS hp ON hp.EMP_NO = e.EMP_NO AND hp.rn = 1
WHERE e.HIRE_DATE BETWEEN '2024-01-01' AND DATEADD(YEAR, -1, @as_at)
GROUP BY ou.FUNCTION_NAME, ISNULL(hp.GRADE_CD, 'N/K'), e.LOCATION_CD
HAVING COUNT(*) >= 5
ORDER BY first_year_attrition_pct DESC, hires DESC;
