-- =====================================================================================================================
-- 2025년 보수 규제 대상 임직원(identified staff) 정기 검토: 부문별·직급별 인원, 가명 명단
--
-- 목적      보수정책상 보수 규제 대상 임직원 명단의 연례 검토. 대상은 회사를 실제로 경영하는 사람, 핵심기능을
--           수행하거나 책임지는 사람, 업무상 회사의 위험 특성에 중대한 영향을 줄 수 있는 사람이다(Solvency II
--           위임규정(Delegated Regulation (EU) 2015/35) 제275조와 보수정책 자체 기준). 명단은 매년 12월
--           보수·후보추천위원회가 승인한다. 위원회 자료로 부문별·직급별 인원, 가명 명단, 기준상 표시해야
--           하는데 표시되지 않은 인원을 뽑는다.
-- 작성자    Orlaith Breen, 인사 분석 담당(Gráinne Hollis 인사총괄 요청)
-- 작성일    2025-11-24
-- 서버      KMHR01 (SQL Server), 데이터베이스 KMHR, 스키마 hr
-- 원천      hr.POSITION(직위: IDENTIFIED_STAFF_FLAG, GRADE_CD), hr.EMPLOYEE(직원), hr.ORG_UNIT(조직: 부문, 조직장)
-- 적재 대상 없음
--
-- 분석 질문  당사의 보수 규제 대상 임직원은 부문별·직급별로 누구인가. 표시(flag)가 기준과 맞는가.
--
-- 규칙      - 직위는 @as_at 현재 유효한 행(VALID_FROM이 @as_at 이전인 행 중 가장 최근 행). 대상은 @as_at 현재
--             재직자.
--           - 3번 쿼리의 검사 기준: 대표이사실(EXEC01) 직속 조직의 장과 핵심기능 조직(위험관리, 준법, 내부감사,
--             계리)의 장은 모두 대상이다. EX1 이상 직급도 모두 대상이다. 그 밖의 중요 위험감수자(인수 전결권
--             100만 유로 초과 언더라이터, 자산운용 담당)는 이 쿼리의 규칙이 아니라 보수정책에서 직접 지정한다.
--           - 가명: 인사팀 키와 사번을 SHA-256으로 해시한 값의 앞 16자리(16진수). 위원회 명단을 실명과 대조할 수
--             있는 곳은 인사팀뿐이다. 키는 이 파일에 두지 않고 인사팀 보안 저장소(vault)에 보관한다.
--
-- 변경 이력
--   2024-11-18  OB  최초 작성. 위원회 자료용 실명 명단.
--   2025-06-30  OB  6월 개인정보 유출 사고 점검 후 개인정보 보호책임자(DPO) 요청으로 실명을 빼고 가명으로 대체.
--   2025-11-24  OB  기준 대조 검사(3번 쿼리) 추가. 보수정책 별첨용 부문별·직급별 인원 추가.
--
-- 유의사항  직원이 아닌 이사(사외이사·기타비상무이사)는 KMHR01에 없으므로 이사회 사무국장이 추가한다. 직급은
--           문자열로 비교하며, EX1~EX3이 G01~G09보다 위에 오도록 코드를 정해 두었다.
--           개인정보: 이름, PPS 번호, 급여, 연락처는 읽지 않는다. 가명도 키를 가진 인사팀에게는 개인정보이므로
--           위원회 간사에게만 제공한다. 처리 근거: GDPR 제6조 제1항 (c)호(Solvency II 보수 요건).
-- =====================================================================================================================

DECLARE @as_at  DATE           = '2025-11-21';
DECLARE @hr_key NVARCHAR(64)   = N'$(HR_PSEUDONYM_KEY)';

-- 1. 부문별·직급별 보수 규제 대상 임직원 수
WITH current_position AS (
    SELECT p.EMP_NO, p.GRADE_CD, p.FTE, p.IDENTIFIED_STAFF_FLAG,
           ROW_NUMBER() OVER (PARTITION BY p.EMP_NO ORDER BY p.VALID_FROM DESC) AS rn
    FROM hr.POSITION AS p
    WHERE p.VALID_FROM <= @as_at
)
SELECT ISNULL(ou.FUNCTION_NAME, 'Unassigned')                                     AS function_name,
       cp.GRADE_CD,
       COUNT(*)                                                                   AS staff_in_grade,
       SUM(CASE WHEN cp.IDENTIFIED_STAFF_FLAG = 1 THEN 1 ELSE 0 END)              AS identified_staff,
       CAST(SUM(CASE WHEN cp.IDENTIFIED_STAFF_FLAG = 1 THEN cp.FTE ELSE 0 END) AS DECIMAL(7, 2)) AS identified_fte,
       CAST(100.0 * SUM(CASE WHEN cp.IDENTIFIED_STAFF_FLAG = 1 THEN 1 ELSE 0 END) / COUNT(*) AS DECIMAL(5, 1))
                                                                                  AS identified_pct
