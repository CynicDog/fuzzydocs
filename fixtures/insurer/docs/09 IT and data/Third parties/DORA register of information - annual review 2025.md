---
title: DORA register of information: annual review summary 2025
path: 09 IT and data/Third parties/DORA register of information - annual review 2025.docx
render: docx
author: Tomás Brannock, Chief Information Officer
date: 2025-04-10
audience: Executive Committee and the Risk Committee (chair: Ruth Okafor-Byrne)
numbers:
  - "34: contractual arrangements for ICT services in the register at 31 March 2025, the register itself"
  - "21: ICT third-party service providers in the register at 31 March 2025"
  - "13: arrangements supporting a critical or important function, the register"
  - "€4.3m: the annual expense of all 34 arrangements, accounts payable for 2024 and contracted charges for 2025"
  - "€1.15m: Tessellate Core Systems Ltd's annual subscription from go-live, the contract's schedule of charges"
  - "€0.29m: Ballast Data Services Ltd's annual charge, its 2025 order form"
  - "€0.62m: Ardmore Data Centres Ltd's annual charge for colocation and remote hands"
  - "€0.48m: Skelligs Cloud Services Ltd's annual charge for the lakehouse and mart platform, 2024 consumption"
  - "€0.21m: Tolka Contact Systems Ltd's annual charge for the cloud contact centre"
  - "€0.35m: Halberd Claims Software Ltd's annual licence and support charge for the claims system"
  - "€0.18m: Portmagee Security Operations Ltd's annual charge for managed detection and response"
  - "€0.14m: Rijnmond Cargo Systems B.V.'s annual subscription for the marine cargo system"
  - "30 minutes: Ballast's contracted response to a priority 1 call"
  - "120 hours: IT and Procurement time to build the first register, from timesheets"
  - "5.8%: marine cargo's share of 2024 Gross Written Premium, €16,999,000 of €292,994,001"
---

# DORA register of information: annual review summary 2025

**From:** Tomás Brannock, Chief Information Officer. **To:** the Executive Committee and the Risk Committee. **Date:** 10 April 2025. **Prepared with:** Shane Mullarkey, Data Governance Lead, who maintains the register, and Rory Feeney, Compliance Manager (Prudential and Governance).

## 1. Summary

The Digital Operational Resilience Act (Regulation (EU) 2022/2554) has applied since 17 January 2025. Among much else, it requires us to keep a register of information on every contractual arrangement under which a third party provides us with ICT services, to report it to the Central Bank of Ireland when asked, and to review it at least once a year. This is the first review of our first register. We submitted the register to the Central Bank on 3 April 2025, within the deadline it set for this year's collection.

At 31 March 2025 the register holds 34 arrangements with 21 providers, at an annual expense of about €4.3m. Thirteen arrangements support a function we have assessed as critical or important. The register is complete as a list. It is not yet complete as a picture of our dependence, and the review found three gaps I want the Committee to know about:

1. **Contract terms.** Only two of the thirteen arrangements supporting critical or important functions contain all the terms DORA requires. The rest were signed before the Regulation and need amendment. The most significant is our largest new contract, with Tessellate Core Systems Ltd for Project Larch.
2. **Exit strategies.** DORA expects a documented and tested exit strategy for each provider supporting a critical or important function. We have documented two and tested none.
3. **Subcontracting chains.** The register must show subcontractors that effectively underpin critical services. Four providers have not yet told us who theirs are.

None of these makes us non-compliant with the duty to keep the register. All three would weaken our position in an outage or an exit. The actions in section 7 close them by the end of March 2026.

## 2. What the Regulation asks of us

In outline, DORA asks a financial entity to manage ICT third-party risk as part of its ICT risk framework: to assess risk before contracting, to keep the register at entity level, to report new arrangements for critical or important functions, to include specified terms in every ICT contract and further terms where a critical or important function is supported, and to have exit strategies for those providers. The Commission's implementing technical standards set the register's templates, which link each arrangement to the entity, the provider, the functions supported, the ICT services, the data involved, and any subcontractors in the chain.

We have kept to the templates and their identifiers. Each provider is identified by its LEI where it has one; six do not, and we have recorded their company registration numbers and asked them to obtain an LEI.

## 3. How we built and reviewed it

