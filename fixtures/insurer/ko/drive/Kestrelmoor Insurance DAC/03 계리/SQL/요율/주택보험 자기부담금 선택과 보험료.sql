-- =====================================================================================================================
-- 주택보험: 2025년 건물·가재도구 담보에서 고객이 고른 자기부담금과 그에 따른 보험료
--
-- 목적      Kestrelmoor Home의 기본 자기부담금은 250유로이며, 고객은 보험료를 낮추는 대신 더 높은 선택 자기부담금을
--           고를 수 있다. 2026년 주택보험 요율 검토용으로, 2025년 인수 계약기간에서 고객이 고른 자기부담금 수준,
--           수준별 보험가입금액 1,000유로당 보험료율, 폭풍 페닉(Storm Fennick) 이후 선택이 달라졌는지를 본다.
-- 분석 질문  높은 자기부담금 할인이 제 역할(그 부담을 감당할 수 있는 고객이 골라 낮은 요율을 받는 것)을 하고 있는가,
--           아니면 자기부담금을 가장 먼저 물게 될 폭풍·홍수 지역에서 싼 가격을 사는 수단이 되었는가.
-- 작성자    Sinéad Hurley, 주택보험 요율 분석 담당(Dr Yusuf Adeyemi 요율팀장 요청)
-- 작성일    2025-12-03
-- 서버      KMPAS01 (Db2), 스키마 PAS
-- 원천      PAS.COVER(담보), PAS.POLICY_HDR(증권 머리), PAS.PROPERTY_RISK(재산 위험)
--
-- 규칙
--   - 주택보험 계약기간(LOB_CD = 'HHD') 중 보험시기가 2025년 1월 1일~11월 30일인 신계약과 갱신.
--   - 자기부담금은 건물 담보(CVR_CD = 'BLDG') 기준이며, 가재도구만 가입한 경우는 가재도구 담보('CNTS') 기준.
--     구간: 250(기본), 251~500, 501~1,000, 1,000 초과. 250 미만은 오류(약관에 더 낮은 자기부담금이 없음)로 보고
--     따로 나열한다.
--   - 1,000유로당 요율: 담보의 PREM_AMT ÷ SI_AMT × 1,000.
--   - 폭풍·홍수 지역: 폭풍 페닉 피해 7개 주, 또는 홍수구역 A의 위험.
--   - 전후 비교: 폭풍 이후 갱신 안내문 발송이 시작된 2025년 3월 1일 이전 보험시기 계약기간과 그 이후 계약기간.
--
-- 변경 이력
--   2025-06-18  SH  최초 작성. 건수 기준 자기부담금 구간, 건물만.
--   2025-12-03  SH  가재도구 단독 계약기간, 1,000유로당 요율, 폭풍·홍수 지역, 3월 전후 비교 추가.
--
-- 유의사항  급배수 누출(500유로)과 지반침하(1,000유로) 자기부담금은 약관에 정해져 있어 COVER.XS_AMT에 없다. 이 컬럼은
--           고객이 고른 일반 자기부담금만 담는다. 모의 이관에서 Tessellate로 옮긴 주택 계약기간도 아직 PAS에서 읽는다.
-- =====================================================================================================================

