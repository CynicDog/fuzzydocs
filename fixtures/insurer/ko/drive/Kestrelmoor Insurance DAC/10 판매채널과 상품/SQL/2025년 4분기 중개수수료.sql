-- =====================================================================================================================
-- 2025년 10월~12월 중개수수료: 중개사·보종별 실제 수수료율과 약정 수수료율 비교
--
-- 목적      2025년 4분기에 중개사별로 계상한 중개수수료를 보종별로 집계하고, 실현 수수료율(수수료 ÷ 원수보험료)이
--           중개사 업무협약(TOBA)의 약정 수수료율과 얼마나 다른지 본다. Kevin Lally 영업총괄의 분기 중개사 점검과
--           보험판매지침(IDD) 이해상충 관리 파일에 쓴다. 실현율이 약정률보다 높으면 약정하지 않은 수수료를 지급한
--           것이다.
-- 작성자    Méabh Corrigan, 영업분석 담당(Kevin Lally 영업총괄 요청)
-- 작성일    2026-01-08
-- 서버      KMPAS01 (Db2), 스키마 PAS
-- 원천      PAS.PREMIUM_TXN(보험료 거래), PAS.POLICY_HDR(계약 기본), PAS.BROKER(중개사)
-- 적재 대상 없음
--
-- 규칙
--   - 분기는 보험료와 수수료를 계상한 거래일(TXN_DT) 기준. 효력일 기준이 아니다.
--   - 거래 유형 전부 포함: 신계약(NB), 갱신(RN), 중도 배서(MA), 해지(CN). 해지는 음수 보험료를 계상하고 같은
--     수수료율로 수수료를 환수하므로, 해지가 많은 중개사라도 실현율은 약정률에 맞아야 한다.
--   - 약정 수수료율은 보종·지점별로 중개사 업무협약에서 가져온다(아래 AGREED). 자동차·주택보험은 중개 채널
--     수수료율이며, 직판 계약에는 수수료가 없다.
--   - 허용오차: 위아래 0.25%p. 소액 중도 배서의 반올림 차이를 감안한 값이다.
--
-- 변경 이력
--   2025-04-09  MC  1분기용 최초 작성: 중개사별 수수료만.
--   2025-07-08  MC  보종별 분리, 약정 수수료율 표 추가, 네덜란드 기업보험은 별도 수수료율 적용.
--   2025-10-07  MC  예외 목록 추가: 직판 계약에 붙은 수수료, 거래가 중단된 중개사, 거래일 이후에 체결된 업무협약.
--   2026-01-08  MC  4분기 실행. 중개사별 보종 내 순위와 보험료 비중 추가.
--
-- 유의사항  유로만 대상. 네덜란드 적하보험도 유로로 계상하므로 환산이 없다. 이익수수료와 물량 장려수수료(override)는
--           계약관리시스템 밖에서 지급하므로 여기에 나오지 않는다.
-- =====================================================================================================================

