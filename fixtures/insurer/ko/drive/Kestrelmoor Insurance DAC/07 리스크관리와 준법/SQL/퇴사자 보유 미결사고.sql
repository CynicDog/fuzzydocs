-- =====================================================================================================================
-- 퇴사한 직원이 담당하던 사고: 담당자가 퇴사했는데 미결로 남은 사고
--
-- 목적      2026년 준법 점검 계획(보상 업무, 주제 3)의 점검 항목. 담당자가 퇴사한 미결사고는 소비자보호규정이
--           정한 주기로 청구인에게 진행 상황을 알려 줄 사람도, 개별추산액을 지켜볼 사람도 없다. 코크 보상센터
--           조직 개편(희망퇴직 9명, 최종 근무일 11월과 12월) 뒤로 이 위험이 평소보다 높다. 그런 사고를 마지막
--           활동일과 함께 뽑고, 별도로 퇴사자의 최종 근무일 뒤에 그 직원번호로 기록된 활동이 있는지 본다. 있다면
--           퇴사 뒤에도 시스템 접근 권한이 살아 있었다는 뜻이다.
-- 작성자    Róisín Kehoe, 준법감시 분석 담당(Eimear Gaskin 준법감시인 요청)
-- 작성일    2026-01-12
-- 서버      KMCLM01 (Db2), 스키마 CLM. HR.EMPLOYEE, HR.ORG_UNIT은 KMHR01(hr)을 가리키는 페더레이션 닉네임
-- 원천      CLM.CLAIM(사고 기본), CLM.CLAIM_NOTE(사고 메모), CLM.RESERVE_MVMT(개별추산액 변동), CLM.PAYMENT(지급),
--           CLM.COMPLAINT(민원), HR.EMPLOYEE(직원), HR.ORG_UNIT(조직)
-- 적재 대상 없음
--
-- 분석 질문  퇴사자에게 아직 배정된 미결사고는 어느 것이고, 마지막으로 누가 손댄 지 얼마나 지났으며, 퇴사 뒤
--           그 직원번호로 처리된 일이 있는가?
--
-- 규칙      - 미결: CLM_STAT_CD 'OP' 또는 'RO'. 퇴사자: HR.EMPLOYEE.LEAVE_DATE가 PARM 기준일보다 앞선 직원.
--           - 활동: 사고에 남긴 메모, 개별추산액 변동, 지급. 마지막 활동 후 일수는 기준일까지의 역일 수이며,
--             20영업일(역일 28일로 본다)을 넘으면 표시한다. 보상업무 처리지침이 적용하는 규정상 진행 상황
--             안내 주기다.
--           - 퇴사 후 활동: LEAVE_DATE 뒤의 날짜로 퇴사자의 직원번호가 작성(AUTHOR_ID)한 메모나 결재(AUTH_BY)한
--             개별추산액 변동. 사고 상태와 관계없이 한 행이라도 나오면 IT 보안 부서에 넘길 접근통제 예외다.
--
-- 변경 이력
--   2025-07-07  RK  2분기 보상 점검용 최초 작성. 퇴사자에게 배정된 사고 건수만.
--   2025-10-20  RK  사고별 마지막 활동 추가. 사고에 걸린 미결 민원 표시.
--   2026-01-12  RK  조직 개편 퇴사자를 반영해 퇴사 후 활동(쿼리 2) 추가. 기준일을 PARM으로.
--
-- 유의사항  HR.EMPLOYEE는 페더레이션으로 실시간 조회한다. 인사 시스템에 퇴사 입력이 늦으면 입력될 때까지
--           보이지 않는다.
--           개인정보: 이름이 아니라 직원번호를 보인다(인사 부서 밖에서는 가명 정보이며 보상 운영 쪽에서 확인).
--           인사 시스템에서는 LEAVE_DATE와 소속 조직만 읽는다. 청구인 개인정보는 읽지 않으며 사고번호만 쓴다.
--           처리 근거는 GDPR 제6조 제1항 (c)호(규정의 보상 업무 요건)와 (f)호(처리의 보안, 제32조).
-- =====================================================================================================================

