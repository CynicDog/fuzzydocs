---
title: Business continuity test report: Cork claims centre failover, 18 October 2025
path: 07 Risk and compliance/Business continuity/Cork claims centre failover test 2025.pdf
render: pdf
author: Siobhra Nagle, Business Continuity Manager
date: 2025-10-30
audience: Marieke van Dalen, Chief Risk Officer; Ronan Tierney, Chief Claims Officer; Tomás Brannock, Chief Information Officer; the Risk Committee
facts:
  - narrative.corkRestructuring
  - narrative.stormDesk
numbers:
  - "31 participants: 17 Cork claims staff working from home, 8 Dublin staff at the recovery seats, and 6 from IT, Finance and the crisis team, the test log"
  - "17: Cork claims staff who took part from home, the test log"
  - "20 seats: the Dublin recovery seats the Cork plan assumes, plan version 2.3"
  - "64: entries on the Cork call tree, plan version 2.3"
  - "11: call tree entries that were wrong on the day, the test log"
  - "40 minutes: time from the scenario start to the crisis team convened"
  - "25 minutes: time to reroute the Cork claims line to Dublin and home agents"
  - "2 hours 50 minutes: time until the first remote Cork handler could work a claim on the claims system"
  - "3 hours 35 minutes: time until 14 of the 17 remote Cork handlers were working, the test log"
  - "14 of the 17: remote Cork handlers working by the end of the test"
  - "35: the minutes in 3 hours 35 minutes"
  - "60 minutes: the plan's recovery time objective for the claims line and the crisis team"
  - "4 hours: the plan's recovery time objective for claims system access from Dublin and home"
  - "4 hours 40 minutes: time until the test payment file was released at the bank's test channel"
  - "36 payments: the test payment file, replayed from a past run in the bank's test channel"
  - "72%: the share of call attempts answered within the claims line's target during the test, 43 of 60 test calls, telephony report"
  - "43 of 60: test calls answered within the target, telephony report"
  - "80%: the claims line's service level target in normal operation, the claims line standard"
  - "50%: the share of normal claims capacity the plan aims to restore by the end of the first business day"
---

# Business continuity test report: Cork claims centre failover

**Test date:** Saturday 18 October 2025. **Report date:** 30 October 2025. **Prepared by:** Siobhra Nagle, Business Continuity Manager, Risk Management Function. **For:** Marieke van Dalen, Chief Risk Officer; Ronan Tierney, Chief Claims Officer; Tomás Brannock, Chief Information Officer; and the Risk Committee. **Plan tested:** Cork claims centre business continuity plan, version 2.3 (March 2025).

## 1. Summary

We tested whether Kestrelmoor can keep notifying and paying claims if the Cork claims centre is lost. The scenario was a fire in the building on a working day, with the site closed for at least a week. Over a Saturday morning, 31 people rehearsed the first day of the response: Cork claims staff worked from home, Dublin staff took the claims line, IT rerouted telephony and remote access, and Finance released a payment run without anyone in Cork.

The result is a qualified pass. The two things customers would notice first worked: the claims line was answered from Dublin and home within 25 minutes, and the crisis team was running within 40. The two things that would hurt them a day later did not: the test payment file could not be released for 4 hours 40 minutes, because both payment approval tokens were locked in the Cork office safe, and the Dublin recovery seats the plan relies on no longer exist. We also found that 11 of the 64 entries on the Cork call tree were wrong, mostly because of the restructuring.

Measured against the impact tolerance we have set for the important business service "notify and pay a claim", the payment failure would not have breached it on the day, because the tolerance allows one business day's delay. It would have used most of that margin, and in a real event, on a Monday, we would have missed the day's run.

I ask the Committee to note the results and the actions in section 7, and in particular to support the two that need decisions outside IT and Claims: the recovery seats in Dublin and the custody of payment approval credentials.

## 2. Why we test, and what we tested

