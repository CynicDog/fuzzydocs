---
title: Personal data breach report BN-2025-0611 (misdirected renewal notices)
path: 07 Risk and compliance/Personal data breach report BN-2025-0611.docx
render: docx
author: Nuala Freyne, Data Protection Officer
date: 2025-06-20
audience: Eimear Gaskin, Head of Compliance, and the Executive Committee
facts:
  - narrative.dataBreach
numbers:
  - "3,412 notices: the third print run of the June renewal batch, from Lettergrove's job log of 2 June 2025"
  - "702: motor policyholders among the 1,186, from the policy numbers in the affected run"
  - "431: household policyholders among the 1,186, from the policy numbers in the affected run"
  - "53: commercial property policyholders among the 1,186, from the policy numbers in the affected run; 702 + 431 + 53 = 1,186"
  - "41: the commercial property policyholders that are companies, from the policy records; the other 12 are sole traders or individual landlords"
  - "1,133: the individuals informed under Article 34, 702 motor plus 431 household policyholders"
  - "72 hours: the time GDPR Article 33(1) allows for notifying the supervisory authority after becoming aware of a breach"
  - "24 hours: the processor's notification deadline in clause 9 of the data processing agreement with Lettergrove"
  - "20 working days: the notice of renewal the Consumer Protection Code requires an insurer to give a consumer"
  - "318: affected customers whose renewal date falls on or before 14 July 2025, so that the reissued notice of 17 June gave them less than 20 working days, from the renewal dates in the run"
  - "214: misdirected notices returned to us in Lettergrove's prepaid envelopes by close of business on 19 June 2025, from the post room log"
  - "163 calls: calls to the contact centre about the letter of 17 June, logged between 17 and 19 June 2025 under the breach call code"
  - "€9,640: the cost of reprinting and posting the corrected renewal notices, the Article 34 letters and the return envelopes, from Lettergrove's quotation; Lettergrove has agreed to credit it"
  - "40 notices: the sample re-checked from each of print runs 1 and 2, my check of 13 to 16 June"
  - "30 days: the period after renewal in which the 318 customers may cancel without fee, agreed with the Head of Distribution"
  - "25 records: the sample to be checked from every merged print file before release, set in action 1 of this report"
---

# Personal data breach report BN-2025-0611: misdirected renewal notices

**From:** Nuala Freyne, Data Protection Officer
**To:** Eimear Gaskin, Head of Compliance; the Executive Committee
**Date:** 20 June 2025
**Classification:** Confidential. Contains a description of a security failure; not for circulation outside the Executive Committee, the Audit Committee and Internal Audit.

## 1. Summary

On 2 June 2025 our print-mail supplier, Lettergrove Mailing Services Ltd, posted the third print run of the June renewal batch. Of the 3,412 notices in that run, 1,186 went to the wrong address: each carried one customer's renewal details but was posted to the address of the next customer in the run. We recognised what had happened on 11 June. We notified the Data Protection Commission on 13 June, within the 72 hours that Article 33 allows, under reference BN-2025-0611-KM, and wrote to all 1,186 customers on 17 June.

The data disclosed were the customer's name, postal address, policy number and renewal premium, and for motor customers the vehicle registration. No bank details, dates of birth, claims history or special category data were in the notices.

I assessed the risk to motor and household customers, 1,133 individuals, as high, chiefly because the notices hand a stranger exactly what is needed for a convincing renewal scam in the weeks before renewal. Those customers were informed under Article 34. The 53 commercial property policyholders were also told, through their brokers, but 41 of them are companies, whose details are not personal data, and for the 12 individuals among them I assessed the risk as lower; their letters went as a matter of fair dealing rather than as an Article 34 obligation.

The immediate cause was the supplier's: a new merge script joined two input files by row position instead of by policy number, and one row missing from one file shifted every notice after it. But the breach was ours as controller, and it passed through four of our own controls that should have stopped it. We changed the notice template without treating the change as a change to how personal data is processed; we approved the proof on dummy data and nobody checked a sample of the live merged file before it was released; our address extract dropped a record without saying so; and two customers told us on 4 and 5 June that they had received someone else's letter, and those complaints were handled as one-off misprints and never reached me. Had either complaint been escalated, we would have stopped the June runs a week earlier.