-- 1. 퇴사자에게 배정된 미결사고와 마지막 활동
WITH PARM (AS_AT_DT) AS (
    SELECT DATE('2026-01-09') FROM SYSIBM.SYSDUMMY1
),
HELD AS (
    SELECT C.CLM_NO, C.LOB_CD, C.TEAM_CD, C.HNDLR_ID, C.RPTD_DT, C.CLM_STAT_CD,
           E.LEAVE_DATE, COALESCE(O.FUNCTION_NAME, 'Unassigned') AS HANDLER_FUNCTION
    FROM CLM.CLAIM C
    CROSS JOIN PARM P
    INNER JOIN HR.EMPLOYEE E ON E.EMP_NO = C.HNDLR_ID
    LEFT OUTER JOIN HR.ORG_UNIT O ON O.ORG_UNIT_CD = E.ORG_UNIT_CD
    WHERE C.CLM_STAT_CD IN ('OP', 'RO')
      AND E.LEAVE_DATE < P.AS_AT_DT
),
ACTIVITY AS (
    SELECT N.CLM_NO, DATE(N.NOTE_TS) AS ACT_DT, 'note' AS ACT_TYPE FROM CLM.CLAIM_NOTE N
    UNION ALL
    SELECT R.CLM_NO, R.MVMT_DT, 'reserve' FROM CLM.RESERVE_MVMT R
    UNION ALL
    SELECT Y.CLM_NO, Y.PAY_DT, 'payment' FROM CLM.PAYMENT Y
),
LAST_ACT AS (
    SELECT H.CLM_NO, MAX(A.ACT_DT) AS LAST_ACT_DT,
           SUM(CASE WHEN A.ACT_DT > H.LEAVE_DATE THEN 1 ELSE 0 END) AS ACTS_SINCE_LEAVING
    FROM HELD H
    LEFT OUTER JOIN ACTIVITY A ON A.CLM_NO = H.CLM_NO
    GROUP BY H.CLM_NO
),
OPEN_COMPLAINT AS (
    SELECT K.CLM_NO, COUNT(*) AS OPEN_COMPLAINTS
    FROM CLM.COMPLAINT K
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = K.CLM_NO
    WHERE K.FINAL_RSP_DT IS NULL
    GROUP BY K.CLM_NO
)
SELECT H.CLM_NO, H.LOB_CD, H.TEAM_CD, H.CLM_STAT_CD, H.HNDLR_ID, H.HANDLER_FUNCTION, H.LEAVE_DATE,
       DAYS(P.AS_AT_DT) - DAYS(H.LEAVE_DATE)                            AS DAYS_SINCE_HANDLER_LEFT,
       L.LAST_ACT_DT,
       DAYS(P.AS_AT_DT) - DAYS(COALESCE(L.LAST_ACT_DT, H.RPTD_DT))      AS DAYS_SINCE_ACTIVITY,
       L.ACTS_SINCE_LEAVING,
       COALESCE(K.OPEN_COMPLAINTS, 0)                                   AS OPEN_COMPLAINTS,
       CASE WHEN COALESCE(K.OPEN_COMPLAINTS, 0) > 0 THEN 'A: open complaint, no handler'
            WHEN DAYS(P.AS_AT_DT) - DAYS(COALESCE(L.LAST_ACT_DT, H.RPTD_DT)) > 28 THEN 'B: no activity for 20 business days'
            WHEN L.ACTS_SINCE_LEAVING = 0 THEN 'C: untouched since handler left'
            ELSE 'D: worked by others, not reallocated' END            AS PRIORITY
FROM HELD H
CROSS JOIN PARM P
INNER JOIN LAST_ACT L ON L.CLM_NO = H.CLM_NO
LEFT OUTER JOIN OPEN_COMPLAINT K ON K.CLM_NO = H.CLM_NO
ORDER BY PRIORITY, DAYS_SINCE_ACTIVITY DESC
WITH UR;

-- 2. 퇴사자의 최종 근무일 뒤 그 직원번호로 기록된 활동(미결·종결 구분 없이 전 사고)
SELECT 'note' AS ACTIVITY, N.AUTHOR_ID AS EMP_NO, COALESCE(O.FUNCTION_NAME, 'Unassigned') AS FUNCTION_NAME,
       E.LEAVE_DATE, COUNT(*) AS ROWS_AFTER_LEAVING, COUNT(DISTINCT N.CLM_NO) AS CLAIMS,
       MIN(DATE(N.NOTE_TS)) AS FIRST_AFTER, MAX(DATE(N.NOTE_TS)) AS LAST_AFTER
FROM CLM.CLAIM_NOTE N
INNER JOIN HR.EMPLOYEE E ON E.EMP_NO = N.AUTHOR_ID
LEFT OUTER JOIN HR.ORG_UNIT O ON O.ORG_UNIT_CD = E.ORG_UNIT_CD
WHERE DATE(N.NOTE_TS) > E.LEAVE_DATE
GROUP BY N.AUTHOR_ID, O.FUNCTION_NAME, E.LEAVE_DATE
UNION ALL
SELECT 'reserve', R.AUTH_BY, COALESCE(O.FUNCTION_NAME, 'Unassigned'),
       E.LEAVE_DATE, COUNT(*), COUNT(DISTINCT R.CLM_NO), MIN(R.MVMT_DT), MAX(R.MVMT_DT)
FROM CLM.RESERVE_MVMT R
INNER JOIN HR.EMPLOYEE E ON E.EMP_NO = R.AUTH_BY
LEFT OUTER JOIN HR.ORG_UNIT O ON O.ORG_UNIT_CD = E.ORG_UNIT_CD
WHERE R.MVMT_DT > E.LEAVE_DATE
GROUP BY R.AUTH_BY, O.FUNCTION_NAME, E.LEAVE_DATE
ORDER BY 5 DESC
WITH UR;
