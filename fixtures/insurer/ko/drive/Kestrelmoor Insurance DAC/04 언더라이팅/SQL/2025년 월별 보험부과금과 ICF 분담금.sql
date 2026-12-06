-- =====================================================================================================================
-- 2025년 월별 아일랜드 소재 위험의 보험부과금(levy)과 보험보상기금(ICF) 분담금
--
-- 목적      2025년 보험부과금 신고용 계약관리시스템 자료. 아일랜드 손해보험 보험료에 붙는 3% 보험부과금과
--           보험보상기금(ICF) 분담금은 원수보험료를 계상할 때 계약자에게서 함께 받는다. 이를 월별·보종별로
--           집계해, 신고 전에 Brian Treacy 재무관리팀장이 총계정원장과 대사할 수 있게 한다. 부과금이 보험료의
--           3%가 아닌 거래와, 증권 기본의 금액이 거래 합계와 맞지 않는 보험기간도 함께 뽑는다.
-- 분석 질문  2025년 매월 아일랜드 계약자에게 부과한 보험부과금과 ICF 분담금은 얼마인가. 부과금은 빠짐없이 부과
--           근거인 보험료와 일치하는가.
-- 작성자    Lorcan Fahy, 언더라이팅 운영 분석가(Brian Treacy 재무관리팀장 요청)
-- 작성일    2026-01-09
-- 서버      KMPAS01 (Db2), 스키마 PAS
-- 원천      PAS.PREMIUM_TXN(보험료 거래), PAS.POLICY_HDR(증권 기본)
--
-- 규칙
--   - 아일랜드 소재 위험: 보험기간별 관할 지점이 IE(BR_CD = 'IE'). 네덜란드 지점 계약은 네덜란드 보험료세를 내며
--     로테르담에서 회계 처리하므로 제외한다. 적하보험(부과금 대상 아님)도 제외한다.
--   - 월은 거래일(TXN_DT) 기준. 부과금은 원수보험료에 대해 발생하므로, 해지로 생긴 음(-)의 부과금은 보험기간
--     개시월이 아니라 해지를 처리한 달에서 차감한다.
--   - 부과금 확인: 거래별 |LEVY_AMT - GWP_AMT의 3%|가 0.05유로를 넘으면 예외(거래마다 센트 단위로 반올림하므로
--     정상 차이는 1~2센트).
--   - ICF는 실제 적용 비율(ICF / GWP)로 표시한다. 보종·월에 관계없이 일정해야 하며, 어느 달의 비율이
--     움직이면 요율 변경이 아니라 요율표 설정 오류다.
--
-- 변경 이력
--   2025-04-10  LF  1분기용 최초 작성. 월별 부과금만.
--   2025-10-08  LF  ICF, 보종별 구분, 부과금 예외 목록 추가.
--   2026-01-09  LF  연간 전체로 확대(ROLLUP). 2025년 개시 보험기간의 증권 기본 금액과 거래 합계 비교 추가.
--
-- 유의사항  Tessellate로 이관된 주택보험 계약도 오픈 전까지는 부과금이 계약관리시스템에 남으므로, 2025년 전체가
--           계약관리시스템에 있다. 원장도 같은 거래일로 부과금을 계상하므로, 원장과 월말 시차로 차이가 나는 경우는
--           야간 연계가 실패했을 때뿐이다.
-- =====================================================================================================================

