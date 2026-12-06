---
title: SIU 사건 결과와 절감액
path: 05 보상/SQL/SIU/SIU 사건 결과와 절감액.sql
original: 05 Claims/SQL/SIU/SIU case outcomes and savings.md
render: sql
dialect: db2
statement: select
author: Darragh Loughnane, SIU 분석 담당
date: 2025-06-04
audience: Ciarán Mulready SIU팀장, Ronan Tierney 보상총괄(CCO)
---
-- =====================================================================================================================
-- SIU 사건 결과와 절감액: 면책 처리한 사고와 면책 직전에 잡혀 있던 개별추산액
--
-- 목적      SIU가 반기마다 보상관리위원회에 내는 실적 자료. SIU 사건별로 결과, 연결된 사고, 그중 면책 처리한
--           건수, 면책 직전 그 사고에 잡혀 있던 개별추산액(계리팀과 합의한 방식으로 산출한 절감액), 사고가
--           한 번이라도 가졌던 최고 개별추산액, SIU 의뢰가 들어오기 전에 이미 지급한 금액(민사 소송 없이는
--           되찾을 수 없는 누수)을 본다. Hawthorn 조사도 이 사건 중 하나이며 가장 크다. 나머지는 단건 사고다.
-- 작성자    Darragh Loughnane, SIU 분석 담당
-- 작성일    2025-06-04
-- 서버      KMCLM01 (Db2), 스키마 CLM
-- 원천      CLM.SIU_CASE(SIU 사건), CLM.SIU_LINK(SIU 연계 개체), CLM.CLAIM(사고 기본), CLM.RESERVE_MVMT(개별추산액
--           변동), CLM.PAYMENT(지급)
-- 적재 대상 없음
--
-- 분석 질문  SIU 사건마다 어떤 결론이 났고, 연결된 사고를 면책 처리해 얼마를 아꼈는가?
--
-- 규칙
--   - 사건의 사고: 해당 SIU_CASE_ID로 CLM.SIU_LINK에 있는 사고(중복 제거). 사고는 공유 개체마다 한 번씩
--     나오지만 한 건으로 센다.
--   - 면책: RSN_CD 'DCL'인 개별추산액 변동이 있는 사고. 면책 직전 개별추산액은 'DCL' 변동마다의
--     PREV_RSV_AMT(보험금과 손해조사비), 곧 면책으로 환입된 개별추산액이다. 청구액이 아니다. 청구인이 요구한
--     금액은 대개 더 크며 절감액으로 내세울 수 있는 숫자가 아니다.
--   - 최고 개별추산액: 준비금 유형별로 사고가 도달한 NEW_RSV_AMT의 최댓값을 더한 값.
--   - 의뢰 전 지급: 사건 개시일(OPENED_DT) 이전 날짜의 지급. 의뢰 후 지급: 그 이후 지급. 면책 사고에는 의뢰 후
--     지급이 없어야 하며, 있으면 위원회가 예외 건으로 올린다.
--   - SIU_CASE의 결과 코드: 'DCL' 면책, 'GRD' 면책 후 아일랜드 경찰(An Garda Síochána)에 고발, 'NFA' 추가 조치
--     없음(보험금 지급), 'WDN' 청구인의 청구 취하. 사건이 진행 중이면 null.
--
-- 변경 이력
--   2025-01-13  DL  2024년 실적용 최초 작성. 사건과 결과의 건수만.
--   2025-04-28  DL  계리팀과 합의해 절감액을 면책 시 환입된 개별추산액('DCL'의 PREV_RSV_AMT)으로 산출.
--   2025-06-04  DL  최고 개별추산액, 의뢰 전후 지급, 경찰 고발일 추가.
--
-- 유의사항  사건명은 SIU 내부 작업명이므로 위원회 밖에 내보이지 않는다. 청구인 이름은 여기에 나오지 않는다.
-- =====================================================================================================================

