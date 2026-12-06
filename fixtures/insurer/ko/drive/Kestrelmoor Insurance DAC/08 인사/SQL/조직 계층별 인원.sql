-- =====================================================================================================================
-- 2025년 12월 31일 현재 조직 계층별 인원, 상위 조직으로 누계
--
-- 목적      숫자로 본 조직도. hr.ORG_UNIT의 조직마다 자체 인원과 하위 조직까지 합친 인원, FTE,
--           더블린·코크·로테르담 근무지별 인원을 낸다. 인력 현황 보고서의 부문별 합계는 대표이사실 바로 아래
--           조직의 누계 인원이다. 이 쿼리로 그 합계를 조직 계층과 맞춰 보고, 계층 자체가 끊긴 곳을 찾는다.
-- 작성자    Orlaith Breen, 인사 분석 담당(Gráinne Hollis 인사총괄 요청)
-- 작성일    2026-01-09
-- 서버      KMHR01 (SQL Server), 데이터베이스 KMHR, 스키마 hr
-- 원천      hr.ORG_UNIT(조직: PARENT_CD로 계층 구성), hr.EMPLOYEE(직원: 조직별 소속), hr.POSITION(직위: FTE)
-- 적재 대상 없음
--
-- 분석 질문  조직마다 자체 인원과 하위 조직을 포함한 인원은 몇 명인가. 모든 직원이 최상위에서 계층을 따라
--           내려가 닿는 조직에 소속되어 있는가.
--
-- 규칙      - @as_at 현재 인원: HIRE_DATE가 그날 또는 그 전이고 LEAVE_DATE가 null이거나 그 후인 직원
--             (LEAVE_DATE는 마지막 근무일).
--           - FTE: @as_at 또는 그 전의 VALID_FROM 중 가장 늦은 hr.POSITION 행.
--           - 계층은 상위 조직이 없는 조직(EXEC01, 대표이사실)에서 시작한다. PARENT_CD가 존재하지 않는 조직을
--             가리키거나 순환하는 조직에는 닿지 않으며, 그곳에 남은 직원은 2번 쿼리에서 나열한다.
--           - 조직장: HEAD_EMP_NO. 공석 여부만 표시하며, 조직장이 퇴사했으면 "vacant (left)".
--
-- 변경 이력
--   2025-04-02  OB  최초 작성. 한 단계만(부문 바로 아래 조직), 누계 없음.
--   2025-09-29  OB  재귀 계층 도입. 조직 개편에 따른 코크 보상팀(FST, COR, CLL, LIT)을 시행 전에 보상운영 아래
--                   신설했으므로 11월 3일까지는 인원 없이 나온다.
--   2026-01-09  OB  연말 실행. 계층 밖 직원 검사(2번 쿼리) 추가. 조직장은 공석·재임으로 표시.
--
-- 유의사항  EMPLOYEE에는 현재 소속만 있으므로 계층은 현재 기준, 소속 인원은 연말 기준이다. 부서 이동자는 현재
--           소속으로 센다. KMHR01의 조직에는 유효 기간이 없어 연중에 폐지된 조직도 인원 없이 그대로 나온다.
--           개인정보: 조인 키인 EMP_NO와 인원을 세는 데 필요한 고용 기간, 근무지, 소속, FTE만 읽고 이름 등 다른
--           개인정보 컬럼은 읽지 않는다. 결과는 인원수다(GDPR 제5조 제1항 (c)호, 인력 계획을 위한 제6조 제1항
--           (b)호·(f)호). 5명 미만인 조직은 근무지별 인원을 붙여 인사팀 밖에 보여서는 안 된다.
-- =====================================================================================================================

DECLARE @as_at DATE = '2025-12-31';

