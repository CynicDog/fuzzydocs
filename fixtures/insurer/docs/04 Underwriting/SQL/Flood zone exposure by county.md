---
title: Flood zone exposure by county
path: 04 Underwriting/SQL/Flood zone exposure by county.sql
render: sql
dialect: db2
statement: select
author: Eoin Kavanagh, Exposure Management Analyst
date: 2025-11-18
audience: Fergal Dunleavy, Head of Reinsurance; Aoife Carrabine, Chief Underwriting Officer
---
-- =====================================================================================================================
-- Property in force on 1 November 2025: buildings and contents sums insured by flood zone and county
--
-- Purpose   The flood section of the exposure data for the 2026 property catastrophe renewal, and the flood
--           accumulation check the Risk Committee asked for after Storm Fennick: household and commercial property
--           sums insured in force, by the Office of Public Works flood map zone recorded on the risk and by county.
-- Question  Where is our flood exposure concentrated, how much of it sits in the high-risk zone, and how many risks
--           were never zoned at all (the hole a modeller will fill with an assumption we would rather not make)?
-- Author    Eoin Kavanagh, Exposure Management Analyst, for Fergal Dunleavy, Head of Reinsurance, and Aoife
--           Carrabine, Chief Underwriting Officer
-- Date      2025-11-18
-- Server    KMPAS01 (Db2), schema PAS
-- Reads     PAS.PROPERTY_RISK, PAS.POLICY_HDR
--
-- Rules
--   - In force on 1 November 2025, not cancelled before it; household (HHD) and commercial property (COM), Irish
--     branch only (the Netherlands book is modelled separately and its flood cover excludes primary defences).
--   - FLOOD_ZN_CD as the rating engine and underwriters record it from the flood maps: 'A' high (the 1% river or
--     0.5% coastal annual chance), 'B' moderate, 'C' low or outside the mapped area. Blank or null is "NOT ZONED".
--   - Buildings and contents only: business interruption follows the building and is sent to the modeller on the
--     commercial file, not here.
--   - County names trimmed and upper cased; anything not one of the 26 counties' names goes to 'UNRESOLVED'.
--
-- Change log
--   2024-11-07  EK  First version for the 2025 renewal: totals by zone.
--   2025-03-19  EK  County split after Storm Fennick; household and commercial apart.
--   2025-11-18  EK  2026 renewal run; NOT ZONED counted; share of each county's sums insured in zone A; ROLLUP.
--
-- Caveats   Household terms already migrated to Tessellate (LARCH01) are still in the PAS as their legacy term until
--           go-live, so they are counted once, here; do not add the Larch insured_property rows to this.
--           Flood zone is recorded at quotation and not refreshed at renewal: a risk zoned before the flood maps were
--           last revised keeps its old zone.
-- =====================================================================================================================

