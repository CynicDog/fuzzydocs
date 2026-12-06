-- =====================================================================================================================
-- 조직 단위별 보상 담당자 업무량
--
-- 목적      코크 팀 체계가 가동된 지 두 달. Michelle 센터장과 Gráinne 인사총괄이 담당자 1인당 업무량을 보상시스템의
--           TEAM_CD가 아니라 인사 조직 단위(조직 개편으로 보상 부문 아래 새로 생긴 단위) 기준으로 보고 싶어 한다.
--           그래야 인력 보고서의 인원, FTE, 결근과 맞대어 볼 수 있다. 단위별로 담당자 수, FTE, 미결 사고,
--           2025년 12월 31일까지 분기 중 배정·종결한 사고, FTE당 미결 사고, 분기 중 결근 일수, 단위장과 상위
--           단위를 낸다.
-- 작성자    Darren Coughlan, 코크 보상센터 보상 MI 분석가
-- 작성일    2026-01-19
-- 서버      KMCLM01 (Db2), 스키마 CLM. HR.EMPLOYEE, HR.ORG_UNIT, HR.POSITION, HR.ABSENCE는 KMHR01(스키마
--           hr)을 가리키는 페더레이션 닉네임
-- 원천      CLM.CLAIM(사고 기본), HR.EMPLOYEE(직원), HR.ORG_UNIT(조직 단위), HR.POSITION(직위), HR.ABSENCE(결근)
-- 적재 대상 없음
--
-- 분석 질문  보상 조직 단위마다 상근 환산(FTE) 담당자 1명당 얼마만큼의 업무를 지고 있는가, 결근까지 감안하면.
--
-- 규칙
--   - 담당자: 12월 31일 현재 미결이거나 분기 중 배정된 사고(HNDLR_ID)를 하나 이상 맡고 있고, 2025년 10월 1일
--     전에 퇴사하지 않은 직원. 소속 단위는 현재의 EMPLOYEE.ORG_UNIT_CD.
--   - FTE: 12월 31일 현재 유효한 직위 기준(그날 이전 가장 최근 VALID_FROM).
--   - 배정: RPTD_DT가 분기 안(배정은 접수 때 이루어짐). 종결: CLSD_DT가 분기 안.
--   - 결근: 분기와 겹치는 HR.ABSENCE의 역일 수, 결근 유형 구분 없이 합산. 병가는 건강정보이므로 단위 합계
--     일수만 보이고 개인별로는 절대 보이지 않으며, SICK_REASON은 읽지 않는다.
--   - 상위 단위(PARENT_CD)와 단위장(HEAD_EMP_NO)을 함께 내어 표가 조직도처럼 읽히게 한다.
--
-- 변경 이력
--   2025-11-24  DC  최초 작성. TEAM_CD별 담당자당 미결 사고.
--   2025-12-15  DC  인사 조직 단위 기준으로 변경, HR.POSITION의 FTE 반영.
--   2026-01-19  DC  12월 31일까지 분기 기준. 결근 일수, 상위 단위와 단위장 추가.
--
-- 유의사항  분기 중 단위를 옮긴 담당자는 현재 단위에서 분기 전체 사고와 함께 센다.
-- =====================================================================================================================

