-- =====================================================================================================================
-- 팀·담당자 직급·경과기간 구간별 미결사고
--
-- 목적      보상관리위원회에 매월 올리는 미결사고 경과기간표. 미결·재개 사고를 사고 난이도 기준의 새 팀,
--           사고를 가진 담당자의 직급, 접수 후 경과기간 구간별로 센다. 11월 3일 코크 보상센터의 새 팀 체제가
--           시작된 뒤로 위원회는 오래된 사고가 간이처리팀의 하위 직급에 넘어갔는지, 팀장마다 조직 개편 전
--           사고를 몇 건씩 넘겨받았는지를 보려 한다.
-- 작성자    Darren Coughlan, 보상 MI 분석 담당, 코크 보상센터
-- 작성일    2025-11-17
-- 서버      KMCLM01 (Db2), 스키마 CLM. HR.EMPLOYEE, HR.POSITION은 KMHR01(hr)을 가리키는 페더레이션 닉네임
-- 원천      CLM.CLAIM(사고 기본), HR.EMPLOYEE(직원), HR.POSITION(직위 이력)
-- 적재 대상 없음
--
-- 분석 질문  팀별 미결사고는 얼마나 오래되었고, 오래된 사고가 맞는 직급의 담당자에게 가 있는가?
--
-- 규칙
--   - 미결: CLM_STAT_CD가 'OP' 또는 'RO'. 재개 사고도 미결로 보며 경과기간은 최초 접수일부터 센다.
--   - 경과기간: RPTD_DT부터 PARM의 기준일까지의 일수. 구간은 0-30, 31-90, 91-180, 181-365, 1년 초과.
--   - 담당자 직급: 기준일 이전 VALID_FROM이 가장 늦은 HR.POSITION 행. 직위 행이 없는 담당자(폭풍 전담반의
--     파견 인력)는 직급 'N/K'로 표시.
--   - 팀장: 그 직위 행의 직속 상사(MANAGER_EMP_NO). 이름은 HR.EMPLOYEE에서 가져온다.
--   - 퇴사자: LEAVE_DATE가 지났는데 미결사고를 가진 담당자는 표시한다. 재배정해야 할 사고이며 Michelle
--     센터장이 가장 먼저 묻는 항목이다.
--
-- 변경 이력
--   2025-06-02  DC  최초 작성. 스프레드시트 추출본으로 상품팀(MOT, HHD, COM)·담당자별 경과기간 집계.
--   2025-09-15  DC  수기 직급표 대신 KMHR01 닉네임의 HR.POSITION에서 직급을 가져옴.
--   2025-11-17  DC  조직 개편에 따라 팀을 FST, COR, CLL, LIT로 변경. 팀장 추가. 퇴사자 표시.
--
-- 유의사항  직원 이름은 사고 배정에만 쓰며 결과는 보상 MI 드라이브 밖으로 내보내지 않는다. 아직 STM(폭풍
--           전담반, 4월 30일 해산)으로 남은 사고는 코드 정리가 밀린 것으로, 옮겨질 때까지 별도 팀으로 보인다.
-- =====================================================================================================================

