---
title: Post-incident review INC-2025-0730: policy administration outage on the renewal batch night
path: 09 IT and data/Incidents/2025-07-30 Policy administration outage - post-mortem.docx
render: docx
author: Fintan Cregan, Head of IT Operations
date: 2025-08-12
audience: Tomás Brannock, Chief Information Officer; IT Risk and Change Board; copy to Eimear Gaskin, Head of Compliance, and Saoirse Quigley, Programme Director, Project Larch
numbers:
  - "31,420: policies in the September renewal batch, 17,180 motor and 14,240 household, from the batch control report"
  - "17,180: motor policies in the batch, batch control report"
  - "14,240: household policies in the batch, batch control report"
  - "500 policies: the commit interval of the renewal job before the change, from the job's source"
  - "24,860: policies the job had processed in its single unit of work when the active log filled, from the Db2 diagnostic log"
  - "2,000 policies: the volume of the test file the change was tested with"
  - "80%: the active log utilisation at which the database raises a warning, from the monitoring configuration"
  - "30 minutes: the response time for a priority 1 call in the Ballast Data Services Ltd support schedule"
  - "95 minutes: the time from our first call to Ballast to its DBA joining the bridge, 00:10 to 01:45"
  - "10 hours 5 minutes: the outage of the broker portal and web quotes, 23:50 to 09:55"
  - "40 minutes: the time staff in Dublin and Cork worked without the policy system after opening, 08:00 to 08:40"
  - "1,310: web quote attempts that failed between 23:50 and 09:55, web analytics"
  - "1,200 to 1,400: the usual range of web quote attempts in the same hours on a weekday night, web analytics for July"
  - "1,400: the top of that usual range"
  - "15 minutes: time from the job failure alert to the priority 1 incident being opened, 23:50 to 00:05"
  - "38: direct sales we estimate were lost, the usual conversion of failed quote sessions that did not return within seven days, Distribution's estimate"
  - "186: calls to the contact centre and claims line handled without policy access between 08:00 and 08:40, telephony report"
  - "6,840: monthly instalment collections whose direct debit file missed the bank's cut-off on 30 July and was collected a day later, billing run report"
  - "23 working days: notice between posting on 1 August and the earliest renewal date in the batch, 5 September, excluding the August bank holiday"
  - "20 working days: the notice of renewal the Consumer Protection Code requires for consumers"
  - "4 chunks: the re-run of the batch on the night of 30 July, by renewal date range"
  - "€18,500: direct cost of the incident, the sum of the three items that follow"
  - "€6,200: overtime and call-out payments to IT and contact centre staff, payroll"
  - "€3,900: Ballast's out-of-hours charges for the incident, its invoice"
  - "€8,400: estimated lost margin on the 38 lost direct sales over their first year, Distribution's estimate"
  - "25 records: the sample check of every merged print file before release, a standing control since 1 July 2025"
---

# Post-incident review INC-2025-0730: policy administration outage on the renewal batch night

**From:** Fintan Cregan, Head of IT Operations. **To:** Tomás Brannock, Chief Information Officer, and the IT Risk and Change Board. **Copy:** Eimear Gaskin, Head of Compliance; Saoirse Quigley, Programme Director, Project Larch. **Date:** 12 August 2025. **Status:** final. This is a blameless review: it names roles and firms, not the people on shift.

## 1. Summary

On the night of 29 July 2025, running into 30 July, the month-end renewal batch on the legacy policy administration system (KMPAS01, Db2) filled the database's active log and failed. The database then had to roll back everything the job had done since it started, because a change made to the job in July had removed its intermediate commits. The rollback held locks on the policy tables for about seven hours. From 23:50 until 09:55 the next morning the broker portal and web quotes were unavailable, and staff in Cork and Dublin had no access to policy records for the first 40 minutes of the working day. No data was lost or corrupted. The batch was re-run the following night, the renewal data file reached Lettergrove a day late, and the September renewal notices were posted on 1 August, still 23 working days before the earliest renewal date in the batch.