The Central Bank's cross-industry guidance on operational resilience asks firms to identify their important business services, set a tolerance for how much disruption each can bear, map what each depends on, and test, with severe but plausible scenarios, that they can stay within tolerance. The Digital Operational Resilience Act adds a specific duty to test our ICT business continuity plans at least yearly, including the switchover of critical functions. This test serves both: it is the annual test of the Cork plan and one of the scenario tests for "notify and pay a claim".

Cork is a single point of concentration. It holds most of our claims staff, the claims line, the storm desk experience, and the people who approve payments. Storm Fennick tested our capacity to scale up from Cork; it never tested our ability to work without it.

### 2.1 Objectives and recovery time objectives

| No. | Objective | Recovery time objective (plan 2.3) |
|---|---|---|
| 1 | Convene the crisis team and inform staff | 60 minutes |
| 2 | Reroute the Cork claims line so that calls are answered | 60 minutes |
| 3 | Give Cork claims handlers access to the claims system from home, and Dublin staff from the recovery seats | 4 hours |
| 4 | Release a claims payment run without Cork | Same business day |
| 5 | Inform brokers and the loss adjuster panel of the change of contact route | 4 hours |
| 6 | Restore 50% of normal claims capacity by the end of the first business day | End of day |

### 2.2 How the test was run

The scenario began at 08:00. Cork staff had been told there would be a test that morning but not what it was; the building was treated as closed and nobody went in. Live customer calls were not used: the claims line was rerouted to a test number, and 60 scripted calls were placed by the People team over the morning. The payment run was a replay of a past run of 36 payments sent to the bank's test channel. The claims system itself was the production system, used read-only except for test claims on a test policy. Observers from Internal Audit and Compliance attended, and Michelle Kearns, Claims Operations Manager, led the claims response.

## 3. Results

| No. | Objective | Target | Result | Met? |
|---|---|---|---|---|
| 1 | Crisis team convened | 60 minutes | 40 minutes, by video call; two members reached only by the second round of calls | Yes |
| 2 | Claims line rerouted | 60 minutes | 25 minutes; 43 of 60 test calls answered within the line's target, 72% against 80% in normal operation | Yes, with a finding on capacity |
| 3 | Claims system access | 4 hours | First remote handler working at 2 hours 50 minutes; 14 of the 17 by 3 hours 35 minutes; three could not log in | Partly |
| 4 | Payment run released | Same business day | Released at 4 hours 40 minutes, after a workaround | Met on the day, by a margin a weekday would not give |
| 5 | Brokers and adjusters informed | 4 hours | Panel firms informed within the hour; broker notice drafted but not sent, because no one present had authority to send it | No |
| 6 | 50% of capacity by end of day | End of day | Not measurable on a Saturday; on the numbers logged in, about a third | No |

## 4. What worked

- **Telephony.** The cloud contact centre made rerouting a configuration change. IT had it done in 25 minutes. The message callers heard still said "Cork claims centre", which is fine, but the out-of-hours message played to the first callers because the schedule had not been switched.
- **The crisis team.** It met by video within 40 minutes and worked from the plan's checklist. Decisions were logged and timed.
- **Remote access for those who had it.** Handlers with company laptops and working tokens were working on the claims system within three hours. The system's performance from home was normal.
- **People.** Staff who had worked on the storm desk knew what to do and did it without being told. The Dublin staff who had been seconded in February took calls with the storm desk scripts, which still work.

## 5. What did not work

### 5.1 Payment approval credentials

Claims payment runs are approved in the bank's portal by two members of the payments approval group, each using a hardware token. All the group's tokens, including the spares, are kept in the Cork office safe overnight; this was put in place in 2023 to stop tokens leaving the building. With the building closed, no approver could release the run. Finance in Dublin found a workaround after more than three hours: the bank's administrator set up temporary approval rights for two Dublin finance managers, with Brian Treacy, Financial Controller, authorising. That worked, but it meant creating new payment approvers in the middle of an incident, with no check on payees, which is exactly the kind of exception a fraudster would wait for.

This is the most serious finding. The control that keeps tokens safe has made claims payment dependent on one room.

### 5.2 Recovery seats in Dublin

