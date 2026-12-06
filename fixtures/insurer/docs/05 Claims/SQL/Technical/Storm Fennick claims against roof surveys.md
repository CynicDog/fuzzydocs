---
title: Storm Fennick claims against roof surveys
path: 05 Claims/SQL/Technical/Storm Fennick claims against roof surveys.sql
render: sql
dialect: db2
statement: select
author: Gavin Hehir, Technical Claims Analyst, Complex and Large Loss team
date: 2025-08-25
audience: Niall Rafferty, Underwriting Manager, Commercial Property; Aoife Carrabine, Chief Underwriting Officer
---
-- =====================================================================================================================
-- Storm Fennick: property claims on surveyed and unsurveyed buildings
--
-- Purpose   Niall is redrafting the commercial property guidelines and asked whether a recent roof survey made a
--           difference in the storm. For every building insured on 3 February 2025 (household and commercial),
--           whether its roof had been surveyed in the five years before the storm, never surveyed, or surveyed
--           longer ago; how many of those buildings made a Storm Fennick claim, and what the claims cost, as a rate
--           per building and against the buildings sum insured. Construction class is kept beside it, because the
--           surveyed buildings are mostly the newer commercial ones and that alone could explain a difference.
-- Author    Gavin Hehir, Technical Claims Analyst, Complex and Large Loss team
-- Date      2025-08-25
-- Server    KMCLM01 (Db2), schema CLM; PAS.POLICY_HDR and PAS.PROPERTY_RISK are federation nicknames over KMPAS01
-- Reads     CLM.CLAIM, CLM.PAYMENT, CLM.RESERVE_MVMT, PAS.POLICY_HDR, PAS.PROPERTY_RISK
-- Writes    Nothing
--
-- Question  Did buildings with a recent roof survey claim less, or less expensively, in Storm Fennick?
--
-- Rules
--   - Buildings at risk: PAS.PROPERTY_RISK rows of household and commercial terms in force on 3 February 2025
--     (INCPT_DT <= that date < EXPRY_DT), not cancelled before it.
--   - Survey status at the storm: 'RECENT' ROOF_SRVY_DT from 3 February 2020 to 2 February 2025; 'OLD' before;
--     'NONE' null. A survey dated after the storm was done for the claim and does not count as RECENT.
--   - A claim's building: the claim's term (POL_NO, OCRD_DT between INCPT_DT and EXPRY_DT), then the risk on that
--     term in the claim's county; where a term has several buildings in one county, the lowest RISK_SEQ. Most
--     terms have one building, so this matters only for a few landlords' schedules.
--   - Incurred: paid to date plus the last case reserve per type. Storm claims only (EVENT_CD 'STORM-FENNICK').
--
-- Change log
--   2025-07-14  GH  First version: commercial claims with and without a survey date, counts only.
--   2025-08-11  GH  Household added; buildings at risk as the denominator; survey dated after the storm excluded.
--   2025-08-25  GH  Construction class; incurred against buildings sum insured.
--
-- Caveats   The claim's county is the handler's entry, the risk's the underwriter's; a mismatch leaves the claim out
--           of the building match (counted in UNMATCHED_CLAIMS of statement 2).
-- =====================================================================================================================

-- 1. Buildings at risk, storm claims and cost by line, survey status and construction class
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

-- 2. Storm claims not matched to a building at risk (county mismatch or no term in force), by line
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
