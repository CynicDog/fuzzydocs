# Kestrelmoor Insurance DAC: the world

A fictional Irish non-life insurer, for an English enterprise corpus. Everything here is invented: the company, its
people, its customers, brokers, reinsurers, its storm and every number. Identifiers are valid under their standards but
belong to nobody (see "Identifiers"). Laws, regulators, standards and real places are named as they are, because the
documents are written to comply with them.

This file is the world's charter: who the company is, what it sells, how it is organised and what happened in 2025. It
holds no figures a document may quote. Every number in a document comes from `world/facts.json` (its `narrative`
holds what the company decided and recorded apart from the books: meeting dates, the breach, the fraud ring), written by the
simulation (`tools/fixtures/insurer/simulate.mjs`), which keeps the books: policies, claims, reinsurance, payments and
the general ledger, from which the IFRS 17 statements and the Solvency II templates are drawn. A checker
(`tools/fixtures/insurer/check.mjs`) holds every figure in every document to those facts.

## The company

| | |
|---|---|
| Legal name | Kestrelmoor Insurance DAC (a designated activity company under the Companies Act 2014) |
| Authorisation | Non-life insurance undertaking under the European Union (Insurance and Reinsurance) Regulations 2015, supervised by the Central Bank of Ireland |
| Registered office | 4 Gannet Quay, Dublin 2, Ireland |
| Branch | Kestrelmoor Insurance DAC, Netherlands branch: Maaskade 211, 3071 Rotterdam (UN/LOCODE NLRTM) |
| Offices | Dublin (head office, underwriting, finance, actuarial, IT), Cork (claims centre), Rotterdam (branch) |
| Financial year | Calendar year; the corpus covers FY2025, with claims history from accident year 2021 |
| Reporting | IFRS 17 (premium allocation approach for all portfolios); Solvency II standard formula |
| Owner | Kestrelmoor Holdings Limited (100%), itself owned by a fictional mutual and private-equity consortium |
| Web and mail | kestrelmoor.example (RFC 2606 reserved domain) |

## What it sells

Five portfolios, each a Solvency II line of business (Delegated Regulation (EU) 2015/35, Annex I) and an IFRS 17
portfolio. Annual policies, renewed each year.

