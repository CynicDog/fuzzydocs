-- =====================================================================================================================
-- 반복 청구 고객과 보험기간별 사고 건수
--
-- 목적      Hawthorn 조사 뒤 Ciarán 팀장이 거듭 청구하는 계약자를 상시로 볼 수 있게 해 달라고 요청했다. 쿼리 1은
--           기준 분포다. 보종별로 보험기간 중 사고가 0, 1, 2, 3건 이상인 계약이 몇 건인지 내서, "자주"
--           청구한다는 판단을 감이 아니라 전체 계약에 비추어 하게 한다. 쿼리 2는 모든 계약을 합쳐 36개월 안에
--           사고가 3건 이상인 고객을 모집한 중개사와 함께 뽑는다. SIU 월간 선별 검토용.
-- 작성자    Darragh Loughnane, SIU 분석 담당
-- 작성일    2025-05-28
-- 서버      KMCLM01 (Db2), 스키마 CLM. PAS.POLICY_HDR, PAS.CUSTOMER, PAS.BROKER, PAS.PREMIUM_TXN은 KMPAS01
--           (스키마 PAS)을 가리키는 페더레이션 닉네임
-- 원천      CLM.CLAIM(사고 기본), PAS.POLICY_HDR(증권 기본), PAS.CUSTOMER(고객), PAS.BROKER(중개사),
--           PAS.PREMIUM_TXN(보험료 거래)
-- 적재 대상 없음
--
-- 분석 질문  보험기간 한 번에 사고는 보통 몇 건이고, 그보다 훨씬 많이 청구하는 고객은 누구인가?
--
-- 규칙
--   - 사고의 보험기간: POL_NO가 사고와 같고 INCPT_DT <= OCRD_DT < EXPRY_DT인 PAS.POLICY_HDR 행. 어느 보험기간에도
--     들지 않는 사고(해지 후 사고, 다른 증권에 잘못 입력한 사고)는 쿼리 1의 UNMATCHED 행에 세고 따로 조사한다.
--   - 쿼리 1의 대상 보험기간: 2023년 1월 1일~2024년 5월 31일 개시분. 모든 보험기간이 1년을 다 채운 상태다.
--   - 고객은 해당 보험기간의 POLICY_HDR.CUST_NO. 한 고객이 자동차보험과 주택보험을 함께 가질 수 있다.
--   - 쿼리 2는 실행일 전 36개월 동안 일어난 사고를 세되 폭풍 페닉은 뺀다. 폭풍 사고는 고객의 행태가 아니다.
--
-- 변경 이력
--   2025-04-30  DL  최초 작성. 보험기간 구분 없이 증권번호별 사고 건수.
--   2025-05-14  DL  사고일로 보험기간에 대응(5년 가입 고객이 반복 청구자처럼 보였음).
--   2025-05-28  DL  보종별 기준 분포 추가. Ciarán 팀장 요청으로 중개사 추가. 폭풍 사고 제외. Hawthorn 관련
--                   증권처럼 나중에 해지된 보험기간(PAS.PREMIUM_TXN 'CN')의 사고 건수 추가.
--
-- 유의사항  쿼리 2는 고객을 번호로만 식별한다. 이름과 주소는 SIU가 사건을 연 고객에 한해 계약관리시스템에서
--           건별로 조회한다. 목록에 올랐다는 것은 들여다볼 이유일 뿐 조사 결론이 아니다.
-- =====================================================================================================================

-- 1. 보종별, 사고 건수별 보험기간 수
WITH TERM AS (
    SELECT H.POL_NO, H.TERM_SEQ, H.LOB_CD, H.INCPT_DT, H.EXPRY_DT
    FROM PAS.POLICY_HDR H
    WHERE H.INCPT_DT BETWEEN DATE('2023-01-01') AND DATE('2024-05-31')
),
CLAIMS_ON_TERM AS (
    SELECT T.POL_NO, T.TERM_SEQ, T.LOB_CD, COUNT(C.CLM_NO) AS N_CLAIMS
    FROM TERM T
    LEFT OUTER JOIN CLM.CLAIM C
           ON C.POL_NO = T.POL_NO
          AND C.OCRD_DT >= T.INCPT_DT
          AND C.OCRD_DT < T.EXPRY_DT
    GROUP BY T.POL_NO, T.TERM_SEQ, T.LOB_CD
)
SELECT K.LOB_CD,
       CASE WHEN K.N_CLAIMS >= 3 THEN '3+' ELSE CHAR(K.N_CLAIMS) END                   AS CLAIMS_ON_TERM,
       COUNT(*)                                                                         AS TERMS,
       DECIMAL(100.0 * COUNT(*) / SUM(COUNT(*)) OVER (PARTITION BY K.LOB_CD), 5, 1)    AS PCT_OF_TERMS