I ask the Executive Committee to note the report, to approve the actions in section 10, and in particular to make the sample check of merged output a standing control for every customer mailing, whoever prints it.

## 2. What happened

### 2.1 The mailing

Kestrelmoor sends renewal notices for private motor, household and certain broker-placed commercial property policies about five weeks before renewal. Lettergrove prints and posts them under a services agreement and a data processing agreement signed in 2022. Each month we send Lettergrove a renewal data file by secure file transfer; Lettergrove merges it with the approved template, prints, sorts for postage and hands the mail to the postal operator.

For the June batch, renewing in July, the Distribution team introduced a redesigned, plain-language notice. The new design printed the address block from our address-validation output rather than from the renewal file, so that addresses would appear in the standard format. That meant Lettergrove received two files for the first time, a renewal data file and an address file, and wrote a new merge script to combine them. The template was proofed and approved on 27 May using five dummy records. The live runs were released on 30 May and posted from 2 June.

### 2.2 The fault

The merge script combined the two files row by row, on the assumption that row 1 of the address file belonged to row 1 of the renewal file, and so on. It did not match on policy number. Our address extract, unlike the renewal file, excludes any record flagged as "gone away" (mail previously returned undelivered). One customer in the third print run carried that flag. From that record onwards, every notice in the run took the address of the next customer. The last notice in the run had no address left to take; Lettergrove's postal-sort software rejected it, and the rejection was written to the job log but not investigated. That rejection was the only signal anywhere in the process, and it was missed.

The first and second print runs contained no gone-away records and were correct. I have had a sample of 40 notices from each re-checked against the policy records to confirm this, with no exceptions. The fourth run had not yet been released when the fault was found.

### 2.3 How we found it

On 4 June a motor customer emailed to say she had received a renewal notice for a neighbour; on 5 June a commercial property customer rang with the same story. Both were logged in the complaints register as customer service complaints (since recategorised as "Data protection: misdirected renewal notice"), the customers were sent their own details again, and the handlers treated each as a printing slip. Neither was referred to me, and neither handler had any way of knowing that the other complaint existed.

On 10 June two more customers rang. On the morning of 11 June a contact centre team leader, Lorraine Duggan, noticed that all four callers had named addresses on the same few streets in Ennis and escalated to me at 10:40. By 11:15 we had matched two of the notices to the next record in the run, I had told Lettergrove, and Lettergrove had stopped the fourth run. At 17:30 Lettergrove confirmed the row shift and identified the first affected record. On 12 June it sent us the full job log, from which we listed the 1,186 affected notices.

## 3. The supplier as processor

Lettergrove processes renewal data on our behalf and on our instructions, and is our processor under Article 28. The data processing agreement contains the terms Article 28 requires, and several were engaged:

- **Documented instructions.** Lettergrove may process only on our documented instructions. Our instruction was to print each customer's renewal notice and post it to that customer. Posting it to someone else was outside the instruction, whatever the mechanism.
- **Security of processing.** Lettergrove undertakes to apply appropriate technical and organisational measures (Article 32), and the schedule to the agreement lists a "data integrity check of merged output against input record counts and keys". The new merge script had no such check. Lettergrove accepts this.
- **Change control.** The agreement requires written approval from us before any change to "the method by which input data is combined with templates". Lettergrove says the new script was built at our request to meet our new two-file design, and that our Distribution team's approval of the proof was that approval. That is a fair point and I do not think we can lean on this clause.
- **Breach notification.** Lettergrove must notify us of a personal data breach within 24 hours of becoming aware of it. The question did not arise in the usual way because we told Lettergrove; but the rejected record on 2 June arguably made Lettergrove aware that something in the run was wrong. I have put that to them; they say a single rejection is routine. It is not a point worth litigating, but the revised procedure (section 9) closes it.
- **Assistance.** Lettergrove must help us meet our obligations under Articles 32 to 36. It has done so promptly: the job log on 12 June, the reprint and return envelopes on 16 June, and a written root cause statement on 18 June.
- **Costs.** Where a breach results from its failure to meet the agreement, Lettergrove bears the reasonable costs of remediation. It has agreed to credit the €9,640 cost of the reprint, the Article 34 letters and the return envelopes. I recommend we accept that and do not pursue the wider indemnity at this stage, because the weaker part of our position is our own change.