-- 1. 팀·직급·경과기간 구간별 미결사고
WITH PARM (AS_AT_DT) AS (
    SELECT DATE('2025-11-14') FROM SYSIBM.SYSDUMMY1
),
OPEN_CLM AS (
    SELECT C.CLM_NO, C.LOB_CD, C.TEAM_CD, C.HNDLR_ID, C.RPTD_DT, C.CLM_STAT_CD,
           DAYS(P.AS_AT_DT) - DAYS(C.RPTD_DT) AS AGE_DAYS
    FROM CLM.CLAIM C
    CROSS JOIN PARM P
    WHERE C.CLM_STAT_CD IN ('OP', 'RO')
      AND C.RPTD_DT <= P.AS_AT_DT
),
CUR_POS AS (
    -- 기준일 현재 유효한 직위: 기준일 이전 VALID_FROM 중 가장 늦은 것
    SELECT PO.EMP_NO, PO.GRADE_CD, PO.JOB_TITLE, PO.MANAGER_EMP_NO,
           ROW_NUMBER() OVER (PARTITION BY PO.EMP_NO ORDER BY PO.VALID_FROM DESC) AS RN
    FROM HR.POSITION PO
    CROSS JOIN PARM P
    WHERE PO.VALID_FROM <= P.AS_AT_DT
),
HANDLER AS (
    SELECT E.EMP_NO,
           COALESCE(CP.GRADE_CD, 'N/K')                         AS GRADE_CD,
           CP.JOB_TITLE,
           TL.FIRST_NAME || ' ' || TL.SURNAME                   AS TEAM_LEADER,
           CASE WHEN E.LEAVE_DATE IS NOT NULL AND E.LEAVE_DATE <= P.AS_AT_DT
                THEN 'Y' ELSE 'N' END                           AS LEAVER_IND
    FROM HR.EMPLOYEE E
    CROSS JOIN PARM P
    LEFT OUTER JOIN CUR_POS CP ON CP.EMP_NO = E.EMP_NO AND CP.RN = 1
    LEFT OUTER JOIN HR.EMPLOYEE TL ON TL.EMP_NO = CP.MANAGER_EMP_NO
),
BANDED AS (
    SELECT O.*,
           COALESCE(H.GRADE_CD, 'N/K')          AS GRADE_CD,
           COALESCE(H.TEAM_LEADER, 'Unassigned') AS TEAM_LEADER,
           COALESCE(H.LEAVER_IND, 'N')          AS LEAVER_IND,
           CASE WHEN O.AGE_DAYS <= 30  THEN '1: 0-30'
                WHEN O.AGE_DAYS <= 90  THEN '2: 31-90'
                WHEN O.AGE_DAYS <= 180 THEN '3: 91-180'
                WHEN O.AGE_DAYS <= 365 THEN '4: 181-365'
                ELSE '5: over 365' END          AS AGE_BAND
    FROM OPEN_CLM O
    LEFT OUTER JOIN HANDLER H ON H.EMP_NO = O.HNDLR_ID
)
SELECT B.TEAM_CD,
       B.GRADE_CD,
       B.AGE_BAND,
       COUNT(*)                                                         AS OPEN_CLAIMS,
       SUM(CASE WHEN B.CLM_STAT_CD = 'RO' THEN 1 ELSE 0 END)            AS REOPENED,
       SUM(CASE WHEN B.LEAVER_IND = 'Y' THEN 1 ELSE 0 END)              AS WITH_LEAVERS,
       SUM(CASE WHEN B.RPTD_DT < DATE('2025-11-03') THEN 1 ELSE 0 END)  AS PRE_RESTRUCTURE,
       DECIMAL(AVG(DOUBLE(B.AGE_DAYS)), 7, 1)                           AS AVG_AGE_DAYS,
       MAX(B.AGE_DAYS)                                                  AS OLDEST_DAYS,
       DECIMAL(100.0 * COUNT(*) / SUM(COUNT(*)) OVER (PARTITION BY B.TEAM_CD), 5, 1) AS PCT_OF_TEAM,
       CASE WHEN B.TEAM_CD = 'FST' AND B.AGE_BAND >= '3' THEN 'REVIEW: OLD FILE ON FAST TRACK'
            WHEN B.TEAM_CD = 'STM' THEN 'RECODE: STORM DESK CLOSED'
            ELSE '' END                                                 AS FLAG
FROM BANDED B
GROUP BY B.TEAM_CD, B.GRADE_CD, B.AGE_BAND
ORDER BY B.TEAM_CD, B.GRADE_CD, B.AGE_BAND
WITH UR;

-- 2. 팀장별로 넘겨받은 사고. 팀별 소계 포함(ROLLUP. 이 서버에서는 GROUPING SETS를 쓰지 않는다)
WITH PARM (AS_AT_DT) AS (
    SELECT DATE('2025-11-14') FROM SYSIBM.SYSDUMMY1
),
CUR_POS AS (
    SELECT PO.EMP_NO, PO.MANAGER_EMP_NO,
           ROW_NUMBER() OVER (PARTITION BY PO.EMP_NO ORDER BY PO.VALID_FROM DESC) AS RN
    FROM HR.POSITION PO
    CROSS JOIN PARM P
    WHERE PO.VALID_FROM <= P.AS_AT_DT
)
SELECT C.TEAM_CD,
       COALESCE(TL.FIRST_NAME || ' ' || TL.SURNAME, 'Unassigned')        AS TEAM_LEADER,
       COUNT(*)                                                          AS OPEN_CLAIMS,
       SUM(CASE WHEN DAYS(P.AS_AT_DT) - DAYS(C.RPTD_DT) > 180 THEN 1 ELSE 0 END) AS OVER_180_DAYS,
       COUNT(DISTINCT C.HNDLR_ID)                                        AS HANDLERS
FROM CLM.CLAIM C
CROSS JOIN PARM P
LEFT OUTER JOIN HR.EMPLOYEE E ON E.EMP_NO = C.HNDLR_ID
LEFT OUTER JOIN CUR_POS CP ON CP.EMP_NO = E.EMP_NO AND CP.RN = 1
LEFT OUTER JOIN HR.EMPLOYEE TL ON TL.EMP_NO = CP.MANAGER_EMP_NO
WHERE C.CLM_STAT_CD IN ('OP', 'RO')
GROUP BY ROLLUP (C.TEAM_CD, COALESCE(TL.FIRST_NAME || ' ' || TL.SURNAME, 'Unassigned'))
ORDER BY C.TEAM_CD, OPEN_CLAIMS DESC
WITH UR;
