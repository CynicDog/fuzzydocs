---
title: SIU link analysis - Operation Hawthorn
path: 05 Claims/SQL/SIU link analysis - Operation Hawthorn.sql
render: sql
dialect: db2
author: Darragh Loughnane, SIU Analyst
date: 2025-04-08
audience: Ciarán Mulready, Head of Special Investigations Unit
---
-- =====================================================================================================================
-- Operation Hawthorn: motor claims linked by shared entities, grouped into clusters
--
-- Purpose   Find motor claims that share an address, repair garage, solicitor, device, vehicle or bank account with
--           another motor claim occurring within 18 months of it, and group the linked claims into clusters (a claim
--           linked to a claim linked to a third is one cluster). For each cluster: its size, what is claimed on it
--           (paid to date plus the current case reserve) and the claims sharing three or more kinds of entity.
--           Started from Aisling Brophy's referral of 12 March (two letters from Firm S naming Garage G).
-- Author    Darragh Loughnane, SIU Analyst
-- Date      2025-04-08
-- Server    KMCLM01 (Db2), schema CLM
-- Reads     CLM.SIU_LINK, CLM.CLAIM, CLM.CLAIMANT, CLM.PAYMENT, CLM.RESERVE_MVMT
-- Writes    Nothing
--
-- Rules
--   - Scope: motor (LOB_CD 'MOT') claims notified 1 October 2024 to 31 March 2025, the window agreed with Ciarán.
--   - Entities come from two places: CLM.SIU_LINK (garage, solicitor, device, vehicle, bank account, keyed by the
--     SIU loader) and the claimants' own records (address from ADDR_TXT, solicitor from REPRESENTATIVE_NM), which the
--     loader does not cover for third-party claimants. Addresses are compared upper-cased with spaces and commas
--     removed; "Apt 2, 14 Main St" and "APT 2 14 MAIN ST" are one address.
--   - Two claims are linked when they share an entity and occurred within 18 months of each other.
--   - Hubs are excluded: an entity on more than 25 claims in the window is an approved repairer, a large firm of
--     solicitors or a shared office address, and would join half the book into one cluster.
--   - Clusters: a recursive CTE walks the links from every claim to depth 6; a claim's cluster is the lowest claim
--     number it can reach. Depth 6 is enough for the rings we have seen; raise it if a cluster looks cut short.
--
-- Change log
--   2025-03-14  DL  First version: pairs of claims sharing a solicitor or a garage with Firm S and Garage G.
--   2025-03-25  DL  Addresses from CLM.CLAIMANT added; normalisation of spaces and commas.
--   2025-04-02  DL  Recursive clustering; hub exclusion at 25 claims after the first run put 900 claims in one cluster.
--   2025-04-08  DL  18-month occurrence window on each link; three-or-more entity types flagged.
--
-- Caveats   Output names no individual but ENTITY_KEY in statement 2 is personal data (GDPR Article 10 once a claim is
--           suspected): SIU only, not to be saved outside the SIU case folder. A cluster is a lead, not a finding.
-- =====================================================================================================================

