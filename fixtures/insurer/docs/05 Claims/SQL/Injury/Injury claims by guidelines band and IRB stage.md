---
title: Injury claims by guidelines band and IRB stage
path: 05 Claims/SQL/Injury/Injury claims by guidelines band and IRB stage.sql
render: sql
dialect: db2
statement: select
author: Aoibhinn Daly, Injury Claims Analyst, Litigation team
date: 2025-09-03
audience: Ronan Tierney, Chief Claims Officer; Dr Padraig Lennon, Head of Actuarial Function
---
-- =====================================================================================================================
-- Injury claims by Personal Injuries Guidelines band and Injuries Resolution Board stage (aggregated)
--
-- Purpose   The injury book for the year-end reserving conversation: open injury claimants by the Personal Injuries
--           Guidelines band of their principal injury and by where the claim stands with the Injuries Resolution
--           Board (IRB), with the case reserve on them and how many are represented by a solicitor. Actuarial's
--           question is whether claims are leaving the IRB route for litigation faster than in 2024; this answers
--           it from the claims file, not from the triangles.
-- Author    Aoibhinn Daly, Injury Claims Analyst, Litigation team, Cork claims centre
-- Date      2025-09-03
-- Server    KMCLM01 (Db2), schema CLM
-- Reads     CLM.INJURY, CLM.CLAIMANT, CLM.CLAIM, CLM.RESERVE_MVMT
-- Writes    Nothing
--
-- Question  Where does the open injury book sit by severity and by IRB stage, and what is reserved on it?
--
-- Rules
--   - Health data (GDPR Article 9): CLM.INJURY is special category data. This query returns counts and sums only,
--     never a claim, a claimant or an injury description; cells under 5 claimants are suppressed (shown as null).
--     Do not add CLM_NO or INJ_DESC to the output; ask Nuala Freyne (DPO) first if a case-level list is needed.
--   - Principal injury: INJ_SEQ = 1 for the claimant, the injury the handler records first. Its GUIDELINE_BAND_CD
--     is the claimant's band; a claimant with no band yet (no medical report) is 'UNBANDED'.
--   - IRB stage, in order: 'LITIGATION' (claim on the LIT team: authorisation issued and proceedings served),
--     'IRB - MEDICAL IN' (IRB_REF held and MED_RPT_RCVD_DT recorded), 'IRB - AWAITING MEDICAL' (IRB_REF held,
--     no report), 'PRE-IRB' (no IRB_REF yet).
--   - Open: claim status OP or RO. Reserve: the last indemnity reserve (RSV_TYP_CD 'IN') per claim, divided by the
--     number of injured claimants on the claim so that a two-claimant claim is not counted twice.
--
-- Change log
--   2025-05-19  AD  First version: open injury claimants by guidelines band.
--   2025-07-28  AD  IRB stage; principal injury rule (INJ_SEQ 1) replaced the highest band, which double counted.
--   2025-09-03  AD  Reserve per claimant; small-cell suppression after Compliance's review of the July output.
--
-- Caveats   The band is the handler's reading of the medical report against the Guidelines, not a valuation.
-- =====================================================================================================================

WITH INJURED AS (
    -- one row per injured claimant on an open claim, with the principal injury's band
    SELECT CL.CLM_NO, CL.CLMT_SEQ, C.LOB_CD, C.TEAM_CD,
           COALESCE(I.GUIDELINE_BAND_CD, 'UNBANDED')                               AS BAND,
           CASE WHEN C.TEAM_CD = 'LIT'                                    THEN '4 LITIGATION'
                WHEN I.IRB_REF IS NOT NULL AND I.MED_RPT_RCVD_DT IS NOT NULL THEN '3 IRB - MEDICAL IN'
                WHEN I.IRB_REF IS NOT NULL                                THEN '2 IRB - AWAITING MEDICAL'
                ELSE '1 PRE-IRB' END                                               AS IRB_STAGE,
           CASE WHEN CL.REPRESENTATIVE_NM IS NOT NULL THEN 1 ELSE 0 END            AS REPRESENTED,
           CASE WHEN CL.VULN_IND = 'Y' THEN 1 ELSE 0 END                           AS VULNERABLE,
           COUNT(*) OVER (PARTITION BY CL.CLM_NO)                                  AS INJURED_ON_CLAIM
    FROM CLM.INJURY I
    INNER JOIN CLM.CLAIMANT CL ON CL.CLM_NO = I.CLM_NO AND CL.CLMT_SEQ = I.CLMT_SEQ
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = CL.CLM_NO
    WHERE I.INJ_SEQ = 1
      AND C.CLM_STAT_CD IN ('OP', 'RO')
),
LAST_IN AS (
    SELECT R.CLM_NO, R.NEW_RSV_AMT,
           ROW_NUMBER() OVER (PARTITION BY R.CLM_NO ORDER BY R.MVMT_SEQ DESC) AS RN
    FROM CLM.RESERVE_MVMT R
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = R.CLM_NO
    WHERE R.RSV_TYP_CD = 'IN'
      AND C.CLM_STAT_CD IN ('OP', 'RO')
),
CELL AS (
    SELECT J.LOB_CD, J.BAND, J.IRB_STAGE,
           COUNT(*)                                                    AS CLAIMANTS,
           SUM(J.REPRESENTED)                                          AS REPRESENTED,
           SUM(J.VULNERABLE)                                           AS VULNERABLE,
           SUM(COALESCE(L.NEW_RSV_AMT, 0) / J.INJURED_ON_CLAIM)        AS RESERVE
    FROM INJURED J
    LEFT OUTER JOIN LAST_IN L ON L.CLM_NO = J.CLM_NO AND L.RN = 1
    GROUP BY J.LOB_CD, J.BAND, J.IRB_STAGE
)
SELECT K.LOB_CD,
       K.BAND,
       K.IRB_STAGE,
       CASE WHEN K.CLAIMANTS < 5 THEN NULL ELSE K.CLAIMANTS END                       AS CLAIMANTS,
       CASE WHEN K.CLAIMANTS < 5 THEN NULL ELSE K.REPRESENTED END                     AS REPRESENTED,
       CASE WHEN K.CLAIMANTS < 5 THEN NULL ELSE K.VULNERABLE END                      AS VULNERABLE,
       CASE WHEN K.CLAIMANTS < 5 THEN NULL ELSE DECIMAL(K.RESERVE, 15, 0) END         AS CASE_RESERVE,
       CASE WHEN K.CLAIMANTS < 5 THEN NULL
            ELSE DECIMAL(K.RESERVE / K.CLAIMANTS, 15, 0) END                          AS AVG_RESERVE_PER_CLAIMANT,
       CASE WHEN K.CLAIMANTS < 5 THEN NULL
            ELSE DECIMAL(100.0 * K.CLAIMANTS / SUM(K.CLAIMANTS) OVER (PARTITION BY K.LOB_CD, K.BAND), 5, 1)
       END                                                                            AS PCT_OF_BAND
FROM CELL K
ORDER BY K.LOB_CD, K.BAND, K.IRB_STAGE
WITH UR;