Shane Mullarkey's team took every supplier paid by Accounts Payable in 2024 and the first quarter of 2025, every software licence in the IT asset register and every contract in the Procurement contract file, and asked of each whether it provides an ICT service: a digital or data service provided through ICT systems, on an ongoing basis, including hardware support. The first build took about 120 hours of IT and Procurement time. For this review we then:

- confirmed each provider's legal entity, LEI and country with the provider;
- assessed, with each business owner, which of the company's functions each service supports, and whether the function is critical or important;
- read each contract for critical or important functions against the DORA terms, with Rory Feeney for Compliance;
- asked providers for their subcontractors.

## 4. The arrangements supporting critical or important functions

We treat as critical or important: policy administration (quoting, binding, renewal and documents for motor and household), claims handling and payment, financial and regulatory reporting, the customer and broker contact channels, and the security of the systems that support them. The main arrangements:

| Provider | Contract | ICT service | Function supported | Critical or important | DORA terms | Exit strategy | Annual expense |
|---|---|---|---|---|---|---|---|
| Tessellate Core Systems Ltd (LEI KM00IE4TCS7LR9CH2Q37) | KM-ICT-2024-007 | Policy administration platform as a service, with implementation and support | Motor and household policy administration | Not yet: no live function until go-live, planned for March 2026; critical from then | Incomplete: incident notification, access and audit, exit assistance and termination rights missing | Not documented | €1.15m from go-live |
| Ballast Data Services Ltd | KM-ICT-2021-004 | Db2 database administration and out-of-hours support for KMPAS01 and KMCLM01 | Policy administration; claims | Yes | Incomplete: no audit right, incident notification not timed | Not documented | €0.29m |
| Ardmore Data Centres Ltd | KM-ICT-2019-002 | Colocation for the Dublin servers (KMPAS01, KMCLM01, KMFIN01, KMHR01) and remote hands | All functions hosted on those servers | Yes | Complete since the 2024 renewal | Documented, not tested | €0.62m |
| Skelligs Cloud Services Ltd | KM-ICT-2023-011 | EU cloud platform for the lakehouse (KMDW01) and the claims and policy mart (KMMART01) | Financial and regulatory reporting; actuarial | Yes | Complete: standard cloud terms with a financial services addendum | Documented, not tested | €0.48m |
| Tolka Contact Systems Ltd | KM-ICT-2022-006 | Cloud contact centre telephony for Dublin and Cork | Customer contact; claims notification | Yes | Incomplete: no exit assistance | Not documented | €0.21m |
| Halberd Claims Software Ltd | KM-ICT-2018-001 | Licence, maintenance and support of the claims application on KMCLM01 | Claims handling and payment | Yes | Incomplete: audit and termination rights | Not documented | €0.35m |
| Portmagee Security Operations Ltd | KM-ICT-2024-003 | Managed detection and response, around the clock | Security of all critical systems | Yes | Incomplete: subcontracting conditions | Not documented | €0.18m |
| Rijnmond Cargo Systems B.V. | KM-ICT-2022-009 | Marine cargo policy and bordereau system for the Netherlands branch | Marine cargo administration | No, on our assessment (section 5) | Not required at this level | Not required | €0.14m |

The other arrangements (finance system support, the HR and payroll software, the workplace email and collaboration suite, network carriers, end-user devices) are in the register at the same level of detail and are summarised in the appendix held by Shane Mullarkey.

## 5. Judgements in the review

### 5.1 Tessellate Core Systems Ltd

Tessellate does not yet support a live function. The register records the arrangement, the services in build, and that it will support a critical function from go-live. That is the right entry for 2025, but the contract is the weakest of our new arrangements against DORA: it was signed in April 2024, before the Regulation's terms were settled in our templates, and lacks the incident notification, access and audit, exit assistance and termination terms the Regulation expects for a critical function. Tessellate's platform also runs on a cloud hosting provider in the EU that effectively underpins the service and must appear in the register as a subcontractor; Tessellate has named it, but not yet the services it provides or where our data will be held.

My view is that we must have a DORA addendum signed before go-live, and I will ask the Project Larch Steering Committee to make that a condition. Saoirse Quigley, Programme Director, agrees; Tessellate has accepted the principle and we will send our draft this month. It is better negotiated now, while Tessellate wants the go-live as much as we do, than after.

### 5.2 Ballast Data Services Ltd