FROM current_position AS cp
INNER JOIN hr.EMPLOYEE AS e ON e.EMP_NO = cp.EMP_NO
LEFT JOIN hr.ORG_UNIT AS ou ON ou.ORG_UNIT_CD = e.ORG_UNIT_CD
WHERE cp.rn = 1
  AND e.HIRE_DATE <= @as_at
  AND (e.LEAVE_DATE IS NULL OR e.LEAVE_DATE > @as_at)
GROUP BY ou.FUNCTION_NAME, cp.GRADE_CD
HAVING SUM(CASE WHEN cp.IDENTIFIED_STAFF_FLAG = 1 THEN 1 ELSE 0 END) > 0
ORDER BY function_name, cp.GRADE_CD DESC;

-- 2. 위원회 제출용 가명 명단: 가명, 부문, 직급, 지정 사유
WITH current_position AS (
    SELECT p.EMP_NO, p.GRADE_CD, p.IDENTIFIED_STAFF_FLAG,
           ROW_NUMBER() OVER (PARTITION BY p.EMP_NO ORDER BY p.VALID_FROM DESC) AS rn
    FROM hr.POSITION AS p
    WHERE p.VALID_FROM <= @as_at
)
SELECT LEFT(CONVERT(CHAR(64), HASHBYTES('SHA2_256', CONCAT(@hr_key, cp.EMP_NO)), 2), 16)  AS pseudonym,
       ou.FUNCTION_NAME,
       cp.GRADE_CD,
       CASE WHEN headed.ORG_UNIT_CD IS NOT NULL AND headed.PARENT_CD = 'EXEC01' THEN 'Head of function'
            WHEN headed.ORG_UNIT_CD IS NOT NULL THEN 'Head of unit'
            WHEN cp.GRADE_CD LIKE 'EX%' THEN 'Executive grade'
            ELSE 'Named in the policy' END                                         AS basis
FROM current_position AS cp
INNER JOIN hr.EMPLOYEE AS e ON e.EMP_NO = cp.EMP_NO
LEFT JOIN hr.ORG_UNIT AS ou ON ou.ORG_UNIT_CD = e.ORG_UNIT_CD
LEFT JOIN hr.ORG_UNIT AS headed ON headed.HEAD_EMP_NO = e.EMP_NO
WHERE cp.rn = 1
  AND cp.IDENTIFIED_STAFF_FLAG = 1
  AND (e.LEAVE_DATE IS NULL OR e.LEAVE_DATE > @as_at)
ORDER BY ou.FUNCTION_NAME, cp.GRADE_CD DESC, pseudonym;

-- 3. 기준 불일치: 표시가 빠진 부문장·핵심기능 조직장·임원 직급, 퇴사했는데 표시가 남은 직원
--    (표시는 퇴사와 함께 해제해야 한다)
WITH current_position AS (
    SELECT p.EMP_NO, p.GRADE_CD, p.IDENTIFIED_STAFF_FLAG,
           ROW_NUMBER() OVER (PARTITION BY p.EMP_NO ORDER BY p.VALID_FROM DESC) AS rn
    FROM hr.POSITION AS p
    WHERE p.VALID_FROM <= @as_at
)
SELECT LEFT(CONVERT(CHAR(64), HASHBYTES('SHA2_256', CONCAT(@hr_key, cp.EMP_NO)), 2), 16)  AS pseudonym,
       ou.FUNCTION_NAME,
       cp.GRADE_CD,
       CASE WHEN e.LEAVE_DATE <= @as_at THEN 'Flagged but left'
            WHEN u.PARENT_CD = 'EXEC01' THEN 'Head of function not flagged'
            WHEN u.ORG_UNIT_CD IS NOT NULL THEN 'Head of key function unit not flagged'
            ELSE 'Executive grade not flagged' END                                AS exception
FROM current_position AS cp
INNER JOIN hr.EMPLOYEE AS e ON e.EMP_NO = cp.EMP_NO
LEFT JOIN hr.ORG_UNIT AS ou ON ou.ORG_UNIT_CD = e.ORG_UNIT_CD
LEFT JOIN hr.ORG_UNIT AS u ON u.HEAD_EMP_NO = cp.EMP_NO
WHERE cp.rn = 1
  AND (   (cp.IDENTIFIED_STAFF_FLAG = 1 AND e.LEAVE_DATE <= @as_at)
       OR (cp.IDENTIFIED_STAFF_FLAG = 0 AND (e.LEAVE_DATE IS NULL OR e.LEAVE_DATE > @as_at)
           AND (u.PARENT_CD = 'EXEC01'
                OR u.FUNCTION_NAME IN ('Risk, compliance and internal audit', 'Actuarial')
                OR cp.GRADE_CD LIKE 'EX%')))
ORDER BY exception, ou.FUNCTION_NAME;
