---
title: "Internal audit report IA-2025-02: claims payments controls"
path: 07 Risk and compliance/Internal audit/IA-2025-02 Claims payments controls.docx
render: docx
author: Colm Ashby, Head of Internal Audit
date: 2025-05-30
audience: Michael Darragh, chair of the Audit Committee; Ronan Tierney, Chief Claims Officer; Declan Moynihan, Chief Financial Officer
facts:
  - narrative.stormDesk
  - narrative.siuRing
  - events.stormFennick.estimates.1
numbers:
  - "€81.1m: claims paid from the Irish claims payment account January to April 2025, the monthly claims paid of motor, household, commercial property and SME liability in monthly2025 summed (€13.3m + €14.1m + €27.8m + €26.0m); marine cargo is paid from Rotterdam and is outside scope"
  - "€13.3m: January 2025 claims paid, motor, household, commercial property and SME liability (monthly2025.0, €13,280,859)"
  - "€14.1m: February 2025, the same four lines (monthly2025.1, €14,118,552)"
  - "€27.8m: March 2025, the same four lines (monthly2025.2, €27,759,616)"
  - "€26.0m: April 2025, the same four lines (monthly2025.3, €25,964,961)"
  - "18,640 payments: payments made from the claims payment account January to April 2025, KMCLM01 CLM.PAYMENT extract of 6 May 2025"
  - "82 payment runs: one run each business day, January to April 2025"
  - "486 changes: changes to payee bank details recorded on the claims system January to April 2025, system audit log"
  - "60 changes: the sample of payee bank detail changes tested, chosen at random across the four months"
  - "23 of 60: changes in the sample with no evidence of a call-back or other confirmation through contact details already on file"
  - "19 of the 23: those made on the storm desk"
  - "38%: 23 of 60, rounded"
  - "€20,000: settlement authority of a household or motor claims handler under claims handling procedure version 3"
  - "€100,000: the payment value above which version 3 requires a second approver"
  - "€50,000: the second-approver threshold Internal Audit recommends and management has agreed, and the authority of a senior handler in the draft version 4"
  - "41 claims: claims on which the cumulative payments at 30 April 2025 exceeded the authority of the handler who approved the last payment, Internal Audit's analysis of every claim paid in the period"
  - "€184,300: the largest cumulative amount among the 41, a commercial property storm claim paid in instalments each within a handler's single-payment limit"
  - "1,412 claims: household storm claims settled by panel adjusters under delegated authority to 30 April 2025, storm desk log"
  - "€5.9m: the amount paid on those 1,412 claims, claims system"
  - "€10,000: the delegated settlement authority given to panel adjusters on household storm claims"
  - "40 claims: the sample of adjuster-settled claims re-performed by Internal Audit"
  - "€10,450: an adjuster settlement above the delegated authority, including the adjuster's addition for VAT on a contractor's quote"
  - "€11,200: the second adjuster settlement above the delegated authority"
  - "31 users: users with write access to the shared folder holding the payment file before upload, Active Directory listing of 9 May 2025"
  - "9 duplicate payments: payments made twice on duplicate storm claim records, Internal Audit's matching of payee, IBAN and amount within 30 days"
  - "€38,420: the value of the 9 duplicate payments"
  - "€31,960: the amount of the duplicates recovered by 28 May 2025"
  - "30 days: the window used to match duplicate payments"
  - "312: duplicate claim records found and merged by the storm desk by 31 March 2025, storm desk log"
  - "€6,850: interim hire charges paid on two Operation Hawthorn claims before the SIU referral, SIU report of 25 April 2025"
  - "100 storm settlements: the further sample of adjuster settlements management will review, its own figure"
---

# Internal audit report IA-2025-02: claims payments controls

**Report reference:** IA-2025-02. **Issued:** 30 May 2025. **Prepared by:** Colm Ashby, Head of Internal Audit, with Lorcan Fahy, Senior Internal Auditor, and Emer Gilsenan, IT Auditor. **Distribution:** Michael Darragh (chair, Audit Committee); Siobhán Ferriter, Chief Executive Officer; Ronan Tierney, Chief Claims Officer; Declan Moynihan, Chief Financial Officer; Tomás Brannock, Chief Information Officer; Michelle Kearns, Claims Operations Manager, Cork; Brian Treacy, Financial Controller; Marieke van Dalen, Chief Risk Officer; Eimear Gaskin, Head of Compliance. **Classification:** Confidential.