WITH IRISH AS (
    SELECT T.TXN_ID, T.POL_NO, T.TERM_SEQ, T.TXN_TYP_CD, T.TXN_DT, T.GWP_AMT, T.LEVY_AMT, T.ICF_AMT,
           H.LOB_CD,
           VARCHAR_FORMAT(T.TXN_DT, 'YYYY-MM')                                                    AS TXN_MONTH
    FROM PAS.PREMIUM_TXN T
    INNER JOIN PAS.POLICY_HDR H ON H.POL_NO = T.POL_NO AND H.TERM_SEQ = T.TERM_SEQ
    WHERE H.BR_CD = 'IE'
      AND H.LOB_CD <> 'MAR'
      AND T.CCY_CD = 'EUR'
      AND T.TXN_DT BETWEEN DATE('2025-01-01') AND DATE('2025-12-31')
)
-- 1. 월·보종별 부과금과 ICF, 월 합계와 연 합계 포함
SELECT COALESCE(I.TXN_MONTH, '2025')                                                              AS MONTH,
       COALESCE(I.LOB_CD, 'ALL')                                                                   AS PORTFOLIO,
       COUNT(*)                                                                                    AS TRANSACTIONS,
       SUM(I.GWP_AMT)                                                                              AS GWP,
       SUM(I.LEVY_AMT)                                                                             AS LEVY,
       SUM(I.ICF_AMT)                                                                              AS ICF,
       SUM(I.LEVY_AMT + I.ICF_AMT)                                                                 AS DUE_TOTAL,
       DECIMAL(100.0 * SUM(I.LEVY_AMT) / NULLIF(SUM(I.GWP_AMT), 0), 7, 3)                          AS LEVY_RATE_PCT,
       DECIMAL(100.0 * SUM(I.ICF_AMT) / NULLIF(SUM(I.GWP_AMT), 0), 7, 3)                           AS ICF_RATE_PCT,
       SUM(CASE WHEN I.TXN_TYP_CD = 'CN' THEN I.LEVY_AMT ELSE 0 END)                               AS LEVY_RETURNED_ON_CANCELS,
       SUM(CASE WHEN ABS(I.LEVY_AMT - 0.03 * I.GWP_AMT) > 0.05 THEN 1 ELSE 0 END)                  AS LEVY_EXCEPTIONS
FROM IRISH I
GROUP BY ROLLUP (I.TXN_MONTH, I.LOB_CD)
ORDER BY I.TXN_MONTH, I.LOB_CD
WITH UR;

-- 2. 부과금이 보험료의 3%가 아닌 거래
SELECT I.TXN_ID, I.POL_NO, I.TERM_SEQ, I.LOB_CD, I.TXN_TYP_CD, I.TXN_DT, I.GWP_AMT, I.LEVY_AMT,
       DECIMAL(0.03 * I.GWP_AMT, 13, 2)                                                            AS LEVY_EXPECTED,
       I.LEVY_AMT - DECIMAL(0.03 * I.GWP_AMT, 13, 2)                                               AS DIFFERENCE
FROM IRISH I
WHERE ABS(I.LEVY_AMT - 0.03 * I.GWP_AMT) > 0.05
ORDER BY ABS(I.LEVY_AMT - 0.03 * I.GWP_AMT) DESC
WITH UR;

-- 3. 2025년 개시 보험기간 중 증권 기본의 부과금·ICF가 거래 합계와 맞지 않는 보험기간
SELECT H.POL_NO, H.TERM_SEQ, H.LOB_CD, H.INCPT_DT, H.POL_STAT_CD,
       H.GWP_AMT  AS HDR_GWP,  SUM(T.GWP_AMT)  AS TXN_GWP,
       H.LEVY_AMT AS HDR_LEVY, SUM(T.LEVY_AMT) AS TXN_LEVY,
       H.ICF_AMT  AS HDR_ICF,  SUM(T.ICF_AMT)  AS TXN_ICF
FROM PAS.POLICY_HDR H
INNER JOIN PAS.PREMIUM_TXN T ON T.POL_NO = H.POL_NO AND T.TERM_SEQ = H.TERM_SEQ
WHERE H.BR_CD = 'IE'
  AND H.LOB_CD <> 'MAR'
  AND H.INCPT_DT BETWEEN DATE('2025-01-01') AND DATE('2025-12-31')
GROUP BY H.POL_NO, H.TERM_SEQ, H.LOB_CD, H.INCPT_DT, H.POL_STAT_CD, H.GWP_AMT, H.LEVY_AMT, H.ICF_AMT
HAVING ABS(H.LEVY_AMT - SUM(T.LEVY_AMT)) > 0.05
    OR ABS(H.ICF_AMT - SUM(T.ICF_AMT)) > 0.05
ORDER BY ABS(H.LEVY_AMT - SUM(T.LEVY_AMT)) + ABS(H.ICF_AMT - SUM(T.ICF_AMT)) DESC
WITH UR;
