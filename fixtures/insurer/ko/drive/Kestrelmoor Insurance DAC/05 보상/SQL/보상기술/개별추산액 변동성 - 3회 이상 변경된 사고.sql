-- =====================================================================================================================
-- 개별추산액 변동성: 개별추산액이 세 번 이상 바뀐 사고
--
-- 목적      보험금 또는 손해조사비 개별추산액이 최초 설정 뒤 세 번 이상 바뀐 사고를 찾아 그 변경을 잰다. 증액
--           횟수, 감액 횟수, 한 번에 바뀐 최대 금액, 최초 개별추산액 대비 순증감, 방향이 뒤집힌 횟수.
--           계리팀(Padraig 계리책임자, 7월)은 자동차 대인 준비금 증액이 개별추산액이 실제를 따라잡는 과정인지,
--           담당자가 사고를 뒤쫓아 가며 올리는 것인지를 물었다. 이 쿼리는 그 물음에 보상 쪽이 내놓는 답이다.
-- 작성자    Gavin Hehir, 고액·복합사고팀 보상기술 분석 담당(Ronan Tierney 보상총괄 요청)
-- 작성일    2025-08-13
-- 서버      KMCLM01 (Db2), 스키마 CLM. HR.EMPLOYEE는 KMHR01(hr.EMPLOYEE)을 가리키는 페더레이션 닉네임
-- 원천      CLM.RESERVE_MVMT(개별추산액 변동), CLM.CLAIM(사고 기본), HR.EMPLOYEE(직원)
-- 적재 대상 없음
--
-- 분석 질문  개별추산액을 거듭 고치는 사고는 어느 것이고, 어느 방향으로, 누가 고치는가?
--
-- 규칙
--   - 변경: 사고·준비금 유형별로 첫 행 다음의 CLM.RESERVE_MVMT 행(MVMT_SEQ 순). 첫 행은 최초 개별추산액이며,
--     LAG로 변경 직전 개별추산액을 얻는다. PREV_RSV_AMT는 LAG 값과 같아야 한다. 다르면 순서가 어긋나게 입력된
--     변동이며 SEQ_BREAKS에 센다.
--   - 종결 변동(RSN_CD 'CLS', 종결 때 개별추산액 0)은 변동성이 아니므로 뺀다.
--   - 방향 전환: 직전 변경과 반대 방향의 변경(증액 뒤 감액, 감액 뒤 증액).
--   - 자기 결재: AUTH_BY가 그 사고의 담당자 본인이고 변경액이 2만 5천 유로 이상인 건(업무절차상 검토 기준).
--     팀장에게 넘긴다.
--   - 범위: 2024년 1월 1일 이후 접수 사고, 전 보종. 폭풍 페닉 사고도 넣되 표시한다.
--
-- 변경 이력
--   2025-07-23  GH  최초 작성. 사고별 변동 건수, 보험금 개별추산액만.
--   2025-08-06  GH  PREV_RSV_AMT 대신 MVMT_SEQ 기준 LAG 사용(자동차 사고 12건의 PREV_RSV_AMT가 0으로 입력돼 있었음).
--   2025-08-13  GH  손해조사비 개별추산액, 방향 전환 추가. HR.EMPLOYEE로 2만 5천 유로 초과 자기 결재 변경 확인.
--
-- 유의사항  전화로 올리고 며칠 뒤 입력한 개별추산액은 한 번의 변경으로 보인다. 기준은 날짜가 아니라 순번이다.
-- =====================================================================================================================

