-- =====================================================================================================================
-- 2025년 11월 1일 유효 재산보험: 홍수 위험구역·주별 건물·동산 보험가입금액
--
-- 목적      2026년 재산 자연재해 XoL 갱신용 익스포저 자료의 홍수 부분이자, 폭풍 페닉(Storm Fennick) 이후
--           위험관리위원회가 요청한 홍수 누적 점검. 가계성·기업성 재산보험의 유효 보험가입금액을 위험에 기록된
--           아일랜드 공공사업청(OPW) 홍수지도 구역별, 주별로 집계한다.
-- 분석 질문  당사의 홍수 익스포저는 어디에 몰려 있고 그중 고위험 구역에 얼마가 있는가. 구역 지정이 아예 안 된
--           위험은 몇 건인가(모델링 업체가 당사로서는 피하고 싶은 가정으로 메울 빈칸이다).
-- 작성자    Eoin Kavanagh, 익스포저 관리 분석가(Fergal Dunleavy 재보험팀장, Aoife Carrabine 언더라이팅총괄 요청)
-- 작성일    2025-11-18
-- 서버      KMPAS01 (Db2), 스키마 PAS
-- 원천      PAS.PROPERTY_RISK(재산 위험 정보), PAS.POLICY_HDR(증권 기본)
--
-- 규칙
--   - 2025년 11월 1일 유효하고 그 전에 해지되지 않은 계약. 가계성(HHD)·기업성(COM) 재산보험, 아일랜드 본점만
--     (네덜란드 지점 계약은 따로 모델링하며, 그쪽 홍수 담보는 1차 방어시설 붕괴로 인한 침수를 보상하지 않는다).
--   - FLOOD_ZN_CD는 요율 엔진과 언더라이터가 홍수지도를 보고 기록한 값: 'A' 고위험(하천 연 1% 또는 해안 연
--     0.5% 발생확률), 'B' 중위험, 'C' 저위험 또는 지도 범위 밖. 공백이나 null은 "NOT ZONED".
--   - 건물과 동산만. 기업휴지는 건물을 따라가며 여기가 아니라 기업성 파일로 모델링 업체에 보낸다.
--   - 주 이름은 공백을 지우고 대문자로 바꾼다. 26개 주 이름에 없는 값은 'UNRESOLVED'로 보낸다.
--
-- 변경 이력
--   2024-11-07  EK  2025년 갱신용 최초 작성. 구역별 합계.
--   2025-03-19  EK  폭풍 페닉 이후 주별 구분, 가계성·기업성 분리.
--   2025-11-18  EK  2026년 갱신용 실행. NOT ZONED 건수, 주별 보험가입금액 중 A구역 비중, ROLLUP 추가.
--
-- 유의사항  이미 Tessellate(LARCH01)로 이관된 가계성 계약은 오픈 전까지 계약관리시스템(PAS)에 기존 보험기간으로
--           남아 있으므로 여기서 한 번만 센다. Larch insured_property 행을 여기에 더하지 않는다. 홍수 구역은 견적
--           때 기록하고 갱신 때 다시 확인하지 않으므로, 홍수지도가 마지막으로 개정되기 전에 지정된 위험은 옛 구역을
--           그대로 갖고 있다.
-- =====================================================================================================================