WITH TERM AS (
    SELECT H.POL_NO, H.TERM_SEQ, H.CHNL_CD,
           CASE WHEN H.INCPT_DT < DATE('2025-03-01') THEN 'BEFORE MARCH' ELSE 'FROM MARCH' END     AS PERIOD
    FROM PAS.POLICY_HDR H
    WHERE H.LOB_CD = 'HHD'
      AND H.INCPT_DT BETWEEN DATE('2025-01-01') AND DATE('2025-11-30')
),
MAIN_COVER AS (
    -- 건물 담보. 가재도구 단독 계약기간이면 가재도구 담보
    SELECT C.POL_NO, C.TERM_SEQ, C.CVR_CD, C.SI_AMT, C.XS_AMT, C.PREM_AMT,
           ROW_NUMBER() OVER (PARTITION BY C.POL_NO, C.TERM_SEQ
                              ORDER BY CASE C.CVR_CD WHEN 'BLDG' THEN 1 ELSE 2 END)               AS PICK
    FROM PAS.COVER C
    INNER JOIN TERM T ON T.POL_NO = C.POL_NO AND T.TERM_SEQ = C.TERM_SEQ
    WHERE C.CVR_CD IN ('BLDG', 'CNTS')
),
RISK_AREA AS (
    SELECT R.POL_NO, R.TERM_SEQ,
           MAX(CASE WHEN UPPER(TRIM(R.CNTY_NM)) IN ('GALWAY', 'MAYO', 'CLARE', 'KERRY', 'CORK', 'LIMERICK', 'SLIGO')
                      OR TRIM(R.FLOOD_ZN_CD) = 'A' THEN 1 ELSE 0 END)                             AS STORM_OR_FLOOD
    FROM PAS.PROPERTY_RISK R
    INNER JOIN PAS.POLICY_HDR H ON H.POL_NO = R.POL_NO AND H.TERM_SEQ = R.TERM_SEQ
    WHERE H.LOB_CD = 'HHD'
    GROUP BY R.POL_NO, R.TERM_SEQ
),
CHOSEN AS (
    SELECT T.POL_NO, T.TERM_SEQ, T.PERIOD, T.CHNL_CD, M.CVR_CD, M.SI_AMT, M.XS_AMT, M.PREM_AMT,
           CASE WHEN A.STORM_OR_FLOOD = 1 THEN 'STORM OR FLOOD AREA' ELSE 'ELSEWHERE' END            AS AREA,
           CASE WHEN M.XS_AMT < 250 THEN '0 UNDER 250'
                WHEN M.XS_AMT = 250 THEN '1 250 STANDARD'
                WHEN M.XS_AMT <= 500 THEN '2 251-500'
                WHEN M.XS_AMT <= 1000 THEN '3 501-1000'
                ELSE '4 OVER 1000' END                                                            AS XS_BAND
    FROM TERM T
    INNER JOIN MAIN_COVER M ON M.POL_NO = T.POL_NO AND M.TERM_SEQ = T.TERM_SEQ AND M.PICK = 1
    LEFT OUTER JOIN RISK_AREA A ON A.POL_NO = T.POL_NO AND A.TERM_SEQ = T.TERM_SEQ
)
-- 1. 지역·기간별 선택 자기부담금: 계약기간 수, 칸 안 비중, 1,000유로당 요율과 기본 자기부담금 대비 할인
SELECT X.AREA, X.PERIOD, X.XS_BAND,
       COUNT(*)                                                                                   AS TERMS,
       DECIMAL(100.0 * COUNT(*) / SUM(COUNT(*)) OVER (PARTITION BY X.AREA, X.PERIOD), 5, 1)        AS PCT_OF_CELL,
       DECIMAL(AVG(X.PREM_AMT), 11, 2)                                                            AS AVG_COVER_PREMIUM,
       DECIMAL(1000.0 * SUM(X.PREM_AMT) / NULLIF(SUM(X.SI_AMT), 0), 9, 4)                         AS RATE_PER_1000,
       DECIMAL(100.0 * (SUM(X.PREM_AMT) / NULLIF(SUM(X.SI_AMT), 0)
               / NULLIF(MAX(SUM(CASE WHEN X.XS_BAND = '1 250 STANDARD' THEN X.PREM_AMT END)
                            / NULLIF(SUM(CASE WHEN X.XS_BAND = '1 250 STANDARD' THEN X.SI_AMT END), 0))
                        OVER (PARTITION BY X.AREA, X.PERIOD), 0) - 1), 6, 1)                      AS RATE_VS_STANDARD_PCT,
       SUM(CASE WHEN X.CVR_CD = 'CNTS' THEN 1 ELSE 0 END)                                         AS CONTENTS_ONLY
FROM CHOSEN X
GROUP BY X.AREA, X.PERIOD, X.XS_BAND
ORDER BY X.AREA, X.PERIOD, X.XS_BAND
WITH UR;

-- 2. 약관의 기본보다 낮은 자기부담금: 증권 명세에서 바로잡을 오류
SELECT X.POL_NO, X.TERM_SEQ, X.CVR_CD, X.XS_AMT, X.CHNL_CD, X.PERIOD
FROM CHOSEN X
WHERE X.XS_BAND = '0 UNDER 250'
ORDER BY X.XS_AMT, X.POL_NO
WITH UR;
