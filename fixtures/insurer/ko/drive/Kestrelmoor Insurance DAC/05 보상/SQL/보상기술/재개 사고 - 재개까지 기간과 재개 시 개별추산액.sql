-- =====================================================================================================================
-- 재개 사고: 무엇이 재개되었고, 종결 후 얼마 만에, 재개 때 개별추산액을 얼마로 잡았나
--
-- 목적      폭풍 이후 재개 사고가 늘었다. 현금으로 합의 종결한 사고는 지붕이 다시 새면 돌아오고, 자동차 사고는
--           제3자 측 변호사가 서신을 보내면 돌아온다. 품질점검 체크리스트에 사고를 너무 일찍 종결하는지 묻는
--           항목이 있으며 이 쿼리가 그 근거다. 2025년 재개 건마다 보종, 사고 원인, 팀, 종결 후 경과일수,
--           재개 때 잡은 개별추산액을 보고, 이어서 보종·경과기간 구간별로 합산한다.
-- 작성자    Gavin Hehir, 고액·복합사고팀 보상기술 분석 담당
-- 작성일    2025-11-04
-- 서버      KMCLM01 (Db2), 스키마 CLM
-- 원천      CLM.CLAIM(사고 기본), CLM.RESERVE_MVMT(개별추산액 변동)
-- 적재 대상 없음
--
-- 분석 질문  어떤 사고가 재개되고, 종결 후 얼마 만에, 얼마 규모로 재개되는가?
--
-- 규칙
--   - 종결과 재개는 CLSD_DT(두 번째 종결 때 덮어써진다)가 아니라 개별추산액 변동에서 읽는다. 사유 코드:
--     'CLS' 종결(개별추산액 0), 'ROP' 재개.
--   - 재개: RSN_CD가 'ROP'인 변동, 또는 직전 변동이 종결이고 개별추산액을 0에서 올린 변동. 경과일수는 그
--     종결 변동 이후 일수.
--   - 재개 시 개별추산액: 재개일에 잡은 개별추산액. 보험금과 손해조사비 합계.
--   - 두 번 재개된 사고는 두 행으로 나오며 REOPEN_NO로 차수를 센다.
--   - 경과기간 구간: 30일 이내('PREMATURE CLOSE?'), 31-90, 91-365, 1년 초과.
--
-- 변경 이력
--   2025-08-04  GH  최초 작성. 상태 RO인 사고와 CLSD_DT.
--   2025-09-22  GH  개별추산액 변동에서 읽도록 변경(두 번째 종결 때 CLSD_DT가 덮어써짐). 반복 재개 반영.
--   2025-11-04  GH  사고 원인과 팀 추가. 위원회용으로 보종·경과기간 구간별 요약(쿼리 2) 추가.
--
-- 유의사항  개별추산액 없이 재개한 사고(서신 처리만 하는 건)는 개별추산액이 움직이지 않으므로 잡히지 않는다.
-- =====================================================================================================================