## 1. Executive summary

### 1.1 Overall opinion: Needs improvement

The controls over claims payments are designed to stop the two things that matter: paying a claim that is not owed, and paying a true claim to the wrong person. In ordinary months they mostly work. In the four months we tested, which include the whole life of the Storm Fennick storm desk, they did not work consistently, and the weakest point is the one where payment fraud usually happens: changes to the bank account a claim is paid to.

We found no payment in our sample that went to the wrong person; we confirmed that with every payee whose details had been changed without verification. But the absence of loss was luck, not control. In 23 of the 60 bank detail changes we tested (38%), there is no record that anyone checked the new details with the payee through contact details we already held. Most of those changes were made on the storm desk, by experienced people working under great pressure, on instructions that arrived by email from contractors and, in some cases, from people other than the payee.

| Ref | Finding | Rating |
|---|---|---|
| F1 | Payee bank detail changes accepted by email without independent confirmation | High |
| F2 | Settlement authority checked per payment, not against the cumulative total on the claim | Medium |
| F3 | No review of settlements made by panel adjusters under delegated authority | Medium |
| F4 | Payment file unprotected between generation and upload to the bank | Medium |
| F5 | No routine detection of duplicate payments | Low |
| F6 | Interim and hire payments made on claims carrying fraud indicators | Low |

### 1.2 What management has agreed

Management has accepted all six findings. Ronan Tierney has agreed that the actions on authority, payee verification and adjuster settlements will be written into version 4 of the claims handling procedure, which he plans to issue by 30 September 2025 alongside the restructuring of the Cork claims teams, and that the call-back rule for bank detail changes takes effect now, by instruction, without waiting for the new procedure. Declan Moynihan has agreed the payment file actions. All High and Medium actions are due by 30 September 2025, and we will test them in the fourth quarter.

## 2. Background

Kestrelmoor pays claims in euro by SEPA credit transfer from the claims payment account. A handler, or a panel adjuster with delegated authority, approves a payment on the claims system (KMCLM01). Each business day the system assembles the approved payments into one ISO 20022 pain.001 file, which Finance uploads to the bank's portal, where two authorised signatories in Treasury release it. Marine cargo claims are paid by the Netherlands branch from its own account and are outside this review.

From January to April 2025 we paid €81.1m in 18,640 payments across 82 payment runs:

| Month | Claims paid (motor, household, commercial property, SME liability) |
|---|---|
| January | €13.3m |
| February | €14.1m |
| March | €27.8m |
| April | €26.0m |
| Total | €81.1m |

March and April were twice a normal month because of Storm Fennick. By 31 March the storm claims alone had €16.9m paid on 5,237 claims reported. The storm desk ran from 4 February to 30 April with 38 people, 14 of them seconded from Dublin, and used three panel loss adjuster firms. Panel adjusters were given delegated authority to settle household storm claims up to €10,000.

The rules in force throughout the period were those of claims handling procedure version 3 (March 2023), which sets authority by product and grade: a household or motor claims handler may approve up to €20,000, and any single payment above €100,000 needs a second approver.

## 3. Scope and approach

The review was in the 2025 plan and was brought forward by a quarter after the storm: a surge of payments made by temporary teams is when payment controls are most exposed.

**In scope:** payments from the claims payment account from 1 January to 30 April 2025; payee set-up and changes to payee bank details; settlement authority; delegated authority to panel adjusters; the payment run, from file generation to release at the bank; duplicate payment detection; interim payments.

**Out of scope:** the accuracy of reserves and the merits of settlements, except where they bear on authority; reinsurance recoveries (covered by IA-2025-03); marine cargo payments; the bank's own controls.

