---
title: Solvency II data quality report 2025
path: 09 IT and data/Solvency II data quality report 2025.md
render: md
author: Shane Mullarkey, Data Governance Lead
date: 2026-01-20
audience: Dr Padraig Lennon, Head of Actuarial Function, and the Audit Committee
facts:
  - grossWrittenPremium.2024
  - grossWrittenPremium.2025
  - portfolios.2025.motor.grossWrittenPremium
  - portfolios.2025.motor.policies
  - portfolios.2025.household.grossWrittenPremium
  - portfolios.2025.commercial.grossWrittenPremium
  - portfolios.2025.liability.grossWrittenPremium
  - portfolios.2025.marine.grossWrittenPremium
  - profitOrLoss.2025.insuranceRevenue
  - licRollForward2025.claimsPaid
  - events.stormFennick.claims
  - events.stormFennick.household
  - events.stormFennick.commercial
  - events.stormFennick.estimates.2.incurred
  - events.stormFennick.estimates.3.incurred
  - events.stormFennick.estimates.4
  - reserves.2025.liability.byYear.2025
  - reserves.2025.household.byYear.2025.reported
  - reserves.2025.commercial.byYear.2025.reported
  - triangles.household.reportedCounts.2025
  - triangles.commercial.reportedCounts.2025
  - solvency.2025.technicalProvisions
  - extracts.paymentRun20251215
numbers:
  - "291,351,984: motor paid to date, accident years 2021 to 2025, in both the register and the triangle's latest diagonal (sum by accident year)"
  - "179,234,934: household paid to date in the register, accident years 2021 to 2025 (sum by accident year)"
  - "155,188,105: household paid on the triangle's latest diagonal, accident years 2021 to 2025 (sum)"
  - "24,046,829: household paid difference, 179,234,934 less 155,188,105, the storm's household paid"
  - "134,862,668: commercial property paid to date in the register (sum by accident year)"
  - "118,701,710: commercial property paid on the triangle's latest diagonal (sum)"
  - "16,160,958: commercial property paid difference, 134,862,668 less 118,701,710, the storm's commercial paid"
  - "61,313,064: SME liability paid to date, register and triangle (sum)"
  - "43,240,428: marine cargo paid to date, register and triangle (sum)"
  - "710,003,078: total paid to date in the register, the sum of the five portfolios"
  - "669,795,291: total paid on the triangles' latest diagonals, the sum of the five portfolios"
  - "381,008,345: motor incurred to date, register and triangle (sum by accident year)"
  - "184,388,423: household incurred in the register (sum)"
  - "160,089,167: household incurred on the triangle's latest diagonal (sum)"
  - "24,299,256: household incurred difference, 184,388,423 less 160,089,167, the storm's household incurred"
  - "150,380,438: commercial property incurred in the register (sum)"
  - "133,149,499: commercial property incurred on the triangle's latest diagonal (sum)"
  - "17,230,939: commercial property incurred difference, 150,380,438 less 133,149,499, the storm's commercial incurred"
  - "91,612,415: SME liability incurred, register and triangle (sum)"
  - "45,595,056: marine cargo incurred, register and triangle (sum)"
  - "852,984,677: total incurred in the register"
  - "811,454,482: total incurred on the triangles' latest diagonals"
  - "€9,032,456: Gross Written Premium less Insurance Revenue in 2025, 309,757,588 less 300,725,132"
  - "€184,000: the September 2025 premium reconciliation break, motor mid-term adjustments posted to the ledger in October"
  - "248: daily completeness runs of the claims register in 2025, scheduler log"
  - "268: duplicate claim notifications identified in 2025, almost all Storm Fennick, duplicate check log"
  - "27: duplicates that carried a case reserve on both claims, duplicate check log"
  - "€246,000: case reserves on duplicate claims released in the third quarter, reserve movement log (reason DUPLICATE)"
  - "€379,757: fall in storm incurred between 30 June and 30 September 2025, 41,868,207 less 41,488,450"
  - "480: claim files sampled for the field accuracy test in 2025, 120 a quarter"
  - "120: claim files sampled each quarter"
  - "17: field accuracy exceptions in 2025, of which 11 in the first quarter"
  - "3.5%: 17 exceptions in 480 files"
  - "2.0%: the tolerance for the field accuracy test, Data Quality Policy; also 4,140 of 206,500 motor policies"
  - "61,840: reserve movements tested in 2025 against handler authority, the full population"
  - "4,140: motor policies failing the Project Larch validation rules at mock load 3, migration reconciliation report"
  - "2,940: open claims moved to a new handler on 3 November 2025, claims system reallocation log"
  - "91%: transferred claims whose reserve had been reviewed by the new handler by 31 December 2025"
  - "265: transferred claims not yet reviewed at 31 December 2025, 2,940 less 2,675 reviewed"
  - "2,675: transferred claims reviewed by 31 December 2025"
  - "€50,000: the threshold above which a reconciliation difference is a break, Data Quality Policy"
  - "99.0%: the share of open claims that must have had a reserve review within the last 90 days, Data Quality Policy"
  - "90 days: the maximum interval between reserve reviews on an open claim, Claims Handling Procedure"
