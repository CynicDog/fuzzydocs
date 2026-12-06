---
title: 운전자 벌점과 NCD 연수
path: 03 계리/SQL/요율/운전자 벌점과 NCD 연수.sql
original: 03 Actuarial/SQL/Pricing/Penalty points against NCD years.md
render: sql
dialect: db2
statement: select
author: Róisín Haughey, 요율팀 분석가
date: 2025-03-26
audience: Dr Yusuf Adeyemi, 요율팀장
---
-- =====================================================================================================================
-- 개인용 자동차보험: 운전자 벌점과 차량의 무사고할인(NCD) 연수 교차 분석
--
-- 목적      유효 자동차보험 계약의 운전자가 보유한 벌점과 차량의 무사고 연수(NCD)를 교차 집계한다. 자동차보험
--           요율 검토의 요율요소 작업용. 현재 벌점은 주운전자에게만 요율요소로 쓰인다. 검토 과제는 지정운전자의
--           벌점도 요율에 반영할지, 그리고 벌점에 NCD가 담지 못한 정보가 있는지다.
-- 분석 질문  벌점 있는 운전자가 대부분 낮은 NCD 구간에 있는가(두 요소가 겹쳐 이미 NCD로 보험료를 받고 있는가),
--           아니면 NCD가 높은 차량에 벌점 있는 운전자가 붙은 경우가 많은가.
-- 작성자    Róisín Haughey, 요율팀 분석가(Dr Yusuf Adeyemi 요율팀장 요청)
-- 작성일    2025-03-26
-- 서버      KMPAS01 (Db2), 스키마 PAS
-- 원천      PAS.MOTOR_DRIVER(운전자), PAS.MOTOR_RISK(자동차 위험 정보), PAS.POLICY_HDR(증권 기본)
--
-- 규칙
--   - 2025년 3월 1일 현재 유효하고 그때까지 해지되지 않은 개인용 자동차보험 계약, 아일랜드 본점(자동차보험은
--     전부 아일랜드 계약).
--   - NCD는 차량 기준(MOTOR_RISK.NCD_YRS)으로 계약자가 쌓은 것이고, 벌점은 운전자별(MOTOR_DRIVER.PNLTY_PTS)로
--     계약 시점이나 최근 배서 때 고지한 값이다.
--   - 벌점 구간: 0, 1-2, 3-5, 6-8, 9점 이상(3년 내 12점이면 면허 정지이므로 9점 이상은 상위 승인 대상).
--   - 주운전자는 DRVR_SEQ = 1. "최고 벌점 운전자" 기준은 해당 계약 운전자 중 가장 높은 벌점을 쓴다.
--   - 상관계수는 운전자 행 기준 피어슨 상관계수. 0에 가까우면 두 요소가 거의 독립이라는 뜻이다.
--
-- 변경 이력
--   2024-10-02  RH  최초 작성. 주운전자 벌점을 NCD 구간별로 집계.
--   2025-03-26  RH  지정운전자, 차량별 최고 벌점 운전자, 상관계수, 면허 유형 구분 추가.
--
-- 유의사항  벌점은 자진 고지이며 사고 때에만 확인한다. 외국 면허 소지자(LIC_TYP_CD 'EU', 'IN')는 아일랜드 면허
--           소지자보다 벌점 0점이 많은데, 운전을 잘해서가 아니라 고지를 덜 하기 때문이다.
-- =====================================================================================================================