WITH CASE_CLAIM AS (
    SELECT DISTINCT L.SIU_CASE_ID, C.CLM_NO, C.LOB_CD, C.CLM_STAT_CD
    FROM CLM.SIU_LINK L
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = L.CLM_NO
),
RSV AS (
    SELECT R.CLM_NO,
           MAX(CASE WHEN R.RSN_CD = 'DCL' THEN 1 ELSE 0 END)                       AS DECLINED,
           MIN(CASE WHEN R.RSN_CD = 'DCL' THEN R.MVMT_DT END)                      AS DCL_DT,
           SUM(CASE WHEN R.RSN_CD = 'DCL' THEN R.PREV_RSV_AMT ELSE 0 END)          AS RSV_BEFORE_DCL
    FROM CLM.RESERVE_MVMT R
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = R.CLM_NO
    WHERE C.SIU_REF_IND = 'Y'
    GROUP BY R.CLM_NO
),
PEAK AS (
    SELECT P.CLM_NO, SUM(P.PEAK_RSV) AS PEAK_RSV
    FROM (SELECT R.CLM_NO, R.RSV_TYP_CD, MAX(R.NEW_RSV_AMT) AS PEAK_RSV
          FROM CLM.RESERVE_MVMT R
          INNER JOIN CLM.CLAIM C ON C.CLM_NO = R.CLM_NO
          WHERE C.SIU_REF_IND = 'Y'
          GROUP BY R.CLM_NO, R.RSV_TYP_CD) P
    GROUP BY P.CLM_NO
),
PAID AS (
    SELECT K.SIU_CASE_ID, K.CLM_NO,
           SUM(CASE WHEN PY.PAY_DT < S.OPENED_DT THEN PY.PAY_AMT ELSE 0 END)       AS PAID_BEFORE,
           SUM(CASE WHEN PY.PAY_DT >= S.OPENED_DT THEN PY.PAY_AMT ELSE 0 END)      AS PAID_AFTER
    FROM CASE_CLAIM K
    INNER JOIN CLM.SIU_CASE S ON S.SIU_CASE_ID = K.SIU_CASE_ID
    INNER JOIN CLM.PAYMENT PY ON PY.CLM_NO = K.CLM_NO
    GROUP BY K.SIU_CASE_ID, K.CLM_NO
)
SELECT S.SIU_CASE_ID,
       S.OPENED_DT,
       S.CLOSED_DT,
       CASE S.OUTCOME_CD WHEN 'DCL' THEN 'Declined'
                         WHEN 'GRD' THEN 'Declined, referred to Garda'
                         WHEN 'NFA' THEN 'No further action'
                         WHEN 'WDN' THEN 'Withdrawn'
                         ELSE 'Open' END                                           AS OUTCOME,
       S.GARDA_REF_DT,
       COUNT(*)                                                                    AS CLAIMS,
       COUNT(DISTINCT K.LOB_CD)                                                    AS LINES,
       SUM(COALESCE(R.DECLINED, 0))                                                AS CLAIMS_DECLINED,
       SUM(COALESCE(R.RSV_BEFORE_DCL, 0))                                          AS RESERVE_RELEASED_ON_DECLINATURE,
       SUM(COALESCE(PK.PEAK_RSV, 0))                                               AS PEAK_RESERVE,
       SUM(COALESCE(PD.PAID_BEFORE, 0))                                            AS PAID_BEFORE_REFERRAL,
       SUM(COALESCE(PD.PAID_AFTER, 0))                                             AS PAID_AFTER_REFERRAL,
       MAX(DAYS(R.DCL_DT) - DAYS(S.OPENED_DT))                                     AS DAYS_OPEN_TO_LAST_DECLINATURE,
       SUM(CASE WHEN R.DECLINED = 1 AND PD.PAID_AFTER > 0 THEN 1 ELSE 0 END)       AS DECLINED_BUT_PAID_AFTER,
       DECIMAL(100.0 * SUM(COALESCE(R.RSV_BEFORE_DCL, 0))
               / NULLIF(SUM(SUM(COALESCE(R.RSV_BEFORE_DCL, 0))) OVER (), 0), 5, 1) AS PCT_OF_ALL_SAVINGS
FROM CLM.SIU_CASE S
INNER JOIN CASE_CLAIM K ON K.SIU_CASE_ID = S.SIU_CASE_ID
LEFT OUTER JOIN RSV R ON R.CLM_NO = K.CLM_NO
LEFT OUTER JOIN PEAK PK ON PK.CLM_NO = K.CLM_NO
LEFT OUTER JOIN PAID PD ON PD.SIU_CASE_ID = K.SIU_CASE_ID AND PD.CLM_NO = K.CLM_NO
GROUP BY S.SIU_CASE_ID, S.OPENED_DT, S.CLOSED_DT, S.OUTCOME_CD, S.GARDA_REF_DT
ORDER BY RESERVE_RELEASED_ON_DECLINATURE DESC
WITH UR;
