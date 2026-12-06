-- =====================================================================================================================
-- 2025년 10월 31일 기준 두 상품 이상 보유 고객과, 접촉할 수 있는 단일 상품 고객
--
-- 목적      개인 고객 중 자동차보험과 주택보험을 모두 당사에 가입한 고객 수, 그 비율의 채널별·주별 차이, 마케팅
--           수신에 동의한 단일 상품 고객 수를 본다. 2026년 사업계획의 다상품 할인안 근거 자료이며, Kevin Lally
--           영업총괄이 상품 감독 협의체에 상정한다.
-- 분석 질문  개인보험 계약 중 이미 다상품 고객은 얼마나 되는가, 어디에서 더 늘릴 여지가 있는가, 지금 적법하게
--           두 번째 상품을 권할 수 있는 고객은 몇 명인가.
-- 작성자    Aisling Dorgan, 고객분석 담당(Kevin Lally 영업총괄 요청)
-- 작성일    2025-11-05
-- 서버      KMPAS01 (Db2), 스키마 PAS
-- 원천      PAS.CUSTOMER(고객), PAS.POLICY_HDR(계약 기본)
--
-- 규칙
--   - 개인 고객(CUST_TYP_CD <> 'C'), 아일랜드 본점, 2025년 10월 31일에 유효한 보험기간이 하나 이상 있는 고객
--     (INCPT_DT <= 그날 < EXPRY_DT, 그때까지 해지되지 않음).
--   - 여기서 상품은 보종이다. 개인보험은 MOT와 HHD. 자동차보험 두 건(차량 두 대)은 한 상품으로 세고, 별도
--     열에 따로 보인다.
--   - 채널 구성: 한 계약은 직판, 다른 계약은 중개사를 통한 고객은 "MIXED". 중개사 고객에게 교차판매하는 것은
--     중개사의 몫이므로 MIXED와 BROKER 고객은 접촉 대상에 넣지 않는다.
--   - 접촉 가능: 마케팅 동의(MKTG_CNSNT_IND = 'Y'), 취약 금융소비자 표시 없음(VULN_IND = 'Y' 고객은 캠페인이
--     아니라 취약 금융소비자 절차로 응대), 단일 상품, 직판만.
--
-- 변경 이력
--   2025-02-11  AD  최초 작성: 보유 보종 수별 고객 수.
--   2025-11-05  AD  채널 구성, 주, 동의 여부와 취약 금융소비자, 다차량 가구, 거래기간 추가.
--
-- 유의사항  배우자가 각자 이름으로 가입한 주택보험과 자동차보험은 여기서 고객 두 명이다. PAS에 가구 단위 키가 없다.
--           2025년 6월 개인정보 유출 사고(BN-2025-0611)의 대상 고객은 이 쿼리가 아니라 캠페인 도구의 발송 제외
--           목록에서 빠진다.
-- =====================================================================================================================