-- 1. Clusters of linked motor claims, largest first
WITH SCOPE AS (
    SELECT C.CLM_NO, C.OCRD_DT, C.RPTD_DT, C.POL_NO, C.CLM_STAT_CD
    FROM CLM.CLAIM C
    WHERE C.LOB_CD = 'MOT'
      AND C.RPTD_DT BETWEEN DATE('2024-10-01') AND DATE('2025-03-31')
),
ENTITY AS (
    -- entities keyed by the SIU loader: GAR garage, SOL solicitor, DEV device, VEH vehicle, IBN bank account
    SELECT L.CLM_NO, L.ENTITY_TYP_CD AS ETYP, UPPER(TRIM(L.ENTITY_KEY)) AS EKEY
    FROM CLM.SIU_LINK L
    INNER JOIN SCOPE S ON S.CLM_NO = L.CLM_NO
    WHERE L.ENTITY_TYP_CD IN ('GAR', 'SOL', 'DEV', 'VEH', 'IBN', 'ADR')
    UNION
    -- claimants' addresses, normalised; blanks and "c/o solicitor" addresses are not an address of the person
    SELECT CL.CLM_NO, 'ADR', UPPER(REPLACE(REPLACE(TRIM(CL.ADDR_TXT), ' ', ''), ',', ''))
    FROM CLM.CLAIMANT CL
    INNER JOIN SCOPE S ON S.CLM_NO = CL.CLM_NO
    WHERE CL.ADDR_TXT IS NOT NULL
      AND UPPER(CL.ADDR_TXT) NOT LIKE 'C/O%'
    UNION
    SELECT CL.CLM_NO, 'SOL', UPPER(TRIM(CL.REPRESENTATIVE_NM))
    FROM CLM.CLAIMANT CL
    INNER JOIN SCOPE S ON S.CLM_NO = CL.CLM_NO
    WHERE CL.REPRESENTATIVE_NM IS NOT NULL
),
HUB AS (
    SELECT E.ETYP, E.EKEY
    FROM ENTITY E
    GROUP BY E.ETYP, E.EKEY
    HAVING COUNT(DISTINCT E.CLM_NO) > 25
),
EDGE AS (
    SELECT A.CLM_NO AS FROM_CLM, B.CLM_NO AS TO_CLM, A.ETYP
    FROM ENTITY A
    INNER JOIN ENTITY B ON B.ETYP = A.ETYP AND B.EKEY = A.EKEY AND B.CLM_NO <> A.CLM_NO
    INNER JOIN SCOPE SA ON SA.CLM_NO = A.CLM_NO
    INNER JOIN SCOPE SB ON SB.CLM_NO = B.CLM_NO
    WHERE SB.OCRD_DT BETWEEN SA.OCRD_DT - 18 MONTHS AND SA.OCRD_DT + 18 MONTHS
      AND NOT EXISTS (SELECT 1 FROM HUB H WHERE H.ETYP = A.ETYP AND H.EKEY = A.EKEY)
),
PAIR AS (
    SELECT E.FROM_CLM, E.TO_CLM, COUNT(DISTINCT E.ETYP) AS N_TYPES
    FROM EDGE E
    GROUP BY E.FROM_CLM, E.TO_CLM
),
-- Db2 recursive CTE: seed every linked claim with itself, then follow pairs; depth caps the walk on cycles
REACH (ROOT_CLM, CLM_NO, DEPTH) AS (
    SELECT P.FROM_CLM, P.FROM_CLM, 0
    FROM PAIR P
    UNION ALL
    SELECT R.ROOT_CLM, P.TO_CLM, R.DEPTH + 1
    FROM REACH R, PAIR P
    WHERE P.FROM_CLM = R.CLM_NO
      AND R.DEPTH < 6
),
CLUSTER_OF AS (
    SELECT R.ROOT_CLM AS CLM_NO, MIN(R.CLM_NO) AS CLUSTER_ID
    FROM REACH R
    GROUP BY R.ROOT_CLM
),
PAID AS (
    SELECT PY.CLM_NO, SUM(PY.PAY_AMT) AS PAID_AMT
    FROM CLM.PAYMENT PY
    INNER JOIN CLUSTER_OF K ON K.CLM_NO = PY.CLM_NO
    GROUP BY PY.CLM_NO
),
RSV_LAST AS (
    SELECT RM.CLM_NO, RM.NEW_RSV_AMT,
           ROW_NUMBER() OVER (PARTITION BY RM.CLM_NO, RM.RSV_TYP_CD ORDER BY RM.MVMT_SEQ DESC) AS RN
    FROM CLM.RESERVE_MVMT RM
    INNER JOIN CLUSTER_OF K ON K.CLM_NO = RM.CLM_NO
),
CLAIM_VALUE AS (
    SELECT K.CLUSTER_ID, K.CLM_NO,
           COALESCE((SELECT P.PAID_AMT FROM PAID P WHERE P.CLM_NO = K.CLM_NO), 0)
         + COALESCE((SELECT SUM(V.NEW_RSV_AMT) FROM RSV_LAST V WHERE V.CLM_NO = K.CLM_NO AND V.RN = 1), 0) AS CLAIMED_AMT,
           COALESCE((SELECT MAX(P.N_TYPES) FROM PAIR P WHERE P.FROM_CLM = K.CLM_NO), 0) AS MAX_SHARED_TYPES
    FROM CLUSTER_OF K
)
SELECT V.CLUSTER_ID,
       COUNT(*)                                                     AS CLUSTER_SIZE,
       SUM(V.CLAIMED_AMT)                                           AS TOTAL_CLAIMED,
       SUM(CASE WHEN V.MAX_SHARED_TYPES >= 3 THEN 1 ELSE 0 END)    AS CLAIMS_3PLUS_SHARED,
       MIN(S.OCRD_DT)                                               AS FIRST_LOSS,
       MAX(S.OCRD_DT)                                               AS LAST_LOSS,
       COUNT(DISTINCT S.POL_NO)                                     AS POLICIES,
       SUM(CASE WHEN S.CLM_STAT_CD = 'OP' THEN 1 ELSE 0 END)        AS STILL_OPEN,
       CASE WHEN COUNT(*) >= 5 AND SUM(CASE WHEN V.MAX_SHARED_TYPES >= 3 THEN 1 ELSE 0 END) >= 2
            THEN 'REFER TO HEAD OF SIU' ELSE 'MONITOR' END          AS ACTION
