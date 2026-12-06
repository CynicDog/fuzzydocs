-- =====================================================================================================================
-- 개인용 자동차보험: 25세 미만 지정운전자가 있는 계약, 책임개시월·담보 유형·차량등급별
--
-- 목적      유효 자동차보험 계약 중 책임개시 시점에 25세 미만 운전자를 한 명 이상 지정한 계약의 비중과 2024년
--           1월 이후의 추이. 자동차보험 요율 검토용. 검토에서는 차량손해 사고빈도 상승이 물가 때문인지 계약이
--           젊어졌기 때문인지를 묻고 있으며, 이 쿼리는 그중 구성비 쪽을 본다.
-- 분석 질문  자동차보험 계약이 젊어지고 있는가. 그렇다면 어느 경로인가. 부모 계약에 지정운전자로 추가된 경우
--           (젊은 운전자가 계약자가 아님)인가, 젊은 계약자 본인인가.
-- 작성자    Tadhg Ó Murchú, 요율팀 선임 분석가(Dr Yusuf Adeyemi 요율팀장 요청)
-- 작성일    2025-04-16
-- 서버      KMPAS01 (Db2), 스키마 PAS
-- 원천      PAS.MOTOR_DRIVER(운전자), PAS.MOTOR_RISK(자동차 위험 정보), PAS.POLICY_HDR(증권 기본)
--
-- 규칙
--   - 나이는 보험기간 책임개시일 기준 만 나이(MOTOR_DRIVER.BRTH_DT). 25세 미만은 검토에서 쓰는 요율 구간이고,
--     21세 미만은 젊은 운전자 자기부담금이 이 나이에서 한 단계 바뀌므로 따로 본다.
--   - DRVR_SEQ = 1은 주운전자(보통 계약자), DRVR_SEQ > 1은 지정운전자.
--   - 젊은 운전자를 몇 명 지정했든 계약은 한 번만 센다. 연습면허 소지자(LIC_TYP_CD = 'LP')는 동승자가 있어야만
--     운전할 수 있고 검토에서도 별도 위험으로 다루므로 따로 센다.
--   - 2024년 1월 1일~2025년 3월 31일 책임개시 계약. 신계약·갱신 모두, 해지 계약 포함(보험기간 일부 동안
--     위험을 부담했으므로).
--
-- 변경 이력
--   2024-11-20  TÓM  2025년 사업계획용 최초 작성. 분기별 25세 미만 비중.
--   2025-04-16  TÓM  월별로 변경. 주운전자·지정운전자 구분, 연습면허, 차량등급과 담보 유형 추가.
--
-- 유의사항  운전자 이름, 면허번호, 생년월일은 이 쿼리 밖으로 나가지 않는다. 나이는 쿼리 안에서 구간으로 바꾼다.
--           보험기간 중 추가된 운전자도 추가일 없이 해당 기간의 MOTOR_DRIVER 행에 있으므로, 11개월째에 추가된
--           운전자도 책임개시부터 지정된 것처럼 센다.
-- =====================================================================================================================