FROM CLAIMS_ON_TERM K
GROUP BY K.LOB_CD, CASE WHEN K.N_CLAIMS >= 3 THEN '3+' ELSE CHAR(K.N_CLAIMS) END
UNION ALL
SELECT C.LOB_CD, 'UNMATCHED', COUNT(*), DECIMAL(NULL, 5, 1)
FROM CLM.CLAIM C
WHERE C.OCRD_DT >= DATE('2023-01-01')
  AND NOT EXISTS (SELECT 1 FROM PAS.POLICY_HDR H
                  WHERE H.POL_NO = C.POL_NO AND C.OCRD_DT >= H.INCPT_DT AND C.OCRD_DT < H.EXPRY_DT)
GROUP BY C.LOB_CD
ORDER BY 1, 2
WITH UR;

-- 2. 모든 계약을 합쳐 36개월 안에 폭풍 외 사고가 3건 이상인 고객
WITH CLAIM_TERM AS (
    SELECT C.CLM_NO, C.LOB_CD, C.OCRD_DT, C.SIU_REF_IND, H.POL_NO, H.TERM_SEQ, H.CUST_NO, H.BRKR_CD, H.CHNL_CD
    FROM CLM.CLAIM C
    INNER JOIN PAS.POLICY_HDR H
            ON H.POL_NO = C.POL_NO
           AND C.OCRD_DT >= H.INCPT_DT
           AND C.OCRD_DT < H.EXPRY_DT
    WHERE C.OCRD_DT >= CURRENT DATE - 36 MONTHS
      AND COALESCE(C.EVENT_CD, '') <> 'STORM-FENNICK'
),
CANCELLED AS (
    -- 해지 거래가 있는 보험기간: 사고 뒤 당사가 해지했거나 갱신 전에 고객이 해지한 것
    SELECT DISTINCT H.POL_NO, H.TERM_SEQ
    FROM PAS.PREMIUM_TXN X
    INNER JOIN PAS.POLICY_HDR H ON H.POL_NO = X.POL_NO AND H.TERM_SEQ = X.TERM_SEQ
    WHERE X.TXN_TYP_CD = 'CN'
),
RANKED AS (
    SELECT T.CLM_NO, T.LOB_CD, T.OCRD_DT, T.SIU_REF_IND, T.POL_NO, T.TERM_SEQ, T.CUST_NO, T.BRKR_CD, T.CHNL_CD,
           COUNT(*) OVER (PARTITION BY T.CUST_NO)                                         AS N_CLAIMS,
           DAYS(T.OCRD_DT) - DAYS(LAG(T.OCRD_DT) OVER (PARTITION BY T.CUST_NO ORDER BY T.OCRD_DT)) AS DAYS_SINCE_LAST
    FROM CLAIM_TERM T
)
SELECT R.CUST_NO,
       CU.CNTY_NM,
       CU.CUST_TYP_CD,
       MAX(R.N_CLAIMS)                                                AS CLAIMS_36M,
       COUNT(DISTINCT R.LOB_CD)                                       AS LINES_CLAIMED,
       MIN(R.DAYS_SINCE_LAST)                                         AS SHORTEST_GAP_DAYS,
       SUM(CASE WHEN R.SIU_REF_IND = 'Y' THEN 1 ELSE 0 END)           AS ALREADY_REFERRED,
       MAX(COALESCE(B.BRKR_NM, 'Direct'))                             AS BROKER,
       COUNT(DISTINCT CASE WHEN X.POL_NO IS NOT NULL THEN R.CLM_NO END) AS CLAIMS_ON_CANCELLED_TERMS,
       MIN(R.OCRD_DT)                                                 AS FIRST_LOSS,
       MAX(R.OCRD_DT)                                                 AS LAST_LOSS
FROM RANKED R
INNER JOIN PAS.CUSTOMER CU ON CU.CUST_NO = R.CUST_NO
LEFT OUTER JOIN PAS.BROKER B ON B.BRKR_CD = R.BRKR_CD
LEFT OUTER JOIN CANCELLED X ON X.POL_NO = R.POL_NO AND X.TERM_SEQ = R.TERM_SEQ
WHERE R.N_CLAIMS >= 3
GROUP BY R.CUST_NO, CU.CNTY_NM, CU.CUST_TYP_CD
ORDER BY CLAIMS_36M DESC, SHORTEST_GAP_DAYS
WITH UR;