---

# Solvency II data quality report 2025

**From:** Shane Mullarkey, Data Governance Lead
**To:** Dr Padraig Lennon, Head of Actuarial Function; the Audit Committee
**Date:** 20 January 2026
**Period:** data used for the technical provisions at 31 December 2025

## 1. Summary

The data used to calculate the technical provisions at 31 December 2025 are, in my assessment, appropriate, complete and accurate enough for the purpose, with three known limitations that the Actuarial Function has adjusted for and that are described in section 7. The technical provisions at year end were €305.4m.

The key reconciliations hold. The reserving triangles' latest diagonals agree to the claims register for every portfolio once Storm Fennick, which the triangles exclude by design, is added back: the difference in paid claims is €40,207,787 and in incurred claims €41,530,195, which are exactly the storm's paid and incurred at year end. Written premium in the policy system agrees to the ledger at €309,757,588. Claims paid in the year in the register agree to the claims paid line of the ledger's liability for incurred claims roll-forward, €218,692,180.

The year's controls were tested hardest by the storm. Most breaks and exceptions in 2025 were in February and March, when the storm desk was registering several hundred claims a day, partly in spreadsheets, and the same roof was sometimes notified twice. The duplicate check introduced in March has since found 268 duplicate notifications. I am satisfied that those duplicates are now resolved and did not affect the year-end provisions, but they did inflate the storm's incurred during the first half of the year.

The limitation I am most concerned about for 2026 is not a 2025 one. Motor policy data will move to the Project Larch platform in June, and 2.0% of motor policies currently fail the new platform's validation rules. The data are adequate for today's provisions; they will need to be just as adequate on the day after migration, and the controls for that are not yet built.

## 2. What the data are used for

The technical provisions are the best estimate of claims and premium provisions plus the risk margin, by Solvency II line of business. The Actuarial Function calculates them from three main sources:

- **The claims register**, from the claims and policy data mart: every claim with its date of loss, notification date, line of business, payments and case reserve movements. From it come the paid and incurred triangles by accident year, the claim counts, the large loss list and the catastrophe event data. It drives the claims provision.
- **Policy data**, from the legacy policy administration system: policies in force, their periods, premiums and exposures. It drives the premium provision (unexpired risk on policies in force and bound but not yet incepted) and the earned exposure used to set the expected loss ratios.
- **The general ledger**: premiums, claims paid, reinsurance and expenses as booked, which anchor the projections to the accounts and provide the expense assumptions.

Reinsurance programme data from the Head of Reinsurance, the risk-free rates published by EIOPA, and the marine cargo bordereaux from the Netherlands branch are also used. They are covered in the data directory but are not the subject of most of this report.

## 3. The criteria

Solvency II requires an undertaking to have internal processes to ensure the appropriateness, completeness and accuracy of the data used for technical provisions (Directive 2009/138/EC, Article 82), and requires the Actuarial Function to assess the sufficiency and quality of those data (Article 48). Article 19 of Delegated Regulation (EU) 2015/35 says what the three criteria mean. In outline:

- **Appropriate**: the data are suitable for valuing the provisions, consistent with the assumptions made, and fit for the risk groupings used, without undue distortion from events that are not representative.
- **Complete**: there is enough history to assess the characteristics of the underlying risks and to see trends; the data are granular enough to separate homogeneous risk groups; and they cover all material risks in each group.
- **Accurate**: the data are free from material errors, data from different periods used for the same estimate are consistent with each other, and they are recorded on time and consistently over time.

