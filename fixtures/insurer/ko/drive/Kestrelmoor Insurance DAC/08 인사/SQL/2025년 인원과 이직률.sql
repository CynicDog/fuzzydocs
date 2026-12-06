-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: 2025년 인원과 이직률, 부문별·근무지별
--
-- 목적      2025년 인력 현황 보고서의 근거 수치. 2025년 12월 31일 현재 부문별·근무지별(더블린, 코크, 로테르담)
--           인원과 FTE, 2025년 입사자와 퇴사자, 두 가지 기준의 이직률(퇴사자 ÷ 연말 인원, 퇴사자 ÷ 12개
--           월말 인원의 평균).
-- 작성자    Rachel Dempsey, 인사 분석 담당(Gráinne Hollis 인사총괄 요청)
-- 작성일    2026-01-15
-- 서버      KMHR01 (SQL Server), 데이터베이스 KMHR, 스키마 hr
-- 원천      hr.EMPLOYEE(직원), hr.POSITION(직위: 각 시점에 유효한 행), hr.ORG_UNIT(조직)
-- 적재 대상 없음. 집계값만 낸다.
--
-- 개인정보
--   이 보고서에 필요한 직원 정보는 입사일과 퇴사일, 근무지, 소속, FTE뿐이다. 이 컬럼들과 조인 키인 사번만 읽는다.
--   이름, PPS 번호, 생년월일, 성별, 집 주소, 개인 이메일, 급여 계좌, 급여, 결근 정보는 읽지 않는다. 한 사람에
--   관한 행은 쿼리 밖으로 나가지 않고 모든 결과는 인원수다. GDPR 제5조 제1항 (c)호의 최소처리 원칙에 따른
--   것이며, 이 스크립트를 위 컬럼을 읽을 수 없는 HR_REPORTING 역할로 돌리는 이유도 여기에 있다.
--   결과는 인사총괄에게만 가므로 셀을 가리지 않는다. 다만 5명 미만인 셀(예: 인사 부문 퇴사자)은 특정인을
--   가리킬 수 있으므로 근무지 단위로는 인사팀 밖에 인용하지 않는다.
--
-- 규칙      - 특정일 현재 인원: 그날 또는 그 전에 입사하고 퇴사하지 않은 직원. LEAVE_DATE는 마지막 근무일이므로
--             마지막 근무일이 12월 31일인 직원은 2025년 퇴사자이며 연말 인원에 들지 않는다.
--           - 부문: 소속 조직의 hr.ORG_UNIT.FUNCTION_NAME. EMPLOYEE에는 현재 소속만 있으므로 퇴사자는 퇴사 당시
--             소속으로, 부서 이동자는 현재 소속으로 센다.
--           - FTE: 해당일 또는 그 전의 VALID_FROM 중 가장 늦은 hr.POSITION 행.
--           - 퇴사자에는 코크 보상 조직 개편 때의 희망퇴직 9명이 포함된다. KMHR01에는 퇴사 사유가 없어 여기서는
--             따로 가를 수 없다(구조조정 협의 파일 참조).
--
-- 변경 이력
--   2025-01-14  RD  2024년용 최초 작성. 급여 추출 파일 기준 인원만.
--   2025-07-10  RD  KMHR01 직접 조회로 전환. FTE는 POSITION에서. 개인정보 컬럼은 읽지 않도록 정리.
--   2026-01-15  RD  2025년분: 12개 월말 인원의 평균 인원, 두 가지 기준의 이직률.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @year_start DATE = DATEFROMPARTS(2025, 1, 1);
DECLARE @year_end   DATE = DATEFROMPARTS(2025, 12, 31);

-- 1. 보고서에 필요한 직원 정보만 추린다.
DROP TABLE IF EXISTS #emp;
SELECT e.EMP_NO, e.HIRE_DATE, e.LEAVE_DATE, e.ORG_UNIT_CD,
       CASE e.LOCATION_CD WHEN 'DUB' THEN 'Dublin' WHEN 'ORK' THEN 'Cork' WHEN 'RTM' THEN 'Rotterdam'
                          ELSE 'Other' END AS location,
       ISNULL(ou.FUNCTION_NAME, 'Unassigned') AS function_name
INTO #emp
FROM hr.EMPLOYEE AS e
LEFT JOIN hr.ORG_UNIT AS ou ON ou.ORG_UNIT_CD = e.ORG_UNIT_CD
WHERE e.HIRE_DATE <= @year_end
  AND (e.LEAVE_DATE IS NULL OR e.LEAVE_DATE >= DATEADD(DAY, -1, @year_start));

