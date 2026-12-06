-- =====================================================================================================================
-- 민감정보 접근: 2025년에 대인 사고 메모를 쓴 사람, 직무별
--
-- 목적      대인 사고에는 건강정보(GDPR 제9조)가 들어 있다. CLM.INJURY의 상해 내용, 그리고 실제로는 담당자가
--           사고 메모에 적는 모든 것. 보상 접근 정책은 대인 사고 업무를 보상 부문(대인·소송 담당자), SIU,
--           리스크관리와 준법 부문의 법무팀으로 제한한다. 보상시스템이 사람별로 남기는 접근 흔적은 메모뿐이므로,
--           이 점검은 2025년에 대인 사고 메모를 쓴 사람을 작성자 직무별로 세고, 정책 밖의 작성자, 퇴사자,
--           인사 시스템에 없는 번호를 뽑는다. 개인정보 보호책임자의 연간 접근 점검용.
-- 작성자    Cathal Rooney, 개인정보보호 분석 담당, 개인정보 보호책임자실(Nuala Freyne 개인정보 보호책임자 요청)
-- 작성일    2026-01-26
-- 서버      KMCLM01 (Db2), 스키마 CLM. HR.EMPLOYEE, HR.ORG_UNIT은 KMHR01(hr)을 가리키는 페더레이션 닉네임
-- 원천      CLM.CLAIM_NOTE(사고 메모, 작성자와 일자만), CLM.CLAIM(사고 기본), CLM.CLAIMANT(청구인),
--           CLM.INJURY(상해, 키만), HR.EMPLOYEE(직원), HR.ORG_UNIT(조직)
-- 적재 대상 없음
--
-- 분석 질문  접근 정책이 허용하는 직무 밖에서 대인 사고에 메모를 쓴 사람은 누구이고, 퇴사 뒤에 쓴 사람은 있는가?
--
-- 규칙      - 대인 사고: 청구인을 거쳐(두 키 컬럼 모두) CLM.INJURY 행이 하나 이상 걸리는 사고. 2025년 날짜의
--             메모만.
--           - 허용 직무: 'Claims', 'Risk, compliance and internal audit'(SIU는 보상 부문, 법무는 리스크관리와
--             준법 부문 소속). 그 밖의 직무나 HR.EMPLOYEE에 없는 작성자는 정책 밖이다.
--           - 사고와의 관계: 작성자가 사고 담당자(HNDLR_ID) 본인인지 다른 사람인지.
--
-- 변경 이력
--   2025-02-10  CR  2024년 점검용 최초 작성. 직무별 건수만.
--   2026-01-26  CR  2025년 점검. 정책 밖 작성자 목록 추가. 퇴사자와 인사 시스템에 없는 번호(문서 이미징 배치의
--                   서비스 계정) 구분. CLM.CLAIMANT의 두 키로 대인 사고 판별.
--
-- 유의사항  사고 조회는 CLM 테이블에 흔적을 남기지 않는다. 조회 기록은 Db2 감사 기능의 EXECUTE 기록이 원천이며
--           IT 보안 부서가 따로 점검한다. 메모 작성자는 메모를 저장한 사람이므로 구술 메모라면 입력한 직원이다.
--           개인정보: 개인정보 보호 통제이므로 누가 건강정보에 접근했는지는 보아야 한다. 직원번호(이름은 쓰지
--           않으며, 개인정보 보호책임자가 요청하면 인사팀이 확인해 준다)와 직무를 보인다. 메모 내용과 상해 상세는
--           읽지 않는다. CLM.INJURY와 CLM.CLAIMANT는 키만 읽는다. 처리 근거는 GDPR 제5조 제2항, 제24조, 제32조
--           (책임성과 처리의 보안), 제6조 제1항 (c)호.
-- =====================================================================================================================

