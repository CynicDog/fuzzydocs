---
title: Breach BN-2025-0611 - affected customers
path: 07 Risk and compliance/SQL/Breach BN-2025-0611 - affected customers.sql
render: sql
dialect: db2
author: Cathal Rooney, Data Protection Analyst
date: 2025-06-12
audience: Nuala Freyne, Data Protection Officer
---
-- =====================================================================================================================
-- Breach BN-2025-0611: the customers whose renewal notices went to the wrong address
--
-- Purpose   Rebuild print run 3 of the June renewal batch in the order Lettergrove's mail merge used, and show for each
--           notice whose address it was posted to. Lettergrove's merge joined the renewal file to our address file by
--           row position; our address extract had dropped one gone-away record, so from that record onwards every
--           notice took the address of the next customer in the run (LEAD below). The list feeds Nuala's Article 33
--           notification and the Article 34 decision by portfolio.
-- Author    Cathal Rooney, Data Protection Analyst, Office of the DPO
-- Date      2025-06-12
-- Server    KMPAS01 (Db2), schema PAS
-- Reads     PAS.PREMIUM_TXN, PAS.POLICY_HDR, PAS.CUSTOMER, PAS.MOTOR_RISK
-- Writes    Nothing. Output contains names and addresses: save only to the restricted BN-2025-0611 folder.
--
-- How the run is rebuilt
--   - The June batch: renewal transactions (TXN_TYP_CD 'RN') generated in the batch window 26 to 28 May 2025 for
--     policies renewing in July, Irish branch, motor, household and commercial property.
--   - Order: the renewal extract (job RNWEXT) sorts by Eircode routing key, then full Eircode, then policy number,
--     which is the postal-sort order Lettergrove printed in. Row numbers below are row numbers in that file.
--   - Run 3 is rows RUN_FROM to RUN_TO of the file, from Lettergrove's job log of 2 June; the gone-away record is the
--     policy Lettergrove named at 17:30 on 11 June. Both are in PARM: change them there, nowhere else.
--   - Affected: every notice in run 3 from the gone-away record onwards, except the last, which had no address left
--     to take and was rejected by the postal-sort software (it was never posted).
--
-- Change log
--   2025-06-11  CR  First version at 16:00, before Lettergrove's confirmation: whole run 3, LEAD on every row.
--   2025-06-12  CR  Start row from Lettergrove's job log; last notice excluded as rejected; summary by portfolio and
--                   party type; renewal date on or before 14 July shown for the Consumer Protection Code notice period.
--
-- Caveats   Uses today's PAS.CUSTOMER address. A customer who moved since 28 May shows the new address, not the one
--           printed; Lettergrove's job log is the record of what was printed. Run 3 boundaries to be re-checked
--           against the log when the full file arrives (40-notice samples of runs 1 and 2 are a separate check).
-- =====================================================================================================================

-- 1. One row per affected notice: whose notice it was and whose address it went to
WITH PARM (WIN_FROM, WIN_TO, RUN_FROM, RUN_TO, GONE_AWAY_POL_NO) AS (
    SELECT DATE('2025-05-26'), DATE('2025-05-28'), 6825, 10236, 'KM-HHD-22-03187' FROM SYSIBM.SYSDUMMY1
),
BATCH AS (
    SELECT T.TXN_ID, T.POL_NO, T.TERM_SEQ, T.EFF_DT AS RENEWAL_DT, T.GWP_AMT,
           H.LOB_CD, H.CUST_NO,
           C.CUST_TYP_CD, C.TTL_CD, C.FRST_NM, C.LAST_NM, C.CO_NM,
           C.ADDR_LN1, C.ADDR_LN2, C.CNTY_NM, C.EIRCODE, C.VULN_IND,
           ROW_NUMBER() OVER (ORDER BY SUBSTR(C.EIRCODE, 1, 3), C.EIRCODE, T.POL_NO) AS FILE_ROW
    FROM PAS.PREMIUM_TXN T
    CROSS JOIN PARM P
    INNER JOIN PAS.POLICY_HDR H ON H.POL_NO = T.POL_NO AND H.TERM_SEQ = T.TERM_SEQ
    INNER JOIN PAS.CUSTOMER C ON C.CUST_NO = H.CUST_NO
    WHERE T.TXN_TYP_CD = 'RN'
      AND T.TXN_DT BETWEEN P.WIN_FROM AND P.WIN_TO
      AND T.EFF_DT BETWEEN DATE('2025-07-01') AND DATE('2025-07-31')
      AND H.LOB_CD IN ('MOT', 'HHD', 'COM')
      AND H.BR_CD = 'IE'
),
RUN3 AS (
    SELECT B.*,
           -- the address the notice was actually posted to: the next customer's in the run
           LEAD(B.CUST_NO)  OVER (ORDER BY B.FILE_ROW) AS RECIPIENT_CUST_NO,
           LEAD(B.ADDR_LN1) OVER (ORDER BY B.FILE_ROW) AS POSTED_ADDR_LN1,
           LEAD(B.ADDR_LN2) OVER (ORDER BY B.FILE_ROW) AS POSTED_ADDR_LN2,
           LEAD(B.EIRCODE)  OVER (ORDER BY B.FILE_ROW) AS POSTED_EIRCODE
    FROM BATCH B, PARM P
    WHERE B.FILE_ROW BETWEEN P.RUN_FROM AND P.RUN_TO
),
START_ROW AS (
    SELECT R.FILE_ROW AS FIRST_SHIFTED
    FROM RUN3 R, PARM P
    WHERE R.POL_NO = P.GONE_AWAY_POL_NO
)
SELECT R.FILE_ROW, R.POL_NO, R.LOB_CD, R.CUST_NO, R.CUST_TYP_CD,
       COALESCE(R.CO_NM, TRIM(COALESCE(R.FRST_NM, '') || ' ' || COALESCE(R.LAST_NM, ''))) AS CUSTOMER_NAME,
       R.ADDR_LN1 AS OWN_ADDR_LN1, R.EIRCODE AS OWN_EIRCODE,
       R.RECIPIENT_CUST_NO, R.POSTED_ADDR_LN1, R.POSTED_ADDR_LN2, R.POSTED_EIRCODE,
       R.RENEWAL_DT, R.GWP_AMT AS RENEWAL_PREMIUM,
       M.VEH_REG_NO                                   AS REG_DISCLOSED,   -- motor notices carried the registration
       R.VULN_IND,
       CASE WHEN SUBSTR(R.POSTED_EIRCODE, 1, 3) = SUBSTR(R.EIRCODE, 1, 3)
            THEN 'SAME ROUTING AREA' ELSE 'OTHER AREA' END AS RECIPIENT_PROXIMITY