Lettergrove is not on the register of outsourced critical or important functions, and its last assurance review was a questionnaire in 2023. The agreement gives us audit rights we have never used. That classification was reasonable for a print supplier; it is not reasonable for a supplier that holds the names, addresses and premiums of our whole direct book every month.

## 4. Assessment of risk to individuals

### 4.1 The data and the recipients

Each misdirected notice disclosed one customer's name, address, policy number, renewal date, renewal premium and, for motor, vehicle registration. The run was sorted by postal routing, so the next customer in the run almost always lives in the same town and often on the same street. The recipient is therefore likely to know, or be able to find, the customer whose notice they hold. Every recipient is also one of our own customers, and most were themselves affected.

### 4.2 The consequences I considered

- **Renewal fraud.** The most serious risk. A notice tells a stranger who insures with us, the policy number, the exact premium and when it falls due. A caller or a text message claiming to be from Kestrelmoor or a broker, quoting those details, is very persuasive in the weeks before renewal, and a payment diverted that way leaves the customer believing they are insured when they are not. For a motor customer the consequence is driving uninsured, which is an offence and could leave them personally liable to an injured third party.
- **Impersonation to us.** Our contact centre asks for name, address, policy number and date of birth before discussing or changing a policy. The notices did not carry dates of birth, so the disclosure alone does not pass our verification; but a neighbour may know or guess a date of birth. I treated this as a real but secondary risk.
- **Loss of privacy.** A neighbour learning what someone pays for insurance, and what car they drive, is an intrusion most people would mind, and for a small number of people could be more than that: a customer who has moved to keep their address from someone. We cannot know who those customers are, which is a reason to inform rather than not.
- **Financial or identity data.** None was disclosed. That lowers the severity considerably against breaches where bank or identity documents are involved.

### 4.3 The conclusions

I scored the breach using the severity method we adopted in 2023, which weighs the kind of data, how easily the individual can be identified and the circumstances of the breach.

| Group | Number | Personal data? | Severity | Article 34 duty? | Decision |
|---|---|---|---|---|---|
| Motor policyholders | 702 | Yes | High: renewal fraud risk, uninsured driving, vehicle linked to home | Yes | Informed under Article 34 on 17 June |
| Household policyholders | 431 | Yes | High, at the lower end: renewal fraud risk, privacy | Yes | Informed under Article 34 on 17 June |
| Commercial property: individuals | 12 | Yes | Medium: business premises; renewal paid through the broker, which blunts the fraud route | No | Informed through their brokers on 17 June |
| Commercial property: companies | 41 | No | Not assessed under GDPR | No | Informed through their brokers on 17 June |

The household decision was the one I weighed longest. The fraud route is the same as for motor, but the consequence of a lapsed home policy is usually less immediate. I concluded it is still high, because the combination of identity, insurer, premium and due date is exactly what a fraudster needs and the recipients are near neighbours. Had I concluded otherwise we would have written to these customers anyway, since none of them had received their own renewal notice, but an Article 34 letter tells them what to watch for, and that was the point.

## 5. Notification to the Data Protection Commission

We notified the Commission on 13 June through its online breach form, under reference BN-2025-0611-KM. The notification described the breach, the categories and approximate numbers of data subjects and records, the likely consequences, the measures taken, and my contact details, as Article 33 requires. It was marked as a first notification with further information to follow, which was sent on 18 June with the final counts and Lettergrove's root cause statement.

I treated 11 June as the date we became aware, because that is when we had a reasonable degree of certainty that a security incident had compromised personal data. I want the Committee to know that this is arguable. Two customers told us on 4 and 5 June that they had a neighbour's notice. If the Commission takes the view that one of those calls made us aware, our notification was late by about a week. I disclosed both complaints and their dates in the notification of 18 June rather than leave the Commission to find them. The Commission has acknowledged the notification and asked, on 18 June, how complaints are screened for personal data breaches; our reply is due on 25 June and will describe action 5 below.

## 6. Informing the customers

On 17 June we wrote to all 1,186 customers, by post from our own Dublin post room (not through Lettergrove) and by email where we hold an address. The Article 34 letter to the 1,133 individuals told them, in plain language:

