-- =====================================================================================================================
-- 고액사고 집중관리 목록: 발생손해액, 최근 개별추산액 변경, 최근 30일 사고 파일 활동
--
-- 목적      Ronan 보상총괄이 2주마다 여는 고액사고 회의의 집중관리 목록. 발생손해액이 25만 유로(팀장 합의
--           전결 한도. 이를 넘으면 보상총괄이 결재) 이상인 미결사고 전부에 대해 지급보험금과 개별추산액,
--           개별추산액을 마지막으로 언제 얼마나 바꿨는지, 최근 30일 안에 사고 파일에 메모를 남긴 사람이
--           있는지와 그 사람을 본다. 30일 동안 메모가 없고 90일 동안 개별추산액을 건드리지 않은 고액 건이
--           준비금 검토 때 뒤통수를 치는 사고이므로 맨 앞에 둔다.
-- 작성자    Gavin Hehir, 고액·복합사고팀 보상기술 분석 담당(Ronan Tierney 보상총괄 요청)
-- 작성일    2026-01-12
-- 서버      KMCLM01 (Db2), 스키마 CLM. HR.EMPLOYEE는 KMHR01(hr.EMPLOYEE)을 가리키는 페더레이션 닉네임
-- 원천      CLM.CLAIM(사고 기본), CLM.RESERVE_MVMT(개별추산액 변동), CLM.CLAIM_NOTE(사고 메모), CLM.PAYMENT(지급),
--           HR.EMPLOYEE(직원)
-- 적재 대상 없음
--
-- 분석 질문  미결 고액사고 가운데 어느 것이 움직이고 있고, 어느 것이 멈춰 있는가?
--
-- 규칙
--   - 발생손해액 = 지급보험금 누계(지급 유형 전체) + 현재 개별추산액(보험금과 손해조사비). 개별추산액은
--     사고·준비금 유형별 마지막 CLM.RESERVE_MVMT(NEW_RSV_AMT는 변동 후 금액이지 증감액이 아니다).
--   - 최근 개별추산액 변경: 두 유형을 통틀어 가장 최근 변동의 일자, 증감액(NEW - PREV), 사유 코드. 종결
--     변동('CLS')은 미결사고의 마지막 변동일 수 없으므로 무시한다.
--   - 메모: 실행일 전 30일 안의 NOTE_TS를 가진 CLM.CLAIM_NOTE. 'RI ADVICE' 메모는 활동으로 센다. 배치
--     사용자가 남긴 메모(HR.EMPLOYEE에 없는 AUTHOR_ID, 시스템 일지 기록)는 세지 않는다.
--   - 상태: 'QUIET' 30일간 메모 없음, 'STALE RESERVE' 90일간 개별추산액 변동 없음, 둘 다면 'REVIEW NOW'.
--
-- 변경 이력
--   2025-06-16  GH  최초 작성. 25만 유로 초과 미결사고의 지급보험금과 개별추산액.
--   2025-09-08  GH  최근 개별추산액 변경과 사유 추가. HR.EMPLOYEE로 시스템 일지 메모 제외.
--   2026-01-12  GH  1월 회의용으로 실행일을 파라미터로 변경. 해상 사고 다시 포함(로테르담항 화재).
--
-- 유의사항  Ronan 보상총괄의 후속 확인을 위해 마지막 메모 작성자의 이름을 보인다. 메모 내용은 여기에 없으며
--           사고 파일에서 읽는다. 발생손해액은 재보험 회수와 구상·잔존물 회수 차감 전 금액이다.
-- =====================================================================================================================

