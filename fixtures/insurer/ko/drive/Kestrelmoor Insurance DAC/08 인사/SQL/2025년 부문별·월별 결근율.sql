-- =====================================================================================================================
-- 2025년 부문별·월별 결근율: 결근으로 잃은 근무일수(병가, 그 밖의 계획 외 결근)
--
-- 목적      2025년 인력 현황 보고서와 직원 건강·복지 점검에 쓸 결근 수치. 부문별·월별로 근무 가능일수, 병가
--           일수, 그 밖의 계획 외 결근 일수와 각각의 비율. 일수만 집계하며 병가 사유는 읽지 않는다.
-- 작성자    Orlaith Breen, 인사 분석 담당(Gráinne Hollis 인사총괄 요청)
-- 작성일    2026-01-13
-- 서버      KMHR01 (SQL Server), 데이터베이스 KMHR, 스키마 hr
-- 원천      hr.ABSENCE(결근: EMP_NO, START_DATE, END_DATE, ABSENCE_TYPE), hr.EMPLOYEE(직원: 입·퇴사일, 소속),
--           hr.ORG_UNIT(조직: 부문)
-- 적재 대상 없음
--
-- 분석 질문  2025년 각 월에 부문마다 근무 가능일수의 몇 %를 결근으로 잃었는가. 보상 부문에 폭풍 전담반 운영
--           기간(2월~4월)과 코크 구조조정 협의 기간(9월~10월)의 영향이 나타나는가.
--
-- 규칙      - 근무일: 월~금요일 중 아일랜드 공휴일(아래에 2025년분 직접 입력)이 아닌 날. 요일은 월요일인
--             1900년 1월 1일부터의 경과 일수로 구하므로 SET DATEFIRST 설정에 영향받지 않는다.
--           - 근무 가능일수: 재직 기간(HIRE_DATE~LEAVE_DATE) 안의 근무일.
--           - 결근일: ABSENCE 행의 기간 안에 든 근무일(종료일이 없는 행은 연말까지). 한 사람의 같은 날에 행이
--             겹치면 1일로 세고, 병가가 다른 유형보다 우선한다.
--           - 병가: ABSENCE_TYPE이 SICK으로 시작하는 것(진단서 제출·미제출 모두). 그 밖의 계획 외 결근:
--             FORCE_MAJEURE, CARERS, UNPAID, COMPASSIONATE. 연차휴가와 법정 가족 관련 휴가(출산, 배우자 출산,
--             육아, 입양)는 이 지표의 결근이 아니므로 뺀다.
--           - 일수는 FTE로 가중하지 않는다. 단시간 근로자의 비근무 평일은 ABSENCE에 없으므로 단시간 근로자가
--             많은 부문은 결근율이 조금 낮게 나온다.
--
-- 변경 이력
--   2025-05-06  OB  1분기용 최초 작성. 급여 결근 코드 기준, 달력일로 집계.
--   2025-08-11  OB  근무일 달력 도입(재귀 CTE). 한 사람·같은 날의 겹치는 행 중복 제거.
--   2026-01-13  OB  연간으로 확대. 법정 가족 관련 휴가를 지표에서 제외. 소수 셀 비공개 처리.
--
-- 유의사항  로테르담 직원은 네덜란드 공휴일을 따르지만 모든 직원에게 아일랜드 달력을 적용하므로 로테르담의 4월·5월·
--           6월 근무 가능일수가 조금 많게 잡힌다.
--           개인정보: 병가는 건강에 관한 정보(GDPR 제9조)이다. 인사 처리활동 기록에 적은 대로 GDPR 제9조 제2항
--           (b)호와 2018년 개인정보보호법(Data Protection Act 2018) 제46조(고용 관련 법적 의무)에 근거해 처리한다.
--           SICK_REASON은 읽지 않으며 HR_REPORTING 역할로는 읽을 수도 없다. 결과는 집계값만 내고, 근무 가능
--           직원이 5명 미만인 셀은 비율을 표시하지 않아 특정인의 결근을 역산할 수 없게 한다.
-- =====================================================================================================================

DECLARE @year_start DATE = '2025-01-01';
DECLARE @year_end   DATE = '2025-12-31';

