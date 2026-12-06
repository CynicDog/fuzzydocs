---
title: Large loss notification check
path: 05 Claims/SQL/Large loss notification check.sql
render: sql
dialect: db2
author: Gavin Hehir, Technical Claims Analyst, Complex and Large Loss team
date: 2025-10-01
audience: Ronan Tierney, Chief Claims Officer; Fergal Dunleavy, Head of Reinsurance
---
-- =====================================================================================================================
-- Weekly large loss notification check
--
-- Purpose   List the claims whose incurred has reached 50% of the attachment point of the excess of loss treaty for
--           their line and that have not yet been advised to the Head of Reinsurance. The treaties oblige us to advise
--           reinsurers of any loss that may reach the layer; 50% of the attachment is the internal trigger agreed
--           with Fergal Dunleavy, so that Reinsurance has time to advise before the claim is in the layer.
--           Run every Wednesday morning; the result goes to Fergal with the weekly large loss notification.
-- Author    Gavin Hehir, Technical Claims Analyst, Complex and Large Loss team (CLL), for Ronan Tierney
-- Date      2025-10-01
-- Server    KMCLM01 (Db2), schema CLM
-- Reads     CLM.CLAIM, CLM.PAYMENT, CLM.RESERVE_MVMT, CLM.RECOVERY, CLM.CLAIM_NOTE
-- Writes    Nothing
--
-- Rules
--   - Treaties 2025, losses occurring: MXL-2025 (motor, MOT), LXL-2025 (SME liability, LIA), PRX-2025 (commercial
--     property per risk, COM), each attaching at EUR 1m. Trigger = 50% of the attachment.
--   - Household is protected only by the catastrophe programme (CAT-2025), advised by event, not by claim; marine is
--     a quota share (MQS-2025) with every claim on the bordereau. Neither is in scope.
--   - Incurred for the treaty = paid + current case reserve (indemnity and expenses: the ultimate net loss includes
--     costs under MXL and LXL) less recoveries actually received. Expected but unreceived recoveries are not deducted.
--   - Advised: a claim note beginning 'RI ADVICE' (the convention from July 2025), or a claim on ADVISED_PRE_JULY,
--     the advices Reinsurance sent before the convention, typed in from Fergal's large loss register.
--   - Storm Fennick commercial claims are in scope: the per-risk treaty responds before the catastrophe programme.
--
-- Change log
--   2025-05-07  GH  First version: motor only, against a threshold of EUR 500,000 typed in the WHERE clause.
--   2025-07-02  GH  Treaty table added; liability and commercial property; 'RI ADVICE' claim note convention.
--   2025-08-27  GH  Received recoveries deducted (salvage on two motor total losses had overstated incurred).
--   2025-10-01  GH  Week-on-week column: claims that crossed the trigger since last Wednesday shown first.
--
-- Caveats   Reserves are taken at their last movement; a reserve raised and approved but not yet keyed is missed.
--           A claim with several claimants (motor injury) is one loss for the treaty: do not split by claimant.
-- =====================================================================================================================