WITH DRIVER_AGE AS (
    SELECT D.POL_NO, D.TERM_SEQ, D.DRVR_SEQ, D.LIC_TYP_CD,
           YEAR(H.INCPT_DT - D.BRTH_DT)                                                AS AGE_AT_INCEPTION
    FROM PAS.MOTOR_DRIVER D
    INNER JOIN PAS.POLICY_HDR H ON H.POL_NO = D.POL_NO AND H.TERM_SEQ = D.TERM_SEQ
    WHERE H.LOB_CD = 'MOT'
      AND H.INCPT_DT BETWEEN DATE('2024-01-01') AND DATE('2025-03-31')
),
TERM_FLAGS AS (
    -- 계약당 한 행: 어떤 젊은 운전자를 지정했는지
    SELECT A.POL_NO, A.TERM_SEQ,
           COUNT(*)                                                                    AS DRIVERS,
           MAX(CASE WHEN A.AGE_AT_INCEPTION < 25 THEN 1 ELSE 0 END)                    AS ANY_UNDER_25,
           MAX(CASE WHEN A.AGE_AT_INCEPTION < 21 THEN 1 ELSE 0 END)                    AS ANY_UNDER_21,
           MAX(CASE WHEN A.AGE_AT_INCEPTION < 25 AND A.DRVR_SEQ = 1 THEN 1 ELSE 0 END)  AS MAIN_UNDER_25,
           MAX(CASE WHEN A.AGE_AT_INCEPTION < 25 AND A.DRVR_SEQ > 1 THEN 1 ELSE 0 END)  AS NAMED_UNDER_25,
           MAX(CASE WHEN A.AGE_AT_INCEPTION < 25 AND A.LIC_TYP_CD = 'LP' THEN 1 ELSE 0 END) AS LEARNER_UNDER_25,
           MIN(A.AGE_AT_INCEPTION)                                                     AS YOUNGEST
    FROM DRIVER_AGE A
    GROUP BY A.POL_NO, A.TERM_SEQ
),
BOOK AS (
    SELECT H.POL_NO, H.TERM_SEQ, H.GWP_AMT,
           VARCHAR_FORMAT(H.INCPT_DT, 'YYYY-MM')                                        AS INCEPTION_MONTH,
           M.CVR_TYP_CD,
           CASE WHEN M.VEH_GRP_CD <= '10' THEN '01-10' ELSE '11-20' END                 AS VEH_GRP_BAND,
           F.DRIVERS, F.ANY_UNDER_25, F.ANY_UNDER_21, F.MAIN_UNDER_25, F.NAMED_UNDER_25, F.LEARNER_UNDER_25
    FROM PAS.POLICY_HDR H
    INNER JOIN PAS.MOTOR_RISK M ON M.POL_NO = H.POL_NO AND M.TERM_SEQ = H.TERM_SEQ
    INNER JOIN TERM_FLAGS F     ON F.POL_NO = H.POL_NO AND F.TERM_SEQ = H.TERM_SEQ
    WHERE H.LOB_CD = 'MOT'
)
-- 1. 월별: 경로별 25세 미만 운전자 지정 계약 비중과 3개월 이동 비중
SELECT B.INCEPTION_MONTH,
       COUNT(*)                                                                        AS TERMS,
       SUM(B.ANY_UNDER_25)                                                             AS WITH_UNDER_25,
       SUM(B.MAIN_UNDER_25)                                                            AS MAIN_DRIVER_UNDER_25,
       SUM(B.NAMED_UNDER_25)                                                           AS NAMED_DRIVER_UNDER_25,
       SUM(B.ANY_UNDER_21)                                                             AS WITH_UNDER_21,
       SUM(B.LEARNER_UNDER_25)                                                         AS LEARNER_UNDER_25,
       DECIMAL(100.0 * SUM(B.ANY_UNDER_25) / COUNT(*), 5, 1)                           AS UNDER_25_PCT,
       DECIMAL(100.0 * SUM(SUM(B.ANY_UNDER_25)) OVER (ORDER BY B.INCEPTION_MONTH ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)
               / SUM(COUNT(*)) OVER (ORDER BY B.INCEPTION_MONTH ROWS BETWEEN 2 PRECEDING AND CURRENT ROW), 5, 1)
                                                                                       AS UNDER_25_PCT_3M,
       DECIMAL(AVG(CASE WHEN B.ANY_UNDER_25 = 1 THEN B.GWP_AMT END), 11, 2)             AS AVG_GWP_WITH_YOUNG,
       DECIMAL(AVG(CASE WHEN B.ANY_UNDER_25 = 0 THEN B.GWP_AMT END), 11, 2)             AS AVG_GWP_WITHOUT
FROM BOOK B
GROUP BY B.INCEPTION_MONTH
ORDER BY B.INCEPTION_MONTH
WITH UR;

-- 2. 젊은 운전자의 분포: 2025년 1분기 책임개시 계약의 담보 유형·차량등급별
SELECT B.CVR_TYP_CD, B.VEH_GRP_BAND,
       COUNT(*)                                                                        AS TERMS,
       SUM(B.ANY_UNDER_25)                                                             AS WITH_UNDER_25,
       DECIMAL(100.0 * SUM(B.ANY_UNDER_25) / COUNT(*), 5, 1)                           AS UNDER_25_PCT,
       DECIMAL(100.0 * SUM(B.ANY_UNDER_25) / NULLIF(SUM(SUM(B.ANY_UNDER_25)) OVER (), 0), 5, 1) AS SHARE_OF_YOUNG_PCT,
       DECIMAL(AVG(1.0 * B.DRIVERS), 4, 2)                                             AS AVG_DRIVERS
FROM BOOK B
WHERE B.INCEPTION_MONTH >= '2025-01'
GROUP BY B.CVR_TYP_CD, B.VEH_GRP_BAND
ORDER BY UNDER_25_PCT DESC
WITH UR;
