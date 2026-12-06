---
title: "Internal audit report IA-2025-05: Project Larch data migration controls"
path: 07 Risk and compliance/Internal audit/IA-2025-05 Project Larch data migration controls.docx
render: docx
author: Colm Ashby, Head of Internal Audit
date: 2025-09-26
audience: Michael Darragh, chair of the Audit Committee; Tomás Brannock, Chief Information Officer; the Project Larch Steering Committee
facts:
  - projectLarch.bac
  - projectLarch.months.7
numbers:
  - "1,586: variance at completion in €k at August 2025, BAC 18,400 less EAC 19,986 (negative)"
  - "8.6%: the August variance at completion as a share of the budget, 1,586 over 18,400"
  - "168,940 household policies: policies in force loaded in household mock load 2 (19 September 2025), migration board summary"
  - "199,820 motor policies: policies in force in the motor mock load 2 extract (29 August 2025), migration board summary"
  - "6,170: motor policy records failing validation in mock load 2, migration board summary"
  - "3.1%: 6,170 of 199,820"
  - "0.8%: the motor failure rate the data quality assessment of 2024 predicted, programme business case"
  - "0.4%: household records failing validation in mock load 2, migration board summary"
  - "0.1%: the exception threshold for cut-over in the draft migration strategy (version 0.4)"
  - "847 policies: household policies the loader marked MATCHED that failed Internal Audit's re-derived coverage premium test, the sum of coverage premiums differing from the version premium by more than €1"
  - "€1: the reconciliation tolerance per policy, the same as the rating parity tolerance"
  - "96 versions: household policy versions loaded with no liability cover, Internal Audit's re-performance"
  - "1,960 records: motor records corrected in the legacy system by the cleansing team in August 2025, cleansing log"
  - "230: of the 1,960, corrections that changed a rating factor (no-claims years, driver age band or vehicle group)"
  - "38 renewals: renewal notices issued in September 2025 on policies whose rating factor had been corrected, priced with the corrected factor, rating engine log"
  - "27 accounts: named Tessellate Core Systems Ltd accounts with read and write access to the migration schema on LARCH01, access listing of 11 September 2025"
  - "9 of the 27: accounts of vendor staff who had left the project"
  - "14 months: time since the data protection impact assessment for Project Larch was last updated (July 2024)"
---

# Internal audit report IA-2025-05: Project Larch data migration controls

**Report reference:** IA-2025-05. **Issued:** 26 September 2025. **Prepared by:** Colm Ashby, Head of Internal Audit, with Emer Gilsenan, IT Auditor. **Distribution:** Michael Darragh (chair, Audit Committee); Siobhán Ferriter, Chief Executive Officer; Tomás Brannock, Chief Information Officer; Saoirse Quigley, Programme Director, Project Larch; Ultan Brereton, Data Migration Lead; Shane Mullarkey, Data Governance Lead; Aoife Carrabine, Chief Underwriting Officer; Dr Yusuf Adeyemi, Head of Pricing; Nuala Freyne, Data Protection Officer; Marieke van Dalen, Chief Risk Officer. **Classification:** Confidential.

## 1. Executive summary

### 1.1 Overall opinion: Needs improvement

Project Larch will move every in-force motor and household policy from the legacy policy administration system (KMPAS01) to Tessellate Core Systems Ltd's platform (LARCH01). If the data arrive incomplete or wrong, customers will be renewed at the wrong price, on the wrong cover or at the wrong address, and the errors will surface one renewal at a time over a year. The migration controls are therefore controls over customer outcomes, not only over a project.

The migration team is capable and its tooling is better than most I have seen. Its reconciliation scripts test the right things and are honest about their limits. But the controls that should sit around the team's work are missing: no one outside the team signs off a reconciliation, the threshold that decides whether we cut over has not been approved by anyone with authority to accept the risk, and cleansing changes that alter a customer's premium are reaching renewal notices without Pricing knowing. None of this has yet harmed a customer at scale. It will, at cut-over, unless it is fixed in the next two mock loads.

| Ref | Finding | Rating |
|---|---|---|
| F1 | Reconciliations designed, run and judged by the migration team alone | High |
| F2 | Motor data quality worse than assessed; cut-over criteria not approved | High |
| F3 | Cleansing changes to rating factors not routed to Pricing | Medium |
| F4 | Live personal data in test environments; impact assessment out of date | Medium |
| F5 | Vendor access to the migration schema not controlled | Medium |
| F6 | Reconciliation results not retained as evidence | Low |