WITH LIVE AS (
    SELECT H.POL_NO, H.TERM_SEQ
    FROM PAS.POLICY_HDR H
    WHERE H.LOB_CD = 'MOT'
      AND H.INCPT_DT <= DATE('2025-03-01')
      AND H.EXPRY_DT > DATE('2025-03-01')
      AND (H.CNCL_DT IS NULL OR H.CNCL_DT > DATE('2025-03-01'))
),
DRIVER AS (
    SELECT D.POL_NO, D.TERM_SEQ, D.DRVR_SEQ, D.LIC_TYP_CD,
           COALESCE(D.PNLTY_PTS, 0)                                                              AS PTS,
           COALESCE(M.NCD_YRS, 0)                                                                AS NCD,
           MAX(COALESCE(D.PNLTY_PTS, 0)) OVER (PARTITION BY D.POL_NO, D.TERM_SEQ)                AS WORST_PTS_ON_TERM
    FROM PAS.MOTOR_DRIVER D
    INNER JOIN LIVE L         ON L.POL_NO = D.POL_NO AND L.TERM_SEQ = D.TERM_SEQ
    INNER JOIN PAS.MOTOR_RISK M ON M.POL_NO = D.POL_NO AND M.TERM_SEQ = D.TERM_SEQ
),
BANDED AS (
    SELECT X.*,
           CASE WHEN X.PTS = 0 THEN '0' WHEN X.PTS <= 2 THEN '1-2' WHEN X.PTS <= 5 THEN '3-5'
                WHEN X.PTS <= 8 THEN '6-8' ELSE '9+' END                                         AS PTS_BAND,
           CASE WHEN X.NCD = 0 THEN '0' WHEN X.NCD <= 2 THEN '1-2' WHEN X.NCD <= 4 THEN '3-4'
                WHEN X.NCD <= 8 THEN '5-8' ELSE '9+' END                                         AS NCD_BAND,
           CASE WHEN X.DRVR_SEQ = 1 THEN 'MAIN' ELSE 'NAMED' END                                 AS ROLE
    FROM DRIVER X
)
-- 1. 교차표: 벌점 구간·NCD 구간별 운전자 수(주운전자·지정운전자 구분), NCD 구간별 행 비중
SELECT B.ROLE, B.PTS_BAND,
       SUM(CASE WHEN B.NCD_BAND = '0'   THEN 1 ELSE 0 END)                                       AS NCD_0,
       SUM(CASE WHEN B.NCD_BAND = '1-2' THEN 1 ELSE 0 END)                                       AS NCD_1_2,
       SUM(CASE WHEN B.NCD_BAND = '3-4' THEN 1 ELSE 0 END)                                       AS NCD_3_4,
       SUM(CASE WHEN B.NCD_BAND = '5-8' THEN 1 ELSE 0 END)                                       AS NCD_5_8,
       SUM(CASE WHEN B.NCD_BAND = '9+'  THEN 1 ELSE 0 END)                                       AS NCD_9_PLUS,
       COUNT(*)                                                                                  AS DRIVERS,
       DECIMAL(100.0 * SUM(CASE WHEN B.NCD >= 5 THEN 1 ELSE 0 END) / COUNT(*), 5, 1)              AS PCT_ON_NCD_5_PLUS,
       DECIMAL(AVG(1.0 * B.NCD), 5, 2)                                                           AS AVG_NCD
FROM BANDED B
GROUP BY B.ROLE, B.PTS_BAND
ORDER BY B.ROLE, B.PTS_BAND
WITH UR;

-- 2. 두 요소의 중복: 벌점과 NCD의 상관계수(운전자 구분·면허 유형별)
SELECT B.ROLE, B.LIC_TYP_CD,
       COUNT(*)                                                                                  AS DRIVERS,
       SUM(CASE WHEN B.PTS > 0 THEN 1 ELSE 0 END)                                                AS WITH_POINTS,
       DECIMAL(100.0 * SUM(CASE WHEN B.PTS > 0 THEN 1 ELSE 0 END) / COUNT(*), 5, 1)               AS WITH_POINTS_PCT,
       DECIMAL(CORR(1.0 * B.PTS, 1.0 * B.NCD), 6, 3)                                             AS CORR_POINTS_NCD
FROM BANDED B
GROUP BY B.ROLE, B.LIC_TYP_CD
ORDER BY B.ROLE, DRIVERS DESC
WITH UR;

-- 3. NCD 5년 이상 차량 중 최고 벌점 운전자가 3점 이상이고 주운전자는 벌점이 없는 경우. 주운전자만 보는 현행
--    요율요소가 보험료에 반영하지 못하는 위험
SELECT COUNT(DISTINCT B.POL_NO)                                                                  AS VEHICLES,
       SUM(CASE WHEN B.ROLE = 'NAMED' AND B.PTS >= 3 THEN 1 ELSE 0 END)                          AS POINTED_NAMED_DRIVERS,
       DECIMAL(AVG(CASE WHEN B.ROLE = 'NAMED' AND B.PTS >= 3 THEN 1.0 * B.PTS END), 5, 2)        AS AVG_POINTS_OF_THEM
FROM BANDED B
WHERE B.NCD >= 5
  AND B.WORST_PTS_ON_TERM >= 3
  AND NOT EXISTS (SELECT 1 FROM PAS.MOTOR_DRIVER D1
                   WHERE D1.POL_NO = B.POL_NO AND D1.TERM_SEQ = B.TERM_SEQ
                     AND D1.DRVR_SEQ = 1 AND COALESCE(D1.PNLTY_PTS, 0) >= 3)
WITH UR;