-- 1. 2025년 대인 사고 메모, 작성자 직무별
WITH INJURY_CLAIM AS (
    SELECT DISTINCT K.CLM_NO
    FROM CLM.CLAIMANT K
    INNER JOIN CLM.INJURY I ON I.CLM_NO = K.CLM_NO AND I.CLMT_SEQ = K.CLMT_SEQ
),
NOTE_2025 AS (
    SELECT N.CLM_NO, N.NOTE_SEQ, N.AUTHOR_ID, DATE(N.NOTE_TS) AS NOTE_DT, C.HNDLR_ID, C.LOB_CD
    FROM CLM.CLAIM_NOTE N
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = N.CLM_NO
    INNER JOIN INJURY_CLAIM IC ON IC.CLM_NO = C.CLM_NO
    WHERE N.NOTE_TS >= TIMESTAMP('2025-01-01-00.00.00')
      AND N.NOTE_TS <  TIMESTAMP('2026-01-01-00.00.00')
),
AUTHORED AS (
    SELECT T.*, E.EMP_NO AS HR_EMP_NO, E.LEAVE_DATE,
           COALESCE(O.FUNCTION_NAME, CASE WHEN E.EMP_NO IS NULL THEN '(not in HR)' ELSE 'Unassigned' END) AS FUNCTION_NAME
    FROM NOTE_2025 T
    LEFT OUTER JOIN HR.EMPLOYEE E ON E.EMP_NO = T.AUTHOR_ID
    LEFT OUTER JOIN HR.ORG_UNIT O ON O.ORG_UNIT_CD = E.ORG_UNIT_CD
)
SELECT A.FUNCTION_NAME,
       CASE WHEN A.FUNCTION_NAME IN ('Claims', 'Risk, compliance and internal audit') THEN 'allowed'
            ELSE 'outside policy' END                                          AS ACCESS_POLICY,
       COUNT(*)                                                                AS NOTES,
       COUNT(DISTINCT A.AUTHOR_ID)                                             AS AUTHORS,
       COUNT(DISTINCT A.CLM_NO)                                                AS INJURY_CLAIMS,
       SUM(CASE WHEN A.AUTHOR_ID = A.HNDLR_ID THEN 1 ELSE 0 END)               AS BY_THE_HANDLER,
       SUM(CASE WHEN A.AUTHOR_ID <> A.HNDLR_ID OR A.HNDLR_ID IS NULL THEN 1 ELSE 0 END) AS BY_OTHERS,
       SUM(CASE WHEN A.NOTE_DT > A.LEAVE_DATE THEN 1 ELSE 0 END)               AS AFTER_AUTHOR_LEFT
FROM AUTHORED A
GROUP BY A.FUNCTION_NAME
ORDER BY ACCESS_POLICY DESC, NOTES DESC
WITH UR;

-- 2. 개인정보 보호책임자가 후속 확인할 작성자: 정책 밖 직무, 인사 시스템에 없는 번호, 퇴사일 뒤에 쓴 사람
WITH INJURY_CLAIM AS (
    SELECT DISTINCT K.CLM_NO
    FROM CLM.CLAIMANT K
    INNER JOIN CLM.INJURY I ON I.CLM_NO = K.CLM_NO AND I.CLMT_SEQ = K.CLMT_SEQ
)
SELECT N.AUTHOR_ID,
       COALESCE(O.FUNCTION_NAME, CASE WHEN E.EMP_NO IS NULL THEN '(not in HR)' ELSE 'Unassigned' END) AS FUNCTION_NAME,
       E.LEAVE_DATE,
       COUNT(*)                                                                AS NOTES,
       COUNT(DISTINCT N.CLM_NO)                                                AS INJURY_CLAIMS,
       MIN(DATE(N.NOTE_TS))                                                    AS FIRST_NOTE,
       MAX(DATE(N.NOTE_TS))                                                    AS LAST_NOTE,
       CASE WHEN E.EMP_NO IS NULL THEN 'Number not in HR: service account or keying error'
            WHEN MAX(DATE(N.NOTE_TS)) > E.LEAVE_DATE THEN 'Wrote after leaving: access not removed'
            ELSE 'Function outside the access policy' END                      AS FOLLOW_UP
FROM CLM.CLAIM_NOTE N
INNER JOIN CLM.CLAIM C ON C.CLM_NO = N.CLM_NO
INNER JOIN INJURY_CLAIM IC ON IC.CLM_NO = C.CLM_NO
LEFT OUTER JOIN HR.EMPLOYEE E ON E.EMP_NO = N.AUTHOR_ID
LEFT OUTER JOIN HR.ORG_UNIT O ON O.ORG_UNIT_CD = E.ORG_UNIT_CD
WHERE N.NOTE_TS >= TIMESTAMP('2025-01-01-00.00.00')
  AND N.NOTE_TS <  TIMESTAMP('2026-01-01-00.00.00')
GROUP BY N.AUTHOR_ID, E.EMP_NO, O.FUNCTION_NAME, E.LEAVE_DATE
HAVING E.EMP_NO IS NULL
    OR MAX(DATE(N.NOTE_TS)) > E.LEAVE_DATE
    OR COALESCE(O.FUNCTION_NAME, 'Unassigned') NOT IN ('Claims', 'Risk, compliance and internal audit')
ORDER BY FOLLOW_UP, NOTES DESC
WITH UR;
