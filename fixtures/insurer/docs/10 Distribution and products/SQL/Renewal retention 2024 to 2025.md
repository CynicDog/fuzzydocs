---
title: Renewal retention 2024 to 2025
path: 10 Distribution and products/SQL/Renewal retention 2024 to 2025.sql
render: sql
dialect: db2
statement: select
author: Méabh Corrigan, Distribution Analyst
date: 2026-01-15
audience: Kevin Lally, Head of Distribution
---
-- =====================================================================================================================
-- Renewal retention: 2024 terms falling due in 2025, by portfolio, product and sales channel
--
-- Purpose   Of the policy terms that started in 2024 and reached expiry in 2025, how many renewed into a 2025 term,
--           by line of business, product and the channel the expiring term was sold through; the premium kept and the
--           average premium change at renewal. For Kevin Lally's 2026 distribution plan and the retention section of
--           the board's year-end pack.
-- Question  Did we keep our customers through 2025, and where did we lose them: on price (motor after the 1 July
--           rate change), by channel, or among customers who had only just joined?
-- Author    Méabh Corrigan, Distribution Analyst, for Kevin Lally, Head of Distribution
-- Date      2026-01-15
-- Server    KMPAS01 (Db2), schema PAS
-- Reads     PAS.POLICY_HDR (twice: the expiring term and the term after it), PAS.CUSTOMER
--
-- Rules
--   - Due to renew: a term with INCPT_DT in 2024 and EXPRY_DT in 2025. Terms cancelled before expiry are not due
--     (they were never offered renewal) and are counted separately.
--   - Renewed: the same POL_NO carries TERM_SEQ + 1, starting within 30 days of the expiry. A later start is a
--     lapse and a re-quote, which the PAS keeps under the same number; we count it as lost and re-won (LATE).
--   - Channel is the expiring term's: a broker customer who renews direct is retained, and flagged as switched.
--   - Companies (CUST_TYP_CD = 'C') are kept apart from individuals: commercial renewals are underwritten, not
--     auto-renewed, and their retention is a different number.
--   - Tenure from CUSTOMER.CRT_TS: under two years at expiry is a "new customer", where price shopping is highest.
--
-- Change log
--   2025-07-10  MC  First version for the H1 review: 2024 terms due January to June 2025, by portfolio only.
--   2025-10-14  MC  Product and channel; renewed late (over 30 days) split out; channel switches.
--   2026-01-15  MC  Full year; customer type and tenure; premium change at renewal; ROLLUP totals.
--
-- Caveats   Netherlands branch terms are in the PAS too (commercial and marine); they are included and can be cut by
--           BR_CD. Migrated household terms that renewed in Tessellate (LARCH01) show here as not renewed: the PAS
--           does not see the Larch term. Check migration.policy_xref before reading household retention as a loss.
-- =====================================================================================================================

