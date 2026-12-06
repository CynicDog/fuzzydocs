---
title: 개인용 자동차보험 NCD·차량등급별 요율 변경 효과
path: 03 계리/SQL/요율/자동차보험 NCD·차량등급별 요율 변경 효과.sql
original: 03 Actuarial/SQL/Pricing/Motor rate change by NCD and vehicle group.md
render: sql
dialect: db2
statement: select
author: Róisín Haughey, 요율팀 분석가
date: 2025-10-14
audience: Dr Yusuf Adeyemi, 요율팀장
---
-- =====================================================================================================================
-- 개인용 자동차보험: 2025년 7월 1일 요율 변경 전후 무사고할인(NCD)·차량등급별 원수보험료
--
-- 목적      2025년 7월 1일 시행 자동차보험 요율 인상의 모니터링. 변경 전 3개월과 변경 후 3개월에 책임개시한
--           신계약·갱신계약의 대당 평균 원수보험료를 NCD 구간과 차량등급 구간별로 내고, 셀별 구성비를 함께 보아
--           실제 보험료 변동을 요율 효과와 구성비(mix) 효과로 나눈다. Dr Yusuf Adeyemi 요율팀장의 언더라이팅위원회
--           보고용.
-- 분석 질문  요율 검토에서 요구한 인상률이 실제로 반영되었는가. 아니면 구성비가 움직여(NCD 높은 운전자 증가, 고등급
--           차량 감소) 평균보험료 변동이 실제 요율 변동과 어긋나 보이는가.
-- 작성자    Róisín Haughey, 요율팀 분석가(Dr Yusuf Adeyemi 요율팀장 요청)
-- 작성일    2025-10-14
-- 서버      KMPAS01 (Db2), 스키마 PAS
-- 원천      PAS.PREMIUM_TXN(보험료 거래), PAS.POLICY_HDR(증권 기본), PAS.MOTOR_RISK(자동차 위험 정보)
--
-- 규칙
--   - 기간은 거래의 책임개시일(EFF_DT) 기준. 변경 전(BEFORE)은 2025년 4월 1일~6월 30일, 변경 후(AFTER)는 7월 1일~
--     9월 30일. 양쪽 모두 3개월로 맞춰 갱신계약의 계절별 구성이 비교되게 한다.
--   - 신계약(NB)과 갱신(RN) 거래만. 중도 배서는 일할 보험료라 평균을 끌어내리고, 해지는 가격 정보가 아니다.
--   - 보험료는 거래의 GWP_AMT(보험부과금 제외). 차량 한 대에 거래 하나. 계약관리시스템의 자동차 보험기간에는
--     MOTOR_RISK 행이 하나뿐이다.
--   - NCD 구간: 0, 1-2, 3-4, 5-8, 9년 이상. 차량등급(VEH_GRP_CD '01'~'20')은 5등급씩 묶는다.
--   - 동일 조건 변동률은 각 셀의 변경 후 구성비를 변경 전 가중치로 고정해 계산한다(셀 단위 라스파이레스 지수).
--     이 값과 평균보험료 단순 변동률의 차이가 구성비 효과다.
--
-- 변경 이력
--   2025-08-06  RH  최초 작성. 7월과 6월 비교, NCD만.
--   2025-10-14  RH  전후 각 3개월로 확대. 차량등급 구간, 구성비 조정 변동률, 직판·중개 구분 추가.
--
-- 유의사항  7월 책임개시 갱신계약은 6월에 새 요율로 갱신 안내가 나갔으므로 변경 후 기간에 옛 요율은 섞이지 않는다.
--           자동차보험의 원장은 계약관리시스템이며 Tessellate 모의 이관 사본은 읽지 않는다. 한쪽이라도 30대 미만인
--           셀은 THIN으로 표시하며, 그 셀만 따로 인용하지 않는다.
-- =====================================================================================================================