### 1.2 The schedule

The audit did not review cost or schedule, which the Steering Committee oversees through earned value. I note, because it bears on the findings, that at August the cost performance index was 0.92 and the schedule performance index 0.91, with an estimate at completion of 19,986 (€k) against a budget of 18,400 (€k), a variance of 1,586 (€k), or 8.6%. Go-live remains planned for March 2026. Two more mock loads and a dress rehearsal stand between today and that date. My concern is that schedule pressure will be resolved by relaxing the migration criteria rather than by moving the date. The recommendations below are designed to make that choice visible to the Steering Committee and, if necessary, the Board, rather than leaving it to be made inside the programme.

## 2. Background

The legacy system holds about twenty years of policy history. Phase 1 of Larch migrates motor and household, both channels, with the current term of each policy loaded as one version on LARCH01 and a cross-reference from each legacy policy number to the new policy (`migration.policy_xref`), on which the loader writes its own reconciliation status: matched, within tolerance, break, pending or rejected. Commercial property, SME liability and marine cargo follow in a later phase.

Household mock load 2 ran on 19 September 2025 with 168,940 policies in force. Motor mock load 2 ran on 29 August 2025 on an extract of 199,820 policies, of which 6,170 (3.1%) failed validation; household failures were 0.4%. The 2024 data quality assessment in the business case had predicted a motor failure rate of 0.8%.

## 3. Scope and approach

**In scope:** the migration design and data mapping for motor and household; validation and reconciliation of mock loads 1 and 2; data cleansing in the legacy system; acceptance criteria for cut-over; access to migration data and environments; data protection in the migration.

**Out of scope:** product configuration, the rating engine integration and its premium parity testing (to be reviewed before go-live), finance interfaces, and the programme's cost and schedule.

**Approach:** interviews with the programme director, the data migration lead, the data governance lead, Pricing and the Data Protection Officer; review of the migration strategy (draft version 0.4), the data mapping and the migration board papers; independent re-performance of the household reconciliation for mock load 2 against LARCH01, including a re-derivation of premiums from coverage level; a review of the August cleansing log against the rating engine's renewal log; and an inspection of access to the migration schema. Fieldwork ran from 1 to 19 September 2025.

## 4. Findings

### F1. Reconciliations designed, run and judged by the migration team alone (High)

**Observation.** Every reconciliation is written by the migration team, run by it and interpreted by it, and the migration board's summary reports the loader's own status as the result. The team's household script is good: it re-derives the premium from coverage level and tests each version for the covers it must carry, and its header says plainly that "matched" rows with exceptions are the findings. But those exceptions do not reach the summary. Re-performing the household reconciliation for mock load 2, we found 847 policies that the loader had marked as matched whose coverage premiums did not sum to the version premium within the €1 tolerance, and 96 versions with no liability cover. All were in the team's own exception list; none was visible in the board paper, which reported them as matched. No data owner signs off any reconciliation.

**Risk.** A migration that reconciles at header level and is wrong underneath: policies renewed with premium on the wrong cover, or without a cover the customer holds. The board cannot see what it is accepting.

**Root cause.** The programme treats reconciliation as a technical task of the migration workstream rather than as a business acceptance. The data governance framework names owners for policy data, but the programme has not asked them to accept anything.

**Recommendation.** (a) Report the re-derived tests, not the loader's status, to the migration board. (b) For each mock load from mock load 3, require written acceptance by the business data owners (Aoife Carrabine for policy data, Dr Yusuf Adeyemi for rating data), on evidence prepared by the migration team and checked by Shane Mullarkey, Data Governance Lead, who is independent of the load. (c) Make owner acceptance of the dress rehearsal a go-live condition.

**Management response.** Agreed. The migration board summary will show exception counts by test from mock load 3. Owner acceptance will be built into the plan for mock load 3 and the dress rehearsal.
**Owner:** Saoirse Quigley, with Shane Mullarkey. **Date:** mock load 3 (October 2025), and every load after.

### F2. Motor data quality worse than assessed; cut-over criteria not approved (High)

**Observation.** The motor failure rate in mock load 2 was 3.1%, nearly four times the 2024 assessment. The failures are driver records without dates of birth or licence details, registrations that do not match the national format, and no-claims history that cannot be traced to a prior policy. Some can be fixed from our records; others need the customer. The draft migration strategy sets a cut-over threshold of 0.1% of records failing, each with a known fix. That threshold is sensible, but it sits in a draft, has not been approved by the Steering Committee or the data owners, and nothing says what happens if it is not met.