WITH DUE AS (
    -- the expiring 2024 terms, with what we know of the customer at expiry
    SELECT H.POL_NO, H.TERM_SEQ, H.LOB_CD, H.PROD_CD, H.CHNL_CD, H.BR_CD, H.EXPRY_DT, H.GWP_AMT,
           H.POL_STAT_CD, H.CNCL_DT,
           C.CUST_TYP_CD,
           CASE WHEN C.CRT_TS IS NULL THEN 'UNKNOWN'
                WHEN DATE(C.CRT_TS) > H.EXPRY_DT - 2 YEARS THEN 'UNDER 2 YEARS'
                WHEN DATE(C.CRT_TS) > H.EXPRY_DT - 5 YEARS THEN '2 TO 5 YEARS'
                ELSE '5 YEARS OR MORE' END                                         AS TENURE_BAND
    FROM PAS.POLICY_HDR H
    INNER JOIN PAS.CUSTOMER C ON C.CUST_NO = H.CUST_NO
    WHERE H.INCPT_DT BETWEEN DATE('2024-01-01') AND DATE('2024-12-31')
      AND H.EXPRY_DT BETWEEN DATE('2025-01-01') AND DATE('2025-12-31')
),
OUTCOME AS (
    SELECT D.*,
           N.INCPT_DT                                                              AS NEXT_INCPT_DT,
           N.GWP_AMT                                                               AS NEXT_GWP_AMT,
           N.CHNL_CD                                                               AS NEXT_CHNL_CD,
           CASE WHEN D.POL_STAT_CD = 'CN' AND D.CNCL_DT < D.EXPRY_DT THEN 'CANCELLED IN TERM'
                WHEN N.POL_NO IS NULL THEN 'LAPSED'
                WHEN DAYS(N.INCPT_DT) - DAYS(D.EXPRY_DT) <= 30 THEN 'RENEWED'
                ELSE 'LATE' END                                                    AS OUTCOME
    FROM DUE D
    LEFT OUTER JOIN PAS.POLICY_HDR N
           ON N.POL_NO = D.POL_NO
          AND N.TERM_SEQ = D.TERM_SEQ + 1
)
-- 1. Retention by portfolio, product and channel, individuals and companies apart, with totals
SELECT COALESCE(O.LOB_CD, 'ALL')                                                    AS PORTFOLIO,
       COALESCE(O.PROD_CD, 'ALL')                                                   AS PRODUCT,
       COALESCE(O.CHNL_CD, 'ALL')                                                   AS CHANNEL,
       CASE WHEN O.CUST_TYP_CD = 'C' THEN 'COMPANY' ELSE 'INDIVIDUAL' END           AS CUSTOMER_TYPE,
       SUM(CASE WHEN O.OUTCOME <> 'CANCELLED IN TERM' THEN 1 ELSE 0 END)            AS DUE,
       SUM(CASE WHEN O.OUTCOME = 'RENEWED' THEN 1 ELSE 0 END)                       AS RENEWED,
       SUM(CASE WHEN O.OUTCOME = 'LATE' THEN 1 ELSE 0 END)                          AS RENEWED_LATE,
       SUM(CASE WHEN O.OUTCOME = 'LAPSED' THEN 1 ELSE 0 END)                        AS LAPSED,
       SUM(CASE WHEN O.OUTCOME = 'CANCELLED IN TERM' THEN 1 ELSE 0 END)             AS CANCELLED_IN_TERM,
       DECIMAL(100.0 * SUM(CASE WHEN O.OUTCOME = 'RENEWED' THEN 1 ELSE 0 END)
               / NULLIF(SUM(CASE WHEN O.OUTCOME <> 'CANCELLED IN TERM' THEN 1 ELSE 0 END), 0), 5, 1)
                                                                                    AS RETENTION_PCT,
       SUM(CASE WHEN O.OUTCOME <> 'CANCELLED IN TERM' THEN O.GWP_AMT ELSE 0 END)    AS EXPIRING_GWP,
       SUM(CASE WHEN O.OUTCOME = 'RENEWED' THEN O.NEXT_GWP_AMT ELSE 0 END)          AS RENEWED_GWP,
       -- premium change on the renewed terms only, like for like
       DECIMAL(100.0 * (SUM(CASE WHEN O.OUTCOME = 'RENEWED' THEN O.NEXT_GWP_AMT ELSE 0 END)
                      / NULLIF(SUM(CASE WHEN O.OUTCOME = 'RENEWED' THEN O.GWP_AMT ELSE 0 END), 0) - 1), 6, 1)
                                                                                    AS RENEWAL_PREMIUM_CHANGE_PCT,
       SUM(CASE WHEN O.OUTCOME = 'RENEWED' AND O.NEXT_CHNL_CD <> O.CHNL_CD THEN 1 ELSE 0 END)
                                                                                    AS SWITCHED_CHANNEL
FROM OUTCOME O
GROUP BY ROLLUP (O.LOB_CD, O.PROD_CD, O.CHNL_CD), CASE WHEN O.CUST_TYP_CD = 'C' THEN 'COMPANY' ELSE 'INDIVIDUAL' END
ORDER BY CUSTOMER_TYPE DESC, PORTFOLIO, PRODUCT, CHANNEL
WITH UR;

-- 2. Individuals only: retention by tenure and by the half-year of expiry, to see the motor rate change (1 July 2025)
--    and the new-customer effect apart
SELECT H.LOB_CD                                                                     AS PORTFOLIO,
       CASE WHEN H.EXPRY_DT < DATE('2025-07-01') THEN 'H1 2025' ELSE 'H2 2025' END   AS EXPIRY_HALF,
       CASE WHEN DATE(C.CRT_TS) > H.EXPRY_DT - 2 YEARS THEN 'UNDER 2 YEARS' ELSE '2 YEARS OR MORE' END AS TENURE,
       COUNT(*)                                                                     AS DUE,
       COUNT(N.POL_NO)                                                              AS RENEWED_ANY_TIME,
       DECIMAL(100.0 * COUNT(N.POL_NO) / COUNT(*), 5, 1)                            AS RETENTION_PCT,
       DECIMAL(AVG(CASE WHEN N.POL_NO IS NOT NULL AND H.GWP_AMT > 0
                        THEN 100.0 * (N.GWP_AMT / H.GWP_AMT - 1) END), 6, 1)         AS AVG_PREMIUM_CHANGE_PCT
FROM PAS.POLICY_HDR H
INNER JOIN PAS.CUSTOMER C ON C.CUST_NO = H.CUST_NO
LEFT OUTER JOIN PAS.POLICY_HDR N ON N.POL_NO = H.POL_NO AND N.TERM_SEQ = H.TERM_SEQ + 1
WHERE H.INCPT_DT BETWEEN DATE('2024-01-01') AND DATE('2024-12-31')
  AND H.EXPRY_DT BETWEEN DATE('2025-01-01') AND DATE('2025-12-31')
  AND NOT (H.POL_STAT_CD = 'CN' AND H.CNCL_DT < H.EXPRY_DT)
  AND C.CUST_TYP_CD <> 'C'
  AND H.LOB_CD IN ('MOT', 'HHD')
GROUP BY H.LOB_CD,
         CASE WHEN H.EXPRY_DT < DATE('2025-07-01') THEN 'H1 2025' ELSE 'H2 2025' END,
         CASE WHEN DATE(C.CRT_TS) > H.EXPRY_DT - 2 YEARS THEN 'UNDER 2 YEARS' ELSE '2 YEARS OR MORE' END
ORDER BY PORTFOLIO, EXPIRY_HALF, TENURE
WITH UR;