WITH PARM (AS_AT_DT, PRIOR_DT) AS (
    SELECT CURRENT DATE, CURRENT DATE - 7 DAYS FROM SYSIBM.SYSDUMMY1
),
TREATY (LOB_CD, TREATY_ID, ATTACH_AMT) AS (
    SELECT 'MOT', 'MXL-2025', DECIMAL(1000000, 15, 2) FROM SYSIBM.SYSDUMMY1
    UNION ALL
    SELECT 'LIA', 'LXL-2025', DECIMAL(1000000, 15, 2) FROM SYSIBM.SYSDUMMY1
    UNION ALL
    SELECT 'COM', 'PRX-2025', DECIMAL(1000000, 15, 2) FROM SYSIBM.SYSDUMMY1
),
ADVISED_PRE_JULY (CLM_NO, ADVISED_DT) AS (
    SELECT 'KM-COM-2025-000132', DATE('2025-03-05') FROM SYSIBM.SYSDUMMY1
    UNION ALL
    SELECT 'KM-COM-2025-000168', DATE('2025-03-05') FROM SYSIBM.SYSDUMMY1
    UNION ALL
    SELECT 'KM-MOT-2025-001207', DATE('2025-04-16') FROM SYSIBM.SYSDUMMY1
    UNION ALL
    SELECT 'KM-LIA-2025-000044', DATE('2025-06-11') FROM SYSIBM.SYSDUMMY1
),
ADVISED AS (
    SELECT N.CLM_NO, MIN(DATE(N.NOTE_TS)) AS ADVISED_DT
    FROM CLM.CLAIM_NOTE N
    WHERE N.NOTE_TXT LIKE 'RI ADVICE%'
    GROUP BY N.CLM_NO
    UNION ALL
    SELECT A.CLM_NO, A.ADVISED_DT
    FROM ADVISED_PRE_JULY A
),
CANDIDATE AS (
    SELECT C.CLM_NO, C.LOB_CD, C.OCRD_DT, C.RPTD_DT, C.CLM_STAT_CD, C.TEAM_CD, C.HNDLR_ID, C.EVENT_CD,
           T.TREATY_ID, T.ATTACH_AMT
    FROM CLM.CLAIM C
    INNER JOIN TREATY T ON T.LOB_CD = C.LOB_CD
    WHERE C.OCRD_DT BETWEEN DATE('2025-01-01') AND DATE('2025-12-31')   -- losses occurring during 2025
      AND C.BR_CD = 'IE'
),
PAID AS (
    SELECT PY.CLM_NO,
           SUM(PY.PAY_AMT) AS PAID_NOW,
           SUM(CASE WHEN PY.PAY_DT <= P.PRIOR_DT THEN PY.PAY_AMT ELSE 0 END) AS PAID_PRIOR
    FROM CLM.PAYMENT PY
    INNER JOIN CANDIDATE K ON K.CLM_NO = PY.CLM_NO
    CROSS JOIN PARM P
    GROUP BY PY.CLM_NO
),
RSV_RANK AS (
    SELECT R.CLM_NO, R.RSV_TYP_CD, R.MVMT_DT, R.NEW_RSV_AMT,
           ROW_NUMBER() OVER (PARTITION BY R.CLM_NO, R.RSV_TYP_CD ORDER BY R.MVMT_SEQ DESC) AS RN_NOW,
           ROW_NUMBER() OVER (PARTITION BY R.CLM_NO, R.RSV_TYP_CD
                              ORDER BY CASE WHEN R.MVMT_DT <= P.PRIOR_DT THEN 0 ELSE 1 END, R.MVMT_SEQ DESC) AS RN_PRIOR
    FROM CLM.RESERVE_MVMT R
    INNER JOIN CANDIDATE K ON K.CLM_NO = R.CLM_NO
    CROSS JOIN PARM P
),
RSV AS (
    SELECT X.CLM_NO,
           SUM(CASE WHEN X.RN_NOW = 1 THEN X.NEW_RSV_AMT ELSE 0 END) AS RSV_NOW,
           SUM(CASE WHEN X.RN_PRIOR = 1 AND X.MVMT_DT <= P.PRIOR_DT THEN X.NEW_RSV_AMT ELSE 0 END) AS RSV_PRIOR
    FROM RSV_RANK X
    CROSS JOIN PARM P
    GROUP BY X.CLM_NO
),
RCVY AS (
    SELECT RC.CLM_NO, SUM(COALESCE(RC.RCVD_AMT, 0)) AS RCVD_AMT
    FROM CLM.RECOVERY RC
    WHERE RC.RCVD_DT IS NOT NULL
    GROUP BY RC.CLM_NO
),
POSITION AS (
    SELECT K.*,
           COALESCE(PD.PAID_NOW, 0) + COALESCE(RV.RSV_NOW, 0) - COALESCE(RY.RCVD_AMT, 0)   AS INCURRED_NOW,
           COALESCE(PD.PAID_PRIOR, 0) + COALESCE(RV.RSV_PRIOR, 0) - COALESCE(RY.RCVD_AMT, 0) AS INCURRED_PRIOR
    FROM CANDIDATE K
    LEFT OUTER JOIN PAID PD ON PD.CLM_NO = K.CLM_NO
    LEFT OUTER JOIN RSV RV ON RV.CLM_NO = K.CLM_NO
    LEFT OUTER JOIN RCVY RY ON RY.CLM_NO = K.CLM_NO
)
SELECT P.CLM_NO,
       P.LOB_CD,
       P.TREATY_ID,
       P.OCRD_DT,
       P.CLM_STAT_CD,
       P.TEAM_CD,
       P.HNDLR_ID,
       COALESCE(P.EVENT_CD, '')                                       AS EVENT_CD,
       P.INCURRED_NOW,
       P.INCURRED_PRIOR,
       P.ATTACH_AMT,
       DECIMAL(100.0 * P.INCURRED_NOW / P.ATTACH_AMT, 7, 1)           AS PCT_OF_ATTACHMENT,
       CASE WHEN P.INCURRED_PRIOR < 0.5 * P.ATTACH_AMT
            THEN 'NEW THIS WEEK' ELSE 'OUTSTANDING' END              AS TRIGGER_STATUS,
       CASE WHEN P.INCURRED_NOW >= P.ATTACH_AMT
            THEN 'IN THE LAYER: ADVISE TODAY' ELSE '' END            AS URGENT
FROM POSITION P
WHERE P.INCURRED_NOW >= 0.5 * P.ATTACH_AMT
  -- left anti-join to the advices: a claim advised once is not advised again by this report; Reinsurance updates
  -- the reinsurers on advised claims from their own register
  AND NOT EXISTS (SELECT 1 FROM ADVISED A WHERE A.CLM_NO = P.CLM_NO)
ORDER BY CASE WHEN P.INCURRED_NOW >= P.ATTACH_AMT THEN 0 ELSE 1 END,
         CASE WHEN P.INCURRED_PRIOR < 0.5 * P.ATTACH_AMT THEN 0 ELSE 1 END,
         P.INCURRED_NOW DESC
WITH UR;