**Approach:** walkthroughs with the storm desk, the household and motor teams in Cork and Treasury in Dublin; testing of a random sample of 60 of the 486 bank detail changes recorded in the period; data analytics over every payment in the CLM.PAYMENT table on KMCLM01 (authority, duplicates); re-performance of 40 adjuster-settled storm claims; inspection of access to the payment file folder; and confirmation with payees where a control had failed. Fieldwork ran from 22 April to 16 May 2025. We discussed the findings with management on 21 May and 27 May.

One limitation shaped the work. The CLM.PAYMENT table records the payee's name, IBAN and BIC, the amount, the payment type, the payment run and the end-to-end identifier, but not who approved the payment. The approver sits only in the workflow history, which we extracted and joined by hand. That is itself a weakness (see F2): nobody can report on who approved what without the same effort.

## 4. Findings

### F1. Payee bank detail changes accepted by email without independent confirmation (High)

**Observation.** Version 3 requires bank details to be "obtained from the payee" but does not say how a change to existing details is to be verified. Of 60 changes tested, 23 had no evidence of a call-back or other confirmation through contact details already on file; 19 of those 23 were made on the storm desk. In eleven cases the new details came by email from a building contractor named as the insured's nominee, and in four from an email address that was not the one on the claim file. Two of those four came from a domain that differed by one character from the contractor's usual domain. We contacted all 23 payees: each confirmed that the account paid was theirs. In the two look-alike cases the contractor had, it emerged, changed its email provider; it was nonetheless a pattern that a fraudster uses, and our process could not have told the difference.

**Risk.** A true claim paid to a fraudster's account. Diverted money is rarely recovered, and the claimant still has to be paid.

**Root cause.** The procedure was written for a world in which handlers took bank details by phone from the insured. It is silent on email, on contractors as payees, and on changes as opposed to new details. Under surge conditions the storm desk, with secondees trained in a morning, followed the instruction in front of them. The claims system accepts a bank detail change from any handler without a second person.

**Recommendation.** (a) Require every new or changed bank detail to be confirmed with the payee through contact details already on file, never those in the request, and record how. (b) Make the change of bank details a two-person action on the system. (c) Use the verification of payee service our bank will offer on SEPA credit transfers under the Instant Payments Regulation (Regulation (EU) 2024/886) once it is available in October, and treat a "no match" as a stop.

**Management response.** Agreed. Michelle Kearns issued an instruction to all claims staff on 28 May requiring the call-back for every change, with immediate effect. The rule will be written into version 4. The two-person system change has been requested; until it is built, team leaders will review a daily report of bank detail changes.
**Owner:** Michelle Kearns, Claims Operations Manager; Tomás Brannock for the system change. **Date:** instruction done 28 May 2025; procedure and daily report 30 September 2025; system change with the next claims system release.

### F2. Settlement authority checked per payment, not cumulatively (Medium)

**Observation.** The claims system checks each payment against the approving handler's authority, but not the total already paid on the claim. Our analysis of every claim paid in the period found 41 claims on which cumulative payments exceeded the authority of the handler who approved the last payment. The largest was a commercial property storm claim on which €184,300 was paid in instalments, each within the single-payment limit of the handler who approved it. We reviewed that file and four others: the settlements were reasonable and supported by adjusters' reports. The control failure is that nobody with the authority for the total ever looked at it.

**Risk.** Settlements above a handler's competence and authority; a route round the authority framework, deliberate or not.

**Root cause.** Version 3 defines authority "per payment". Instalment payments were rare before the storm, and the system was configured to the procedure.

**Recommendation.** Define authority as the total of all payments on the claim, including fees, and configure the system to check it. Lower the second-approver threshold from €100,000 to €50,000, and require that the second approver is not the person who set up the payee. Record the approver on the payment record so that it can be reported from the claims data.

**Management response.** Agreed. Version 4 will define authority as the cumulative total and introduce a second approver above €50,000 who did not set up the payee. The cumulative check and the approver field are in the claims system change request.
**Owner:** Ronan Tierney, Chief Claims Officer. **Date:** procedure 30 September 2025; system change with the next claims system release.

### F3. No review of settlements made by panel adjusters under delegated authority (Medium)

