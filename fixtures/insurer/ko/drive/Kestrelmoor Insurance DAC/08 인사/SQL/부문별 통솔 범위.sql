-- =====================================================================================================================
-- 통솔 범위(span of control): 부문별 관리자 1인당 직속 부하 수
--
-- 목적      코크 보상 조직 개편 후 조직 설계 점검용. 관리자마다 직속 부하가 몇 명인지를 관리자의 부문별로 요약하고
--           (평균, 중위값, 최소, 최대, 설계 원칙이 정한 4~10명 범위를 벗어난 관리자 수), 끊어진 보고 라인을 찾는다.
-- 작성자    Orlaith Breen, 인사 분석 담당(Gráinne Hollis 인사총괄 요청)
-- 작성일    2025-10-20
-- 서버      KMHR01 (SQL Server), 데이터베이스 KMHR, 스키마 hr
-- 원천      hr.POSITION(직위: MANAGER_EMP_NO로 hr.EMPLOYEE를 자기참조하는 직속 관리자), hr.EMPLOYEE(직원),
--           hr.ORG_UNIT(조직)
-- 적재 대상 없음
--
-- 분석 질문  부문마다 관리자의 통솔 범위는 얼마나 넓은가. 이미 퇴사했거나 다른 부문에 있는 사람에게 보고하는
--           직원은 몇 명인가.
--
-- 규칙      - 직속 관리자: @as_at 현재 유효한 부하 직위 행(그날 또는 그 전의 VALID_FROM 중 가장 늦은 행)의
--             MANAGER_EMP_NO. @as_at 현재 재직 중인 부하만 센다.
--           - 그런 부하가 1명 이상인 사람을 관리자로 본다. 관리자의 부문은 부하가 아니라 관리자 자신이 소속된
--             조직의 FUNCTION_NAME이다.
--           - 구간: 1~3명 좁음, 4~10명 적정, 11명 이상 넓음(7월 경영위원회에서 합의한 설계 원칙: 팀장은 4~10명,
--             간이처리팀만 그보다 넓게 허용).
--
-- 변경 이력
--   2025-07-07  OB  경영위원회용 최초 작성. 부문별 평균 통솔 범위만.
--   2025-09-12  OB  중위값과 구간 추가. 관리자 본인의 직급을 자기참조로 POSITION에서 가져옴.
--   2025-10-20  OB  2번 쿼리 추가: 퇴사자에게 보고하는 직원과 부문을 넘는 보고 라인. 11월 3일 코크 신설 팀 가동
--                   전에 HRBP가 바로잡도록 함.
--
-- 유의사항  관리자 자리가 비면 인사팀이 수정할 때까지 부하 행의 MANAGER_EMP_NO가 퇴사자를 가리킨다. 그런 부하는
--           통솔 범위가 아니라 2번 쿼리에 나온다. 외부 계약 인력은 KMHR01에 없다.
--           개인정보: 결과는 부문별 집계값이다. 2번 쿼리는 HRBP가 기록을 고칠 수 있도록 사번만 보여 준다(인사팀
--           안에서는 가명 정보). 이름, 급여 등 다른 개인정보 컬럼은 읽지 않는다. 처리 근거: GDPR 제6조 제1항
--           (b)호·(f)호(근로관계 관리).
-- =====================================================================================================================

DECLARE @as_at DATE = '2025-10-17';

