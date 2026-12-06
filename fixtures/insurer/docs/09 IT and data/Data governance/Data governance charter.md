---
title: Data governance charter and the data owners
path: 09 IT and data/Data governance/Data governance charter.docx
render: docx
author: Shane Mullarkey, Data Governance Lead
date: 2025-03-03
audience: Executive Committee (sponsor: Tomás Brannock, Chief Information Officer)
facts:
  - narrative.stormDesk.opened
numbers:
  - "78 tables: the tables across the seven servers in the data registry, world/registry/schema.json at 28 February 2025"
  - "77 columns: the columns classified as personal data across the seven servers, the sensitive data register at 28 February 2025"
  - "16: personal data columns on KMPAS01, sensitive data register"
  - "12: personal data columns on LARCH01, sensitive data register"
  - "13: personal data columns on KMCLM01, sensitive data register"
  - "11: personal data columns on KMHR01, sensitive data register"
  - "24: personal data columns on KMMART01, sensitive data register"
  - "22: tables on KMDW01, data registry"
  - "90 days: the longest time a data quality issue rated high may stay open without the owner's written acceptance, this charter's rule"
  - "10 business days: the time within which a steward triages a new data quality issue, this charter's rule"
---

# Data governance charter and the data owners

**Owner:** Shane Mullarkey, Data Governance Lead. **Sponsor:** Tomás Brannock, Chief Information Officer. **For approval by:** the Executive Committee, 3 March 2025. **Review:** annually each March, and when a system is added or retired.

## 1. Why this charter, and why now

Kestrelmoor has always had people who looked after data; it has not had people who answered for it. When a figure in a reserving report, a renewal notice or a Solvency II template is wrong, we can usually find who changed the table, but not who decides what the table should hold, who may use it, or who accepts the risk when it is not good enough. Data quality issues travel between teams until someone with a deadline fixes them by hand.

Storm Fennick has shown the cost in four weeks. Since the storm desk opened on 4 February 2025, the same storm damage has often been reported twice, once by the customer and once by the broker, and registered as two claims, each with its own reserve and sometimes its own adjuster. By the end of February the storm desk had found and merged more than two hundred duplicates by hand. The claims system allowed it because no rule said a claim number may not be issued without a search by risk address, and no one owned the decision to make that a rule. The duplicates flow from the claims system to the lakehouse, to the actuarial triangles and to the event estimate we give our reinsurers. Each team that saw them corrected its own copy.

This charter sets out who owns which data, what owning it means, and how issues are raised and decided. It meets three needs at once: the Solvency II requirement that data used for technical provisions are appropriate, complete and accurate, with internal processes to ensure it (Directive 2009/138/EC, Article 82, and Delegated Regulation (EU) 2015/35, Article 19); the GDPR's accountability principle, which requires us to know where personal data are and to demonstrate that we handle them lawfully; and Project Larch, which will move our policy data to a new platform and needs someone on the business side to say when the migrated data are right.

## 2. Scope

The charter covers all structured data the company holds on its seven database servers, and the reports, extracts and files produced from them. It does not cover documents and email, which fall under the records retention schedule maintained by Nuala Freyne, Data Protection Officer; nor the marine cargo bordereaux held as files by the Netherlands branch, which are added when the branch's data move into the lakehouse.

At 28 February 2025 the data registry lists 78 tables across the seven servers, and the sensitive data register classifies 77 columns as personal data.

## 3. Principles

1. **Every data set has one owner.** An owner is a named senior manager, not a team or a system.
2. **The owner is the business, not IT.** IT runs the servers; the business decides what the data mean and who may use them.
3. **Data are defined once.** A business term (claim, policy, Gross Written Premium, case reserve) has one definition in the business glossary, which every server implements. Where a server cannot, the difference is documented.
4. **Data are fixed at source.** A correction made in a downstream copy is a workaround, not a fix, and is logged as an issue against the source.
5. **Personal data are minimised.** A copy of personal data is made only where the use needs it, and each copy has an owner who can say why.
6. **Quality is measured, not assumed.** Each owner agrees the tests their data must pass and the tolerances, and sees the results.

