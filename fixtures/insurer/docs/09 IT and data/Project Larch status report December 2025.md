---
title: Project Larch status report, December 2025
path: 09 IT and data/Project Larch status report December 2025.pptx
render: pptx
author: Saoirse Quigley, Programme Director, Project Larch
date: 2025-12-18
audience: Tomás Brannock, Chief Information Officer, and the Project Larch Steering Committee
facts:
  - projectLarch
  - narrative.projectLarch
  - portfolios.2025.motor.policies
  - portfolios.2025.household.policies
numbers:
  - "€18.4m: the budget at completion, projectLarch.bac of 18,400 in €k, written in millions"
  - "€20.5m: the programme's bottom-up estimate at completion, the index-based 19,956 (€k) plus 544 (€k) of extension cost the index does not see, rounded"
  - "20,500: the bottom-up estimate at completion in €k, 19,956 + 544 = 20,500"
  - "544: the cost in €k of keeping the core team and the vendor's delivery team for the three months from April to June 2026, the programme's re-plan"
  - "€2.1m: the bottom-up overrun, €20.5m less €18.4m"
  - "11.4%: the bottom-up overrun as a share of the budget, €2.1m divided by €18.4m"
  - "1,255: cost variance in November in €k, EV 14,790 less AC 16,045 (negative)"
  - "1,561: schedule variance in November in €k, EV 14,790 less PV 16,351 (negative); also the November variance at completion, 18,400 less 19,961 (negative)"
  - "1,300: cost variance in December in €k, EV 15,383 less AC 16,683 (negative)"
  - "1,630: schedule variance in December in €k, EV 15,383 less PV 17,013 (negative)"
  - "1,556: variance at completion in December in €k, BAC 18,400 less EAC 19,956 (negative)"
  - "80.4%: per cent complete at November, EV 14,790 divided by BAC 18,400"
  - "83.6%: per cent complete at December, EV 15,383 divided by BAC 18,400"
  - "593: earned value added in December in €k, 15,383 less 14,790"
  - "662: planned value added in December in €k, 17,013 less 16,351"
  - "638: actual cost added in December in €k, 16,683 less 16,045"
  - "3,017: work remaining in €k, BAC 18,400 less EV 15,383"
  - "1,717: budget remaining in €k, BAC 18,400 less AC 16,683"
  - "1,150 person-days: time of business experts and testers diverted to the storm desk and claims backlog from February to April 2025, timesheets"
  - "4,140: motor policy records failing validation in mock load 3 (October 2025), migration reconciliation report"
  - "2.0%: 4,140 of 206,500 motor policies"
  - "0.2%: household policy records failing validation in mock load 3"
  - "0.1%: the exception rate the cut-over criteria allow for each portfolio"
  - "40,000: test quotes in the rating parity test of November 2025"
  - "96.8%: share of the 40,000 test quotes priced within €1 of the legacy system"
  - "99.5%: the parity target for go-live"
  - "€1: the parity tolerance per quote"
  - "212: open defects at the end of system integration testing cycle 2, test management tool, 13 December 2025"
  - "€1.15m: Tessellate's annual subscription charge from go-live, the contract's schedule of charges"
---

# Project Larch: status report, December 2025

## Summary

- Overall status: **Red** for schedule, **Amber** for cost, **Amber** for scope and quality
- Go-live revised from March 2026 to June 2026; the Steering Committee is asked to approve the re-plan today
- December: CPI 0.92, SPI 0.90; EAC by the index 19,956 (€k) against a budget of 18,400 (€k)
- The programme's own bottom-up estimate is €20.5m: the index does not see the cost of three more months
- Two workstreams are red: motor data migration and the rating engine integration
- Three decisions needed today; one DORA item needs action before go-live

Notes: Good afternoon. December's reporting period closed on 12 December because of the Christmas shutdown, so this pack reflects the position at that date. The short version: the indices have been stable for six months, which means we are slipping at a steady rate, not an accelerating one. That is not good news, but it does mean the forecast is credible. I am asking you to approve June 2026 as the go-live date and to accept that the cost at completion will be about €20.5m, not the €18.4m approved. I would rather tell you that now than in March.

## Scope

- Replace the legacy policy administration system with Tessellate Core Systems Ltd's platform, delivered as software as a service
- Phase 1, in scope for go-live: private motor and household, direct and broker channels; new business, mid-term adjustments, renewals and cancellations; documents and customer communications; finance interfaces
- Our own rating engine stays: Tessellate's platform calls it for every motor and household quote and renewal
- Migration of all in-force motor and household policies: 206,500 motor and 171,200 household
- Phase 2, outside this budget: commercial property, SME liability and marine cargo, from 2027
- Programme started April 2024; budget at completion 18,400 (€k)

Notes: Scope has not changed since the Board approved the business case. I want to be explicit about that, because it means the overrun is about delivery, not about anyone asking for more. The one scope decision we took this year, to keep our own rating engine rather than move pricing into Tessellate's rating module, was taken in 2024 for good reasons: our pricing team owns the models and the Central Bank's differential pricing requirements make one rating path for new business and renewals essential. It is also, as the next slides show, one of the two causes of the delay.