WITH PARM (Q_START, Q_END) AS (
    SELECT DATE('2025-10-01'), DATE('2025-12-31') FROM SYSIBM.SYSDUMMY1
),
WORK AS (
    SELECT C.HNDLR_ID,
           SUM(CASE WHEN C.RPTD_DT <= X.Q_END AND (C.CLSD_DT IS NULL OR C.CLSD_DT > X.Q_END) THEN 1 ELSE 0 END) AS OPEN_AT_END,
           SUM(CASE WHEN C.RPTD_DT BETWEEN X.Q_START AND X.Q_END THEN 1 ELSE 0 END)                       AS ALLOCATED,
           SUM(CASE WHEN C.CLSD_DT BETWEEN X.Q_START AND X.Q_END THEN 1 ELSE 0 END)                       AS CLOSED
    FROM CLM.CLAIM C
    CROSS JOIN PARM X
    WHERE C.HNDLR_ID IS NOT NULL
    GROUP BY C.HNDLR_ID
    HAVING SUM(CASE WHEN C.RPTD_DT <= X.Q_END AND (C.CLSD_DT IS NULL OR C.CLSD_DT > X.Q_END) THEN 1 ELSE 0 END) > 0
        OR SUM(CASE WHEN C.RPTD_DT BETWEEN X.Q_START AND X.Q_END THEN 1 ELSE 0 END) > 0
),
FTE_NOW AS (
    SELECT PO.EMP_NO, PO.FTE,
           ROW_NUMBER() OVER (PARTITION BY PO.EMP_NO ORDER BY PO.VALID_FROM DESC) AS RN
    FROM HR.POSITION PO
    CROSS JOIN PARM X
    WHERE PO.VALID_FROM <= X.Q_END
),
ABSENT AS (
    -- 결근 건별로 분기 안에 드는 일수. 아래에서 단위별로 합산하며 개인별로는 보이지 않는다.
    SELECT A.EMP_NO,
           SUM(DAYS(CASE WHEN COALESCE(A.END_DATE, X.Q_END) > X.Q_END THEN X.Q_END ELSE COALESCE(A.END_DATE, X.Q_END) END)
             - DAYS(CASE WHEN A.START_DATE < X.Q_START THEN X.Q_START ELSE A.START_DATE END) + 1) AS ABS_DAYS
    FROM HR.ABSENCE A
    CROSS JOIN PARM X
    WHERE A.START_DATE <= X.Q_END
      AND COALESCE(A.END_DATE, X.Q_END) >= X.Q_START
    GROUP BY A.EMP_NO
),
HANDLER AS (
    SELECT E.EMP_NO, E.ORG_UNIT_CD, W.OPEN_AT_END, W.ALLOCATED, W.CLOSED,
           COALESCE(F.FTE, 1.000)          AS FTE,
           COALESCE(AB.ABS_DAYS, 0)        AS ABS_DAYS
    FROM WORK W
    INNER JOIN HR.EMPLOYEE E ON E.EMP_NO = W.HNDLR_ID
    CROSS JOIN PARM X
    LEFT OUTER JOIN FTE_NOW F ON F.EMP_NO = E.EMP_NO AND F.RN = 1
    LEFT OUTER JOIN ABSENT AB ON AB.EMP_NO = E.EMP_NO
    WHERE (E.LEAVE_DATE IS NULL OR E.LEAVE_DATE >= X.Q_START)
)
SELECT OU.ORG_UNIT_CD,
       OU.ORG_UNIT_NAME,
       PU.ORG_UNIT_NAME                                                        AS PARENT_UNIT,
       HD.FIRST_NAME || ' ' || HD.SURNAME                                      AS UNIT_HEAD,
       COUNT(*)                                                                AS HANDLERS,
       DECIMAL(SUM(H.FTE), 7, 2)                                               AS FTE,
       SUM(H.OPEN_AT_END)                                                      AS OPEN_AT_31_DEC,
       SUM(H.ALLOCATED)                                                        AS ALLOCATED_Q4,
       SUM(H.CLOSED)                                                           AS CLOSED_Q4,
       DECIMAL(SUM(H.OPEN_AT_END) / NULLIF(SUM(H.FTE), 0), 7, 1)               AS OPEN_PER_FTE,
       DECIMAL(SUM(H.CLOSED) / NULLIF(SUM(H.ALLOCATED), 0), 5, 2)              AS CLOSED_TO_ALLOCATED,
       SUM(H.ABS_DAYS)                                                         AS ABSENCE_DAYS_Q4,
       DECIMAL(SUM(H.ABS_DAYS) / NULLIF(SUM(H.FTE), 0), 7, 1)                  AS ABSENCE_DAYS_PER_FTE,
       RANK() OVER (ORDER BY SUM(H.OPEN_AT_END) / NULLIF(SUM(H.FTE), 0) DESC) AS LOAD_RANK
FROM HANDLER H
INNER JOIN HR.ORG_UNIT OU ON OU.ORG_UNIT_CD = H.ORG_UNIT_CD
LEFT OUTER JOIN HR.ORG_UNIT PU ON PU.ORG_UNIT_CD = OU.PARENT_CD
LEFT OUTER JOIN HR.EMPLOYEE HD ON HD.EMP_NO = OU.HEAD_EMP_NO
GROUP BY OU.ORG_UNIT_CD, OU.ORG_UNIT_NAME, PU.ORG_UNIT_NAME, HD.FIRST_NAME, HD.SURNAME
ORDER BY LOAD_RANK
WITH UR;
