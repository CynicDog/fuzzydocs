---
title: Commercial property sums insured - Storm Fennick counties
path: 04 Underwriting/SQL/Commercial property sums insured - Storm Fennick counties.sql
render: sql
dialect: db2
statement: select
author: Clodagh Mernagh, Underwriting Assistant, Commercial Property
date: 2025-02-05
audience: Niall Rafferty, Underwriting Manager, Commercial Property
---
-- =====================================================================================================================
-- Commercial property in force on 3 February 2025: sums insured by county, the storm's counties against the rest
--
-- Purpose   Niall asked this morning for the commercial property exposure in the counties Storm Fennick crossed, for
--           the storm desk's first view of the commercial book and for the loss advice to the per-risk reinsurers:
--           buildings, contents and business interruption sums insured by county, the number of risks, the largest
--           risks in the footprint, and how many of those have no roof survey on file.
-- Question  How much commercial property did we have on risk in the storm's path on the night, and which single
--           risks could breach the per-risk retention?
-- Author    Clodagh Mernagh, Underwriting Assistant, for Niall Rafferty, Underwriting Manager, Commercial Property
-- Date      2025-02-05
-- Server    KMPAS01 (Db2), schema PAS
-- Reads     PAS.PROPERTY_RISK, PAS.POLICY_HDR, PAS.COVER
--
-- Rules
--   - In force on the storm's first day: INCPT_DT <= 2025-02-03 < EXPRY_DT, and not cancelled before it.
--   - Commercial property (LOB_CD = 'COM'), Irish branch only (BR_CD = 'IE'): the Netherlands book was not in
--     the footprint.
--   - The footprint as the catastrophe model run of 5 February draws it: Galway, Mayo, Clare, Kerry, Cork,
--     Limerick and Sligo. Counties held in PROPERTY_RISK.CNTY_NM as written on the proposal, so trimmed and upper
--     cased; "Co. Cork" and "Cork City" both read as Cork.
--   - Total sum insured of a risk = buildings + contents + business interruption. Storm excess is the excess on the
--     buildings cover (CVR_CD = 'BLDG') of the term.
--   - Roof surveys older than five years, or none, are flagged; a risk at or above EUR 2m total sum insured is
--     meant to have had a full risk survey before binding (the guidelines' survey threshold), so those without one
--     are counted.
--
-- Change log
--   2024-09-12  CM  First version for the per-risk treaty renewal submission: sums insured by county.
--   2025-02-05  CM  Storm footprint flag; in force on 3 February; largest risks in the footprint; roof survey age.
--
-- Caveats   Policies with more than one location carry one PROPERTY_RISK row a location (RISK_SEQ); each is a
--           risk for the per-risk treaty. Sums insured are declared values, not reinstatement valuations.
-- =====================================================================================================================

WITH IN_FORCE AS (
    SELECT H.POL_NO, H.TERM_SEQ, H.GWP_AMT
    FROM PAS.POLICY_HDR H
    WHERE H.LOB_CD = 'COM'
      AND H.BR_CD = 'IE'
      AND H.INCPT_DT <= DATE('2025-02-03')
      AND H.EXPRY_DT > DATE('2025-02-03')
      AND (H.CNCL_DT IS NULL OR H.CNCL_DT > DATE('2025-02-03'))
),
RISK AS (
    SELECT R.POL_NO, R.TERM_SEQ, R.RISK_SEQ, R.NACE_CD, R.CNSTR_CD, R.ROOF_SRVY_DT,
           CASE WHEN UPPER(R.CNTY_NM) LIKE '%CORK%' THEN 'CORK'
                ELSE UPPER(TRIM(REPLACE(R.CNTY_NM, 'Co. ', ''))) END                       AS COUNTY,
           COALESCE(R.BLDG_SI_AMT, 0)                                                      AS BLDG_SI,
           COALESCE(R.CNTS_SI_AMT, 0)                                                      AS CNTS_SI,
           COALESCE(R.BI_SI_AMT, 0)                                                        AS BI_SI,
           COALESCE(R.BLDG_SI_AMT, 0) + COALESCE(R.CNTS_SI_AMT, 0) + COALESCE(R.BI_SI_AMT, 0) AS TOTAL_SI
    FROM PAS.PROPERTY_RISK R
    INNER JOIN IN_FORCE F ON F.POL_NO = R.POL_NO AND F.TERM_SEQ = R.TERM_SEQ
),
FLAGGED AS (
    SELECT K.*,
           CASE WHEN K.COUNTY IN ('GALWAY', 'MAYO', 'CLARE', 'KERRY', 'CORK', 'LIMERICK', 'SLIGO')
                THEN 'FOOTPRINT' ELSE 'OUTSIDE' END                                        AS STORM_AREA,
           CASE WHEN K.ROOF_SRVY_DT IS NULL THEN 'NONE'
                WHEN K.ROOF_SRVY_DT < DATE('2025-02-03') - 5 YEARS THEN 'OVER 5 YEARS'
                ELSE 'CURRENT' END                                                         AS ROOF_SURVEY
    FROM RISK K
)
-- 1. Sums insured by county, the footprint first, with each county's share of the Irish commercial book
SELECT F.STORM_AREA, F.COUNTY,
       COUNT(*)                                                                            AS RISKS,
       COUNT(DISTINCT F.POL_NO)                                                            AS POLICIES,
       SUM(F.BLDG_SI)                                                                      AS BUILDINGS_SI,
       SUM(F.CNTS_SI)                                                                      AS CONTENTS_SI,
       SUM(F.BI_SI)                                                                        AS BI_SI,
       SUM(F.TOTAL_SI)                                                                     AS TOTAL_SI,
       MAX(F.TOTAL_SI)                                                                     AS LARGEST_RISK_SI,
       DECIMAL(100.0 * SUM(F.TOTAL_SI) / SUM(SUM(F.TOTAL_SI)) OVER (), 5, 1)               AS PCT_OF_BOOK,
       DECIMAL(100.0 * SUM(SUM(F.TOTAL_SI)) OVER (PARTITION BY F.STORM_AREA)
               / SUM(SUM(F.TOTAL_SI)) OVER (), 5, 1)                                       AS AREA_PCT_OF_BOOK,
       SUM(CASE WHEN F.ROOF_SURVEY <> 'CURRENT' AND F.TOTAL_SI >= 2000000 THEN 1 ELSE 0 END) AS LARGE_WITHOUT_SURVEY
FROM FLAGGED F
GROUP BY F.STORM_AREA, F.COUNTY
ORDER BY F.STORM_AREA, TOTAL_SI DESC
WITH UR;

-- 2. The largest risks in the footprint, with the buildings cover's limit and storm excess, for the per-risk advice
SELECT F.POL_NO, F.TERM_SEQ, F.RISK_SEQ, F.COUNTY, F.NACE_CD, F.CNSTR_CD,
       F.BLDG_SI, F.CNTS_SI, F.BI_SI, F.TOTAL_SI,
       C.LMT_AMT                                                                           AS BLDG_LIMIT,
       C.XS_AMT                                                                            AS STORM_EXCESS,
       F.ROOF_SURVEY,
       RANK() OVER (ORDER BY F.TOTAL_SI DESC)                                              AS RANK_IN_FOOTPRINT,
       RANK() OVER (PARTITION BY F.COUNTY ORDER BY F.TOTAL_SI DESC)                        AS RANK_IN_COUNTY
FROM FLAGGED F
INNER JOIN PAS.POLICY_HDR H ON H.POL_NO = F.POL_NO AND H.TERM_SEQ = F.TERM_SEQ
LEFT OUTER JOIN PAS.COVER C
       ON C.POL_NO = H.POL_NO
      AND C.TERM_SEQ = H.TERM_SEQ
      AND C.CVR_CD = 'BLDG'
WHERE F.STORM_AREA = 'FOOTPRINT'
ORDER BY F.TOTAL_SI DESC
FETCH FIRST 50 ROWS ONLY
WITH UR;
