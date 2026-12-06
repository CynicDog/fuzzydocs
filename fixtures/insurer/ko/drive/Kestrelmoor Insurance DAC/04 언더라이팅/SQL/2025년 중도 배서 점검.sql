-- =====================================================================================================================
-- 2025년 1월~9월 중도 배서: 유형·규모별 보험료 변동과 점검 대상
--
-- 목적      분기별 언더라이팅 품질관리 표본 점검 중 중도 배서(MA) 부분. 건수, 규모, 유형을 보종·채널별로 보고,
--           서류 점검으로 넘길 예외를 뽑는다. 소급 배서, 고액 환급보험료, 며칠 안에 취소된 배서, 해지·만기
--           보험기간의 배서, 보험료와 맞지 않는 부과금이 그 대상이다.
-- 분석 질문  중도 배서를 본래 용도(위험의 변경)로 쓰고 있는가, 아니면 일부는 이름만 배서인 할인이나 정정인가.
-- 작성자    Gavin Tuohy, 언더라이팅 품질관리 분석가(Aoife Carrabine 언더라이팅총괄 요청)
-- 작성일    2025-10-02
-- 서버      KMPAS01 (Db2), 스키마 PAS
-- 원천      PAS.PREMIUM_TXN(보험료 거래), PAS.POLICY_HDR(증권 기본)
--
-- 규칙
--   - 중도 배서는 TXN_TYP_CD = 'MA'이고 2025년 1월 1일~9월 30일에 처리(TXN_DT)된 것.
--   - PAS에는 배서 사유 코드가 없으므로(사유는 배서 문구에 있음) 유형은 거래 자체에서 판단한다.
--       AT INCEPTION   책임개시 후 14일 이내 효력 발생. 대개 청약 내용 정정
--       BACKDATED      처리일보다 30일 넘게 앞선 날짜로 효력 발생
--       REVERSAL       같은 보험기간 직전 MA와 부호가 반대이고, 7일 이내에, 금액 차이가 5유로 이내
--       ADDITIONAL / RETURN  그 밖의 배서, 보험료 부호로 구분
--   - 보험료 절댓값 기준 규모 구간: 25유로 미만, 25~100, 100~500, 500~2,500, 2,500유로 이상.
--   - 부과금 확인, 아일랜드 소재 위험만: MA의 부과금은 보험료의 3%와 0.05유로 이내로 같아야 한다.
--
-- 변경 이력
--   2025-04-03  GT  1분기용 최초 작성. 보종·부호별 MA.
--   2025-07-02  GT  규모 구간, 소급·책임개시 직후 유형, 예외 목록 추가.
--   2025-10-02  GT  취소 배서(같은 보험기간 MA 사이의 LAG), 부과금 확인, 해지·만기 뒤 배서 추가.
--
-- 유의사항  취소 배서 한 쌍은 합치면 0에 가까운 두 거래다. 건수에는 둘 다 남겨 두므로, MA 건수는 실제 변경
--           건수보다 취소 배서 수의 두 배만큼 많다.
-- =====================================================================================================================