## Status by workstream

| Workstream | Status | Comment |
|---|---|---|
| Product and policy configuration | Amber | Motor and household products built; endorsement wording changes still arriving from Underwriting |
| Rating engine integration | Red | Parity at 96.8% against a target of 99.5%; vendor adapter delivered late |
| Data migration | Red | Motor 2.0% of records failing validation; household 0.2% |
| Documents and customer communications | Amber | Templates built; merged-output sample check designed into every print run |
| Finance and ledger interfaces | Green | Premium and commission postings reconciled in testing |
| Broker integration | Amber | Two of the largest brokers' systems tested; others in January |
| Testing | Amber | System integration testing cycle 2 closed with 212 open defects, none blocking |
| Business readiness and training | Amber | Training moved to April and May, after user acceptance testing |
| Security, resilience and DORA | Amber | Contract addendum for DORA terms not yet signed |
| Legacy decommissioning | Green | Not started, as planned |

Notes: Two reds, both of which are on the critical path. I have put the documents workstream at amber deliberately. After the misdirected renewal notices in June, we designed a sample check of merged output into every print run the new system produces, so that someone compares real pages with the policy record before release. It works in testing; I will not call the workstream green until it has worked in a live renewal month.

## Earned value: November and December

| Measure (€k unless stated) | November 2025 | December 2025 |
|---|---|---|
| Planned value (PV) | 16,351 | 17,013 |
| Earned value (EV) | 14,790 | 15,383 |
| Actual cost (AC) | 16,045 | 16,683 |
| Cost performance index (CPI) | 0.92 | 0.92 |
| Schedule performance index (SPI) | 0.90 | 0.90 |
| Estimate at completion (EAC) | 19,961 | 19,956 |
| Budget at completion (BAC) | 18,400 | 18,400 |

Notes: EV is measured on completed work packages, with partly complete packages credited only at agreed milestones, so it is conservative. The EAC is BAC divided by the cumulative CPI, which is the standard independent forecast and assumes we keep spending at today's efficiency on the remaining work. In December we earned 593 of work against 662 planned, and spent 638 to do it.

## What the indices tell us

- Per cent complete: 80.4% in November, 83.6% in December
- Cost variance in December: minus 1,300 (€k); schedule variance: minus 1,630 (€k)
- Variance at completion by the index: minus 1,556 (€k)
- Work remaining 3,017 (€k); budget remaining 1,717 (€k): to finish on budget we would need a CPI of 1.76 on the remaining work, which is not credible
- The index-based EAC assumes the remaining work finishes on the original timetable; it does not include the cost of extending the team for three months
- Bottom-up EAC: 19,956 plus 544 (€k) of extension cost, about 20,500 (€k), €20.5m; an overrun of €2.1m, 11.4% of budget

Notes: Both indices have sat at 0.92 and 0.90 or 0.91 since June. A stable CPI is usually a reliable predictor, and I trust the index for the remaining work. What the index cannot know is that the end date has moved: three more months of the core team and the vendor's delivery team cost 544 that no work package has yet earned. That is why I am presenting the higher figure as the forecast and the index as a cross-check.

## Why cost and schedule slipped

- **Motor data migration.** Legacy motor records hold twenty years of drivers, vehicles, no-claims history and mid-term changes, much of it in free text; data quality was worse than the 2024 assessment found
- **Rating engine integration.** Tessellate's adapter to our rating engine arrived ten weeks late, and its mapping of rating factors and levies has needed rework to reach parity
- **People diverted to Storm Fennick.** From February to April business experts from Claims and Underwriting, and testers from IT, gave 1,150 person-days to the storm desk and the claims backlog; user acceptance testing design stopped for most of that time
- **The Cork restructuring.** In September and October, claims experts were again needed for the new team design and training; a smaller effect

Notes: I would not change the storm decision. Customers with storm damage came first, and the Steering Committee agreed that at the time. But it is the single largest cause of the schedule slip, and it shows in the SPI falling from 0.94 to 0.91 between January and June. The migration and rating problems are the ones that matter for go-live, because they are not yet solved.

## Data migration: motor

- Mock load 3 (October 2025): 4,140 of 206,500 motor policies failed validation, 2.0%; household 0.2%
- Main failures: driver records without dates of birth or licence details; vehicles with registrations that do not match the national format; no-claims history that cannot be traced to a prior policy
- Cut-over criterion: at most 0.1% of records failing, each with a known fix
- Plan: data cleansing in the legacy system by a joint Underwriting and IT team from January; mock load 4 in February; dress rehearsal in May
- Shane Mullarkey, Data Governance Lead, owns the validation rules; failures that change premium go to Pricing

Notes: Most of the failing records are not wrong in a way that harms customers today; they are incomplete in ways the old system tolerated and the new one, rightly, does not. Some need the customer to tell us something, which means contact at renewal. Every cleansing fix that would change a customer's premium is reviewed by Pricing first, because we must not reprice a renewing customer by accident.