Plan 2.3 assumes 20 recovery seats at Gannet Quay. On the day there were eight. The rest have been taken by the Project Larch testing team since the summer, and nobody updated the plan. The storm desk drew 14 people from Dublin in February; in a real loss of Cork we would need Dublin to take far more than 14 handlers' work while the Cork staff set up at home, and there is nowhere to put them.

### 5.3 Contact information after the restructuring

11 of the 64 entries on the Cork call tree were wrong. Most were staff whose roles changed in the restructuring announced on 8 September, which affected 23 roles; several were among the 9 who took voluntary redundancy, and some were team leaders whose new teams (Fast track, Core claims, Complex and large loss, Litigation) start on 3 November and are not in the plan at all. The plan still allocates work by product, as Cork did before the restructuring.

### 5.4 Equipment

Three of the 17 Cork staff working from home could not log in: two had desktop machines only, which were in the building, and one had a token that had expired. Before the restructuring, laptops were issued to team leaders and senior handlers; the plan assumes everyone has one.

### 5.5 Authority to communicate

The broker notice was written within an hour but not sent, because the plan says Distribution sends broker communications and no one from Distribution was in the test. In a real event this would mean brokers ringing a Cork number for hours.

## 6. Assessment

The Cork plan is sound in its design and out of date in its detail. Its weaknesses are not technical: the technology mostly did what it should. They are about where things are kept, who may act, and whether the plan has kept pace with a year in which Cork ran a storm desk, began a restructuring and lent its people and its recovery space to Project Larch.

Against our impact tolerance for "notify and pay a claim", claims would have been notified within tolerance. Payments would have been made within tolerance on a Saturday, and on a weekday, on today's arrangements, would very likely have missed the day's run. I therefore rate the result for objective 4 as a near miss and treat it as a finding, not a pass.

I have also considered whether the test was severe enough. It was not a storm: a loss of Cork in the week after a Fennick-sized event, with the storm desk open, would be far harder, and the next test should combine the two.

## 7. Actions

| No. | Action | Owner | Due |
|---|---|---|---|
| 1 | Hold half the payment approval tokens in Dublin and half in Cork, each in a safe, with a named approver in each city; pre-agree with the bank the procedure for emergency approvers, with a payee check before any run they release | Brian Treacy, Financial Controller, with Michelle Kearns | 2025-11-30 |
| 2 | Restore the recovery seats at Gannet Quay or agree an alternative site; decide whether Larch testing moves | Tomás Brannock, with Saoirse Quigley | 2025-12-15 |
| 3 | Rewrite the Cork plan for the four teams from 3 November, with the new team leaders as plan owners | Michelle Kearns | 2025-11-28 |
| 4 | Refresh the call tree from the HR system monthly, not by hand | Siobhra Nagle, with Gráinne Hollis, Chief People Officer | 2025-11-30 |
| 5 | Laptops and tokens for every Cork claims handler who may need to work from home in an event | Fintan Cregan, Head of IT Operations | 2026-01-31 |
| 6 | Give the crisis team authority to send pre-approved broker and customer notices; hold the templates in the plan | Kevin Lally, Head of Distribution | 2025-11-30 |
| 7 | Switch the claims line's out-of-hours schedule as a step in the reroute | Fintan Cregan | 2025-11-14 |
| 8 | Merge the event desk playbook from the Storm Fennick review into the Cork plan, so that one document covers a surge and a loss of site | Michelle Kearns, with Siobhra Nagle | 2026-01-31 |
| 9 | Next test: loss of Cork during a declared catastrophe event, in the first half of 2026 | Siobhra Nagle | 2026-06-30 |

## 8. Observers' notes

Internal Audit and Compliance observed. Internal Audit noted that the emergency approver workaround should be tested against the payee verification controls in the claims handling procedure before it is written into the plan; I agree and have included that in action 1. Compliance noted that the plan's customer messages should be checked against the revised Consumer Protection Code before it applies in March 2026.

Siobhra Nagle
Business Continuity Manager
siobhra.nagle@kestrelmoor.example
