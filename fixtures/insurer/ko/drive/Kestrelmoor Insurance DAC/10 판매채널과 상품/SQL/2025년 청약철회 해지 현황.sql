-- =====================================================================================================================
-- 2025년 1월~7월 청약철회 기간 내 해지 건과 기록된 해지 사유
--
-- 목적      2025년에 신규 가입하거나 갱신한 소비자 계약 중 2019년 소비자보험계약법(Consumer Insurance Contracts Act
--           2019)이 정한 영업일 14일의 청약철회 기간 안에 해지된 건수를 채널별·해지 사유 코드별로 보고, 환급액이
--           보험료 전액 반환에 맞는지 확인한다. 조기 해지가 늘자 준법감시 부서가 요청한 직판 웹 가입 절차의 상품
--           관리 점검(Kevin Lally 영업총괄)에 쓴다.
-- 분석 질문  고객이 판매 과정의 문제(다른 곳에서 본 보험료, 생각과 다른 담보) 때문에 청약철회 기간에 떠나는가,
--           그리고 법이 정한 대로 보험료를 전액 돌려주고 있는가.
-- 작성자    Darragh Whelan, 고객업무 분석 담당(Kevin Lally 영업총괄 요청)
-- 작성일    2025-08-20
-- 서버      KMPAS01 (Db2), 스키마 PAS
-- 원천      PAS.POLICY_HDR(계약 기본), PAS.PREMIUM_TXN(보험료 거래), PAS.CUSTOMER(고객)
--
-- 규칙
--   - 소비자 계약만(CUST_TYP_CD <> 'C'). 법상 청약철회권은 소비자의 권리다.
--   - 청약철회 기간은 보험 시작일과 신계약·갱신 거래일 중 늦은 날부터 영업일 14일(거래일을 서류 발송일의
--     대용으로 쓴다). 영업일에서 토요일, 일요일, HOLIDAY에 넣은 아일랜드 공휴일을 뺀다. 달력은 아래에서 만든다.
--   - 해지 사유 코드(CNCL_RSN_CD): 'CLO' 청약철회, 'CUS' 고객 요청, 'SLD' 차량·목적물 매각, 'DUP' 타사 가입,
--     'NPY' 보험료 미납, 'UWR' 회사 해지, 'FRD' 고지의무 위반. 기간 안의 해지에 CLO 외의 코드가 붙어 있으면
--     코드 입력 문제로 보고, 곧바로 법 위반으로 보지는 않는다.
--   - 전액 환급: CN 거래의 GWP_AMT가 해당 보험기간 원수보험료 전액(NB 또는 RN에 배서분 포함)을 1.00유로 이내로
--     돌려준 경우.
--
-- 변경 이력
--   2025-05-14  DW  최초 작성: CLO 코드 해지의 월별 건수.
--   2025-08-20  DW  공휴일을 반영한 영업일 달력, 기간 안의 모든 해지 사유 코드, 환급 검증, 취약 금융소비자 건수 추가.
--
-- 유의사항  PAS에는 서류 발송일이 없다. 가입 안내 서류가 거래일보다 늦게 나간 경우 실제 기간이 더 길므로, 기간 내
--           해지 건수가 실제보다 조금 적게 나온다.
-- =====================================================================================================================