WITH IN_FORCE AS (
    SELECT H.POL_NO, H.TERM_SEQ, H.LOB_CD
    FROM PAS.POLICY_HDR H
    WHERE H.LOB_CD IN ('HHD', 'COM')
      AND H.BR_CD = 'IE'
      AND H.INCPT_DT <= DATE('2025-11-01')
      AND H.EXPRY_DT > DATE('2025-11-01')
      AND (H.CNCL_DT IS NULL OR H.CNCL_DT > DATE('2025-11-01'))
),
RISK AS (
    SELECT F.LOB_CD,
           CASE WHEN UPPER(TRIM(R.CNTY_NM)) IN ('CARLOW', 'CAVAN', 'CLARE', 'CORK', 'DONEGAL', 'DUBLIN', 'GALWAY',
                    'KERRY', 'KILDARE', 'KILKENNY', 'LAOIS', 'LEITRIM', 'LIMERICK', 'LONGFORD', 'LOUTH', 'MAYO',
                    'MEATH', 'MONAGHAN', 'OFFALY', 'ROSCOMMON', 'SLIGO', 'TIPPERARY', 'WATERFORD', 'WESTMEATH',
                    'WEXFORD', 'WICKLOW')
                THEN UPPER(TRIM(R.CNTY_NM)) ELSE 'UNRESOLVED' END                          AS COUNTY,
           CASE WHEN R.FLOOD_ZN_CD IS NULL OR TRIM(R.FLOOD_ZN_CD) = '' THEN 'NOT ZONED'
                ELSE TRIM(R.FLOOD_ZN_CD) END                                               AS FLOOD_ZONE,
           COALESCE(R.BLDG_SI_AMT, 0)                                                      AS BLDG_SI,
           COALESCE(R.CNTS_SI_AMT, 0)                                                      AS CNTS_SI
    FROM PAS.PROPERTY_RISK R
    INNER JOIN IN_FORCE F ON F.POL_NO = R.POL_NO AND F.TERM_SEQ = R.TERM_SEQ
)
-- 1. Flood zone by county, household and commercial side by side, with county and zone totals
SELECT COALESCE(K.FLOOD_ZONE, 'ALL ZONES')                                                 AS FLOOD_ZONE,
       COALESCE(K.COUNTY, 'ALL COUNTIES')                                                  AS COUNTY,
       SUM(CASE WHEN K.LOB_CD = 'HHD' THEN 1 ELSE 0 END)                                   AS HOUSEHOLD_RISKS,
       SUM(CASE WHEN K.LOB_CD = 'HHD' THEN K.BLDG_SI ELSE 0 END)                           AS HOUSEHOLD_BUILDINGS_SI,
       SUM(CASE WHEN K.LOB_CD = 'HHD' THEN K.CNTS_SI ELSE 0 END)                           AS HOUSEHOLD_CONTENTS_SI,
       SUM(CASE WHEN K.LOB_CD = 'COM' THEN 1 ELSE 0 END)                                   AS COMMERCIAL_RISKS,
       SUM(CASE WHEN K.LOB_CD = 'COM' THEN K.BLDG_SI ELSE 0 END)                           AS COMMERCIAL_BUILDINGS_SI,
       SUM(CASE WHEN K.LOB_CD = 'COM' THEN K.CNTS_SI ELSE 0 END)                           AS COMMERCIAL_CONTENTS_SI,
       SUM(K.BLDG_SI + K.CNTS_SI)                                                          AS TOTAL_SI
FROM RISK K
GROUP BY ROLLUP (K.FLOOD_ZONE, K.COUNTY)
ORDER BY K.FLOOD_ZONE, TOTAL_SI DESC
WITH UR;

-- 2. Each county's sums insured in zone A as a share of its own, and its rank among counties by zone A exposure
SELECT C.COUNTY, C.TOTAL_SI, C.ZONE_A_SI, C.NOT_ZONED_SI, C.NOT_ZONED_RISKS,
       DECIMAL(100.0 * C.ZONE_A_SI / NULLIF(C.TOTAL_SI, 0), 5, 1)                           AS ZONE_A_PCT,
       DECIMAL(100.0 * C.ZONE_A_SI / NULLIF(SUM(C.ZONE_A_SI) OVER (), 0), 5, 1)             AS SHARE_OF_ALL_ZONE_A_PCT,
       DECIMAL(100.0 * SUM(C.ZONE_A_SI) OVER (ORDER BY C.ZONE_A_SI DESC ROWS UNBOUNDED PRECEDING)
               / NULLIF(SUM(C.ZONE_A_SI) OVER (), 0), 5, 1)                                AS CUMULATIVE_ZONE_A_PCT,
       RANK() OVER (ORDER BY C.ZONE_A_SI DESC)                                             AS ZONE_A_RANK
FROM (
    SELECT K.COUNTY,
           SUM(K.BLDG_SI + K.CNTS_SI)                                                      AS TOTAL_SI,
           SUM(CASE WHEN K.FLOOD_ZONE = 'A' THEN K.BLDG_SI + K.CNTS_SI ELSE 0 END)          AS ZONE_A_SI,
           SUM(CASE WHEN K.FLOOD_ZONE = 'NOT ZONED' THEN K.BLDG_SI + K.CNTS_SI ELSE 0 END)  AS NOT_ZONED_SI,
           SUM(CASE WHEN K.FLOOD_ZONE = 'NOT ZONED' THEN 1 ELSE 0 END)                     AS NOT_ZONED_RISKS
    FROM RISK K
    GROUP BY K.COUNTY
) C
ORDER BY ZONE_A_RANK
WITH UR;