## Rating engine integration

- Parity test, November 2025: 40,000 test quotes; 96.8% priced within €1 of the legacy system; target 99.5%
- Main differences: rounding of the government levy, the order in which discounts apply, and two factors mapped to the wrong field
- Tessellate has committed a fix release for January; a second parity run follows in February
- Response times under peak load are within target in testing; a full-volume test is planned for March

Notes: Premium parity matters for two reasons. Customers should not see their premium change because we changed system. And the differential pricing rules mean that a renewing customer cannot be charged more than an equivalent new customer through the same channel; if the two systems priced differently during transition, we could breach that without anyone intending it. That is why I am recommending a single cut-over on the next slide.

## Revised go-live plan

| Milestone | Original date | Revised date |
|---|---|---|
| Rating fix release | October 2025 | January 2026 |
| Mock load 4 | December 2025 | February 2026 |
| User acceptance testing complete | January 2026 | April 2026 |
| Training | February 2026 | April and May 2026 |
| Dress rehearsal | February 2026 | May 2026 |
| Go-live: motor and household, single cut-over | March 2026 | June 2026 |
| Hypercare ends | May 2026 | August 2026 |

Notes: I considered a phased alternative: household and new motor business in June, existing motor policies moving at renewal over the following year. It lowers migration risk, but it means a year of renewals priced in one system and new business in another, which is exactly the pricing risk I described. It also means running two systems for a year. My recommendation is the single cut-over, with a go or no-go decision at the end of the dress rehearsal in May against the migration and parity criteria. If the criteria are not met, I will come back to this Committee in May with the options rather than a date.

## Risks

| Risk | Rating | Response | Owner |
|---|---|---|---|
| Motor migration does not reach 0.1% by the dress rehearsal | High | Cleansing team from January; weekly exception reporting | Shane Mullarkey |
| Rating parity not reached | High | Fix release in January; second parity run; Pricing sign-off of every difference | Dr Yusuf Adeyemi, Head of Pricing |
| June cut-over falls in a heavy renewal month | Medium | Cut-over over a weekend; renewal notices for July produced in the legacy system | Saoirse Quigley |
| Key people pulled away again, by a catastrophe or other change | Medium | Named backfill for business experts; Steering Committee to protect them | Tomás Brannock |
| DORA contract terms not agreed before go-live | Medium | Addendum with Tessellate's legal team; escalation path agreed | Tomás Brannock |
| Staff fatigue in Cork claims during testing and training | Medium | Training after acceptance testing; coordination with the People team | Gráinne Hollis, Chief People Officer |

Notes: The last risk is a people risk, not a technical one. The Cork claims team has had the storm and a restructuring in one year, and the engagement survey shows it. Testing and training will ask more of them in the spring. I have agreed with Gráinne Hollis and Michelle Kearns that we will schedule around their workload, not the other way round.

## Decisions needed

1. Approve the revised go-live date of June 2026 and the re-baselined schedule
2. Approve an increase in the budget at completion from €18.4m to €20.5m, for recommendation to the Executive Committee and the Board in January
3. Approve the single cut-over approach, with a go or no-go decision after the dress rehearsal in May
4. Note the DORA register entry and agree that go-live will not proceed until the contract addendum is signed

Notes: The second decision is the hard one. The Board approved €18.4m and was told in the autumn that the programme was running over. It should now be told the size of it. I would rather ask once for a figure I believe in than twice for figures I do not.

## DORA register of information: Tessellate Core Systems Ltd

| Field | Entry |
|---|---|
| Contractual arrangement | KM-ICT-2024-007, master subscription and services agreement, signed April 2024 |
| ICT third-party service provider | Tessellate Core Systems Ltd; LEI KM00IE4TCS7LR9CH2Q37; Ireland |
| ICT service | Policy administration platform, software as a service, with implementation and support services |
| Function supported | Policy administration for private motor and household: quoting, binding, renewal, documents |
| Critical or important function | Yes from go-live; recorded as not yet supporting a live function in the 2025 submission |
| Data | Policyholders' personal data; stored and processed in the EU (primary site Ireland, secondary site the Netherlands) |
| Subcontractors | Cloud hosting provider in the EU, recorded as a subcontractor effectively underpinning the service |
| Substitutability | Difficult: replacement would take more than a year |
| Exit plan | Draft; to be completed and tested before go-live |
| Annual expense | €1.15m subscription from go-live |
| Governing law | Ireland |
| Contract terms under DORA | Addendum covering incident notification, access and audit rights, exit assistance and termination rights: under negotiation |
| Last risk assessment | November 2025 |

Notes: DORA requires us to keep this register for every ICT third-party arrangement and, for providers supporting critical or important functions, to have specific terms in the contract: service levels, notification of incidents, our right to audit, termination rights and exit assistance among them. When the contract was signed in 2024 these were not all in it. Tessellate has accepted the principle; the wording is with their lawyers. I do not think we should go live on a platform that will run our two largest portfolios without those terms, and I am asking the Committee to make that a condition.