-- 1. 2025년 재개 건별 목록
WITH SEQ AS (
    SELECT R.CLM_NO, R.MVMT_SEQ, R.MVMT_DT, R.RSV_TYP_CD, R.RSN_CD, R.PREV_RSV_AMT, R.NEW_RSV_AMT,
           LAG(R.RSN_CD)  OVER (PARTITION BY R.CLM_NO ORDER BY R.MVMT_SEQ)  AS PRIOR_RSN_CD,
           LAG(R.MVMT_DT) OVER (PARTITION BY R.CLM_NO ORDER BY R.MVMT_SEQ)  AS PRIOR_MVMT_DT
    FROM CLM.RESERVE_MVMT R
),
REOPEN AS (
    SELECT S.CLM_NO, S.MVMT_DT AS REOPEN_DT, MAX(S.PRIOR_MVMT_DT) AS CLOSED_DT
    FROM SEQ S
    WHERE S.RSN_CD = 'ROP'
       OR (S.PRIOR_RSN_CD = 'CLS' AND S.PREV_RSV_AMT = 0 AND S.NEW_RSV_AMT > 0)
    GROUP BY S.CLM_NO, S.MVMT_DT
),
REOPEN_RSV AS (
    SELECT O.CLM_NO, O.REOPEN_DT, O.CLOSED_DT,
           SUM(R.NEW_RSV_AMT)                                                      AS RSV_ON_REOPEN,
           SUM(CASE WHEN R.RSV_TYP_CD = 'IN' THEN R.NEW_RSV_AMT ELSE 0 END)        AS RSV_IN,
           SUM(CASE WHEN R.RSV_TYP_CD = 'EX' THEN R.NEW_RSV_AMT ELSE 0 END)        AS RSV_EX
    FROM REOPEN O
    INNER JOIN CLM.RESERVE_MVMT R ON R.CLM_NO = O.CLM_NO AND R.MVMT_DT = O.REOPEN_DT
    GROUP BY O.CLM_NO, O.REOPEN_DT, O.CLOSED_DT
)
SELECT C.CLM_NO,
       C.LOB_CD,
       C.CAUSE_CD,
       C.TEAM_CD,
       COALESCE(C.EVENT_CD, '')                                                     AS EVENT_CD,
       X.CLOSED_DT,
       X.REOPEN_DT,
       DAYS(X.REOPEN_DT) - DAYS(X.CLOSED_DT)                                        AS DAYS_CLOSED,
       ROW_NUMBER() OVER (PARTITION BY C.CLM_NO ORDER BY X.REOPEN_DT)               AS REOPEN_NO,
       X.RSV_IN,
       X.RSV_EX,
       X.RSV_ON_REOPEN,
       C.CLM_STAT_CD                                                                AS STATUS_NOW,
       CASE WHEN DAYS(X.REOPEN_DT) - DAYS(X.CLOSED_DT) <= 30 THEN 'PREMATURE CLOSE?'
            ELSE '' END                                                             AS QA_FLAG
FROM REOPEN_RSV X
INNER JOIN CLM.CLAIM C ON C.CLM_NO = X.CLM_NO
WHERE X.REOPEN_DT BETWEEN DATE('2025-01-01') AND DATE('2025-10-31')
ORDER BY X.REOPEN_DT DESC, C.CLM_NO
WITH UR;

-- 2. 2025년 재개 건의 보종·경과기간 구간별 집계
WITH SEQ AS (
    SELECT R.CLM_NO, R.MVMT_DT, R.RSN_CD, R.PREV_RSV_AMT, R.NEW_RSV_AMT,
           LAG(R.RSN_CD)  OVER (PARTITION BY R.CLM_NO ORDER BY R.MVMT_SEQ) AS PRIOR_RSN_CD,
           LAG(R.MVMT_DT) OVER (PARTITION BY R.CLM_NO ORDER BY R.MVMT_SEQ) AS PRIOR_MVMT_DT
    FROM CLM.RESERVE_MVMT R
)
SELECT C.LOB_CD,
       CASE WHEN DAYS(S.MVMT_DT) - DAYS(S.PRIOR_MVMT_DT) <= 30  THEN '1: within 30 days'
            WHEN DAYS(S.MVMT_DT) - DAYS(S.PRIOR_MVMT_DT) <= 90  THEN '2: 31-90 days'
            WHEN DAYS(S.MVMT_DT) - DAYS(S.PRIOR_MVMT_DT) <= 365 THEN '3: 91-365 days'
            ELSE '4: over a year' END                                    AS LAG_BAND,
       COUNT(DISTINCT C.CLM_NO)                                          AS CLAIMS,
       SUM(S.NEW_RSV_AMT)                                                AS RESERVE_ON_REOPEN,
       DECIMAL(AVG(S.NEW_RSV_AMT), 15, 0)                                AS AVG_MOVEMENT
FROM SEQ S
INNER JOIN CLM.CLAIM C ON C.CLM_NO = S.CLM_NO
WHERE (S.RSN_CD = 'ROP' OR (S.PRIOR_RSN_CD = 'CLS' AND S.PREV_RSV_AMT = 0 AND S.NEW_RSV_AMT > 0))
  AND S.MVMT_DT BETWEEN DATE('2025-01-01') AND DATE('2025-10-31')
GROUP BY C.LOB_CD,
       CASE WHEN DAYS(S.MVMT_DT) - DAYS(S.PRIOR_MVMT_DT) <= 30  THEN '1: within 30 days'
            WHEN DAYS(S.MVMT_DT) - DAYS(S.PRIOR_MVMT_DT) <= 90  THEN '2: 31-90 days'
            WHEN DAYS(S.MVMT_DT) - DAYS(S.PRIOR_MVMT_DT) <= 365 THEN '3: 91-365 days'
            ELSE '4: over a year' END
ORDER BY C.LOB_CD, LAG_BAND
WITH UR;
