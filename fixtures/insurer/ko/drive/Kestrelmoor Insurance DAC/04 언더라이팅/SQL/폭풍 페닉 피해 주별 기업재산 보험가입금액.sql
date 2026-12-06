-- =====================================================================================================================
-- 2025년 2월 3일 유효 기업재산보험: 주별 보험가입금액, 폭풍 피해 주와 나머지 비교
--
-- 목적      Niall 팀장이 오늘 아침 요청한 자료. 폭풍 페닉(Storm Fennick)이 지나간 주의 기업재산 익스포저를
--           폭풍 전담반이 기업성 계약을 처음 파악하는 데 쓰고, 위험당 XoL 재보험자 앞 손해통지(loss advice)에도
--           쓴다. 주별 건물·동산·기업휴지(BI) 보험가입금액, 위험 수, 피해 지역 내 대형 위험, 그중 지붕 조사
--           기록이 없는 위험 수.
-- 분석 질문  폭풍 당일 밤 폭풍 경로에 당사가 인수한 기업재산은 얼마였는가. 위험당 보유(retention)를 넘을 수 있는
--           단일 위험은 어디인가.
-- 작성자    Clodagh Mernagh, 기업재산 언더라이팅 보조(Niall Rafferty 기업재산 언더라이팅팀장 요청)
-- 작성일    2025-02-05
-- 서버      KMPAS01 (Db2), 스키마 PAS
-- 원천      PAS.PROPERTY_RISK(재산 위험 정보), PAS.POLICY_HDR(증권 기본), PAS.COVER(담보)
--
-- 규칙
--   - 폭풍 첫날 유효 계약: INCPT_DT <= 2025-02-03 < EXPRY_DT, 그 전에 해지되지 않은 것.
--   - 기업재산보험(LOB_CD = 'COM'), 아일랜드 본점만(BR_CD = 'IE'). 네덜란드 지점 계약은 피해 지역 밖이었다.
--   - 피해 지역은 2월 5일 자연재해 모델 실행 결과 기준: 골웨이주, 메이요주, 클레어주, 케리주, 코크주,
--     리머릭주, 슬라이고주. PROPERTY_RISK.CNTY_NM은 청약서에 적힌 그대로이므로 공백을 지우고 대문자로 바꾼다.
--     "Co. Cork"와 "Cork City"는 모두 코크로 읽는다.
--   - 위험별 총 보험가입금액 = 건물 + 동산 + 기업휴지. 폭풍 자기부담금은 해당 보험기간 건물 담보(CVR_CD =
--     'BLDG')의 자기부담금이다.
--   - 지붕 조사가 5년이 넘었거나 없으면 표시한다. 총 보험가입금액 200만 유로 이상 위험은 인수 전에 정밀
--     위험조사를 받아야 하므로(인수지침의 조사 기준금액) 조사가 없는 건수를 센다.
--
-- 변경 이력
--   2024-09-12  CM  위험당 XoL 특약 갱신 제출용 최초 작성. 주별 보험가입금액.
--   2025-02-05  CM  폭풍 피해 지역 표시, 2월 3일 유효 기준, 피해 지역 대형 위험, 지붕 조사 경과 연수 추가.
--
-- 유의사항  소재지가 여럿인 계약은 소재지마다 PROPERTY_RISK 행(RISK_SEQ)이 하나씩 있고, 위험당 XoL 특약에서는
--           각각이 한 위험이다. 보험가입금액은 고지 금액이며 재조달가액 평가액이 아니다.
-- =====================================================================================================================