## 4. Roles

| Role | Who | Accountable for |
|---|---|---|
| Executive sponsor | Tomás Brannock, Chief Information Officer | This charter; resolving disputes between owners; reporting to the Executive Committee |
| Data owner | A named head of function (section 5) | What the data mean, who may use them, the quality standard, accepting residual risk, approving changes to definitions |
| Data steward | Named by the owner, usually a manager in the owner's team | Day-to-day quality: triaging issues, maintaining definitions, answering questions, signing off reconciliations |
| Data custodian | The IT team that runs the server | Security, availability, backups, access provisioning on the owner's approval, technical change |
| Data Governance Lead | Shane Mullarkey | The registry, the glossary, the issue log, the data quality reporting, the Data Governance Forum |
| Data Protection Officer | Nuala Freyne | Advice on lawful basis, minimisation and retention; the record of processing; data protection impact assessments |
| Head of Actuarial Function | Dr Padraig Lennon | The Actuarial Function's assessment of the sufficiency and quality of data for technical provisions |

An owner may delegate stewardship but not ownership. Where data serve several functions, the owner is the function that creates them, and the users' needs are written into the quality standard.

## 5. The data owners

### 5.1 By server

| Server | What it holds | Data owner | Steward | Custodian | Personal data columns |
|---|---|---|---|---|---|
| KMPAS01 (Db2) | Legacy policy administration: `PAS` customers, brokers, policies, covers, motor and property risks, premium transactions | Aoife Carrabine, Chief Underwriting Officer | Underwriting operations manager | IT Operations, with out-of-hours database support from Ballast Data Services Ltd | 16 |
| KMPAS01, `RTE` | Rating factors, by version | Dr Yusuf Adeyemi, Head of Pricing | Pricing analyst lead | IT Operations | 0 |
| LARCH01 (PostgreSQL) | Project Larch (Tessellate): `core`, `billing`, `migration`. In build; holds configuration and test loads only, no live policy | Until go-live: Saoirse Quigley, Programme Director, as custodian and interim steward; Aoife Carrabine signs off migrated policy data; Brian Treacy, Financial Controller, signs off `billing` | Ultan Brereton, Data Migration Lead | Tessellate Core Systems Ltd, with Project Larch | 12 |
| KMCLM01 (Db2) | Claims: claims, claimants, injuries, reserves, payments, recoveries, notes, adjusters | Ronan Tierney, Chief Claims Officer (accountable) | Michelle Kearns, Claims Operations Manager, Cork | IT Operations, with Ballast Data Services Ltd | 13 |
| KMCLM01, `SIU_CASE` and `SIU_LINK` | Special Investigations Unit cases and the links between claims | Ciarán Mulready, Head of Special Investigations Unit | SIU analyst | IT Operations | Included above |
| KMCLM01, `COMPLAINT` | Complaints under the Consumer Protection Code | Eimear Gaskin, Head of Compliance | Compliance analyst | IT Operations | Included above |
| KMFIN01 (T-SQL) | Finance: `gl` general ledger | Brian Treacy, Financial Controller | Finance systems accountant | IT Operations | 0 |
| KMFIN01, `ifrs17` and `sii` | IFRS 17 balances; Solvency II template feeds | Deirdre Folan, Head of Financial Reporting | Regulatory reporting analyst | IT Operations | 0 |
| KMFIN01, `ri` | Reinsurers, treaties, shares, recoveries | Fergal Dunleavy, Head of Reinsurance | Reinsurance accountant | IT Operations | 0 |
| KMFIN01, `inv` | Investment holdings | Declan Moynihan, Chief Financial Officer | Investment accountant | IT Operations | 0 |
| KMHR01 (T-SQL) | HR and payroll | Gráinne Hollis, Chief People Officer | HR systems manager | IT Operations, with restricted administrator access | 11 |
| KMDW01 (Spark) | The lakehouse: `silver` conformed data; `gold` data sets for actuarial, finance and regulatory use | Each `silver` table takes the owner of its source; each `gold` table is owned by its main consumer (for example, triangles, large claims and IFRS 17 input by Dr Padraig Lennon; complaints timeliness by Eimear Gaskin) | Owner's steward, with Priya Raghunathan, Senior Data Engineer | Data and Analytics team (IT) | 1 |
| KMMART01 (PostgreSQL) | The claims and policy mart `claims_mart`, loaded nightly from the lakehouse | Ronan Tierney, with Dr Padraig Lennon as owner of its actuarial use | Michelle Kearns | Data and Analytics team (IT) | 24 |