The direct cost was about €18,500. The more important cost is what it says about how we change the legacy system while Project Larch is being built: a change to a twenty-year-old batch job was tested with 2,000 policies and run in production with 31,420. Our out-of-hours database support also failed us: Ballast Data Services Ltd joined the call 95 minutes after we raised it, against a contractual 30 minutes.

We assessed the incident against the Digital Operational Resilience Act's criteria for a major ICT-related incident. It affected a service supporting a critical function and exceeded the downtime criterion, but met none of the other criteria. It is therefore classified as not major, and recorded as a significant incident in our own register. Compliance agreed the classification on 1 August.

## 2. What the batch does

The renewal batch runs on the last weekday night of each month. For every motor and household policy renewing in the following month it applies the current rating version, writes a renewal premium transaction (`TXN_TYP_CD` `RN`) to `PAS.PREMIUM_TXN`, and writes the renewal data file that Lettergrove Mailing Services Ltd merges into renewal notices. The September batch held 31,420 policies: 17,180 motor and 14,240 household. Until July, the job committed every 500 policies, so that a failure would cost at most a few minutes of rework and the active log never held more than one interval's changes.

## 3. Timeline

All times are Irish time.

| When | What happened |
|---|---|
| 2025-07-08 | Change CHG-2025-0614 approved by the IT Risk and Change Board as a minor change: the renewal job also writes each renewed policy to the migration cross-reference extract that Project Larch's mock loads read |
| 2025-07-10 | Change tested in the test environment with a file of 2,000 policies; passed |
| 2025-07-14 | Change deployed to production. The July batch had already run; this was its first month-end run |
| 2025-07-29 22:00 | September renewal batch starts on schedule |
| 2025-07-29 23:12 | Active log passes 80% utilisation; the warning goes to the database team's mailbox, not to the on-call pager |
| 2025-07-29 23:50 | Active log full after 24,860 policies. The job abends; Db2 begins rolling back the whole unit of work. Online transactions waiting on locks time out; broker portal and web quotes return errors |
| 2025-07-30 00:05 | Operations bridge in Dublin receives the job failure alert and opens INC-2025-0730 at priority 1 |
| 2025-07-30 00:10 | Operator calls Ballast's out-of-hours number; message left on a shared line |
| 2025-07-30 00:40 | Second call to Ballast; escalated to its duty manager. Our on-call IT manager joins the bridge |
| 2025-07-30 01:45 | Ballast's DBA joins. Confirms the rollback is progressing and estimates five to six hours to complete |
| 2025-07-30 02:15 | Decision not to interrupt the rollback (section 5.3). Contact centre and claims managers told by text that systems may be unavailable at opening |
| 2025-07-30 06:45 | Rollback complete |
| 2025-07-30 07:20 | Consistency checks and reconciliation of `PAS.PREMIUM_TXN` against the start-of-batch snapshot: no renewal transactions written, no other changes |
| 2025-07-30 08:40 | Online policy system available to staff |
| 2025-07-30 09:55 | Broker portal and web quotes available after a smoke test |
| 2025-07-30 10:30 | Monthly instalment collection file produced; missed the bank's cut-off, collected on 31 July |
| 2025-07-30 22:00 | Batch re-run in 4 chunks by renewal date, with commits restored at 500 policies |
| 2025-07-31 03:10 | Re-run complete; renewal file sent to Lettergrove that morning |
| 2025-08-01 | Distribution operations completes the sample check of 25 records from the merged file; notices posted |

## 4. Impact

### 4.1 Customers and brokers