FROM RUN3 R
CROSS JOIN START_ROW S
LEFT OUTER JOIN PAS.MOTOR_RISK M ON M.POL_NO = R.POL_NO AND M.TERM_SEQ = R.TERM_SEQ
WHERE R.FILE_ROW >= S.FIRST_SHIFTED
  AND R.RECIPIENT_CUST_NO IS NOT NULL              -- the last notice: rejected at postal sort, never posted
ORDER BY R.FILE_ROW;

-- 2. Affected customers by portfolio and party type, for the Article 33 and Article 34 decisions. Companies' details
--    are not personal data; sole traders and individual landlords on commercial policies are.
WITH PARM (WIN_FROM, WIN_TO, RUN_FROM, RUN_TO, GONE_AWAY_POL_NO) AS (
    SELECT DATE('2025-05-26'), DATE('2025-05-28'), 6825, 10236, 'KM-HHD-22-03187' FROM SYSIBM.SYSDUMMY1
),
BATCH AS (
    SELECT T.POL_NO, T.EFF_DT AS RENEWAL_DT, H.LOB_CD, C.CUST_TYP_CD, C.VULN_IND,
           ROW_NUMBER() OVER (ORDER BY SUBSTR(C.EIRCODE, 1, 3), C.EIRCODE, T.POL_NO) AS FILE_ROW
    FROM PAS.PREMIUM_TXN T
    CROSS JOIN PARM P
    INNER JOIN PAS.POLICY_HDR H ON H.POL_NO = T.POL_NO AND H.TERM_SEQ = T.TERM_SEQ
    INNER JOIN PAS.CUSTOMER C ON C.CUST_NO = H.CUST_NO
    WHERE T.TXN_TYP_CD = 'RN'
      AND T.TXN_DT BETWEEN P.WIN_FROM AND P.WIN_TO
      AND T.EFF_DT BETWEEN DATE('2025-07-01') AND DATE('2025-07-31')
      AND H.LOB_CD IN ('MOT', 'HHD', 'COM')
      AND H.BR_CD = 'IE'
),
AFFECTED AS (
    SELECT B.*
    FROM BATCH B, PARM P
    WHERE B.FILE_ROW >= (SELECT X.FILE_ROW FROM BATCH X WHERE X.POL_NO = P.GONE_AWAY_POL_NO)
      AND B.FILE_ROW < P.RUN_TO                     -- the last row of the run was rejected, not posted
      AND B.FILE_ROW >= P.RUN_FROM
)
SELECT CASE WHEN GROUPING(A.LOB_CD) = 1 THEN 'ALL' ELSE A.LOB_CD END                AS PORTFOLIO,
       CASE WHEN GROUPING(A.CUST_TYP_CD) = 1 THEN 'ALL'
            WHEN A.CUST_TYP_CD = 'C' THEN 'COMPANY' ELSE 'INDIVIDUAL' END          AS PARTY,
       COUNT(*)                                                                   AS NOTICES_MISDIRECTED,
       SUM(CASE WHEN A.RENEWAL_DT <= DATE('2025-07-14') THEN 1 ELSE 0 END)        AS RENEWING_BY_14_JULY,
       SUM(CASE WHEN A.VULN_IND = 'Y' THEN 1 ELSE 0 END)                          AS VULNERABLE,
       CASE WHEN GROUPING(A.CUST_TYP_CD) = 0 AND A.CUST_TYP_CD = 'C' THEN 'NOT PERSONAL DATA: INFORM VIA BROKER'
            WHEN GROUPING(A.LOB_CD) = 0 AND A.LOB_CD = 'COM' THEN 'ASSESS: BUSINESS PREMISES'
            WHEN GROUPING(A.LOB_CD) = 0 THEN 'ARTICLE 34 CANDIDATE'
            ELSE '' END                                                           AS DPO_NOTE
FROM AFFECTED A
GROUP BY ROLLUP (A.LOB_CD, A.CUST_TYP_CD)
ORDER BY GROUPING(A.LOB_CD), A.LOB_CD, GROUPING(A.CUST_TYP_CD), A.CUST_TYP_CD;