- what happened and which of their details were sent to someone else;
- that their bank details and date of birth were not in the notice;
- that we will never ask for a renewal payment by text message or by a link, and that they should call us on the number on our website, not a number given by a caller, before paying anyone;
- that we have added an extra security question to their policy for the next twelve months;
- that the corrected renewal notice was enclosed;
- that they can contact me directly, and that they have the right to complain to the Data Protection Commission.

Each letter enclosed the customer's correct renewal notice. Because the original notices never reached the right person, 318 customers renewing on or before 14 July have received less than the 20 working days' notice of renewal the Consumer Protection Code requires. With the agreement of Kevin Lally, Head of Distribution, those customers may cancel at any time in the first 30 days after renewal for a full refund of premium and no fee. The letter says so.

Each letter also asked the customer to return any notice they had received that was not their own, in a prepaid envelope, or to destroy it. By close of business on 19 June, 214 misdirected notices had come back. We will not chase the rest; the request is in every letter and a second letter would cause more alarm than it would recover.

The commercial property policyholders' brokers were told on 16 June, and sent our letter to their clients on 17 June with the corrected notice.

## 7. Complaints and contact so far

Between 17 June and 19 June the contact centre took 163 calls about the letter. Most callers wanted reassurance that their bank details were safe, or to ask whether their own notice had gone to someone they know; a few were angry, and I do not think they are wrong to be.

The complaints register holds two complaints in the new category "Data protection: misdirected renewal notice", the two received on 4 and 5 June (KM-CMP-25-0175 and KM-CMP-25-0161). The first has been referred to Distribution's complaints team for a fresh final response, because the customer's original reply dealt only with her own notice. I expect more complaints over the coming weeks as customers think about the letter, and I have asked that every complaint mentioning the breach is logged in this category and copied to me, so that we can see the full picture and answer each one consistently. Complaints will be handled under the Consumer Protection Code's complaints timetable and each final response will remind the customer of the Financial Services and Pensions Ombudsman and of the Data Protection Commission.

No customer has yet reported a suspicious call or message. The contact centre has a script for any that do, and those reports come to me the same day.

## 8. Root cause

The direct cause was Lettergrove's merge script joining two files by row position. The root cause, in my view, is that a change to how customer data flowed to a processor was made as though it were a change of design. Specifically:

1. **The change was not treated as a change to processing.** The redesigned notice changed which of our systems supplied the address, added a second file and required the processor to write new code. None of that was visible to anyone outside Distribution and Lettergrove. It did not go through IT change control, it was not screened for data protection, and I learned of it on 11 June.
2. **The proof tested the template, not the data.** Our approval on 27 May was of five dummy records, which were by construction aligned. Nobody at Kestrelmoor looked at a sample of the live merged file, the actual pages about to be printed, against our policy records before release. A check of even a handful of pages near the end of run 3 would have shown the shift.
3. **Our extract dropped a record silently.** The address extract excludes gone-away records by design, a sensible rule for marketing mail. Nobody asked whether a file used for a contractual notice should drop records, nor told Lettergrove that it might.
4. **The warning signals were not joined up.** The rejected record in Lettergrove's log, and our two complaints on 4 and 5 June, were all evidence of the fault. None was escalated, because no procedure said a misdirected letter is a possible personal data breach that the DPO must hear about the same day.
5. **The supplier was overseen as a printer.** Lettergrove holds personal data for most of our direct customers every month, but was classified and overseen as a low-risk supplier.

## 9. The supplier's corrective actions

Lettergrove's root cause statement of 18 June commits to the following, all before it prints for us again:

- the merge will match every record on policy number, and a run that has any record without a match will stop;
- input files will be reconciled by record count and by a control total of policy numbers before merging, with the result sent to us;
- any record rejected at postal sorting will stop the run until the cause is known, and will be reported to us within the 24 hours the agreement sets;
- a sample of merged pages from every run will be sent to us as an image file for our check (action 1), and Lettergrove will not release a run until we confirm;
- its staff who build or change merge scripts will be retrained on the data processing agreement's change control clause.

I have reviewed the commitments with Shane Mullarkey, Data Governance Lead, and consider them adequate. The July batch will not be released until they have been shown to work on a test file that contains a deliberately missing record.

## 10. Actions