WITH cal AS (
    SELECT @year_start AS d
    UNION ALL
    SELECT DATEADD(DAY, 1, c.d) FROM cal AS c WHERE c.d < @year_end
),
holiday AS (
    SELECT h.d FROM (VALUES ('2025-01-01'), ('2025-02-03'), ('2025-03-17'), ('2025-04-21'), ('2025-05-05'),
                            ('2025-06-02'), ('2025-08-04'), ('2025-10-27'), ('2025-12-25'), ('2025-12-26')) AS h (d)
),
work_day AS (
    SELECT c.d, DATEFROMPARTS(YEAR(c.d), MONTH(c.d), 1) AS month_start
    FROM cal AS c
    WHERE DATEDIFF(DAY, '1900-01-01', c.d) % 7 < 5
      AND NOT EXISTS (SELECT 1 FROM holiday AS h WHERE CAST(h.d AS DATE) = c.d)
),
staff AS (
    SELECT e.EMP_NO, e.HIRE_DATE, ISNULL(e.LEAVE_DATE, CAST('9999-12-31' AS DATE)) AS last_day,
           ISNULL(ou.FUNCTION_NAME, 'Unassigned') AS function_name
    FROM hr.EMPLOYEE AS e
    LEFT JOIN hr.ORG_UNIT AS ou ON ou.ORG_UNIT_CD = e.ORG_UNIT_CD
    WHERE e.HIRE_DATE <= @year_end
      AND (e.LEAVE_DATE IS NULL OR e.LEAVE_DATE >= @year_start)
),
available AS (
    SELECT s.function_name, w.month_start,
           COUNT(*)                 AS available_days,
           COUNT(DISTINCT s.EMP_NO) AS employees
    FROM staff AS s
    INNER JOIN work_day AS w
            ON w.d BETWEEN s.HIRE_DATE AND s.last_day
    GROUP BY s.function_name, w.month_start
),
absent_day AS (
    -- 결근한 근무일마다 한 사람당 1행. 두 행이 겹치면 병가 우선
    SELECT a.EMP_NO, w.d, w.month_start,
           MAX(CASE WHEN a.ABSENCE_TYPE LIKE 'SICK%' THEN 1 ELSE 0 END) AS is_sick
    FROM hr.ABSENCE AS a
    INNER JOIN work_day AS w
            ON w.d BETWEEN a.START_DATE AND ISNULL(a.END_DATE, CAST('9999-12-31' AS DATE))
    WHERE (a.ABSENCE_TYPE LIKE 'SICK%'
           OR a.ABSENCE_TYPE IN ('FORCE_MAJEURE', 'CARERS', 'UNPAID', 'COMPASSIONATE'))
      AND a.START_DATE <= @year_end
      AND (a.END_DATE IS NULL OR a.END_DATE >= @year_start)
    GROUP BY a.EMP_NO, w.d, w.month_start
),
lost AS (
    SELECT s.function_name, ad.month_start,
           SUM(ad.is_sick)          AS sick_days,
           SUM(1 - ad.is_sick)      AS other_days,
           COUNT(DISTINCT ad.EMP_NO) AS employees_absent
    FROM absent_day AS ad
    INNER JOIN staff AS s
            ON s.EMP_NO = ad.EMP_NO
           AND ad.d BETWEEN s.HIRE_DATE AND s.last_day
    GROUP BY s.function_name, ad.month_start
)
SELECT ISNULL(av.function_name, 'All functions')                                       AS function_name,
       ISNULL(CONVERT(CHAR(7), av.month_start, 126), 'Year')                           AS month,
       SUM(av.available_days)                                                          AS available_days,
       SUM(ISNULL(l.sick_days, 0))                                                     AS sick_days,
       SUM(ISNULL(l.other_days, 0))                                                    AS other_unplanned_days,
       CASE WHEN MAX(av.employees) < 5 THEN NULL
            ELSE CAST(100.0 * SUM(ISNULL(l.sick_days, 0)) / NULLIF(SUM(av.available_days), 0) AS DECIMAL(5, 2))
       END                                                                             AS sickness_rate_pct,
       CASE WHEN MAX(av.employees) < 5 THEN NULL
            ELSE CAST(100.0 * SUM(ISNULL(l.sick_days, 0) + ISNULL(l.other_days, 0))
                      / NULLIF(SUM(av.available_days), 0) AS DECIMAL(5, 2))
       END                                                                             AS total_absence_rate_pct
FROM available AS av
LEFT JOIN lost AS l
       ON l.function_name = av.function_name
      AND l.month_start = av.month_start
GROUP BY ROLLUP (av.function_name, av.month_start)
ORDER BY GROUPING(av.function_name), av.function_name, GROUPING(av.month_start), av.month_start
OPTION (MAXRECURSION 400);