-- 1. 조직 계층과 조직별 자체 인원·누계 인원
WITH current_position AS (
    SELECT p.EMP_NO, p.FTE,
           ROW_NUMBER() OVER (PARTITION BY p.EMP_NO ORDER BY p.VALID_FROM DESC) AS rn
    FROM hr.POSITION AS p
    WHERE p.VALID_FROM <= @as_at
),
in_post AS (
    SELECT e.EMP_NO, e.ORG_UNIT_CD, e.LOCATION_CD
    FROM hr.EMPLOYEE AS e
    WHERE e.HIRE_DATE <= @as_at
      AND (e.LEAVE_DATE IS NULL OR e.LEAVE_DATE > @as_at)
),
unit_direct AS (
    -- 하위 조직을 뺀 그 조직 자체의 인원
    SELECT ou.ORG_UNIT_CD,
           COUNT(e.EMP_NO)                                             AS headcount,
           SUM(ISNULL(cp.FTE, 0))                                      AS fte,
           SUM(CASE WHEN e.LOCATION_CD = 'DUB' THEN 1 ELSE 0 END)      AS dublin,
           SUM(CASE WHEN e.LOCATION_CD = 'ORK' THEN 1 ELSE 0 END)      AS cork,
           SUM(CASE WHEN e.LOCATION_CD = 'RTM' THEN 1 ELSE 0 END)      AS rotterdam,
           SUM(CASE WHEN cp.EMP_NO IS NULL AND e.EMP_NO IS NOT NULL THEN 1 ELSE 0 END) AS no_position
    FROM hr.ORG_UNIT AS ou
    LEFT JOIN in_post AS e ON e.ORG_UNIT_CD = ou.ORG_UNIT_CD
    LEFT JOIN current_position AS cp ON cp.EMP_NO = e.EMP_NO AND cp.rn = 1
    GROUP BY ou.ORG_UNIT_CD
),
tree AS (
    SELECT ou.ORG_UNIT_CD, ou.ORG_UNIT_NAME, ou.FUNCTION_NAME, ou.HEAD_EMP_NO, 0 AS depth,
           CAST(ou.ORG_UNIT_CD AS NVARCHAR(400)) AS tree_path
    FROM hr.ORG_UNIT AS ou
    WHERE ou.PARENT_CD IS NULL
    UNION ALL
    SELECT ch.ORG_UNIT_CD, ch.ORG_UNIT_NAME, ch.FUNCTION_NAME, ch.HEAD_EMP_NO, t.depth + 1,
           CAST(t.tree_path + N' > ' + ch.ORG_UNIT_CD AS NVARCHAR(400))
    FROM hr.ORG_UNIT AS ch
    INNER JOIN tree AS t ON ch.PARENT_CD = t.ORG_UNIT_CD
    WHERE t.depth < 12
),
ancestry AS (
    -- 조직마다 자기 자신, 그리고 그 아래의 각 조직과 짝지음
    SELECT t.ORG_UNIT_CD AS ancestor_cd, t.ORG_UNIT_CD AS descendant_cd, 0 AS levels_down
    FROM tree AS t
    UNION ALL
    SELECT a.ancestor_cd, ch.ORG_UNIT_CD, a.levels_down + 1
    FROM ancestry AS a
    INNER JOIN hr.ORG_UNIT AS ch ON ch.PARENT_CD = a.descendant_cd
    WHERE a.levels_down < 12
)
SELECT REPLICATE(N'    ', t.depth) + t.ORG_UNIT_NAME                         AS org_unit,
       t.ORG_UNIT_CD,
       t.FUNCTION_NAME,
       t.depth,
       CASE WHEN t.HEAD_EMP_NO IS NULL THEN 'vacant'
            WHEN h.LEAVE_DATE IS NOT NULL AND h.LEAVE_DATE <= @as_at THEN 'vacant (left)'
            ELSE 'filled' END                                                 AS head_of_unit,
       SUM(CASE WHEN a.levels_down = 0 THEN d.headcount ELSE 0 END)          AS direct_headcount,
       SUM(d.headcount)                                                      AS rolled_up_headcount,
       CAST(SUM(d.fte) AS DECIMAL(9, 2))                                     AS rolled_up_fte,
       SUM(d.dublin)                                                         AS dublin,
       SUM(d.cork)                                                           AS cork,
       SUM(d.rotterdam)                                                      AS rotterdam,
       COUNT(*) - 1                                                          AS units_below,
       SUM(d.no_position)                                                    AS without_position_row
FROM tree AS t
INNER JOIN ancestry AS a ON a.ancestor_cd = t.ORG_UNIT_CD
INNER JOIN unit_direct AS d ON d.ORG_UNIT_CD = a.descendant_cd
LEFT JOIN hr.EMPLOYEE AS h ON h.EMP_NO = t.HEAD_EMP_NO
GROUP BY t.tree_path, t.ORG_UNIT_NAME, t.ORG_UNIT_CD, t.FUNCTION_NAME, t.depth, t.HEAD_EMP_NO, h.LEAVE_DATE
ORDER BY t.tree_path
OPTION (MAXRECURSION 50);

-- 2. 계층에서 닿지 않는 조직(상위 조직 누락 또는 순환)의 직원: 어느 부문 합계에도 들지 않는다
WITH tree AS (
    SELECT ou.ORG_UNIT_CD, 0 AS depth
    FROM hr.ORG_UNIT AS ou
    WHERE ou.PARENT_CD IS NULL
    UNION ALL
    SELECT ch.ORG_UNIT_CD, t.depth + 1
    FROM hr.ORG_UNIT AS ch
    INNER JOIN tree AS t ON ch.PARENT_CD = t.ORG_UNIT_CD
    WHERE t.depth < 12
)
SELECT e.ORG_UNIT_CD,
       ou.PARENT_CD,
       CASE WHEN ou.ORG_UNIT_CD IS NULL THEN 'unit not in ORG_UNIT'
            WHEN pa.ORG_UNIT_CD IS NULL THEN 'parent not in ORG_UNIT'
            ELSE 'not reached from the top (loop)' END                       AS problem,
       COUNT(*)                                                              AS employees
FROM hr.EMPLOYEE AS e
LEFT JOIN hr.ORG_UNIT AS ou ON ou.ORG_UNIT_CD = e.ORG_UNIT_CD
LEFT JOIN hr.ORG_UNIT AS pa ON pa.ORG_UNIT_CD = ou.PARENT_CD
LEFT JOIN tree AS t ON t.ORG_UNIT_CD = e.ORG_UNIT_CD
WHERE t.ORG_UNIT_CD IS NULL
  AND e.HIRE_DATE <= @as_at
  AND (e.LEAVE_DATE IS NULL OR e.LEAVE_DATE > @as_at)
GROUP BY e.ORG_UNIT_CD, ou.PARENT_CD, ou.ORG_UNIT_CD, pa.ORG_UNIT_CD
ORDER BY employees DESC
OPTION (MAXRECURSION 50);