WITH PARM (RUN_DT) AS (
    SELECT DATE('2026-01-12') FROM SYSIBM.SYSDUMMY1
),
PAID AS (
    SELECT P.CLM_NO, SUM(P.PAY_AMT) AS PAID_AMT
    FROM CLM.PAYMENT P
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = P.CLM_NO
    WHERE C.CLM_STAT_CD IN ('OP', 'RO')
    GROUP BY P.CLM_NO
),
RSV_SEQ AS (
    SELECT R.CLM_NO, R.RSV_TYP_CD, R.MVMT_DT, R.PREV_RSV_AMT, R.NEW_RSV_AMT, R.RSN_CD,
           ROW_NUMBER() OVER (PARTITION BY R.CLM_NO, R.RSV_TYP_CD ORDER BY R.MVMT_SEQ DESC)  AS RN_TYPE,
           ROW_NUMBER() OVER (PARTITION BY R.CLM_NO ORDER BY R.MVMT_DT DESC, R.MVMT_SEQ DESC) AS RN_ANY
    FROM CLM.RESERVE_MVMT R
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = R.CLM_NO
    WHERE C.CLM_STAT_CD IN ('OP', 'RO')
      AND R.RSN_CD <> 'CLS'
),
RSV AS (
    SELECT S.CLM_NO,
           SUM(CASE WHEN S.RN_TYPE = 1 THEN S.NEW_RSV_AMT ELSE 0 END)                  AS RSV_AMT,
           MAX(CASE WHEN S.RN_ANY = 1 THEN S.MVMT_DT END)                               AS LAST_MVMT_DT,
           MAX(CASE WHEN S.RN_ANY = 1 THEN S.NEW_RSV_AMT - S.PREV_RSV_AMT END)          AS LAST_STEP_AMT,
           MAX(CASE WHEN S.RN_ANY = 1 THEN S.RSN_CD END)                                AS LAST_RSN_CD
    FROM RSV_SEQ S
    GROUP BY S.CLM_NO
),
NOTES AS (
    SELECT N.CLM_NO, N.NOTE_TS,
           E.FIRST_NAME || ' ' || E.SURNAME                                             AS AUTHOR,
           ROW_NUMBER() OVER (PARTITION BY N.CLM_NO ORDER BY N.NOTE_TS DESC)            AS RN
    FROM CLM.CLAIM_NOTE N
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = N.CLM_NO
    INNER JOIN HR.EMPLOYEE E ON E.EMP_NO = N.AUTHOR_ID       -- 직원만: 배치 사용자는 직원이 아니다
    CROSS JOIN PARM X
    WHERE C.CLM_STAT_CD IN ('OP', 'RO')
      AND DATE(N.NOTE_TS) > X.RUN_DT - 30 DAYS
),
NOTE_SUM AS (
    SELECT T.CLM_NO, COUNT(*) AS NOTES_30D,
           MAX(T.NOTE_TS) AS LAST_NOTE_TS,
           MAX(CASE WHEN T.RN = 1 THEN T.AUTHOR END) AS LAST_AUTHOR
    FROM NOTES T
    GROUP BY T.CLM_NO
)
SELECT C.CLM_NO,
       C.LOB_CD,
       C.TEAM_CD,
       C.OCRD_DT,
       COALESCE(C.EVENT_CD, '')                                                         AS EVENT_CD,
       COALESCE(P.PAID_AMT, 0)                                                          AS PAID,
       COALESCE(R.RSV_AMT, 0)                                                           AS CASE_RESERVE,
       COALESCE(P.PAID_AMT, 0) + COALESCE(R.RSV_AMT, 0)                                 AS INCURRED,
       R.LAST_MVMT_DT,
       DAYS(X.RUN_DT) - DAYS(R.LAST_MVMT_DT)                                            AS DAYS_SINCE_RESERVE,
       R.LAST_STEP_AMT,
       R.LAST_RSN_CD,
       COALESCE(NS.NOTES_30D, 0)                                                        AS NOTES_30D,
       NS.LAST_AUTHOR,
       CASE WHEN NS.CLM_NO IS NULL AND DAYS(X.RUN_DT) - DAYS(R.LAST_MVMT_DT) > 90 THEN 'REVIEW NOW'
            WHEN NS.CLM_NO IS NULL THEN 'QUIET'
            WHEN DAYS(X.RUN_DT) - DAYS(R.LAST_MVMT_DT) > 90 THEN 'STALE RESERVE'
            ELSE 'ACTIVE' END                                                           AS STATUS
FROM CLM.CLAIM C
CROSS JOIN PARM X
LEFT OUTER JOIN PAID P ON P.CLM_NO = C.CLM_NO
LEFT OUTER JOIN RSV R ON R.CLM_NO = C.CLM_NO
LEFT OUTER JOIN NOTE_SUM NS ON NS.CLM_NO = C.CLM_NO
WHERE C.CLM_STAT_CD IN ('OP', 'RO')
  AND COALESCE(P.PAID_AMT, 0) + COALESCE(R.RSV_AMT, 0) >= 250000
ORDER BY CASE WHEN NS.CLM_NO IS NULL AND DAYS(X.RUN_DT) - DAYS(R.LAST_MVMT_DT) > 90 THEN 0
              WHEN NS.CLM_NO IS NULL THEN 1 ELSE 2 END,
         INCURRED DESC
WITH UR;