-- 2. 2025년 각 월말 인원(평균 인원용)과 기초일인 2024년 12월 31일 인원.
DROP TABLE IF EXISTS #month_end_headcount;
SELECT me.month_end, e.function_name, e.location, COUNT(*) AS headcount
INTO #month_end_headcount
FROM (VALUES (0), (1), (2), (3), (4), (5), (6), (7), (8), (9), (10), (11), (12)) AS n (months_after)
CROSS APPLY (SELECT EOMONTH(DATEADD(MONTH, n.months_after - 1, @year_start)) AS month_end) AS me
JOIN #emp AS e ON e.HIRE_DATE <= me.month_end AND (e.LEAVE_DATE IS NULL OR e.LEAVE_DATE > me.month_end)
GROUP BY me.month_end, e.function_name, e.location;

-- 3. 부문별·근무지별 연말 인원과 FTE, 입사자, 퇴사자, 평균 인원, 이직률.
WITH year_end AS (
    SELECT e.function_name, e.location, COUNT(*) AS headcount, SUM(p.FTE) AS fte
    FROM #emp AS e
    CROSS APPLY (SELECT TOP (1) pos.FTE
                 FROM hr.POSITION AS pos
                 WHERE pos.EMP_NO = e.EMP_NO AND pos.VALID_FROM <= @year_end
                 ORDER BY pos.VALID_FROM DESC) AS p
    WHERE e.LEAVE_DATE IS NULL OR e.LEAVE_DATE > @year_end
    GROUP BY e.function_name, e.location
), movements AS (
    SELECT function_name, location,
           SUM(CASE WHEN HIRE_DATE BETWEEN @year_start AND @year_end THEN 1 ELSE 0 END)  AS hires,
           SUM(CASE WHEN LEAVE_DATE BETWEEN @year_start AND @year_end THEN 1 ELSE 0 END) AS leavers
    FROM #emp
    GROUP BY function_name, location
), average AS (
    SELECT function_name, location, SUM(headcount) / 12.0 AS average_headcount
    FROM #month_end_headcount
    WHERE month_end BETWEEN @year_start AND @year_end
    GROUP BY function_name, location
), cell AS (
    SELECT COALESCE(y.function_name, m.function_name) AS function_name,
           COALESCE(y.location, m.location)           AS location,
           ISNULL(y.headcount, 0) AS headcount, ISNULL(y.fte, 0) AS fte,
           ISNULL(m.hires, 0) AS hires, ISNULL(m.leavers, 0) AS leavers,
           ISNULL(a.average_headcount, 0) AS average_headcount
    FROM year_end AS y
    FULL JOIN movements AS m ON m.function_name = y.function_name AND m.location = y.location
    LEFT JOIN average AS a
      ON a.function_name = COALESCE(y.function_name, m.function_name) AND a.location = COALESCE(y.location, m.location)
)
SELECT ISNULL(function_name, 'All functions') AS function_name,
       ISNULL(location, 'All locations')      AS location,
       SUM(headcount) AS headcount_31_dec, SUM(fte) AS fte_31_dec,
       SUM(hires) AS hires_2025, SUM(leavers) AS leavers_2025,
       CAST(SUM(average_headcount) AS DECIMAL(9, 1)) AS average_headcount,
       CAST(100.0 * SUM(leavers) / NULLIF(SUM(headcount), 0) AS DECIMAL(5, 1))         AS turnover_on_year_end_pct,
       CAST(100.0 * SUM(leavers) / NULLIF(SUM(average_headcount), 0) AS DECIMAL(5, 1)) AS turnover_on_average_pct
FROM cell
GROUP BY GROUPING SETS ((function_name, location), (function_name), ())
ORDER BY GROUPING(function_name), function_name, GROUPING(location), location;

-- 4. 회사 전체 기초·기말 인원 대사: 기초 인원 + 입사자 - 퇴사자 = 기말 인원. 차이가 나면 입사일이 퇴사일보다
--    늦은 기록이 있거나, 퇴사자가 같은 사번으로 재입사한 경우다.
SELECT o.opening, mv.hires, mv.leavers, c.closing, o.opening + mv.hires - mv.leavers - c.closing AS break_count
FROM (SELECT SUM(headcount) AS opening FROM #month_end_headcount WHERE month_end = DATEADD(DAY, -1, @year_start)) AS o
CROSS JOIN (SELECT SUM(headcount) AS closing FROM #month_end_headcount WHERE month_end = @year_end) AS c
CROSS JOIN (SELECT SUM(CASE WHEN HIRE_DATE >= @year_start THEN 1 ELSE 0 END) AS hires,
                   SUM(CASE WHEN LEAVE_DATE BETWEEN @year_start AND @year_end THEN 1 ELSE 0 END) AS leavers
            FROM #emp) AS mv;