- **Web quotes.** 1,310 quote attempts failed between 23:50 and 09:55, within the usual range of 1,200 to 1,400 for those hours. The site showed a technical error, not a maintenance message, because we have no way to put up a holding page when the policy system is down but the web servers are up. Distribution estimates that 38 direct sales were lost.
- **Brokers.** All eight Irish brokers on the portal were unable to quote or bind motor and household business from opening until 09:55. No cover was left unbound: brokers held the business until the portal returned.
- **Contact centre and claims line.** 186 calls were handled between 08:00 and 08:40 without access to policy records. Callers were offered a callback; claims notifications were taken on paper and registered on the claims system, which was unaffected, once policy cover could be confirmed.
- **Instalment collections.** 6,840 monthly direct debits were collected on 31 July instead of 30 July. No customer was charged twice and no collection failed because of the delay.
- **Renewal notices.** Posted on 1 August instead of 31 July. The earliest renewal date in the batch is 5 September, so customers received 23 working days' notice, more than the 20 working days the Consumer Protection Code requires. Had the re-run failed too, the margin would have gone within two days.
- **Complaints.** Three, all about the web quote error page. None upheld on the substance, each answered with an apology.

### 4.2 Data

No data was lost and none was corrupted. The rollback is Db2's own mechanism for restoring the database to its state before an incomplete unit of work, and it completed. We confirmed this independently by reconciling the premium transaction table to the snapshot taken at 22:00, and by checking that the migration cross-reference extract held no rows from the failed run before the Larch team took its next copy.

### 4.3 Cost

About €18,500: €6,200 of overtime and call-out payments, €3,900 of Ballast's out-of-hours charges, and an estimated €8,400 of lost margin on the lost sales. Below the threshold at which an operational loss event goes to the Risk Committee.

## 5. Root cause

### 5.1 The direct cause

CHG-2025-0614 added a write to the migration cross-reference extract inside the renewal loop. The developer wanted the extract and the renewal transactions to be consistent, so that a failure left neither holding a half-renewed policy, and to achieve that moved the commit from every 500 policies to the end of the job. In the test environment, with 2,000 policies, the job ran in minutes and the log never came near full. In production, with 31,420 policies and the extra writes, the single unit of work outgrew the active log at policy 24,860.

### 5.2 Why the change got through

1. **No volume test.** Our change procedure requires performance testing for changes to online services. It says nothing about batch jobs on the legacy system, which we have treated as stable for years. Nobody asked how big the production run would be.
2. **The change was classed as minor.** It was presented to the Board as an extract for Project Larch, with "no change to customer-facing processing". That was true of the output and false of the job's behaviour. The commit change was in the code but not in the change description, and the reviewer, from the Larch team, checked the extract logic, not the job's transaction design.
3. **Knowledge of the legacy batch is thin.** The two people who know the renewal job best are both seconded part-time to Larch. One reviewed the change; neither was asked about commits.
4. **The warning went nowhere.** The log passed 80% at 23:12, 38 minutes before it filled. The alert went to a mailbox. Had it paged the on-call operator, we could have stopped the job at the next policy and lost minutes, not a morning.

### 5.3 Why the recovery took so long

Once the log was full the outcome was largely fixed: rolling back a unit of work of that size takes hours, and interrupting it risks an inconsistent database and a far longer restore. The 95 minutes we waited for Ballast did not lengthen this outage, but the choice between letting the rollback run and restoring from backup belonged in the first half hour. Ballast's out-of-hours line is shared with its other clients and its on-call DBA was working another client's incident. Its contract promises 30 minutes; it gave us 95.

### 5.4 What made the impact worse

- The broker portal and web quotes depend synchronously on KMPAS01 and have no degraded mode or holding page.
- The instalment collection run starts after the online system is confirmed available, so it inherits any delay; it does not need to.

## 6. Classification under the Digital Operational Resilience Act

DORA (Regulation (EU) 2022/2554), which has applied since 17 January 2025, requires us to classify every ICT-related incident against criteria set in the Regulation and its regulatory technical standards, and to report major incidents to the Central Bank. Our incident procedure applies the criteria and thresholds as the standards set them. I set out the assessment in words; the working sheet with the thresholds is on the incident file.

