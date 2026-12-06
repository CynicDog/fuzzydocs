---
title: Multi-product customers
path: 10 Distribution and products/SQL/Multi-product customers.sql
render: sql
dialect: db2
statement: select
author: Aisling Dorgan, Customer Insight Analyst
date: 2025-11-05
audience: Kevin Lally, Head of Distribution
---
-- =====================================================================================================================
-- Customers holding more than one product at 31 October 2025, and the single-product customers we may contact
--
-- Purpose   How many of our personal customers hold both motor and household with us, how that differs by channel
--           and county, and how many single-product customers have given marketing consent: the base for the 2026
--           plan's multi-product discount proposal, which Kevin Lally takes to the product oversight group.
-- Question  How much of the personal book is already multi-product, where is the room to grow it, and how many
--           customers could we lawfully offer a second product today?
-- Author    Aisling Dorgan, Customer Insight Analyst, for Kevin Lally, Head of Distribution
-- Date      2025-11-05
-- Server    KMPAS01 (Db2), schema PAS
-- Reads     PAS.CUSTOMER, PAS.POLICY_HDR
--
-- Rules
--   - Personal customers only (CUST_TYP_CD <> 'C'), Irish branch, with at least one live term on 31 October 2025
--     (INCPT_DT <= that day < EXPRY_DT, not cancelled by then).
--   - A product here is a line of business: MOT and HHD are the personal lines. Two motor policies (two cars) are
--     one product, counted as such and shown as a separate column.
--   - Channel mix: a customer with one policy direct and the other through a broker is "MIXED": a broker's
--     customer is the broker's to cross-sell, so MIXED and BROKER customers are not in the contactable base.
--   - Contactable: marketing consent (MKTG_CNSNT_IND = 'Y'), not marked vulnerable (VULN_IND = 'Y' customers get
--     the vulnerable customer process, not a campaign), single product, direct only.
--
-- Change log
--   2025-02-11  AD  First version: customers by number of lines.
--   2025-11-05  AD  Channel mix, county, consent and vulnerability; multi-vehicle households; tenure.
--
-- Caveats   A household and a motor policy held by spouses in their own names are two customers here: the PAS has no
--           household key. The breach customers of June 2025 (BN-2025-0611) are excluded from campaigns by the
--           campaign tool's suppression list, not by this query.
-- =====================================================================================================================