-- 1. 관리자 부문별 통솔 범위
WITH position_at AS (
    SELECT p.EMP_NO, p.GRADE_CD, p.FTE, p.MANAGER_EMP_NO,
           ROW_NUMBER() OVER (PARTITION BY p.EMP_NO ORDER BY p.VALID_FROM DESC) AS rn
    FROM hr.POSITION AS p
    INNER JOIN hr.EMPLOYEE AS e ON e.EMP_NO = p.EMP_NO
    WHERE p.VALID_FROM <= @as_at
      AND e.HIRE_DATE <= @as_at
      AND (e.LEAVE_DATE IS NULL OR e.LEAVE_DATE > @as_at)
),
span AS (
    SELECT m.EMP_NO                                    AS manager_emp_no,
           mou.FUNCTION_NAME                           AS manager_function,
           mp.GRADE_CD                                 AS manager_grade,
           COUNT(*)                                    AS direct_reports,
           SUM(r.FTE)                                  AS direct_fte
    FROM position_at AS r
    INNER JOIN hr.EMPLOYEE AS m ON m.EMP_NO = r.MANAGER_EMP_NO
    INNER JOIN hr.ORG_UNIT AS mou ON mou.ORG_UNIT_CD = m.ORG_UNIT_CD
    LEFT JOIN hr.POSITION AS mp
           ON mp.EMP_NO = r.MANAGER_EMP_NO
          AND mp.VALID_FROM = (SELECT MAX(x.VALID_FROM) FROM hr.POSITION AS x
                               WHERE x.EMP_NO = m.EMP_NO AND x.VALID_FROM <= @as_at)
    WHERE r.rn = 1
      AND (m.LEAVE_DATE IS NULL OR m.LEAVE_DATE > @as_at)
    GROUP BY m.EMP_NO, mou.FUNCTION_NAME, mp.GRADE_CD
),
ranked AS (
    SELECT s.manager_function, s.manager_grade, s.direct_reports, s.direct_fte,
           PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY s.direct_reports)
               OVER (PARTITION BY s.manager_function)  AS median_span
    FROM span AS s
)
SELECT ISNULL(k.manager_function, 'Unassigned')                               AS manager_function,
       COUNT(*)                                                                AS managers,
       SUM(k.direct_reports)                                                   AS direct_reports,
       CAST(AVG(1.0 * k.direct_reports) AS DECIMAL(5, 1))                      AS mean_span,
       CAST(MAX(k.median_span) AS DECIMAL(5, 1))                               AS median_span,
       MIN(k.direct_reports)                                                   AS narrowest,
       MAX(k.direct_reports)                                                   AS widest,
       SUM(CASE WHEN k.direct_reports <= 3 THEN 1 ELSE 0 END)                  AS narrow_1_to_3,
       SUM(CASE WHEN k.direct_reports BETWEEN 4 AND 10 THEN 1 ELSE 0 END)      AS in_range_4_to_10,
       SUM(CASE WHEN k.direct_reports >= 11 THEN 1 ELSE 0 END)                 AS wide_11_plus,
       CAST(SUM(k.direct_fte) / NULLIF(COUNT(*), 0) AS DECIMAL(5, 1))          AS fte_per_manager
FROM ranked AS k
GROUP BY k.manager_function
ORDER BY mean_span DESC;

-- 2. 끊어진 보고 라인: 관리자가 퇴사했거나, 기록이 없거나, 다른 부문에 있는 부하
WITH position_at AS (
    SELECT p.EMP_NO, p.MANAGER_EMP_NO,
           ROW_NUMBER() OVER (PARTITION BY p.EMP_NO ORDER BY p.VALID_FROM DESC) AS rn
    FROM hr.POSITION AS p
    WHERE p.VALID_FROM <= @as_at
)
SELECT r.EMP_NO                                                                AS report_emp_no,
       rou.FUNCTION_NAME                                                       AS report_function,
       r.MANAGER_EMP_NO                                                        AS manager_emp_no,
       mou.FUNCTION_NAME                                                       AS manager_function,
       CASE WHEN r.MANAGER_EMP_NO IS NULL THEN 'no manager recorded'
            WHEN m.EMP_NO IS NULL THEN 'manager not in EMPLOYEE'
            WHEN m.LEAVE_DATE <= @as_at THEN 'manager has left'
            ELSE 'manager in another function' END                            AS problem
FROM position_at AS r
INNER JOIN hr.EMPLOYEE AS re ON re.EMP_NO = r.EMP_NO
INNER JOIN hr.ORG_UNIT AS rou ON rou.ORG_UNIT_CD = re.ORG_UNIT_CD
LEFT JOIN hr.EMPLOYEE AS m ON m.EMP_NO = r.MANAGER_EMP_NO
LEFT JOIN hr.ORG_UNIT AS mou ON mou.ORG_UNIT_CD = m.ORG_UNIT_CD
WHERE r.rn = 1
  AND re.HIRE_DATE <= @as_at
  AND (re.LEAVE_DATE IS NULL OR re.LEAVE_DATE > @as_at)
  AND rou.ORG_UNIT_CD <> 'EXEC01'
  AND (r.MANAGER_EMP_NO IS NULL
       OR m.EMP_NO IS NULL
       OR m.LEAVE_DATE <= @as_at
       OR mou.FUNCTION_NAME <> rou.FUNCTION_NAME)
ORDER BY problem, report_function, report_emp_no;