WITH MA AS (
    SELECT T.TXN_ID, T.POL_NO, T.TERM_SEQ, T.TXN_DT, T.EFF_DT, T.GWP_AMT, T.LEVY_AMT,
           H.LOB_CD, H.CHNL_CD, H.BR_CD, H.INCPT_DT, H.EXPRY_DT, H.CNCL_DT, H.GWP_AMT              AS TERM_GWP,
           LAG(T.GWP_AMT) OVER (PARTITION BY T.POL_NO, T.TERM_SEQ ORDER BY T.TXN_DT, T.TXN_ID)    AS PREV_GWP,
           LAG(T.TXN_DT)  OVER (PARTITION BY T.POL_NO, T.TERM_SEQ ORDER BY T.TXN_DT, T.TXN_ID)    AS PREV_TXN_DT,
           COUNT(*) OVER (PARTITION BY T.POL_NO, T.TERM_SEQ)                                       AS MAS_ON_TERM
    FROM PAS.PREMIUM_TXN T
    INNER JOIN PAS.POLICY_HDR H ON H.POL_NO = T.POL_NO AND H.TERM_SEQ = T.TERM_SEQ
    WHERE T.TXN_TYP_CD = 'MA'
      AND T.TXN_DT BETWEEN DATE('2025-01-01') AND DATE('2025-09-30')
),
CLASSED AS (
    SELECT M.*,
           CASE WHEN M.PREV_GWP IS NOT NULL
                     AND SIGN(M.PREV_GWP) = -SIGN(M.GWP_AMT)
                     AND ABS(M.PREV_GWP + M.GWP_AMT) <= 5
                     AND DAYS(M.TXN_DT) - DAYS(M.PREV_TXN_DT) <= 7              THEN 'REVERSAL'
                WHEN DAYS(M.EFF_DT) - DAYS(M.INCPT_DT) <= 14                    THEN 'AT INCEPTION'
                WHEN DAYS(M.TXN_DT) - DAYS(M.EFF_DT) > 30                       THEN 'BACKDATED'
                WHEN M.GWP_AMT >= 0                                             THEN 'ADDITIONAL'
                ELSE 'RETURN' END                                                                  AS KIND,
           CASE WHEN ABS(M.GWP_AMT) < 25 THEN '1 UNDER 25'
                WHEN ABS(M.GWP_AMT) < 100 THEN '2 25-100'
                WHEN ABS(M.GWP_AMT) < 500 THEN '3 100-500'
                WHEN ABS(M.GWP_AMT) < 2500 THEN '4 500-2500'
                ELSE '5 2500+' END                                                                 AS SIZE_BAND
    FROM MA M
)
-- 1. 유형·규모 구간·보종별: 건수, 순·총 변동액, 보험기간 보험료 대비 배서 비중
SELECT C.LOB_CD, C.KIND, C.SIZE_BAND,
       COUNT(*)                                                                                    AS ADJUSTMENTS,
       COUNT(DISTINCT C.POL_NO)                                                                    AS POLICIES,
       SUM(C.GWP_AMT)                                                                              AS NET_PREMIUM,
       SUM(ABS(C.GWP_AMT))                                                                         AS GROSS_MOVEMENT,
       DECIMAL(AVG(100.0 * C.GWP_AMT / NULLIF(C.TERM_GWP, 0)), 7, 1)                              AS AVG_PCT_OF_TERM_PREMIUM,
       DECIMAL(100.0 * COUNT(*) / SUM(COUNT(*)) OVER (PARTITION BY C.LOB_CD), 5, 1)                AS PCT_OF_LINE_MAS,
       SUM(CASE WHEN C.CHNL_CD = 'BR' THEN 1 ELSE 0 END)                                           AS VIA_BROKER
FROM CLASSED C
GROUP BY ROLLUP (C.LOB_CD, C.KIND, C.SIZE_BAND)
ORDER BY C.LOB_CD, C.KIND, C.SIZE_BAND
WITH UR;

-- 2. 서류 점검 대상 예외, 큰 순
SELECT C.TXN_ID, C.POL_NO, C.TERM_SEQ, C.LOB_CD, C.CHNL_CD, C.TXN_DT, C.EFF_DT, C.GWP_AMT, C.LEVY_AMT,
       C.KIND, C.MAS_ON_TERM,
       CASE WHEN C.CNCL_DT IS NOT NULL AND C.EFF_DT > C.CNCL_DT THEN 'EFFECTIVE AFTER CANCELLATION'
            WHEN C.EFF_DT >= C.EXPRY_DT THEN 'EFFECTIVE AFTER EXPIRY'
            WHEN C.BR_CD = 'IE' AND ABS(C.LEVY_AMT - 0.03 * C.GWP_AMT) > 0.05 THEN 'LEVY DOES NOT FOLLOW PREMIUM'
            WHEN C.GWP_AMT <= -2500 THEN 'LARGE RETURN PREMIUM'
            WHEN C.KIND = 'BACKDATED' AND C.GWP_AMT < 0 THEN 'BACKDATED RETURN'
            WHEN C.MAS_ON_TERM >= 4 THEN 'FOUR OR MORE MAS ON ONE TERM'
            ELSE 'REVERSAL' END                                                                    AS FINDING
FROM CLASSED C
WHERE (C.CNCL_DT IS NOT NULL AND C.EFF_DT > C.CNCL_DT)
   OR C.EFF_DT >= C.EXPRY_DT
   OR (C.BR_CD = 'IE' AND ABS(C.LEVY_AMT - 0.03 * C.GWP_AMT) > 0.05)
   OR C.GWP_AMT <= -2500
   OR (C.KIND = 'BACKDATED' AND C.GWP_AMT < 0)
   OR C.MAS_ON_TERM >= 4
   OR C.KIND = 'REVERSAL'
ORDER BY ABS(C.GWP_AMT) DESC
WITH UR;
