-- =====================================================================================================================
-- 폭풍 페닉(Storm Fennick): 지붕 위험조사를 받은 건물과 받지 않은 건물의 재물 사고
--
-- 목적      기업재산 인수지침을 다시 쓰고 있는 Niall 팀장이 최근의 지붕 위험조사가 폭풍 때 차이를 만들었는지
--           물었다. 2025년 2월 3일 현재 보험에 든 모든 건물(주택종합, 기업재산)을 폭풍 전 5년 안에 지붕
--           조사를 받은 건물, 조사를 받은 적 없는 건물, 그보다 오래전에 받은 건물로 나누고, 그중 폭풍 페닉
--           사고를 낸 건물 수와 사고 비용을 건물당 비율과 건물 보험가입금액 대비로 본다. 조사받은 건물은
--           대부분 비교적 새 기업재산 건물이어서 그것만으로도 차이가 설명될 수 있으므로 건물 구조등급을 함께
--           둔다.
-- 작성자    Gavin Hehir, 고액·복합사고팀 보상기술 분석 담당
-- 작성일    2025-08-25
-- 서버      KMCLM01 (Db2), 스키마 CLM. PAS.POLICY_HDR, PAS.PROPERTY_RISK는 KMPAS01을 가리키는 페더레이션 닉네임
-- 원천      CLM.CLAIM(사고 기본), CLM.PAYMENT(지급), CLM.RESERVE_MVMT(개별추산액 변동), PAS.POLICY_HDR(증권
--           기본), PAS.PROPERTY_RISK(재물 위험)
-- 적재 대상 없음
--
-- 분석 질문  최근 지붕 위험조사를 받은 건물은 폭풍 페닉 때 사고를 덜 냈는가, 또는 손해가 덜 컸는가?
--
-- 규칙
--   - 위험 노출 건물: 2025년 2월 3일 현재 유효한(INCPT_DT <= 그날 < EXPRY_DT) 주택종합·기업재산 보험기간의
--     PAS.PROPERTY_RISK 행. 그날 전에 해지된 계약은 뺀다.
--   - 폭풍 당시 조사 상태: ROOF_SRVY_DT가 2020년 2월 3일~2025년 2월 2일이면 'RECENT', 그 이전이면 'OLD',
--     null이면 'NONE'. 폭풍 뒤 날짜의 조사는 사고 처리용으로 한 것이므로 RECENT로 치지 않는다.
--   - 사고의 건물: 사고의 보험기간(POL_NO, OCRD_DT가 INCPT_DT와 EXPRY_DT 사이)을 찾고, 그 보험기간에서 사고와
--     같은 주에 있는 위험을 고른다. 한 보험기간에 같은 주의 건물이 여럿이면 RISK_SEQ가 가장 작은 것. 보험기간
--     대부분은 건물이 하나뿐이라 임대사업자의 건물 명세 몇 건에서만 문제가 된다.
--   - 발생손해액: 지급보험금 누계 + 유형별 마지막 개별추산액. 폭풍 사고만(EVENT_CD 'STORM-FENNICK').
--
-- 변경 이력
--   2025-07-14  GH  최초 작성. 조사일 유무별 기업재산 사고 건수만.
--   2025-08-11  GH  주택종합 추가. 위험 노출 건물을 분모로 사용. 폭풍 뒤 날짜의 조사 제외.
--   2025-08-25  GH  건물 구조등급 추가. 건물 보험가입금액 대비 발생손해액 추가.
--
-- 유의사항  사고의 주는 보상 담당자가, 위험의 주는 언더라이터가 입력한다. 둘이 다르면 사고가 건물과 연결되지
--           않는다(쿼리 2의 UNMATCHED_CLAIMS에 센다).
-- =====================================================================================================================