-- 1. 중개사·보종별 수수료, 실현 수수료율과 약정 수수료율 비교
WITH PERIOD (FROM_DT, TO_DT) AS (
    SELECT DATE('2025-10-01'), DATE('2025-12-31') FROM SYSIBM.SYSDUMMY1
),
AGREED (LOB_CD, BR_CD, AGREED_RT) AS (
    SELECT 'MOT', 'IE', DECIMAL(0.0900, 7, 4) FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'HHD', 'IE', DECIMAL(0.1250, 7, 4) FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'COM', 'IE', DECIMAL(0.1500, 7, 4) FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'COM', 'NL', DECIMAL(0.1750, 7, 4) FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'LIA', 'IE', DECIMAL(0.1500, 7, 4) FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT 'MAR', 'NL', DECIMAL(0.1750, 7, 4) FROM SYSIBM.SYSDUMMY1
),
TXN AS (
    SELECT H.BRKR_CD, H.LOB_CD, H.BR_CD, T.TXN_TYP_CD, T.GWP_AMT, T.COMM_AMT
    FROM PAS.PREMIUM_TXN T
    INNER JOIN PAS.POLICY_HDR H ON H.POL_NO = T.POL_NO AND H.TERM_SEQ = T.TERM_SEQ
    CROSS JOIN PERIOD P
    WHERE T.TXN_DT BETWEEN P.FROM_DT AND P.TO_DT
      AND H.BRKR_CD IS NOT NULL
      AND T.CCY_CD = 'EUR'
),
BY_BROKER AS (
    SELECT X.BRKR_CD, X.LOB_CD, X.BR_CD,
           SUM(X.GWP_AMT)                                                AS GWP,
           SUM(X.COMM_AMT)                                               AS COMMISSION,
           SUM(CASE WHEN X.TXN_TYP_CD = 'CN' THEN X.COMM_AMT ELSE 0 END)  AS CLAWBACK,
           COUNT(*)                                                      AS TRANSACTIONS
    FROM TXN X
    GROUP BY X.BRKR_CD, X.LOB_CD, X.BR_CD
)
SELECT B.BRKR_CD,
       K.BRKR_NM,
       B.LOB_CD                                                          AS PORTFOLIO,
       B.BR_CD,
       B.TRANSACTIONS,
       B.GWP,
       B.COMMISSION,
       B.CLAWBACK,
       DECIMAL(100.0 * B.COMMISSION / NULLIF(B.GWP, 0), 7, 2)            AS REALISED_PCT,
       DECIMAL(100.0 * A.AGREED_RT, 7, 2)                                AS AGREED_PCT,
       DECIMAL(100.0 * (B.COMMISSION / NULLIF(B.GWP, 0) - A.AGREED_RT), 7, 2) AS DIFF_PTS,
       -- 이번 분기 보험료 기준으로 약정률보다 더(또는 덜) 지급한 수수료
       DECIMAL(B.COMMISSION - A.AGREED_RT * B.GWP, 13, 2)                AS EXCESS_COMMISSION,
       RANK() OVER (PARTITION BY B.LOB_CD, B.BR_CD ORDER BY B.GWP DESC)  AS RANK_IN_PORTFOLIO,
       DECIMAL(100.0 * B.GWP / NULLIF(SUM(B.GWP) OVER (PARTITION BY B.LOB_CD, B.BR_CD), 0), 5, 1) AS PCT_OF_PORTFOLIO,
       CASE WHEN A.AGREED_RT IS NULL THEN 'NO AGREED RATE'
            WHEN B.GWP = 0 AND B.COMMISSION <> 0 THEN 'COMMISSION ON NIL PREMIUM'
            WHEN ABS(B.COMMISSION / NULLIF(B.GWP, 0) - A.AGREED_RT) > 0.0025 THEN 'OUTSIDE TOLERANCE'
            ELSE 'OK' END                                                AS CHECK_RESULT
FROM BY_BROKER B
INNER JOIN PAS.BROKER K ON K.BRKR_CD = B.BRKR_CD
LEFT OUTER JOIN AGREED A ON A.LOB_CD = B.LOB_CD AND A.BR_CD = B.BR_CD
ORDER BY CASE WHEN A.AGREED_RT IS NULL OR ABS(B.COMMISSION / NULLIF(B.GWP, 0) - A.AGREED_RT) > 0.0025 THEN 0 ELSE 1 END,
         B.LOB_CD, B.BR_CD, B.GWP DESC
WITH UR;

-- 2. 거래 단위 예외: 직판 계약에 붙은 수수료, 거래가 중단된 중개사에 지급한 수수료, 업무협약 체결 전 거래의
--    수수료
SELECT T.TXN_ID, T.POL_NO, T.TERM_SEQ, T.TXN_TYP_CD, T.TXN_DT, H.LOB_CD, H.CHNL_CD,
       H.BRKR_CD, K.BRKR_STAT_CD, K.TOBA_DT, T.GWP_AMT, T.COMM_AMT,
       CASE WHEN H.BRKR_CD IS NULL THEN 'COMMISSION ON DIRECT BUSINESS'
            WHEN K.BRKR_CD IS NULL THEN 'BROKER NOT ON FILE'
            WHEN K.BRKR_STAT_CD <> 'A' THEN 'BROKER NOT ACTIVE'
            WHEN K.TOBA_DT > T.TXN_DT THEN 'BEFORE TERMS OF BUSINESS'
            ELSE 'SIGN OF COMMISSION DIFFERS FROM PREMIUM' END AS EXCEPTION
FROM PAS.PREMIUM_TXN T
INNER JOIN PAS.POLICY_HDR H ON H.POL_NO = T.POL_NO AND H.TERM_SEQ = T.TERM_SEQ
LEFT OUTER JOIN PAS.BROKER K ON K.BRKR_CD = H.BRKR_CD
WHERE T.TXN_DT BETWEEN DATE('2025-10-01') AND DATE('2025-12-31')
  AND T.COMM_AMT <> 0
  AND (H.BRKR_CD IS NULL
       OR K.BRKR_CD IS NULL
       OR K.BRKR_STAT_CD <> 'A'
       OR K.TOBA_DT > T.TXN_DT
       OR (T.GWP_AMT > 0 AND T.COMM_AMT < 0)
       OR (T.GWP_AMT < 0 AND T.COMM_AMT > 0))
ORDER BY T.TXN_DT, T.TXN_ID
WITH UR;
