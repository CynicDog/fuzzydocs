---
title: Injury share of motor incurred by accident year
path: 03 Actuarial/SQL/Reserving/Motor injury share of incurred by accident year.sql
render: sql
dialect: spark
statement: select
author: Niamh Cleary, Actuarial Analyst
date: 2025-12-01
audience: Dr Padraig Lennon, Head of Actuarial Function
facts:
  - reserves.2025.motor.aPrioriLossRatio
  - motorRateIncrease
---
-- =====================================================================================================================
-- Kestrelmoor lakehouse (KMDW01): the injury share of private motor incurred, by accident year, at equal age
--
-- Purpose   How much of each motor accident year's incurred is bodily injury, compared at the same age (30 November
--           of the accident year, eleven months after its start) and at the latest month end, split by channel and by whether the term was written before or after
--           the 1 July 2025 rate increase. For the reserve margin discussion with the CFO.
-- Author    Niamh Cleary, Actuarial Analyst, for Dr Padraig Lennon, Head of Actuarial Function
-- Date      2025-12-01
-- Server    KMDW01 (Spark SQL on Delta), actuarial workspace; injury records from KMCLM01 through the kmclm01
--           catalog
-- Reads     silver.claim, silver.policy, silver.claim_financial, kmclm01.CLM.CLAIM (fraud referral flag),
--           kmclm01.CLM.INJURY (that an injury is claimed, and its Personal Injuries Guidelines band only)
--
-- Question  The motor a priori of 71.5% for accident year 2025 assumes injury runs at its usual share. Injury
--           case reserves are set low at notification and raised later, so a 2025 injury share that looks
--           normal at eleven months may still hide the same strengthening the earlier years went through. If
--           the share at equal age is higher than 2023 and 2024 were at the same age, the a priori is light.
--
-- Method    - Injury claim: a claim with at least one row in CLM.INJURY, or cause TPBI where the injury record
--             has not yet been keyed. Only the existence and band are read: CLM.INJURY is health data under
--             GDPR Article 9 and the description column is not selected or copied.
--           - Claims referred to the SIU (SIU_REF_IND = 'Y', including the fourteen Hawthorn claims) are
--             excluded: they were declined, and their reserves were released, which would distort 2025.
--           - Equal age: incurred at 30 November of the accident year from silver.claim_financial; latest:
--             30 November 2025. The same month end is used for every year so the seasonality of reporting is
--             the same.
--
-- Change log
--   2025-06-24  NC  First version, latest valuation only, cause TPBI as the injury marker.
--   2025-12-01  NC  Equal-age comparison; injury records from CLM.INJURY; SIU referrals excluded; channel and
--                   rate-change cohort from silver.policy.
--
-- Caveats   Guideline band is keyed when the medical report is received; many 2025 injuries have none yet and are
--           shown as 'Not banded'. Direct business is a term with no broker code.
-- =====================================================================================================================

WITH injuries AS (
    SELECT i.CLM_NO,
           COUNT(*)                                                                     AS injuries,
           MAX(i.GUIDELINE_BAND_CD)                                                     AS highest_band
    FROM kmclm01.CLM.INJURY AS i
    GROUP BY i.CLM_NO
),
motor AS (
    SELECT c.claim_number,
           year(c.occurrence_date)                                                      AS accident_year,
           CASE WHEN p.broker_code IS NULL THEN 'Direct' ELSE 'Broker' END              AS channel,
           CASE WHEN p.inception_date >= DATE '2025-07-01' THEN 'Written after 1 July 2025'
                ELSE 'Written before 1 July 2025' END                                   AS rate_cohort,
           CASE WHEN inj.CLM_NO IS NOT NULL OR c.cause = 'TPBI' THEN 'Injury' ELSE 'Damage' END AS claim_type,
           COALESCE(inj.highest_band, 'Not banded')                                     AS highest_band,
           eq.incurred                                                                  AS incurred_equal_age,
           lt.incurred                                                                  AS incurred_latest
    FROM silver.claim AS c
    JOIN silver.policy AS p
      ON p.policy_number = c.policy_number
     AND p.term_seq      = c.term_seq
    JOIN kmclm01.CLM.CLAIM AS src
      ON src.CLM_NO = c.claim_number
    LEFT JOIN injuries AS inj
      ON inj.CLM_NO = c.claim_number
    LEFT JOIN silver.claim_financial AS eq
      ON eq.claim_number = c.claim_number
     AND eq.as_of_date   = make_date(year(c.occurrence_date), 11, 30)
    LEFT JOIN silver.claim_financial AS lt
      ON lt.claim_number = c.claim_number
     AND lt.as_of_date   = DATE '2025-11-30'
    WHERE c.line_of_business = 'MOT'
      AND c.occurrence_date >= DATE '2021-01-01' AND c.occurrence_date <= DATE '2025-11-30'
      AND COALESCE(src.SIU_REF_IND, 'N') <> 'Y'
)
SELECT accident_year,
       channel,
       rate_cohort,
       SUM(CASE WHEN claim_type = 'Injury' THEN 1 ELSE 0 END)                           AS injury_claims,
       COUNT(*)                                                                         AS claims,
       ROUND(SUM(CASE WHEN claim_type = 'Injury' THEN incurred_equal_age ELSE 0 END)
             / NULLIF(SUM(incurred_equal_age), 0), 4)                                   AS injury_share_at_11_months,
       ROUND(SUM(CASE WHEN claim_type = 'Injury' THEN incurred_latest ELSE 0 END)
             / NULLIF(SUM(incurred_latest), 0), 4)                                      AS injury_share_latest,
       ROUND(AVG(CASE WHEN claim_type = 'Injury' THEN incurred_equal_age END), 0)       AS avg_injury_incurred_at_11_months,
       ROUND(AVG(CASE WHEN claim_type = 'Injury' THEN incurred_latest END), 0)          AS avg_injury_incurred_latest,
       -- how far injury incurred has grown since the equal-age valuation: the strengthening still to come for 2025
       ROUND(SUM(CASE WHEN claim_type = 'Injury' THEN incurred_latest END)
             / NULLIF(SUM(CASE WHEN claim_type = 'Injury' THEN incurred_equal_age END), 0), 4) AS injury_development_since_11_months,
       ROUND(AVG(CASE WHEN claim_type = 'Injury' AND highest_band = 'Not banded' THEN 1.0
                      WHEN claim_type = 'Injury' THEN 0.0 END), 4)                      AS injury_share_not_banded
FROM motor
GROUP BY accident_year, channel, rate_cohort
ORDER BY accident_year, channel, rate_cohort;