WITH LIVE AS (
    SELECT H.CUST_NO, H.POL_NO, H.LOB_CD, H.GWP_AMT,
           CASE WHEN H.BRKR_CD IS NULL THEN 'D' ELSE 'B' END                                     AS CHNL
    FROM PAS.POLICY_HDR H
    WHERE H.BR_CD = 'IE'
      AND H.LOB_CD IN ('MOT', 'HHD')
      AND H.INCPT_DT <= DATE('2025-10-31')
      AND H.EXPRY_DT > DATE('2025-10-31')
      AND (H.CNCL_DT IS NULL OR H.CNCL_DT > DATE('2025-10-31'))
),
PER_CUSTOMER AS (
    SELECT C.CUST_NO, C.CNTY_NM, C.MKTG_CNSNT_IND, C.VULN_IND,
           CASE WHEN C.CRT_TS < TIMESTAMP('2022-11-01-00.00.00') THEN '3+ YEARS' ELSE 'UNDER 3 YEARS' END AS TENURE,
           MAX(CASE WHEN L.LOB_CD = 'MOT' THEN 1 ELSE 0 END)                                     AS HAS_MOT,
           MAX(CASE WHEN L.LOB_CD = 'HHD' THEN 1 ELSE 0 END)                                     AS HAS_HHD,
           SUM(CASE WHEN L.LOB_CD = 'MOT' THEN 1 ELSE 0 END)                                     AS MOT_POLICIES,
           SUM(L.GWP_AMT)                                                                        AS GWP,
           CASE WHEN MIN(L.CHNL) <> MAX(L.CHNL) THEN 'MIXED'
                WHEN MIN(L.CHNL) = 'B' THEN 'BROKER' ELSE 'DIRECT' END                           AS CHANNEL_MIX
    FROM PAS.CUSTOMER C
    INNER JOIN LIVE L ON L.CUST_NO = C.CUST_NO
    WHERE C.CUST_TYP_CD <> 'C'
    GROUP BY C.CUST_NO, C.CNTY_NM, C.MKTG_CNSNT_IND, C.VULN_IND, C.CRT_TS
),
SHAPED AS (
    SELECT P.*,
           CASE WHEN P.HAS_MOT = 1 AND P.HAS_HHD = 1 THEN 'MOTOR + HOME'
                WHEN P.HAS_MOT = 1 THEN 'MOTOR ONLY' ELSE 'HOME ONLY' END                         AS HOLDING
    FROM PER_CUSTOMER P
)
-- 1. Holding by channel mix and tenure: customers, premium per customer, share of the personal book
SELECT S.HOLDING, S.CHANNEL_MIX, S.TENURE,
       COUNT(*)                                                                                  AS CUSTOMERS,
       SUM(CASE WHEN S.MOT_POLICIES > 1 THEN 1 ELSE 0 END)                                       AS MULTI_VEHICLE,
       DECIMAL(AVG(S.GWP), 11, 2)                                                                AS AVG_PREMIUM_PER_CUSTOMER,
       DECIMAL(100.0 * COUNT(*) / SUM(COUNT(*)) OVER (), 5, 1)                                   AS PCT_OF_CUSTOMERS,
       DECIMAL(100.0 * COUNT(*) / SUM(COUNT(*)) OVER (PARTITION BY S.CHANNEL_MIX), 5, 1)         AS PCT_OF_CHANNEL
FROM SHAPED S
GROUP BY S.HOLDING, S.CHANNEL_MIX, S.TENURE
ORDER BY S.CHANNEL_MIX, S.HOLDING, S.TENURE
WITH UR;

-- 2. By county: the multi-product rate and the contactable single-product base, counts only
SELECT UPPER(TRIM(S.CNTY_NM))                                                                    AS COUNTY,
       COUNT(*)                                                                                  AS CUSTOMERS,
       SUM(CASE WHEN S.HOLDING = 'MOTOR + HOME' THEN 1 ELSE 0 END)                               AS MULTI_PRODUCT,
       DECIMAL(100.0 * SUM(CASE WHEN S.HOLDING = 'MOTOR + HOME' THEN 1 ELSE 0 END) / COUNT(*), 5, 1) AS MULTI_PRODUCT_PCT,
       SUM(CASE WHEN S.HOLDING <> 'MOTOR + HOME' AND S.CHANNEL_MIX = 'DIRECT'
                 AND S.MKTG_CNSNT_IND = 'Y' AND COALESCE(S.VULN_IND, 'N') <> 'Y' THEN 1 ELSE 0 END)  AS CONTACTABLE,
       SUM(CASE WHEN S.HOLDING = 'MOTOR ONLY' AND S.CHANNEL_MIX = 'DIRECT'
                 AND S.MKTG_CNSNT_IND = 'Y' AND COALESCE(S.VULN_IND, 'N') <> 'Y' THEN 1 ELSE 0 END)  AS CONTACTABLE_FOR_HOME,
       RANK() OVER (ORDER BY SUM(CASE WHEN S.HOLDING <> 'MOTOR + HOME' AND S.CHANNEL_MIX = 'DIRECT'
                 AND S.MKTG_CNSNT_IND = 'Y' AND COALESCE(S.VULN_IND, 'N') <> 'Y' THEN 1 ELSE 0 END) DESC) AS RANK_BY_CONTACTABLE
FROM SHAPED S
GROUP BY UPPER(TRIM(S.CNTY_NM))
ORDER BY RANK_BY_CONTACTABLE
WITH UR;