Our Data Quality Policy turns these into tests, tolerances and owners. Each control in section 5 maps to at least one criterion.

## 4. The data directory

| Data set | Content | Source | Owner | Used for | Main criterion at risk |
|---|---|---|---|---|---|
| Claims register | Claims, reserve movements, payments, by claim | Claims system, via the data mart | Michelle Kearns, Claims Operations Manager (accountable: Ronan Tierney, Chief Claims Officer) | Claims provision; triangles; large losses | Accuracy |
| Reserving triangles | Paid, incurred and counts by accident and development year, excluding catastrophe events | Data mart, actuarial layer | Dr Padraig Lennon, Head of Actuarial Function | Projection of ultimate claims | Appropriateness |
| Catastrophe event data | Storm Fennick claims by county, peril and status | Claims register, event code FENNICK-2025 | Michelle Kearns | Event provision, reinsurance recovery | Completeness |
| Policy data | Policies, coverages, premiums, exposures | Legacy policy administration system | Aoife Carrabine, Chief Underwriting Officer; Dr Yusuf Adeyemi, Head of Pricing, for rating data | Premium provision; exposures; Gross Written Premium | Completeness |
| General ledger | Premiums, claims paid, reinsurance, expenses | Finance system | Brian Treacy, Financial Controller | Anchoring projections; expense assumptions | Accuracy |
| Reinsurance data | Treaties, layers, shares, recoveries | Reinsurance system and statements | Fergal Dunleavy, Head of Reinsurance | Reinsurance recoverables | Accuracy |
| Marine bordereaux | Certificates, premiums and claims from Dutch brokers | Broker bordereaux to the Netherlands branch | Annelies Bosch, Head of Marine Cargo | Marine premium and claims provisions | Completeness (timeliness) |
| Risk-free rates | Basic risk-free interest rate term structures | EIOPA publication | Dr Padraig Lennon | Discounting | Appropriateness |

The physical definition of the claims and policy tables, with the business term each column implements, is in the claims data model of 14 November 2025.

## 5. Controls and their 2025 results

| Ref | Control | Criterion | Frequency | Tested in 2025 | Exceptions | Assessment |
|---|---|---|---|---|---|---|
| DQ-01 | Claims system to register: counts and amounts by day | Completeness | Daily, automated | 248 runs | 3 breaks, all in February | Effective; breaks caused by storm desk spreadsheet uploads, cleared within two days |
| DQ-02 | Duplicate notification check: same policy, address or vehicle and date of loss | Accuracy | Weekly from March | All claims notified | 268 duplicates; 27 with reserves on both | Effective since March; not in place for the storm's first weeks |
| DQ-03 | Field accuracy sample: date of loss, notification date, peril, line, payments and reserve against the file | Accuracy | Quarterly, 120 files | 480 files | 17 (3.5%) against a tolerance of 2.0%; 11 in the first quarter | Partly effective; within tolerance from the second quarter |
| DQ-04 | Reserve movements within the handler's authority or second-approved | Accuracy | Continuous, full population | 61,840 movements | 9 without required approval, February and March | Effective from April |
| DQ-05 | Policy data validation: mandatory fields and formats | Completeness | Monthly | All policies in force | Legacy rules: none material. Larch rules: 4,140 motor policies fail | Effective for current use; see section 7.2 |
| DQ-06 | Written premium, policy system to ledger, by portfolio and month | Completeness | Monthly | 12 months | 1 break above €50,000 (September, €184,000) | Effective |
| DQ-07 | Claims paid, register to ledger, by month | Completeness | Monthly | 12 months | 2 breaks, February and March | Effective; timing of storm payments by loss adjusters |
| DQ-08 | Triangles' latest diagonal to the register | Appropriateness, consistency | Quarterly and at year end | 5 portfolios | None unexplained | Effective |
| DQ-09 | Reinsurance recoveries to treaty statements | Accuracy | Quarterly | All treaties | None | Effective |
| DQ-10 | Payment files to claims payments, per run | Accuracy | Each payment run | All runs | None | Effective |