WITH MVMT AS (
    SELECT R.CLM_NO, R.RSV_TYP_CD, R.MVMT_SEQ, R.MVMT_DT, R.RSN_CD, R.AUTH_BY,
           R.PREV_RSV_AMT, R.NEW_RSV_AMT,
           LAG(R.NEW_RSV_AMT) OVER (PARTITION BY R.CLM_NO, R.RSV_TYP_CD ORDER BY R.MVMT_SEQ)     AS LAG_RSV_AMT,
           ROW_NUMBER() OVER (PARTITION BY R.CLM_NO, R.RSV_TYP_CD ORDER BY R.MVMT_SEQ)           AS STEP_NO
    FROM CLM.RESERVE_MVMT R
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = R.CLM_NO
    WHERE C.RPTD_DT >= DATE('2024-01-01')
),
STEP AS (
    SELECT M.CLM_NO, M.RSV_TYP_CD, M.MVMT_SEQ, M.MVMT_DT, M.RSN_CD, M.AUTH_BY,
           M.PREV_RSV_AMT, M.NEW_RSV_AMT, M.LAG_RSV_AMT,
           M.NEW_RSV_AMT - M.LAG_RSV_AMT                                         AS STEP_AMT,
           SIGN(M.NEW_RSV_AMT - M.LAG_RSV_AMT)                                   AS STEP_DIR,
           LAG(SIGN(M.NEW_RSV_AMT - M.LAG_RSV_AMT)) OVER (PARTITION BY M.CLM_NO, M.RSV_TYP_CD
                                                          ORDER BY M.MVMT_SEQ)  AS PRIOR_DIR
    FROM MVMT M
    WHERE M.STEP_NO > 1
      AND M.RSN_CD <> 'CLS'
),
SELF_AUTH AS (
    -- 사고 담당자 본인이 결재한 2만 5천 유로 이상 변경
    SELECT S.CLM_NO, COUNT(*) AS SELF_AUTH_STEPS
    FROM STEP S
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = S.CLM_NO
    INNER JOIN HR.EMPLOYEE E ON E.EMP_NO = S.AUTH_BY
    WHERE ABS(S.STEP_AMT) >= 25000
      AND E.EMP_NO = C.HNDLR_ID
    GROUP BY S.CLM_NO
),
VOLATILE AS (
    SELECT S.CLM_NO,
           COUNT(*)                                                               AS CHANGES,
           SUM(CASE WHEN S.STEP_DIR > 0 THEN 1 ELSE 0 END)                        AS UPS,
           SUM(CASE WHEN S.STEP_DIR < 0 THEN 1 ELSE 0 END)                        AS DOWNS,
           SUM(CASE WHEN S.PRIOR_DIR IS NOT NULL AND S.STEP_DIR <> 0
                     AND S.STEP_DIR = -S.PRIOR_DIR THEN 1 ELSE 0 END)             AS REVERSALS,
           SUM(CASE WHEN S.PREV_RSV_AMT <> S.LAG_RSV_AMT THEN 1 ELSE 0 END)       AS SEQ_BREAKS,
           MAX(ABS(S.STEP_AMT))                                                   AS LARGEST_STEP,
           SUM(S.STEP_AMT)                                                        AS NET_DRIFT,
           SUM(CASE WHEN S.RSV_TYP_CD = 'IN' THEN 1 ELSE 0 END)                   AS IN_CHANGES,
           SUM(CASE WHEN S.RSV_TYP_CD = 'EX' THEN 1 ELSE 0 END)                   AS EX_CHANGES,
           COUNT(DISTINCT S.AUTH_BY)                                              AS AUTHORISERS,
           MIN(S.MVMT_DT)                                                         AS FIRST_CHANGE_DT,
           MAX(S.MVMT_DT)                                                         AS LAST_CHANGE_DT
    FROM STEP S
    GROUP BY S.CLM_NO
    HAVING COUNT(*) >= 3
)
SELECT V.CLM_NO,
       C.LOB_CD,
       C.TEAM_CD,
       C.CLM_STAT_CD,
       CASE WHEN C.EVENT_CD = 'STORM-FENNICK' THEN 'STORM' ELSE '' END               AS EVENT,
       V.CHANGES, V.UPS, V.DOWNS, V.REVERSALS, V.SEQ_BREAKS,
       V.LARGEST_STEP,
       V.NET_DRIFT,
       CASE WHEN V.DOWNS = 0 THEN 'CREEPING UP'
            WHEN V.UPS = 0 THEN 'RELEASING'
            WHEN V.REVERSALS >= 2 THEN 'OSCILLATING'
            ELSE 'MIXED' END                                                        AS PATTERN,
       COALESCE(SA.SELF_AUTH_STEPS, 0)                                              AS SELF_AUTH_STEPS,
       V.AUTHORISERS,
       DAYS(V.LAST_CHANGE_DT) - DAYS(V.FIRST_CHANGE_DT)                             AS DAYS_ACTIVE,
       RANK() OVER (PARTITION BY C.LOB_CD ORDER BY V.CHANGES DESC, V.LARGEST_STEP DESC) AS RANK_IN_LINE
FROM VOLATILE V
INNER JOIN CLM.CLAIM C ON C.CLM_NO = V.CLM_NO
LEFT OUTER JOIN SELF_AUTH SA ON SA.CLM_NO = V.CLM_NO
ORDER BY C.LOB_CD, RANK_IN_LINE
WITH UR;