**Risk.** Under schedule pressure the threshold is relaxed informally, or failing records are loaded with defaults, and customers are renewed on incomplete data. The plan's dates assume a cleansing effort that has not been sized against the real failure rate.

**Root cause.** The 2024 assessment profiled fields, not the rules the new platform enforces. The strategy was left in draft once the mock loads began.

**Recommendation.** Approve the cut-over criteria, including the 0.1% threshold and its treatment of records that need customer contact, at the Steering Committee, and report them to the Audit Committee. Size the cleansing work on the mock load 2 failures and re-plan if it does not fit. Agree in advance that a missed criterion goes to the Steering Committee with options, not a waiver.

**Management response.** Agreed. Tomás Brannock will take the criteria to the October Steering Committee. A joint Underwriting and IT cleansing team will be sized from the mock load 2 and 3 results.
**Owner:** Tomás Brannock, Chief Information Officer. **Date:** 31 October 2025.

### F3. Cleansing changes to rating factors not routed to Pricing (Medium)

**Observation.** In August the cleansing team corrected 1,960 motor records in the legacy system. 230 of the corrections changed a rating factor, such as no-claims years, driver age band or vehicle group. Pricing was not told. 38 renewal notices issued in September were priced with the corrected factor; we have not established whether each customer's premium went up or down, and management is checking.

**Risk.** Customers repriced by a data correction, without the review a rate change would get; a possible breach of the Central Bank's differential pricing requirements if a renewing customer ends up paying more than an equivalent new customer.

**Root cause.** Cleansing was treated as a data task. There is no rule that a correction affecting price is a pricing event.

**Recommendation.** Route every correction that touches a rating factor to Pricing before it is applied; review the 38 renewals and correct any customer who has paid more as a result.

**Management response.** Agreed. Dr Yusuf Adeyemi will review the 38 renewals by 10 October. From now, Pricing reviews every rating-factor correction before release.
**Owner:** Dr Yusuf Adeyemi, Head of Pricing, with Ultan Brereton. **Date:** 10 October 2025.

### F4. Live personal data in test environments; impact assessment out of date (Medium)

**Observation.** Mock loads use full copies of live customer data, including names, dates of birth, PPS numbers, addresses and direct debit IBANs, in test environments to which programme staff and vendor staff have access. The data protection impact assessment was last updated in July 2024, 14 months ago, before any mock load, and does not describe this processing.

**Risk.** Unnecessary exposure of customer data; processing that we cannot show is necessary and proportionate.

**Root cause.** Masking was deferred because the mock loads need real data to test the mapping. That is a fair point for the load environment, not for user acceptance testing.

**Recommendation.** Mask personal data in every environment other than the controlled load environment; refresh the impact assessment with the Data Protection Officer.

**Management response.** Agreed in principle. The programme will mask data for user acceptance testing; the impact assessment will be refreshed before the dress rehearsal.
**Owner:** Saoirse Quigley, with Nuala Freyne. **Date:** masking plan 31 January 2026; impact assessment 30 April 2026. I have accepted these dates reluctantly; the second is later than I would like.

### F5. Vendor access to the migration schema not controlled (Medium)

**Observation.** 27 named Tessellate accounts have read and write access to the migration schema on LARCH01. 9 of them belong to vendor staff who have left the project. Access is granted by Tessellate's own administrator and has never been reviewed by us.

**Recommendation.** Remove leavers now; limit write access to named load operators; review access monthly; build the right of review into the contract.
**Management response.** Agreed. The 9 accounts were removed on 24 September.
**Owner:** Tomás Brannock. **Date:** monthly review from 31 October 2025.

### F6. Reconciliation results not retained as evidence (Low)

**Observation.** The reconciliation scripts write their results to temporary tables that disappear at the end of the session. The evidence of what each mock load found survives only in the board paper.

**Recommendation.** Persist each run's results, with the run date and script version, in a controlled schema for the life of the programme.
**Management response.** Agreed. **Owner:** Ultan Brereton, Data Migration Lead. **Date:** mock load 3.

## 5. What we will do next

The Board will want assurance before it decides to go live. I propose that Internal Audit reviews the dress rehearsal results, the owners' acceptance and the cut-over criteria, and reports to the Audit Committee before the go or no-go decision, whatever date that decision falls on. I will also follow up F1 to F3 at mock load 3.

Colm Ashby
Head of Internal Audit
colm.ashby@kestrelmoor.example