WITH IN_FORCE AS (
    SELECT H.POL_NO, H.TERM_SEQ, H.LOB_CD
    FROM PAS.POLICY_HDR H
    WHERE H.LOB_CD IN ('HHD', 'COM')
      AND H.BR_CD = 'IE'
      AND H.INCPT_DT <= DATE('2025-11-01')
      AND H.EXPRY_DT > DATE('2025-11-01')
      AND (H.CNCL_DT IS NULL OR H.CNCL_DT > DATE('2025-11-01'))
),
RISK AS (
    SELECT F.LOB_CD,
           CASE WHEN UPPER(TRIM(R.CNTY_NM)) IN ('CARLOW', 'CAVAN', 'CLARE', 'CORK', 'DONEGAL', 'DUBLIN', 'GALWAY',
                    'KERRY', 'KILDARE', 'KILKENNY', 'LAOIS', 'LEITRIM', 'LIMERICK', 'LONGFORD', 'LOUTH', 'MAYO',
                    'MEATH', 'MONAGHAN', 'OFFALY', 'ROSCOMMON', 'SLIGO', 'TIPPERARY', 'WATERFORD', 'WESTMEATH',
                    'WEXFORD', 'WICKLOW')
                THEN UPPER(TRIM(R.CNTY_NM)) ELSE 'UNRESOLVED' END                          AS COUNTY,
           CASE WHEN R.FLOOD_ZN_CD IS NULL OR TRIM(R.FLOOD_ZN_CD) = '' THEN 'NOT ZONED'
                ELSE TRIM(R.FLOOD_ZN_CD) END                                               AS FLOOD_ZONE,
           COALESCE(R.BLDG_SI_AMT, 0)                                                      AS BLDG_SI,
           COALESCE(R.CNTS_SI_AMT, 0)                                                      AS CNTS_SI
    FROM PAS.PROPERTY_RISK R
    INNER JOIN IN_FORCE F ON F.POL_NO = R.POL_NO AND F.TERM_SEQ = R.TERM_SEQ
)
-- 1. 홍수 구역·주별, 가계성과 기업성을 나란히. 주별·구역별 합계 포함
SELECT COALESCE(K.FLOOD_ZONE, 'ALL ZONES')                                                 AS FLOOD_ZONE,
       COALESCE(K.COUNTY, 'ALL COUNTIES')                                                  AS COUNTY,
       SUM(CASE WHEN K.LOB_CD = 'HHD' THEN 1 ELSE 0 END)                                   AS HOUSEHOLD_RISKS,
       SUM(CASE WHEN K.LOB_CD = 'HHD' THEN K.BLDG_SI ELSE 0 END)                           AS HOUSEHOLD_BUILDINGS_SI,
       SUM(CASE WHEN K.LOB_CD = 'HHD' THEN K.CNTS_SI ELSE 0 END)                           AS HOUSEHOLD_CONTENTS_SI,
       SUM(CASE WHEN K.LOB_CD = 'COM' THEN 1 ELSE 0 END)                                   AS COMMERCIAL_RISKS,
       SUM(CASE WHEN K.LOB_CD = 'COM' THEN K.BLDG_SI ELSE 0 END)                           AS COMMERCIAL_BUILDINGS_SI,
       SUM(CASE WHEN K.LOB_CD = 'COM' THEN K.CNTS_SI ELSE 0 END)                           AS COMMERCIAL_CONTENTS_SI,
       SUM(K.BLDG_SI + K.CNTS_SI)                                                          AS TOTAL_SI
FROM RISK K
GROUP BY ROLLUP (K.FLOOD_ZONE, K.COUNTY)
ORDER BY K.FLOOD_ZONE, TOTAL_SI DESC
WITH UR;

-- 2. 주별 보험가입금액 중 A구역 비중과 A구역 익스포저 기준 주 순위
SELECT C.COUNTY, C.TOTAL_SI, C.ZONE_A_SI, C.NOT_ZONED_SI, C.NOT_ZONED_RISKS,
       DECIMAL(100.0 * C.ZONE_A_SI / NULLIF(C.TOTAL_SI, 0), 5, 1)                           AS ZONE_A_PCT,
       DECIMAL(100.0 * C.ZONE_A_SI / NULLIF(SUM(C.ZONE_A_SI) OVER (), 0), 5, 1)             AS SHARE_OF_ALL_ZONE_A_PCT,
       DECIMAL(100.0 * SUM(C.ZONE_A_SI) OVER (ORDER BY C.ZONE_A_SI DESC ROWS UNBOUNDED PRECEDING)
               / NULLIF(SUM(C.ZONE_A_SI) OVER (), 0), 5, 1)                                AS CUMULATIVE_ZONE_A_PCT,
       RANK() OVER (ORDER BY C.ZONE_A_SI DESC)                                             AS ZONE_A_RANK
FROM (
    SELECT K.COUNTY,
           SUM(K.BLDG_SI + K.CNTS_SI)                                                      AS TOTAL_SI,
           SUM(CASE WHEN K.FLOOD_ZONE = 'A' THEN K.BLDG_SI + K.CNTS_SI ELSE 0 END)          AS ZONE_A_SI,
           SUM(CASE WHEN K.FLOOD_ZONE = 'NOT ZONED' THEN K.BLDG_SI + K.CNTS_SI ELSE 0 END)  AS NOT_ZONED_SI,
           SUM(CASE WHEN K.FLOOD_ZONE = 'NOT ZONED' THEN 1 ELSE 0 END)                     AS NOT_ZONED_RISKS
    FROM RISK K
    GROUP BY K.COUNTY
) C
ORDER BY ZONE_A_RANK
WITH UR;