As an example of DQ-10, the payment run of 15 December 2025 carried 40 payments totalling €815,710.18; each was matched to a claim payment in the register by its end-to-end identification before the file was released.

The field accuracy exceptions are worth a word. Of the 17, the commonest was a notification date recorded as the date the storm desk keyed the claim rather than the date the customer first called, which matters for development patterns because it pushes claims into a later development period. All were corrected. None changed a reserve.

## 6. Reconciliations at 31 December 2025

### 6.1 Triangles to the claims register

The triangles exclude Storm Fennick, because a single event of that size would distort the development factors of the attritional claims; the storm is projected separately. The reconciliation therefore expects the register to exceed the triangles by exactly the storm's figures in household and commercial property, and to equal them elsewhere.

| Portfolio | Register paid (€) | Triangle paid (€) | Difference (€) | Register incurred (€) | Triangle incurred (€) | Difference (€) |
|---|---|---|---|---|---|---|
| Private motor | 291,351,984 | 291,351,984 | 0 | 381,008,345 | 381,008,345 | 0 |
| Household | 179,234,934 | 155,188,105 | 24,046,829 | 184,388,423 | 160,089,167 | 24,299,256 |
| Commercial property | 134,862,668 | 118,701,710 | 16,160,958 | 150,380,438 | 133,149,499 | 17,230,939 |
| SME liability | 61,313,064 | 61,313,064 | 0 | 91,612,415 | 91,612,415 | 0 |
| Marine cargo | 43,240,428 | 43,240,428 | 0 | 45,595,056 | 45,595,056 | 0 |
| Total | 710,003,078 | 669,795,291 | 40,207,787 | 852,984,677 | 811,454,482 | 41,530,195 |

All figures are cumulative to 31 December 2025 for accident years 2021 to 2025. The total differences equal Storm Fennick's paid of €40,207,787 and incurred of €41,530,195 at year end. Claim counts reconcile in the same way: the register holds 14,313 household and 1,585 commercial property claims for accident year 2025 against 9,693 and 966 in the triangles, the differences being the storm's 4,620 household and 619 commercial claims, 5,239 in all.

### 6.2 Claims paid to the ledger

Claims paid in 2025, taken from the register as the movement in paid to date by accident year, were €218,692,180. This equals the claims paid line in the ledger's roll-forward of the liability for incurred claims. The two monthly breaks in February and March (DQ-07) arose because loss adjusters paid some storm claims under delegated authority and reported them to us in the following month; they reversed in the next month's reconciliation.

### 6.3 Written premium to the ledger

| Portfolio | Policy system and ledger (€) |
|---|---|
| Private motor | 135,957,588 |
| Household | 64,100,000 |
| Commercial property | 58,300,000 |
| SME liability | 33,600,000 |
| Marine cargo | 17,800,000 |
| Total Gross Written Premium | 309,757,588 |

The policy system and the ledger agree for every portfolio at year end. Insurance revenue in the ledger was €300,725,132; the €9,032,456 by which written premium exceeds it is the growth in unearned premium in a book that grew from €292,994,001 of written premium in 2024. That is the expected relationship and it is consistent with the premium provision.

The only break in the year was in September: €184,000 of motor mid-term adjustments processed in the policy system on the last day of the month were posted to the ledger in October. The posting cut-off has since been aligned.

## 7. Known limitations

### 7.1 Storm Fennick duplicate notifications

In the first weeks after the storm, customers, brokers and loss adjusters sometimes reported the same damage separately, and the storm desk opened a claim for each. The duplicate check (DQ-02) did not exist until March. By the time it was running, 268 duplicates had been identified, 27 of which carried a case reserve on both claims. Those reserves, €246,000 in all, were released in the third quarter after the duplicates were merged, and account for most of the €379,757 fall in the storm's incurred between 30 June (€41,868,207) and 30 September (€41,488,450).

Effect on the provisions: none at year end. The duplicates are withdrawn and carry no reserve, and the storm is projected separately from the triangles. Effect on the history: the storm's incurred development in the first half of 2025 is overstated and should not be used as a pattern for future events. I have marked those quarters in the event data so that the catastrophe modelling team does not use them to calibrate.

### 7.2 Motor policy data and the Project Larch migration