**Observation.** To 30 April, panel adjusters settled 1,412 household storm claims under the €10,000 delegated authority, with €5.9m paid. The delegation was the right decision for customers and is the main reason the storm desk cleared its backlog. But the payment was released on the adjuster's report without any sample review by Kestrelmoor, during or after the event. We re-performed 40 of these settlements. Two exceeded the delegated authority (€10,450 and €11,200), in each case because the adjuster had added VAT to a contractor's quote that already included it. Seven lacked photographs or a scope of works that would let a reader see what had been paid for.

**Risk.** Overpayment, inconsistent outcomes between customers and between adjuster firms, and no evidence with which to hold the firms to account.

**Root cause.** The delegation was agreed by email on the storm desk's first days, with no written terms on quality checks or authority breaches. The panel agreements do not provide for it.

**Recommendation.** Write delegated authority into the panel agreements, with the limit, the evidence each settlement file must hold and Kestrelmoor's right to review. Review a sample of delegated settlements each month during an event, and a sample of the storm settlements now. Recover the two overpayments.

**Management response.** Agreed. Michelle Kearns will review a further sample of 100 storm settlements by firm and report the results to the Claims Management Committee, and the panel agreements will be revised before the next storm season, when the panel is renegotiated.
**Owner:** Michelle Kearns. **Date:** sample review 31 July 2025; panel terms 30 September 2025.

### F4. Payment file unprotected between generation and upload (Medium)

**Observation.** The pain.001 file is written by the claims system to a shared network folder, where it waits, often for one or two hours, until a member of Treasury uploads it. 31 users have write access to that folder, including IT support staff and two former storm desk secondees whose access was not removed. The file is plain XML. Nobody compares the number of payments and the control total in the file the bank receives with the totals approved on the claims system; the Treasury signatories in the bank portal see the bank's totals, not ours.

**Risk.** An altered file (a changed IBAN, an added payment) would be released by two signatories who have no means of noticing.

**Root cause.** The interface was built in 2019 when the run was smaller and the folder restricted; access has grown with staff moves and was never reviewed.

**Recommendation.** Restrict the folder to the service account and named Treasury staff; generate a control total report from the claims system for each run and reconcile it to the bank portal before release; in time, send the file to the bank by a direct, integrity-protected channel.

**Management response.** Agreed. Access was reduced to five named users on 23 May. The control total reconciliation will start in June.
**Owner:** Brian Treacy, Financial Controller; Tomás Brannock for the channel. **Date:** reconciliation 30 June 2025; direct channel 31 March 2026.

### F5. No routine detection of duplicate payments (Low)

**Observation.** By 31 March the storm desk had found and merged 312 duplicate claim records. Matching every payment in the period by payee, IBAN and amount within 30 days, we found 9 duplicate payments, worth €38,420, all on duplicate storm records. Management had found five of them itself. €31,960 had been recovered by 28 May; the rest is being pursued with two contractors.

**Recommendation.** Run the same matching before every payment run, with exceptions held for review.
**Management response.** Agreed; a pre-run duplicate report will be built from the claims data. **Owner:** Michelle Kearns. **Date:** 30 September 2025.

### F6. Interim payments on claims carrying fraud indicators (Low)

**Observation.** In Operation Hawthorn, €6,850 of hire charges were paid on two claims before the SIU referral, although the claims carried indicators the SIU later relied on. Version 3 says nothing about interim payments where an indicator is present.

**Recommendation.** No hire or interim payment on an own damage claim with a fraud indicator until an engineer has inspected, as the SIU report proposed.
**Management response.** Agreed; already in force by instruction from 15 May. **Owner:** Michelle Kearns, with Ciarán Mulready. **Date:** done; into version 4 by 30 September 2025.

## 5. What worked

Treasury's dual release at the bank operated on every run we tested. Payments to the insured on first set-up were well evidenced. The storm desk paid emergency accommodation and temporary repairs within days, and the delegation to adjusters, despite F3, was sound judgement. Teams cooperated fully.

## 6. Follow-up

We will test the High and Medium actions in the fourth quarter of 2025, after version 4 is issued, and report the result to the Audit Committee. F1 is reported to the Committee now, as our charter requires for High findings.

Colm Ashby
Head of Internal Audit
colm.ashby@kestrelmoor.example