-- 1. 보종·조사 상태·건물 구조등급별 위험 노출 건물, 폭풍 사고와 손해액
WITH AT_RISK AS (
    SELECT H.POL_NO, H.TERM_SEQ, H.LOB_CD, H.INCPT_DT, H.EXPRY_DT, PR.RISK_SEQ, PR.CNTY_NM, PR.CNSTR_CD,
           COALESCE(PR.BLDG_SI_AMT, 0)                                                 AS BLDG_SI,
           CASE WHEN PR.ROOF_SRVY_DT IS NULL THEN 'NONE'
                WHEN PR.ROOF_SRVY_DT BETWEEN DATE('2020-02-03') AND DATE('2025-02-02') THEN 'RECENT'
                WHEN PR.ROOF_SRVY_DT < DATE('2020-02-03') THEN 'OLD'
                ELSE 'NONE' END                                                         AS SURVEY
    FROM PAS.POLICY_HDR H
    INNER JOIN PAS.PROPERTY_RISK PR ON PR.POL_NO = H.POL_NO AND PR.TERM_SEQ = H.TERM_SEQ
    WHERE H.LOB_CD IN ('HHD', 'COM')
      AND H.INCPT_DT <= DATE('2025-02-03') AND H.EXPRY_DT > DATE('2025-02-03')
      AND (H.CNCL_DT IS NULL OR H.CNCL_DT > DATE('2025-02-03'))
),
STORM_CLAIM AS (
    SELECT C.CLM_NO, A.POL_NO, A.TERM_SEQ, A.RISK_SEQ,
           ROW_NUMBER() OVER (PARTITION BY C.CLM_NO ORDER BY A.RISK_SEQ)                AS RN
    FROM CLM.CLAIM C
    INNER JOIN PAS.POLICY_HDR H
            ON H.POL_NO = C.POL_NO
           AND C.OCRD_DT >= H.INCPT_DT
           AND C.OCRD_DT < H.EXPRY_DT
    INNER JOIN AT_RISK A ON A.POL_NO = H.POL_NO AND A.TERM_SEQ = H.TERM_SEQ AND A.CNTY_NM = C.CNTY_NM
    WHERE C.EVENT_CD = 'STORM-FENNICK'
),
COST AS (
    SELECT C.CLM_NO,
           COALESCE(SUM(P.PAY_AMT), 0)
         + COALESCE((SELECT SUM(R.NEW_RSV_AMT) FROM CLM.RESERVE_MVMT R
                     WHERE R.CLM_NO = C.CLM_NO
                       AND R.MVMT_SEQ = (SELECT MAX(R2.MVMT_SEQ) FROM CLM.RESERVE_MVMT R2
                                         WHERE R2.CLM_NO = R.CLM_NO AND R2.RSV_TYP_CD = R.RSV_TYP_CD)), 0) AS INC_AMT
    FROM CLM.CLAIM C
    LEFT OUTER JOIN CLM.PAYMENT P ON P.CLM_NO = C.CLM_NO
    WHERE C.EVENT_CD = 'STORM-FENNICK'
    GROUP BY C.CLM_NO
),
BLDG_CLAIM AS (
    SELECT S.POL_NO, S.TERM_SEQ, S.RISK_SEQ, COUNT(*) AS N_CLAIMS, SUM(K.INC_AMT) AS INC_AMT
    FROM STORM_CLAIM S
    INNER JOIN COST K ON K.CLM_NO = S.CLM_NO
    WHERE S.RN = 1
    GROUP BY S.POL_NO, S.TERM_SEQ, S.RISK_SEQ
)
SELECT A.LOB_CD,
       A.SURVEY,
       A.CNSTR_CD,
       COUNT(*)                                                                         AS BUILDINGS,
       SUM(CASE WHEN B.N_CLAIMS > 0 THEN 1 ELSE 0 END)                                  AS BUILDINGS_CLAIMING,
       DECIMAL(100.0 * SUM(CASE WHEN B.N_CLAIMS > 0 THEN 1 ELSE 0 END) / COUNT(*), 5, 1) AS CLAIM_RATE_PCT,
       SUM(COALESCE(B.INC_AMT, 0))                                                      AS INCURRED,
       DECIMAL(SUM(B.INC_AMT) / NULLIF(SUM(CASE WHEN B.N_CLAIMS > 0 THEN 1 ELSE 0 END), 0), 11, 0) AS AVG_PER_CLAIMING_BLDG,
       DECIMAL(10000.0 * SUM(COALESCE(B.INC_AMT, 0)) / NULLIF(SUM(A.BLDG_SI), 0), 7, 2) AS INCURRED_BPS_OF_SI
FROM AT_RISK A
LEFT OUTER JOIN BLDG_CLAIM B
       ON B.POL_NO = A.POL_NO AND B.TERM_SEQ = A.TERM_SEQ AND B.RISK_SEQ = A.RISK_SEQ
GROUP BY A.LOB_CD, A.SURVEY, A.CNSTR_CD
ORDER BY A.LOB_CD, A.CNSTR_CD, A.SURVEY
WITH UR;

-- 2. 위험 노출 건물과 연결되지 않은 폭풍 사고(주 불일치 또는 유효 보험기간 없음), 보종별
SELECT C.LOB_CD, COUNT(*) AS UNMATCHED_CLAIMS
FROM CLM.CLAIM C
WHERE C.EVENT_CD = 'STORM-FENNICK'
  AND C.LOB_CD IN ('HHD', 'COM')
  AND NOT EXISTS (SELECT 1
                  FROM PAS.POLICY_HDR H
                  INNER JOIN PAS.PROPERTY_RISK PR ON PR.POL_NO = H.POL_NO AND PR.TERM_SEQ = H.TERM_SEQ
                  WHERE H.POL_NO = C.POL_NO
                    AND C.OCRD_DT >= H.INCPT_DT AND C.OCRD_DT < H.EXPRY_DT
                    AND PR.CNTY_NM = C.CNTY_NM)
GROUP BY C.LOB_CD
WITH UR;