| Portfolio | Solvency II line of business | Customers | Channel | Where |
|---|---|---|---|---|
| Private motor | 4 Motor vehicle liability; 5 Other motor | Households | Direct (web, phone) and brokers | Ireland |
| Household | 7 Fire and other damage to property | Households | Direct and brokers | Ireland |
| Commercial property | 7 Fire and other damage to property | SMEs, landlords, light industry | Brokers | Ireland and the Netherlands |
| SME liability | 8 General liability | SMEs (public, products and employers' liability) | Brokers | Ireland |
| Marine cargo | 6 Marine, aviation and transport | Shippers, freight forwarders | Brokers | Netherlands branch |

Household and private motor are priced by the company's own rating engine; commercial lines are underwritten by
underwriters within an authority matrix, with referrals above authority to the Chief Underwriting Officer.

## How it is organised

Board: a non-executive chair, three independent non-executive directors, one shareholder non-executive director, the
CEO and the CFO. Committees: Audit, Risk, Remuneration and Nomination, Investment.

| Function | Head | Reports to |
|---|---|---|
| Chief Executive Officer | Siobhán Ferriter | Board |
| Chief Financial Officer | Declan Moynihan | CEO |
| Chief Underwriting Officer | Aoife Carrabine | CEO |
| Chief Claims Officer | Ronan Tierney | CEO |
| Chief Risk Officer (Risk Management Function) | Marieke van Dalen | CEO; Risk Committee |
| Head of Actuarial Function | Dr Padraig Lennon | CFO; Audit Committee |
| Chief Information Officer | Tomás Brannock | CEO |
| Chief People Officer | Gráinne Hollis | CEO |
| Head of Compliance (Compliance Function) | Eimear Gaskin | CEO; Audit Committee |
| Head of Internal Audit (Internal Audit Function) | Colm Ashby | Audit Committee chair |
| Data Protection Officer | Nuala Freyne | Head of Compliance |
| Country Manager, Netherlands branch | Joost Verhagen | CEO |
| Head of Reinsurance | Fergal Dunleavy | CFO |
| Head of Special Investigations Unit | Ciarán Mulready | Chief Claims Officer |
| Programme Director, Project Larch | Saoirse Quigley | CIO |

Others the documents meet: Orla Kinsella (Company Secretary), Brian Treacy (Financial Controller), Dr Yusuf Adeyemi
(Head of Pricing), Michelle Kearns (Claims Operations Manager, Cork), Niall Rafferty (Underwriting Manager, Commercial
Property), Kevin Lally (Head of Distribution), Annelies Bosch (Head of Marine Cargo, Rotterdam), Deirdre Folan (Head of
Financial Reporting), Shane Mullarkey (Data Governance Lead).

Board: Helen Achterberg (chair), Michael Darragh (INED, chair of Audit), Ruth Okafor-Byrne (INED, chair of Risk),
Pieter Smallegange (INED, chair of Remuneration), Laurence Fitzgibbon (shareholder NED).

All names are invented. Staff emails are firstname.lastname@kestrelmoor.example.

## Reinsurance programme, 1 January 2025

Placed with fictional reinsurers of credit quality step 1 or 2 (Solvency II, Article 109a of Directive 2009/138/EC):
Halvard Re SE, Northcote Reinsurance Ltd, Cairnmore Re AG and Vantaa Mutual Re. Limits and retentions are in
`facts.json` (`reinsurance.programme`). In outline:

- **Property catastrophe excess of loss**, three layers, one reinstatement at 100% additional premium, on household and
  commercial property, any one event (72-hour hours clause for windstorm).
- **Property per-risk excess of loss** on commercial property.
- **Motor excess of loss**, unlimited top layer (Irish motor third-party injury cover is unlimited).
- **Liability excess of loss** on SME liability.
- **Marine cargo quota share** for the Netherlands branch.

## What happened in 2025

The corpus is the record of these events, each seen by the people it touched:

1. **January: reinsurance renewal.** Catastrophe rates rise; the retention on the catastrophe programme is raised.
2. **3–4 February: Storm Fennick.** A windstorm crosses the west and south of Ireland. Household and commercial property
   claims surge; the Cork claims centre opens a storm desk. The gross loss estimate moves through the year (see
   `facts.json`, `events.storm_fennick.estimates`) and the catastrophe programme pays a recovery, with a reinstatement
   premium. The Board meets in extraordinary session in February. The storm takes several points off the solvency
   ratio and is the main subject of the ORSA.
3. **March–June: motor claims inflation.** Repair costs and the frequency of damage claims rise. The motor pricing
   review recommends a rate increase effective 1 July.
4. **April: staged-accident ring.** The Special Investigations Unit links fourteen motor claims to one organised ring;
   the claims are declined and referred to An Garda Síochána.
5. **June: personal data breach.** A batch of renewal notices is sent to the wrong addresses by a print-mail supplier.
   The DPO notifies the Data Protection Commission within 72 hours (GDPR Article 33) and informs the affected customers
   (Article 34).
6. **August: container fire, Port of Rotterdam.** A fire in a container stack damages cargo insured by the Netherlands
   branch. One large marine cargo loss, shared with the quota share reinsurers.
7. **All year: Project Larch.** The replacement of the policy administration system runs over budget and late; its
   status is reported monthly with earned value.
8. **September: Cork claims restructuring.** Claims handling is reorganised into complexity-based teams; a staff
   consultation runs under the Protection of Employment Act 1977 framework.
9. **December: year-end.** Reserving review, reinsurance renewal for 2026, the 2026 plan and budget, and the FY2025
   results.

## Identifiers

Valid under their standards, owned by nobody:

| Identifier | Standard | How it is kept fictional |
|---|---|---|
| LEI | ISO 17442 (check digits ISO 7064 MOD 97-10) | Issuer prefix `KM00`, which no LOU uses |
| IBAN | ISO 13616 (MOD 97-10) | Bank codes `KMOR` (IE) and `KMRB` (NL), which no bank uses |
| BIC | ISO 9362 | `KMORIE2D`, `KMRBNL2R` style codes for invented banks |
| Policy and claim numbers | The company's own | `KM-` prefixes |
| Vehicle registrations | Irish format | Invented, from county codes of the real format |
| Eircodes and Dutch postcodes | Their formats | Invented addresses on invented streets |
| Telephone numbers | E.164 | From ranges the documents mark as fictional |
| Email and web | RFC 2606 | `kestrelmoor.example` and other `.example` domains |
| Currency, country, dates | ISO 4217, ISO 3166-1, ISO 8601 | Real codes |
| Places | UN/LOCODE | Real codes (IEDUB, IEORK, NLRTM) |
| Units | UN/CEFACT Recommendation 20 | Real codes |

## Documents

Each document is written by one person in the company, for a reader, at a date, in its genre's own structure (a
policy wording by the structure of the Insurance Distribution Directive's IPID, a risk register by ISO 31000, minutes
as minutes). It states only what that person would know at that date. Its front matter says who wrote it, when, for
whom, in what form it is rendered (.docx, .xlsx, .pptx, .pdf, .md, .txt, .csv, .sql, .xml) and which facts it quotes.