WITH LIVE AS (
    SELECT H.CUST_NO, H.POL_NO, H.LOB_CD, H.GWP_AMT,
           CASE WHEN H.BRKR_CD IS NULL THEN 'D' ELSE 'B' END                                     AS CHNL
    FROM PAS.POLICY_HDR H
    WHERE H.BR_CD = 'IE'
      AND H.LOB_CD IN ('MOT', 'HHD')
      AND H.INCPT_DT <= DATE('2025-10-31')
      AND H.EXPRY_DT > DATE('2025-10-31')
      AND (H.CNCL_DT IS NULL OR H.CNCL_DT > DATE('2025-10-31'))
),
PER_CUSTOMER AS (
    SELECT C.CUST_NO, C.CNTY_NM, C.MKTG_CNSNT_IND, C.VULN_IND,
           CASE WHEN C.CRT_TS < TIMESTAMP('2022-11-01-00.00.00') THEN '3+ YEARS' ELSE 'UNDER 3 YEARS' END AS TENURE,
           MAX(CASE WHEN L.LOB_CD = 'MOT' THEN 1 ELSE 0 END)                                     AS HAS_MOT,
           MAX(CASE WHEN L.LOB_CD = 'HHD' THEN 1 ELSE 0 END)                                     AS HAS_HHD,
           SUM(CASE WHEN L.LOB_CD = 'MOT' THEN 1 ELSE 0 END)                                     AS MOT_POLICIES,
           SUM(L.GWP_AMT)                                                                        AS GWP,
           CASE WHEN MIN(L.CHNL) <> MAX(L.CHNL) THEN 'MIXED'
                WHEN MIN(L.CHNL) = 'B' THEN 'BROKER' ELSE 'DIRECT' END                           AS CHANNEL_MIX
    FROM PAS.CUSTOMER C
    INNER JOIN LIVE L ON L.CUST_NO = C.CUST_NO
    WHERE C.CUST_TYP_CD <> 'C'
    GROUP BY C.CUST_NO, C.CNTY_NM, C.MKTG_CNSNT_IND, C.VULN_IND, C.CRT_TS
),
SHAPED AS (
    SELECT P.*,
           CASE WHEN P.HAS_MOT = 1 AND P.HAS_HHD = 1 THEN 'MOTOR + HOME'
                WHEN P.HAS_MOT = 1 THEN 'MOTOR ONLY' ELSE 'HOME ONLY' END                         AS HOLDING
    FROM PER_CUSTOMER P
)
-- 1. 보유 형태·채널 구성·거래기간별 고객 수, 고객당 보험료, 개인보험 고객 중 비중
SELECT S.HOLDING, S.CHANNEL_MIX, S.TENURE,
       COUNT(*)                                                                                  AS CUSTOMERS,
       SUM(CASE WHEN S.MOT_POLICIES > 1 THEN 1 ELSE 0 END)                                       AS MULTI_VEHICLE,
       DECIMAL(AVG(S.GWP), 11, 2)                                                                AS AVG_PREMIUM_PER_CUSTOMER,
       DECIMAL(100.0 * COUNT(*) / SUM(COUNT(*)) OVER (), 5, 1)                                   AS PCT_OF_CUSTOMERS,
       DECIMAL(100.0 * COUNT(*) / SUM(COUNT(*)) OVER (PARTITION BY S.CHANNEL_MIX), 5, 1)         AS PCT_OF_CHANNEL
FROM SHAPED S
GROUP BY S.HOLDING, S.CHANNEL_MIX, S.TENURE
ORDER BY S.CHANNEL_MIX, S.HOLDING, S.TENURE
WITH UR;

-- 2. 주별 다상품 보유율과 접촉 가능한 단일 상품 고객 수(건수만)
SELECT UPPER(TRIM(S.CNTY_NM))                                                                    AS COUNTY,
       COUNT(*)                                                                                  AS CUSTOMERS,
       SUM(CASE WHEN S.HOLDING = 'MOTOR + HOME' THEN 1 ELSE 0 END)                               AS MULTI_PRODUCT,
       DECIMAL(100.0 * SUM(CASE WHEN S.HOLDING = 'MOTOR + HOME' THEN 1 ELSE 0 END) / COUNT(*), 5, 1) AS MULTI_PRODUCT_PCT,
       SUM(CASE WHEN S.HOLDING <> 'MOTOR + HOME' AND S.CHANNEL_MIX = 'DIRECT'
                 AND S.MKTG_CNSNT_IND = 'Y' AND COALESCE(S.VULN_IND, 'N') <> 'Y' THEN 1 ELSE 0 END)  AS CONTACTABLE,
       SUM(CASE WHEN S.HOLDING = 'MOTOR ONLY' AND S.CHANNEL_MIX = 'DIRECT'
                 AND S.MKTG_CNSNT_IND = 'Y' AND COALESCE(S.VULN_IND, 'N') <> 'Y' THEN 1 ELSE 0 END)  AS CONTACTABLE_FOR_HOME,
       RANK() OVER (ORDER BY SUM(CASE WHEN S.HOLDING <> 'MOTOR + HOME' AND S.CHANNEL_MIX = 'DIRECT'
                 AND S.MKTG_CNSNT_IND = 'Y' AND COALESCE(S.VULN_IND, 'N') <> 'Y' THEN 1 ELSE 0 END) DESC) AS RANK_BY_CONTACTABLE
FROM SHAPED S
GROUP BY UPPER(TRIM(S.CNTY_NM))
ORDER BY RANK_BY_CONTACTABLE
WITH UR;