WITH CAL (D) AS (
    SELECT DATE('2024-12-01') FROM SYSIBM.SYSDUMMY1
    UNION ALL
    SELECT D + 1 DAY FROM CAL WHERE D < DATE('2025-08-31')
),
HOLIDAY (D) AS (
    SELECT DATE('2024-12-25') FROM SYSIBM.SYSDUMMY1 UNION ALL SELECT DATE('2024-12-26') FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT DATE('2025-01-01') FROM SYSIBM.SYSDUMMY1 UNION ALL SELECT DATE('2025-02-03') FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT DATE('2025-03-17') FROM SYSIBM.SYSDUMMY1 UNION ALL SELECT DATE('2025-04-21') FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT DATE('2025-05-05') FROM SYSIBM.SYSDUMMY1 UNION ALL SELECT DATE('2025-06-02') FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT DATE('2025-08-04') FROM SYSIBM.SYSDUMMY1
),
WORKDAY AS (
    -- 영업일마다 일련번호를 붙여 "영업일 14일 후"를 번호로 찾게 한다
    SELECT C.D, ROW_NUMBER() OVER (ORDER BY C.D) AS WD_NO
    FROM CAL C
    WHERE DAYOFWEEK(C.D) NOT IN (1, 7)
      AND C.D NOT IN (SELECT H.D FROM HOLIDAY H)
),
SALE AS (
    SELECT P.POL_NO, P.TERM_SEQ, P.LOB_CD, P.CHNL_CD, P.CNCL_DT, P.CNCL_RSN_CD, P.GWP_AMT,
           C.VULN_IND,
           T.TXN_TYP_CD                                                                     AS SALE_TYPE,
           CASE WHEN T.TXN_DT > P.INCPT_DT THEN T.TXN_DT ELSE P.INCPT_DT END                  AS PERIOD_START
    FROM PAS.POLICY_HDR P
    INNER JOIN PAS.CUSTOMER C    ON C.CUST_NO = P.CUST_NO
    INNER JOIN PAS.PREMIUM_TXN T ON T.POL_NO = P.POL_NO AND T.TERM_SEQ = P.TERM_SEQ AND T.TXN_TYP_CD IN ('NB', 'RN')
    WHERE P.INCPT_DT BETWEEN DATE('2025-01-01') AND DATE('2025-07-31')
      AND C.CUST_TYP_CD <> 'C'
),
WINDOWED AS (
    SELECT S.*,
           (SELECT MIN(W2.D) FROM WORKDAY W2
             WHERE W2.WD_NO = (SELECT MIN(W1.WD_NO) FROM WORKDAY W1 WHERE W1.D >= S.PERIOD_START) + 13) AS PERIOD_END
    FROM SALE S
),
CANCELLED AS (
    SELECT W.*,
           (SELECT SUM(X.GWP_AMT) FROM PAS.PREMIUM_TXN X
             WHERE X.POL_NO = W.POL_NO AND X.TERM_SEQ = W.TERM_SEQ AND X.TXN_TYP_CD = 'CN')              AS REFUND,
           (SELECT SUM(X.GWP_AMT) FROM PAS.PREMIUM_TXN X
             WHERE X.POL_NO = W.POL_NO AND X.TERM_SEQ = W.TERM_SEQ AND X.TXN_TYP_CD IN ('NB', 'RN', 'MA'))  AS CHARGED
    FROM WINDOWED W
    WHERE W.CNCL_DT IS NOT NULL
      AND W.CNCL_DT <= W.PERIOD_END
)
-- 1. 보종·채널·사유별 기간 내 해지 건수와 같은 구분의 전체 판매 건수 비교
SELECT S.LOB_CD, S.CHNL_CD, S.SALE_TYPE,
       COALESCE(K.CNCL_RSN_CD, '-')                                                          AS REASON,
       COUNT(K.POL_NO)                                                                       AS CANCELLED_IN_PERIOD,
       MAX(S.SALES)                                                                          AS SALES,
       DECIMAL(100.0 * COUNT(K.POL_NO) / NULLIF(MAX(S.SALES), 0), 5, 2)                      AS CANCEL_RATE_PCT,
       SUM(CASE WHEN K.CNCL_RSN_CD <> 'CLO' THEN 1 ELSE 0 END)                               AS CODED_OTHER_THAN_CLO,
       SUM(CASE WHEN ABS(COALESCE(K.REFUND, 0) + K.CHARGED) > 1.00 THEN 1 ELSE 0 END)        AS REFUND_NOT_FULL,
       SUM(CASE WHEN K.VULN_IND = 'Y' THEN 1 ELSE 0 END)                                     AS VULNERABLE_CUSTOMERS
FROM (SELECT W.LOB_CD, W.CHNL_CD, W.SALE_TYPE, COUNT(*) AS SALES
        FROM WINDOWED W GROUP BY W.LOB_CD, W.CHNL_CD, W.SALE_TYPE) S
LEFT OUTER JOIN CANCELLED K
       ON K.LOB_CD = S.LOB_CD AND K.CHNL_CD = S.CHNL_CD AND K.SALE_TYPE = S.SALE_TYPE
GROUP BY S.LOB_CD, S.CHNL_CD, S.SALE_TYPE, COALESCE(K.CNCL_RSN_CD, '-')
ORDER BY S.LOB_CD, S.CHNL_CD, S.SALE_TYPE, CANCELLED_IN_PERIOD DESC
WITH UR;

-- 2. 기간이 지난 뒤의 CLO 코드 해지: 기간 경과 후 청약철회를 호의로 받아 준 건이거나, 일할 환급해야 할 해지를
--    잘못 코딩해 전액 환급한 건
SELECT W.POL_NO, W.TERM_SEQ, W.LOB_CD, W.CHNL_CD, W.PERIOD_START, W.PERIOD_END, W.CNCL_DT,
       DAYS(W.CNCL_DT) - DAYS(W.PERIOD_END)                                                  AS DAYS_LATE
FROM WINDOWED W
WHERE W.CNCL_RSN_CD = 'CLO'
  AND W.CNCL_DT > W.PERIOD_END
ORDER BY DAYS_LATE DESC
WITH UR;
