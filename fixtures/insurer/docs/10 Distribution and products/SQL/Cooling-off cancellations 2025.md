---
title: Cooling-off cancellations 2025
path: 10 Distribution and products/SQL/Cooling-off cancellations 2025.sql
render: sql
dialect: db2
statement: select
author: Darragh Whelan, Customer Operations Analyst
date: 2025-08-20
audience: Kevin Lally, Head of Distribution
---
-- =====================================================================================================================
-- Cancellations within the cooling-off period, January to July 2025, and the reasons recorded for them
--
-- Purpose   How many consumer policies taken out or renewed in 2025 were cancelled within the 14 working day
--           cooling-off period of the Consumer Insurance Contracts Act 2019, through which channel, for which reason
--           code, and whether the refund booked matches a full return of premium. For Kevin Lally's product
--           governance review of the direct web journey, which compliance asked for after a rise in early cancels.
-- Question  Are customers walking away in the cooling-off period because of something in the sale (price seen
--           elsewhere, cover not what they thought), and are we refunding them in full as we must?
-- Author    Darragh Whelan, Customer Operations Analyst, for Kevin Lally, Head of Distribution
-- Date      2025-08-20
-- Server    KMPAS01 (Db2), schema PAS
-- Reads     PAS.POLICY_HDR, PAS.PREMIUM_TXN, PAS.CUSTOMER
--
-- Rules
--   - Consumers only (CUST_TYP_CD <> 'C'): the Act's cooling-off right is a consumer's.
--   - The period runs 14 working days from the later of inception and the new business or renewal transaction
--     date (our proxy for the day the documents were issued). Working days exclude Saturdays, Sundays and the
--     Irish public holidays listed in HOLIDAY; the calendar is built below.
--   - Cancellation reason codes (CNCL_RSN_CD): 'CLO' cooling-off, 'CUS' customer request, 'SLD' vehicle or
--     property sold, 'DUP' insured elsewhere, 'NPY' non-payment, 'UWR' underwriter, 'FRD' misrepresentation.
--     An in-period cancel coded other than CLO is a coding finding, not necessarily a breach.
--   - Full refund: the CN transaction's GWP_AMT returns the whole of the term's written premium (NB or RN plus any
--     adjustments), within EUR 1.00.
--
-- Change log
--   2025-05-14  DW  First version: CLO-coded cancellations by month.
--   2025-08-20  DW  Working day calendar with public holidays; all reason codes inside the period; refund check;
--                   vulnerable customers counted.
--
-- Caveats   The PAS does not hold the date documents were sent; where the welcome pack went out after the
--           transaction date the true period is longer, so this understates in-period cancels slightly.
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
    -- each working day with its running number, so that "14 working days later" is a lookup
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
-- 1. In-period cancellations by portfolio, channel and reason, against all sales in the same cell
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

-- 2. CLO-coded cancellations that fall outside the period: either a late cooling-off accepted as goodwill, or a
--    miscoded cancellation that was refunded in full when it should have been pro rata
SELECT W.POL_NO, W.TERM_SEQ, W.LOB_CD, W.CHNL_CD, W.PERIOD_START, W.PERIOD_END, W.CNCL_DT,
       DAYS(W.CNCL_DT) - DAYS(W.PERIOD_END)                                                  AS DAYS_LATE
FROM WINDOWED W
WHERE W.CNCL_RSN_CD = 'CLO'
  AND W.CNCL_DT > W.PERIOD_END
ORDER BY DAYS_LATE DESC
WITH UR;