## Databases

Seven servers (`tools/fixtures/insurer/databases.mjs`; the schema in `world/registry/schema.json` and
`schema-syscat.csv`, the personal data columns in `world/registry/sensitive.json` and `.csv`):

| Server | Dialect | Holds |
|---|---|---|
| KMPAS01 | Db2 | Legacy policy administration: `PAS` (customers, brokers, policies, covers, motor and property risks, premium transactions), `RTE` (rating factors) |
| LARCH01 | PostgreSQL | Project Larch (Tessellate): `core` (parties, policies, versions, covers, properties), `billing` (direct debit mandates), `migration` (the legacy cross-reference) |
| KMCLM01 | Db2 | Claims: `CLM` (claims, claimants, injuries, reserve movements, payments, recoveries, notes, adjusters, SIU cases and links, complaints) |
| KMFIN01 | T-SQL | Finance: `gl`, `ifrs17`, `sii` (template feeds), `ri` (reinsurers, treaties, shares, recoveries), `inv` (holdings) |
| KMHR01 | T-SQL | HR and payroll: `hr` |
| KMDW01 | Spark | The lakehouse: `silver` (conformed policy, claim, claim financials), `gold` (triangles, large claims, storm event claims, complaints timeliness, IFRS 17 input) |
| KMMART01 | PostgreSQL | The claims and policy mart `claims_mart`, defined by the DDL in `09 IT and data` |

Codes the columns hold:

- Line of business (`LOB_CD`, `portfolio_code`, `line_of_business`): `MOT` private motor, `HHD` household, `COM`
  commercial property, `LIA` SME liability, `MAR` marine cargo. Claim numbers carry them: `KM-MOT-2025-000123`
  (18 characters); policy numbers are `KM-` and the line, the year of first inception and a sequence of five
  (`KM-HHD-21-04417`, 15 characters).
- Branch (`BR_CD`): `IE`, `NL`. Claim status (`CLM_STAT_CD`): `OP` open, `CL` closed, `RO` reopened. Policy status:
  `LV` live, `LP` lapsed, `CN` cancelled. Premium transaction type (`TXN_TYP_CD`): `NB` new business, `RN` renewal,
  `MA` mid-term adjustment, `CN` cancellation. Reserve type (`RSV_TYP_CD`): `IN` indemnity, `EX` expenses.
- Catastrophe events (`EVENT_CD`): `STORM-FENNICK`, `RTM-CONTAINER-FIRE`. Claims teams (`TEAM_CD`): `FST` fast track,
  `COR` core, `CLL` complex and large loss, `LIT` litigation, `STM` the storm desk (February to April 2025).
- Treaties (`treaty_id`): `CAT-2025` (layers 1 to 3), `PRX-2025` (property per risk), `MXL-2025` (motor, layers 1 to
  3), `LXL-2025` (liability), `MQS-2025` (marine quota share).
