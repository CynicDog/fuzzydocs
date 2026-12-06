---
title: 차량등급·무사고할인(NCD) 연수별 자동차보험 사고
path: 05 보상/SQL/MI/차량등급·NCD별 자동차보험 사고.sql
original: 05 Claims/SQL/MI/Motor claims by vehicle group and NCD.md
render: sql
dialect: db2
statement: select
author: Cathal Breen, 보상 MI 분석 담당
date: 2025-05-09
audience: Dr Yusuf Adeyemi 요율팀장, Michelle Kearns 코크 보상센터장
---
-- =====================================================================================================================
-- 차량등급·무사고할인(NCD) 연수별 자동차보험 사고
--
-- 목적      자동차보험 요율 검토에 보상 쪽 자료를 보탠다. 손해일 2024년 4월 1일~2025년 3월 31일의 개인용
--           자동차보험 사고를 사고 당시 보험기간의 차량등급과 무사고할인(NCD) 연수로 나눠 사고빈도·사고심도를
--           내고, 최연소 지정운전자의 연령대를 붙인다. 요율팀은 요율 요소는 갖고 있지만 요소별 사고심도는
--           보상시스템에만 있다. Yusuf 팀장은 3월 이후의 수리비 상승이 고등급 차량에 몰려 있는지, 계약 전반에
--           퍼져 있는지를 보려 한다.
-- 작성자    Cathal Breen, 보상 MI 분석 담당, 코크 보상센터
-- 작성일    2025-05-09
-- 서버      KMCLM01 (Db2), 스키마 CLM. PAS.POLICY_HDR, PAS.MOTOR_RISK, PAS.MOTOR_DRIVER, PAS.COVER는
--           KMPAS01(스키마 PAS)을 가리키는 페더레이션 닉네임
-- 원천      CLM.CLAIM(사고 기본), CLM.PAYMENT(지급), CLM.RESERVE_MVMT(개별추산액 변동), PAS.POLICY_HDR(증권
--           기본), PAS.MOTOR_RISK(자동차 위험), PAS.MOTOR_DRIVER(운전자), PAS.COVER(담보)
-- 적재 대상 없음
--
-- 분석 질문  차량등급과 NCD 연수별로 자동차보험 사고가 얼마나 자주, 얼마 규모로 나는가?
--
-- 규칙
--   - 사고의 보험기간: POL_NO가 사고와 같고 INCPT_DT <= OCRD_DT < EXPRY_DT인 PAS.POLICY_HDR. 차량과 NCD는
--     그 POL_NO·TERM_SEQ의 PAS.MOTOR_RISK 값. 지금 값이 아니라 요율 산출 당시 값을 쓴다.
--   - 익스포저: 집계 기간과 겹치는 자동차보험 보험기간의 차량-연(vehicle-year). 보험기간 중 집계 기간 안에
--     든 일수 / 365.
--   - 발생손해액: 지급보험금(CLM.PAYMENT, 지급 유형 전체) + 준비금 유형별 마지막 개별추산액(CLM.RESERVE_MVMT).
--   - NCD 구간: 0, 1-2, 3-4, 5-8, 9 이상(요율 엔진의 구간 그대로). 차량등급은 저장된 값 그대로 01-20.
--   - 최연소 운전자: 사고일 현재 해당 보험기간 PAS.MOTOR_DRIVER 중 가장 어린 운전자의 나이. 25세 미만과
--     70세 이상인 사고를 센다. 생년월일은 건수 집계에만 쓰고 운전자 명단은 뽑지 않는다.
--   - 폭풍 코드가 붙은 자동차 사고는 코드 입력 실수일 뿐이므로 빼지 않는다. 쓰러진 나무에 깔린 차도
--     자동차 사고다.
--
-- 변경 이력
--   2025-04-15  CB  최초 작성. 현재 증권 기준 차량등급별 사고 건수.
--   2025-04-29  CB  사고일로 보험기간을 찾도록 변경(POL_NO·TERM_SEQ로 MOTOR_RISK 조회). 익스포저를 보험기간에서
--                   산출.
--   2025-05-09  CB  발생손해액에 개별추산액 포함. 최연소 운전자 건수 추가. 2025년 1분기 심도를 연간 심도 옆에
--                   표시. 사고 난 보험기간의 평균 자기부담금 추가(PAS.COVER). 자기부담금이 높으면 소액 사고
--                   청구가 줄기 때문.
--
-- 유의사항  집계 기간의 사고는 진전 초기다. 발생손해액은 앞으로 늘어나며, 대인 사고가 많은 고등급 차량에서
--           가장 많이 는다.
-- =====================================================================================================================