WITH IN_FORCE AS (
    SELECT H.POL_NO, H.TERM_SEQ, H.GWP_AMT
    FROM PAS.POLICY_HDR H
    WHERE H.LOB_CD = 'COM'
      AND H.BR_CD = 'IE'
      AND H.INCPT_DT <= DATE('2025-02-03')
      AND H.EXPRY_DT > DATE('2025-02-03')
      AND (H.CNCL_DT IS NULL OR H.CNCL_DT > DATE('2025-02-03'))
),
RISK AS (
    SELECT R.POL_NO, R.TERM_SEQ, R.RISK_SEQ, R.NACE_CD, R.CNSTR_CD, R.ROOF_SRVY_DT,
           CASE WHEN UPPER(R.CNTY_NM) LIKE '%CORK%' THEN 'CORK'
                ELSE UPPER(TRIM(REPLACE(R.CNTY_NM, 'Co. ', ''))) END                       AS COUNTY,
           COALESCE(R.BLDG_SI_AMT, 0)                                                      AS BLDG_SI,
           COALESCE(R.CNTS_SI_AMT, 0)                                                      AS CNTS_SI,
           COALESCE(R.BI_SI_AMT, 0)                                                        AS BI_SI,
           COALESCE(R.BLDG_SI_AMT, 0) + COALESCE(R.CNTS_SI_AMT, 0) + COALESCE(R.BI_SI_AMT, 0) AS TOTAL_SI
    FROM PAS.PROPERTY_RISK R
    INNER JOIN IN_FORCE F ON F.POL_NO = R.POL_NO AND F.TERM_SEQ = R.TERM_SEQ
),
FLAGGED AS (
    SELECT K.*,
           CASE WHEN K.COUNTY IN ('GALWAY', 'MAYO', 'CLARE', 'KERRY', 'CORK', 'LIMERICK', 'SLIGO')
                THEN 'FOOTPRINT' ELSE 'OUTSIDE' END                                        AS STORM_AREA,
           CASE WHEN K.ROOF_SRVY_DT IS NULL THEN 'NONE'
                WHEN K.ROOF_SRVY_DT < DATE('2025-02-03') - 5 YEARS THEN 'OVER 5 YEARS'
                ELSE 'CURRENT' END                                                         AS ROOF_SURVEY
    FROM RISK K
)
-- 1. 주별 보험가입금액. 피해 지역을 먼저, 아일랜드 기업재산 전체에서 각 주가 차지하는 비중과 함께
SELECT F.STORM_AREA, F.COUNTY,
       COUNT(*)                                                                            AS RISKS,
       COUNT(DISTINCT F.POL_NO)                                                            AS POLICIES,
       SUM(F.BLDG_SI)                                                                      AS BUILDINGS_SI,
       SUM(F.CNTS_SI)                                                                      AS CONTENTS_SI,
       SUM(F.BI_SI)                                                                        AS BI_SI,
       SUM(F.TOTAL_SI)                                                                     AS TOTAL_SI,
       MAX(F.TOTAL_SI)                                                                     AS LARGEST_RISK_SI,
       DECIMAL(100.0 * SUM(F.TOTAL_SI) / SUM(SUM(F.TOTAL_SI)) OVER (), 5, 1)               AS PCT_OF_BOOK,
       DECIMAL(100.0 * SUM(SUM(F.TOTAL_SI)) OVER (PARTITION BY F.STORM_AREA)
               / SUM(SUM(F.TOTAL_SI)) OVER (), 5, 1)                                       AS AREA_PCT_OF_BOOK,
       SUM(CASE WHEN F.ROOF_SURVEY <> 'CURRENT' AND F.TOTAL_SI >= 2000000 THEN 1 ELSE 0 END) AS LARGE_WITHOUT_SURVEY
FROM FLAGGED F
GROUP BY F.STORM_AREA, F.COUNTY
ORDER BY F.STORM_AREA, TOTAL_SI DESC
WITH UR;

-- 2. 피해 지역 대형 위험, 위험당 손해통지용으로 건물 담보 한도와 폭풍 자기부담금 포함
SELECT F.POL_NO, F.TERM_SEQ, F.RISK_SEQ, F.COUNTY, F.NACE_CD, F.CNSTR_CD,
       F.BLDG_SI, F.CNTS_SI, F.BI_SI, F.TOTAL_SI,
       C.LMT_AMT                                                                           AS BLDG_LIMIT,
       C.XS_AMT                                                                            AS STORM_EXCESS,
       F.ROOF_SURVEY,
       RANK() OVER (ORDER BY F.TOTAL_SI DESC)                                              AS RANK_IN_FOOTPRINT,
       RANK() OVER (PARTITION BY F.COUNTY ORDER BY F.TOTAL_SI DESC)                        AS RANK_IN_COUNTY
FROM FLAGGED F
INNER JOIN PAS.POLICY_HDR H ON H.POL_NO = F.POL_NO AND H.TERM_SEQ = F.TERM_SEQ
LEFT OUTER JOIN PAS.COVER C
       ON C.POL_NO = H.POL_NO
      AND C.TERM_SEQ = H.TERM_SEQ
      AND C.CVR_CD = 'BLDG'
WHERE F.STORM_AREA = 'FOOTPRINT'
ORDER BY F.TOTAL_SI DESC
FETCH FIRST 50 ROWS ONLY
WITH UR;