| No. | Action | Owner | Due |
|---|---|---|---|
| 1 | Sample check of 25 records from every merged print file, chosen across the whole run including its end, against policy records; signed off by Distribution operations before release; applies to every customer mailing, internal or outsourced | Kevin Lally, Head of Distribution | Before the July renewal batch; standing from 1 July 2025 |
| 2 | Test Lettergrove's corrected merge with a file containing a missing record; confirm the run stops | Shane Mullarkey, Data Governance Lead, with Lettergrove | 27 June 2025 |
| 3 | Change the address extract for contractual notices so that no record is dropped; flagged records are carried with the flag and handled by rule | Shane Mullarkey, with Tomás Brannock, Chief Information Officer | 31 July 2025 |
| 4 | Bring changes to customer communication templates and data flows to processors into IT change control, with a data protection screening question that routes to the DPO | Tomás Brannock and Nuala Freyne | 31 August 2025 |
| 5 | Add a breach trigger to complaints and contact centre procedures: any report of a letter, email or call reaching the wrong person is copied to the DPO the same day; brief all contact centre and complaints staff | Kevin Lally, with Eimear Gaskin, Head of Compliance | 31 July 2025 |
| 6 | Reclassify Lettergrove as a supplier handling customer personal data at scale; on-site assurance review using our audit rights; update the data processing agreement's schedule | Kevin Lally, with Marieke van Dalen, Chief Risk Officer, for the outsourcing register | 30 September 2025 |
| 7 | Extra security question on the 1,133 individuals' policies for twelve months | Kevin Lally | Done, 16 June 2025 |
| 8 | Cancellation right without fee for the 318 customers with short notice of renewal | Kevin Lally | Done, in the letters of 17 June 2025 |
| 9 | Reply to the Commission's questions of 18 June | Nuala Freyne | 25 June 2025 |
| 10 | Review the complaints in the new category monthly until the end of the year and report the outcome to the Audit Committee | Nuala Freyne, with Eimear Gaskin | Monthly to December 2025 |
| 11 | Ask Internal Audit to consider outsourced customer communications for its 2026 plan | Eimear Gaskin, with Colm Ashby, Head of Internal Audit | Audit Committee, September 2025 |

## 11. Lessons

The lesson I would most like the Committee to take is not about Lettergrove. Any process that turns a data file into letters can fail this way, and our own systems will do the same job when Project Larch takes over document production. The only check that catches a misaligned merge, whatever its cause, is to look at the real output and compare it with the record it came from. It costs minutes per run.

The second lesson is that our customers told us first, twice, and we did not hear them. A complaints process that treats every complaint as an individual service failure will miss a pattern; the breach trigger in action 5 is small, but it is the control that would have saved a week.

Third, "cosmetic" changes are not always cosmetic. The plain-language notice was a good idea, and it is now on its way to customers. What went wrong was that nobody asked what else changed with it.

## 12. Record in the breach register

Article 33(5) requires us to document every personal data breach, its facts, effects and remedial action, so that the Commission can verify compliance. The entry made on 13 June and updated today reads:

| Field | Entry |
|---|---|
| Reference | BN-2025-0611 (Commission reference BN-2025-0611-KM) |
| Date of breach | 2 June 2025 (posting of print run 3) |
| Date aware | 11 June 2025, with complaints of 4 and 5 June recorded as earlier signals |
| Nature | Confidentiality breach: renewal notices posted to the wrong recipients |
| Processor | Lettergrove Mailing Services Ltd |
| Cause | A mail-merge file misaligned after a template change, so that renewal notices went to the address of the next customer in the batch |
| Data subjects | 1,186 policyholders: 702 motor, 431 household, 53 commercial property (41 of them companies) |
| Data categories | Name; postal address; policy number; renewal premium; vehicle registration (motor) |
| Risk assessment | High for motor and household individuals; medium for commercial property individuals |
| Commission notified | 13 June 2025; further information 18 June 2025 |
| Data subjects informed | 17 June 2025, all 1,186; 1,133 under Article 34 |
| Remedial actions | Section 10 of this report |
| Status | Open until actions 1 to 6 are complete |
| Owner | Nuala Freyne, Data Protection Officer |

Nuala Freyne
Data Protection Officer
nuala.freyne@kestrelmoor.example