### 5.2 Points the owners must settle first

**The lakehouse and the mart disagree about personal data.** The mart, which is loaded from the lakehouse's silver layer, has 24 columns classified as personal data: names, dates of birth, addresses, coordinates of insured buildings, vehicle registrations, creditor IBANs on payments, injury indicators and staff identifiers. The lakehouse, across its 22 tables, has one. Both cannot be right. Either the silver layer holds personal data that the register does not classify, which is a gap in our record of processing; or the mart is taking personal data from somewhere other than the silver layer, which is a gap in our lineage. I believe it is the first. Until it is resolved, we cannot say with confidence where our customers' personal data are, and that is the first issue this charter will put to its owners: Ronan Tierney and the Data and Analytics team, with Nuala Freyne.

**The mart may hold more than its users need.** Claims MI and the actuarial team do not need claimants' names or creditor IBANs to produce triangles or ageing reports. Ronan Tierney, as owner, will decide which personal data the mart keeps, with the DPO's advice.

**Project Larch needs business sign-off, not only reconciliation.** The migration team reconciles what it loads against what it extracted. That shows the load worked; it does not show the data are right. Under this charter, migrated policy data are accepted by Aoife Carrabine as owner, on her steward's sign-off of reconciliations and samples, before any mock load is treated as passed.

**Health data sit in claims.** The injury table holds special category data under the GDPR. Access is restricted to claims handlers on the claim, the SIU and the Actuarial Function in aggregated form. Ronan Tierney confirms this list each year.

## 6. How issues are raised and decided

- Anyone may raise a data quality issue in the issue log kept by the Data Governance Lead.
- The steward triages it within 10 business days: is it real, how serious, what caused it, and whose data is the source.
- Issues are rated high (affects a regulatory return, the financial statements, a customer's premium or claim, or personal data), medium (affects internal reporting or a decision) or low.
- The owner decides the fix. A high issue may stay open for at most 90 days without the owner's written acceptance of the risk and a date.
- Where owners disagree, the Data Governance Forum decides; where the Forum cannot, the sponsor does.

The duplicate storm claims are the model case. The issue is rated high, because it affected the event estimate and the reserves. The source is the claims system; the owner is Ronan Tierney. The fix is a mandatory search by policy, risk address, vehicle and email before a claim number is issued, with a weekly duplicate check until the system enforces it. The lakehouse and actuarial copies are corrected by reloading from the corrected source, not by hand.

## 7. Governance and reporting

- **Data Governance Forum.** Monthly, chaired by the Data Governance Lead, attended by the stewards and, quarterly, by the owners. It reviews the issue log, the data quality results and proposed changes to definitions.
- **Executive Committee.** A quarterly data governance report: issues by owner and rating, overdue high issues, and data quality results against tolerances.
- **Audit Committee.** An annual data quality report on the data used for technical provisions, prepared with the Head of Actuarial Function.
- **Internal Audit** may review any part of this charter's operation.

## 8. What I am asking

I ask the Executive Committee to approve this charter; to confirm the owners in section 5, each of whom has agreed their entries; and to ask each owner to name their steward by 31 March 2025. The registry, glossary and issue log already exist. What has been missing is the agreement on who decides. With that, the duplicate claims, the personal data in the mart and the Larch sign-off each have someone to decide them, and a date by which they will.

Shane Mullarkey
Data Governance Lead
shane.mullarkey@kestrelmoor.example