WITH PARM (W_START, W_END) AS (
    SELECT DATE('2024-04-01'), DATE('2025-03-31') FROM SYSIBM.SYSDUMMY1
),
TERM_RISK AS (
    SELECT H.POL_NO, H.TERM_SEQ, H.INCPT_DT, H.EXPRY_DT, M.VEH_GRP_CD,
           CASE WHEN M.NCD_YRS = 0 THEN '0' WHEN M.NCD_YRS <= 2 THEN '1-2' WHEN M.NCD_YRS <= 4 THEN '3-4'
                WHEN M.NCD_YRS <= 8 THEN '5-8' ELSE '9+' END                                             AS NCD_BAND,
           DOUBLE(DAYS(CASE WHEN H.EXPRY_DT > X.W_END + 1 DAY THEN X.W_END + 1 DAY ELSE H.EXPRY_DT END)
                - DAYS(CASE WHEN H.INCPT_DT < X.W_START THEN X.W_START ELSE H.INCPT_DT END)) / 365.0   AS VEH_YRS
    FROM PAS.POLICY_HDR H
    INNER JOIN PAS.MOTOR_RISK M ON M.POL_NO = H.POL_NO AND M.TERM_SEQ = H.TERM_SEQ
    CROSS JOIN PARM X
    WHERE H.LOB_CD = 'MOT'
      AND H.INCPT_DT <= X.W_END
      AND H.EXPRY_DT > X.W_START
),
CLAIM_TERM AS (
    SELECT C.CLM_NO, C.OCRD_DT, H.POL_NO, H.TERM_SEQ, M.VEH_GRP_CD,
           CASE WHEN M.NCD_YRS = 0 THEN '0' WHEN M.NCD_YRS <= 2 THEN '1-2' WHEN M.NCD_YRS <= 4 THEN '3-4'
                WHEN M.NCD_YRS <= 8 THEN '5-8' ELSE '9+' END                                             AS NCD_BAND
    FROM CLM.CLAIM C
    INNER JOIN PAS.POLICY_HDR H
            ON H.POL_NO = C.POL_NO
           AND C.OCRD_DT >= H.INCPT_DT
           AND C.OCRD_DT < H.EXPRY_DT
    INNER JOIN PAS.MOTOR_RISK M ON M.POL_NO = H.POL_NO AND M.TERM_SEQ = H.TERM_SEQ
    CROSS JOIN PARM X
    WHERE C.LOB_CD = 'MOT'
      AND C.OCRD_DT BETWEEN X.W_START AND X.W_END
),
YOUNGEST AS (
    SELECT K.CLM_NO,
           MIN(YEAR(K.OCRD_DT - D.BRTH_DT))                                                AS MIN_AGE
    FROM CLAIM_TERM K
    INNER JOIN PAS.MOTOR_DRIVER D ON D.POL_NO = K.POL_NO AND D.TERM_SEQ = K.TERM_SEQ
    GROUP BY K.CLM_NO
),
INCURRED AS (
    SELECT K.CLM_NO,
           COALESCE((SELECT SUM(P.PAY_AMT) FROM CLM.PAYMENT P WHERE P.CLM_NO = K.CLM_NO), 0)
         + COALESCE((SELECT SUM(R.NEW_RSV_AMT) FROM CLM.RESERVE_MVMT R
                     WHERE R.CLM_NO = K.CLM_NO
                       AND R.MVMT_SEQ = (SELECT MAX(R2.MVMT_SEQ) FROM CLM.RESERVE_MVMT R2
                                         WHERE R2.CLM_NO = R.CLM_NO AND R2.RSV_TYP_CD = R.RSV_TYP_CD)), 0) AS INC_AMT
    FROM CLAIM_TERM K
),
TERM_XS AS (
    -- 보험기간 담보 중 가장 높은 자기부담금. 곧 자기차량손해 자기부담금(의무 + 임의)
    SELECT H.POL_NO, H.TERM_SEQ, MAX(CV.XS_AMT) AS MAX_XS
    FROM PAS.COVER CV
    INNER JOIN PAS.POLICY_HDR H ON H.POL_NO = CV.POL_NO AND H.TERM_SEQ = CV.TERM_SEQ
    WHERE H.LOB_CD = 'MOT'
    GROUP BY H.POL_NO, H.TERM_SEQ
),
EXPOSURE AS (
    SELECT T.VEH_GRP_CD, T.NCD_BAND, SUM(T.VEH_YRS) AS VEH_YRS
    FROM TERM_RISK T
    GROUP BY T.VEH_GRP_CD, T.NCD_BAND
),
CLAIMS AS (
    SELECT K.VEH_GRP_CD, K.NCD_BAND,
           COUNT(*)                                                                         AS CLAIMS,
           SUM(I.INC_AMT)                                                                   AS INCURRED,
           AVG(CASE WHEN K.OCRD_DT >= DATE('2025-01-01') THEN I.INC_AMT END)                AS SEV_Q1_2025,
           SUM(CASE WHEN Y.MIN_AGE < 25 THEN 1 ELSE 0 END)                                  AS DRV_UNDER_25,
           SUM(CASE WHEN Y.MIN_AGE >= 70 THEN 1 ELSE 0 END)                                 AS DRV_70_PLUS,
           AVG(XS.MAX_XS)                                                                   AS AVG_EXCESS
    FROM CLAIM_TERM K
    INNER JOIN INCURRED I ON I.CLM_NO = K.CLM_NO
    LEFT OUTER JOIN YOUNGEST Y ON Y.CLM_NO = K.CLM_NO
    LEFT OUTER JOIN TERM_XS XS ON XS.POL_NO = K.POL_NO AND XS.TERM_SEQ = K.TERM_SEQ
    GROUP BY K.VEH_GRP_CD, K.NCD_BAND
)
SELECT E.VEH_GRP_CD,
       E.NCD_BAND,
       DECIMAL(E.VEH_YRS, 11, 1)                                                     AS VEHICLE_YEARS,
       COALESCE(K.CLAIMS, 0)                                                         AS CLAIMS,
       DECIMAL(100.0 * COALESCE(K.CLAIMS, 0) / NULLIF(E.VEH_YRS, 0), 7, 2)           AS FREQUENCY_PCT,
       DECIMAL(K.INCURRED / NULLIF(K.CLAIMS, 0), 11, 0)                              AS SEVERITY,
       DECIMAL(K.SEV_Q1_2025, 11, 0)                                                 AS SEVERITY_Q1_2025,
       DECIMAL(COALESCE(K.INCURRED, 0) / NULLIF(E.VEH_YRS, 0), 11, 0)                AS BURNING_COST,
       K.DRV_UNDER_25,
       K.DRV_70_PLUS,
       DECIMAL(K.AVG_EXCESS, 9, 0)                                                   AS AVG_EXCESS_ON_CLAIMS
FROM EXPOSURE E
LEFT OUTER JOIN CLAIMS K ON K.VEH_GRP_CD = E.VEH_GRP_CD AND K.NCD_BAND = E.NCD_BAND
ORDER BY E.VEH_GRP_CD, E.NCD_BAND
WITH UR;