WITH WRITTEN AS (
    SELECT T.POL_NO, T.TERM_SEQ, T.TXN_TYP_CD, T.GWP_AMT,
           CASE WHEN T.EFF_DT < DATE('2025-07-01') THEN 'BEFORE' ELSE 'AFTER' END       AS PERIOD,
           CASE WHEN H.CHNL_CD = 'BR' THEN 'BROKER' ELSE 'DIRECT' END                  AS CHANNEL,
           CASE WHEN M.NCD_YRS IS NULL OR M.NCD_YRS = 0 THEN '0'
                WHEN M.NCD_YRS <= 2 THEN '1-2'
                WHEN M.NCD_YRS <= 4 THEN '3-4'
                WHEN M.NCD_YRS <= 8 THEN '5-8'
                ELSE '9+' END                                                          AS NCD_BAND,
           CASE WHEN M.VEH_GRP_CD <= '05' THEN '01-05'
                WHEN M.VEH_GRP_CD <= '10' THEN '06-10'
                WHEN M.VEH_GRP_CD <= '15' THEN '11-15'
                ELSE '16-20' END                                                       AS VEH_GRP_BAND,
           M.CVR_TYP_CD
    FROM PAS.PREMIUM_TXN T
    INNER JOIN PAS.POLICY_HDR H ON H.POL_NO = T.POL_NO AND H.TERM_SEQ = T.TERM_SEQ
    INNER JOIN PAS.MOTOR_RISK M ON M.POL_NO = H.POL_NO AND M.TERM_SEQ = H.TERM_SEQ
    WHERE H.LOB_CD = 'MOT'
      AND T.TXN_TYP_CD IN ('NB', 'RN')
      AND T.EFF_DT BETWEEN DATE('2025-04-01') AND DATE('2025-09-30')
),
CELL AS (
    SELECT W.NCD_BAND, W.VEH_GRP_BAND,
           SUM(CASE WHEN W.PERIOD = 'BEFORE' THEN 1 ELSE 0 END)                         AS N_BEFORE,
           SUM(CASE WHEN W.PERIOD = 'AFTER' THEN 1 ELSE 0 END)                          AS N_AFTER,
           SUM(CASE WHEN W.PERIOD = 'BEFORE' THEN W.GWP_AMT ELSE 0 END)                 AS GWP_BEFORE,
           SUM(CASE WHEN W.PERIOD = 'AFTER' THEN W.GWP_AMT ELSE 0 END)                  AS GWP_AFTER
    FROM WRITTEN W
    GROUP BY W.NCD_BAND, W.VEH_GRP_BAND
),
CELL_AVG AS (
    SELECT C.*,
           C.GWP_BEFORE / NULLIF(C.N_BEFORE, 0)                                         AS AVG_BEFORE,
           C.GWP_AFTER / NULLIF(C.N_AFTER, 0)                                           AS AVG_AFTER,
           1.0 * C.N_BEFORE / NULLIF(SUM(C.N_BEFORE) OVER (), 0)                        AS MIX_BEFORE,
           1.0 * C.N_AFTER / NULLIF(SUM(C.N_AFTER) OVER (), 0)                          AS MIX_AFTER
    FROM CELL C
)
-- 1. 구간표: 전후 평균보험료, 변동률, 전후 구성비
SELECT A.NCD_BAND, A.VEH_GRP_BAND,
       A.N_BEFORE, A.N_AFTER,
       DECIMAL(A.AVG_BEFORE, 11, 2)                                                    AS AVG_PREMIUM_BEFORE,
       DECIMAL(A.AVG_AFTER, 11, 2)                                                     AS AVG_PREMIUM_AFTER,
       DECIMAL(100.0 * (A.AVG_AFTER / NULLIF(A.AVG_BEFORE, 0) - 1), 6, 1)               AS CHANGE_PCT,
       DECIMAL(100.0 * A.MIX_BEFORE, 5, 1)                                             AS MIX_BEFORE_PCT,
       DECIMAL(100.0 * A.MIX_AFTER, 5, 1)                                              AS MIX_AFTER_PCT,
       -- 셀별 동일 조건 변동률 기여도(변경 전 가중치)
       DECIMAL(100.0 * A.MIX_BEFORE * (A.AVG_AFTER - A.AVG_BEFORE)
               / NULLIF(SUM(A.MIX_BEFORE * A.AVG_BEFORE) OVER (), 0), 7, 2)             AS CONTRIBUTION_PTS,
       CASE WHEN A.N_BEFORE < 30 OR A.N_AFTER < 30 THEN 'THIN' ELSE '' END              AS CREDIBILITY
FROM CELL_AVG A
ORDER BY A.NCD_BAND, A.VEH_GRP_BAND
WITH UR;

-- 2. 채널별·전체 한 줄 요약: 평균보험료 단순 변동률과 동일 조건 변동률 비교
SELECT W.CHANNEL,
       SUM(CASE WHEN W.PERIOD = 'BEFORE' THEN 1 ELSE 0 END)                             AS VEHICLES_BEFORE,
       SUM(CASE WHEN W.PERIOD = 'AFTER' THEN 1 ELSE 0 END)                              AS VEHICLES_AFTER,
       DECIMAL(SUM(CASE WHEN W.PERIOD = 'BEFORE' THEN W.GWP_AMT ELSE 0 END)
               / NULLIF(SUM(CASE WHEN W.PERIOD = 'BEFORE' THEN 1 ELSE 0 END), 0), 11, 2) AS AVG_BEFORE,
       DECIMAL(SUM(CASE WHEN W.PERIOD = 'AFTER' THEN W.GWP_AMT ELSE 0 END)
               / NULLIF(SUM(CASE WHEN W.PERIOD = 'AFTER' THEN 1 ELSE 0 END), 0), 11, 2)  AS AVG_AFTER,
       SUM(CASE WHEN W.PERIOD = 'AFTER' AND W.CVR_TYP_CD = 'CMP' THEN 1 ELSE 0 END)     AS COMPREHENSIVE_AFTER,
       SUM(CASE WHEN W.PERIOD = 'AFTER' AND W.TXN_TYP_CD = 'NB' THEN 1 ELSE 0 END)      AS NEW_BUSINESS_AFTER
FROM WRITTEN W
GROUP BY ROLLUP (W.CHANNEL)
ORDER BY W.CHANNEL
WITH UR;