FROM CLAIM_VALUE V
INNER JOIN SCOPE S ON S.CLM_NO = V.CLM_NO
GROUP BY V.CLUSTER_ID
HAVING COUNT(*) >= 3
ORDER BY CLAIMS_3PLUS_SHARED DESC, CLUSTER_SIZE DESC, TOTAL_CLAIMED DESC
FETCH FIRST 50 ROWS ONLY
WITH UR;

-- 2. The claims pairs sharing three or more kinds of entity, with what they share (SIU eyes only)
SELECT A.CLM_NO                                            AS CLAIM_A,
       B.CLM_NO                                            AS CLAIM_B,
       A.ENTITY_TYP_CD,
       A.ENTITY_KEY,
       CA.OCRD_DT                                          AS LOSS_A,
       CB.OCRD_DT                                          AS LOSS_B,
       DAYS(CB.OCRD_DT) - DAYS(CA.OCRD_DT)                 AS DAYS_APART
FROM CLM.SIU_LINK A
INNER JOIN CLM.SIU_LINK B
        ON B.ENTITY_TYP_CD = A.ENTITY_TYP_CD
       AND UPPER(TRIM(B.ENTITY_KEY)) = UPPER(TRIM(A.ENTITY_KEY))
       AND B.CLM_NO > A.CLM_NO
INNER JOIN CLM.CLAIM CA ON CA.CLM_NO = A.CLM_NO AND CA.LOB_CD = 'MOT'
INNER JOIN CLM.CLAIM CB ON CB.CLM_NO = B.CLM_NO AND CB.LOB_CD = 'MOT'
WHERE CA.RPTD_DT >= DATE('2024-10-01')
  AND CB.OCRD_DT BETWEEN CA.OCRD_DT - 18 MONTHS AND CA.OCRD_DT + 18 MONTHS
  AND (A.CLM_NO, B.CLM_NO) IN (
        SELECT X.CLM_NO, Y.CLM_NO
        FROM CLM.SIU_LINK X
        INNER JOIN CLM.SIU_LINK Y
                ON Y.ENTITY_TYP_CD = X.ENTITY_TYP_CD
               AND UPPER(TRIM(Y.ENTITY_KEY)) = UPPER(TRIM(X.ENTITY_KEY))
               AND Y.CLM_NO > X.CLM_NO
        GROUP BY X.CLM_NO, Y.CLM_NO
        HAVING COUNT(DISTINCT X.ENTITY_TYP_CD) >= 3)
ORDER BY A.CLM_NO, B.CLM_NO, A.ENTITY_TYP_CD
WITH UR;