Motor policy data in the legacy system are complete for the purposes of the provisions today: every policy has its period, premium and line of business, and those are what the premium provision needs. But the legacy system tolerates incomplete driver and vehicle detail that the new platform rejects. At mock load 3 in October, 4,140 of the 206,500 motor policies failed the new validation rules, 2.0%. The commonest failures are drivers without dates of birth or licence details, and registrations that do not match the national format.

Two risks follow for the provisions in 2026. First, the cleansing work may change rating data, and through it premiums, on renewing policies; any such change goes to Pricing. Second, the June cut-over will move the source of the premium provision and the exposure data from one system to another in mid-year. If the migration loses, duplicates or alters policies, the provisions at 30 June will be wrong in ways the existing controls would not detect, because they reconcile each system with itself. I propose a dedicated cut-over reconciliation (action 4 below) of policy counts, premiums and unearned premium by portfolio and line between the two systems, signed off by the Actuarial Function before the old system is closed for new transactions.

### 7.3 Claims transferred in the Cork restructuring

On 3 November, 2,940 open claims moved to a new handler in one of the four new teams. The transition plan asked each new handler to review the reserve on every transferred claim by the end of the year, and the Claims Handling Procedure requires a review at least every 90 days in any case. By 31 December, 2,675 had been reviewed (91%); 265 had not. The Data Quality Policy expects at least 99.0% of open claims to have had a reserve review within the last 90 days. The unreviewed claims are mainly in Core claims and of moderate value, and the Actuarial Function has assessed that any staleness in their reserves is within the uncertainty already allowed for. But it is a gap, and I would not want it to persist into the half-year.

### 7.4 Thin data: SME liability, accident year 2025

The register holds 258 SME liability claims for accident year 2025, of which 245 are open, with €1,031,417 paid and case reserves of €10,177,931 against IBNR of €8,750,388. Liability claims are reported and settled slowly, so the data for the latest year say little about its ultimate cost, and the Actuarial Function relies on a Bornhuetter-Ferguson method with an a priori loss ratio. That is a known feature of the line rather than a data defect, but I record it because the data are, by the Regulation's test of completeness, insufficient on their own for this year.

### 7.5 Marine bordereaux timing

Marine cargo premiums and claims reach us through quarterly bordereaux from Dutch brokers. The fourth quarter's bordereaux arrive in January, so the year-end figures for the last quarter are estimates booked by the branch and trued up later. The true-ups in 2025 were small. This is a timeliness limitation, monitored by the branch.

## 8. Remediation

| No. | Action | Owner | Due |
|---|---|---|---|
| 1 | Complete reserve reviews on the 265 transferred claims; report weekly to the Claims Operations Manager | Michelle Kearns, Claims Operations Manager | 28 February 2026 |
| 2 | Run the duplicate check at notification as well as weekly, so that a second claim cannot be opened without a match decision (as the Claims Handling Procedure now requires) | Michelle Kearns, with IT | 31 March 2026 |
| 3 | Cleanse failing motor policy records before mock load 4, with Pricing review of any change affecting premium | Shane Mullarkey, with Dr Yusuf Adeyemi | 28 February 2026 |
| 4 | Design and test a cut-over reconciliation between the legacy system and the Project Larch platform: policy counts, premiums and unearned premium by portfolio and line | Shane Mullarkey, with Saoirse Quigley, Programme Director | Before the May 2026 dress rehearsal |
| 5 | Mark the storm's first-half incurred development as unsuitable for calibration in the event data | Shane Mullarkey | Done, January 2026 |
| 6 | Record the customer's first contact date as the notification date in event desk procedures, and test it in the next catastrophe exercise | Michelle Kearns | 30 June 2026 |
| 7 | Re-run the field accuracy sample with a larger sample in any quarter in which a catastrophe event is declared | Shane Mullarkey | Standing, from 2026 |

## 9. Conclusion

For the year-end 2025 technical provisions, the data meet the criteria of appropriateness, completeness and accuracy, taking into account the adjustments the Actuarial Function has made for the limitations above. The controls that failed in 2025 failed under the load of a single catastrophe, and were repaired during the year. The material data risk for 2026 is the migration of motor policy data, and I ask the Audit Committee to note that action 4 is a precondition, in my view, for relying on the half-year provisions.

Shane Mullarkey
Data Governance Lead
shane.mullarkey@kestrelmoor.example