| Criterion | Assessment | Met? |
|---|---|---|
| Critical services affected | KMPAS01 supports policy administration for motor and household, which we treat as a critical or important function | Yes |
| Clients and counterparts affected | Customers attempting to quote overnight and in the first hours, eight brokers, and customers whose collection moved by a day; well short of the share of clients or number of clients the standards set | No |
| Duration and service downtime | The broker portal and web quotes were down for 10 hours 5 minutes, beyond the downtime threshold for a critical service; the incident's overall duration was below the duration threshold | Yes (downtime) |
| Geographical spread | Ireland only; the Netherlands branch does not use KMPAS01 | No |
| Data losses | None: availability restored, integrity confirmed by reconciliation, no confidentiality impact | No |
| Economic impact | About €18,500 in direct and indirect costs, well below the standards' threshold | No |
| Reputational impact | Three complaints, no media coverage, no regulatory query, no broker relationship affected | No |

An incident is major only where it affects critical services and, beyond that, either involves data losses or meets the thresholds of more than one of the other criteria. This incident met the critical services condition and one other criterion. It is not major, and no notification to the Central Bank was required. Two points needed care. A full rollback of the batch is not a loss of data integrity: no committed data changed and the database returned to a consistent, known state. And even counting all eight brokers as counterparts, with every customer who tried to quote, the clients criterion falls far short.

Rory Feeney, Compliance Manager (Prudential and Governance), reviewed the assessment on 1 August 2025 and agreed. The incident is recorded in our ICT incident register as significant, and will appear in the quarterly operational resilience report to the Risk Committee.

## 7. What went well

- The incident was opened at priority 1 within 15 minutes of the failure, and the bridge kept a clear log.
- The reconciliation before reopening gave us, and Compliance, evidence rather than assurance that no data was harmed.
- The re-run worked first time, and the sample check of merged output introduced after the June data breach was done before release despite the time pressure.

## 8. Actions

| No. | Action | Owner | Due |
|---|---|---|---|
| 1 | Restore the commit interval in the renewal job and redesign the extract write so that consistency is achieved by restartable checkpoints, not one unit of work | Development lead, legacy systems | Done, 30 July 2025 |
| 2 | Require a production-volume test for any change to a KMPAS01 or KMCLM01 batch job, and add "transaction and commit behaviour" to the change template | Fintan Cregan | 2025-09-15 |
| 3 | Any change raised by or for Project Larch that touches a legacy production job is reviewed by a legacy systems engineer as well as the Larch team | Fintan Cregan, with Saoirse Quigley | 2025-08-31 |
| 4 | Route active log warnings at 80% to the on-call pager, with a runbook step to stop the job at its next safe point | Database team lead | 2025-08-22 |
| 5 | Formal notice to Ballast Data Services Ltd of the service level failure; a named out-of-hours DBA for our systems during month-end and renewal batch nights; service credit under the contract | Tomás Brannock | 2025-08-29 |
| 6 | Holding page for web quotes and the broker portal when KMPAS01 is unavailable, switchable by the operations bridge | Digital lead, with Kevin Lally, Head of Distribution | 2025-10-31 |
| 7 | Decouple the instalment collection run from online availability so that it can run against the batch database before opening | Billing systems lead | 2025-10-31 |
| 8 | Document the legacy renewal and billing batch jobs while their experts are still with us, as a condition of the Larch secondments | Fintan Cregan, with Saoirse Quigley | 2025-11-30 |
| 9 | Add this incident to the DORA register entry and the annual review of Ballast's arrangement | Shane Mullarkey, Data Governance Lead | 2025-09-30 |

## 9. Lessons

Project Larch will retire KMPAS01, and the temptation is to treat it as finished. It is not: it runs our two largest portfolios until go-live, and every change Larch needs in it is a change to a critical system.

We also paid Ballast for a 30-minute response without proving we would get it: the unannounced test agreed in the April review of the DORA register had slipped, and that slip is mine. We will now call its out-of-hours line unannounced once a quarter, and I recommend the same for every provider we would need at night.

Fintan Cregan
Head of IT Operations
fintan.cregan@kestrelmoor.example