Ballast supports the two Db2 systems that hold our policies and our claims, mostly out of hours. Its contract promises a response to a priority 1 call within 30 minutes. That promise has not been tested since 2023, and its out-of-hours line is shared with its other clients. We depend on Ballast most on batch nights and at month end, exactly when our own DBAs are off shift. I have asked Fintan Cregan, Head of IT Operations, to test the response unannounced this quarter and to agree a named on-call engineer for month-end nights.

Substitution is possible but not quick: other firms support Db2, but learning our systems would take months. With KMPAS01 due to be retired after Larch, the realistic exit strategy is to keep Ballast and strengthen the contract until then.

### 5.3 Concentration

Four of our seven database servers sit in one colocation facility run by Ardmore Data Centres Ltd. The secondary site is our own Dublin office server room, which holds replicas of KMPAS01 and KMCLM01 but not of the finance or HR systems. That is a concentration on one provider and one building, not a breach of anything, but it belongs in the ORSA's operational risk scenarios.

### 5.4 Rijnmond Cargo Systems B.V.

The Netherlands branch's marine cargo system supports a line that was 5.8% of our Gross Written Premium in 2024 and can be run from bordereaux and spreadsheets for weeks if the system fails. Joost Verhagen, Country Manager, and I assessed it as not critical or important. We will revisit this if the branch's book grows or if the system starts to hold accumulation data the underwriters rely on day to day.

### 5.5 Providers we left out

We considered and excluded suppliers that touch our data but do not provide an ICT service. The one that took most thought was Lettergrove Mailing Services Ltd, which prints and posts our renewal notices and other customer letters. Lettergrove receives a data file from us every month over our own secure file transfer server, merges it with our templates on its own equipment, and posts the result. Its service is print and post. It provides us with no digital or data service through ICT systems: we do not use its systems and it does not run ours. We have therefore not entered it in the DORA register. It remains in the outsourcing register, and its data processing agreement under the GDPR governs how it handles our customers' data. Rory Feeney agrees with this reading. I note it here because the line between a print supplier and a data processor is not always where the contract says, and the Risk Committee may want it kept under review.

## 6. Gaps found, in order of importance

| Gap | Arrangements affected | Why it matters |
|---|---|---|
| DORA contractual terms missing or incomplete | 11 of the 13 critical or important arrangements | Without audit, notification and exit terms we cannot oversee the provider or leave it in good order |
| No tested exit strategy | All 13; documented for two | An exit we have never rehearsed will take longer and cost more than we think, and may not be possible at all in a crisis |
| Subcontracting chains incomplete | Four providers, including Tessellate | We cannot assess concentration or location of data without them |
| Provider LEIs | Six providers | A reporting quality point; the register is accepted without them but should carry them |
| Ownership of the register | All | The register was built as a project; it needs to be kept current as contracts change, by a named owner |

## 7. Actions

| No. | Action | Owner | Due |
|---|---|---|---|
| 1 | Send the DORA addendum to Tessellate; make its signature a condition of Larch go-live, through the Steering Committee | Tomás Brannock, with Saoirse Quigley | Draft 2025-04-30; signed before go-live |
| 2 | Amend the other ten contracts with incomplete terms, starting with Ballast, Halberd and Tolka, at renewal or by side letter | Procurement lead, with Rory Feeney | 2025-12-31 |
| 3 | Test Ballast's out-of-hours response unannounced; agree a named engineer for month-end and renewal batch nights | Fintan Cregan, Head of IT Operations | 2025-06-30 |
| 4 | Document exit strategies for all critical or important arrangements, with a desk test of the two most critical (Ardmore and Halberd) | Shane Mullarkey | 2026-03-31 |
| 5 | Obtain subcontracting chains from the four providers outstanding | Shane Mullarkey | 2025-06-30 |
| 6 | Make the register a controlled record: every new or changed ICT contract updates it before signature, as a step in the Procurement procedure | Procurement lead | 2025-05-31 |
| 7 | Add the concentration at Ardmore to the operational risk scenarios for the ORSA | Marieke van Dalen, Chief Risk Officer | 2025-07-31 |
| 8 | Next annual review, and a report to this Committee | Tomás Brannock | 2026-04-30 |

## 8. For the Committee

I ask the Executive Committee and the Risk Committee to note the register and its submission, to support the condition on the Tessellate addendum, and to note that the dependency on ICT third parties is an operational risk we will carry at the edge of appetite until the exit strategies and contract terms are in place. I would rather report it so now than discover it in an incident.

Tomás Brannock
Chief Information Officer
tomas.brannock@kestrelmoor.example
