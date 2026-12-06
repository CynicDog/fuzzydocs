# The standards Kestrelmoor reports under

What the documents may rely on, checked against primary sources on 6 December 2026 (links at the end). Where a point
could not be checked, it says so; documents do not state it.

## Solvency II lines of business (Delegated Regulation (EU) 2015/35, Annex I)

Non-life: 1 Medical expense insurance; 2 Income protection insurance; 3 Workers' compensation insurance; 4 Motor
vehicle liability insurance; 5 Other motor insurance; 6 Marine, aviation and transport insurance; 7 Fire and other
damage to property insurance; 8 General liability insurance; 9 Credit and suretyship insurance; 10 Legal expenses
insurance; 11 Assistance; 12 Miscellaneous financial loss. Lines 13 to 24 are the proportional reinsurance accepted of
lines 1 to 12; 25 to 28 non-proportional reinsurance accepted (26 casualty: lines 4 and 8; 27 marine, aviation and
transport: line 6; 28 property: lines 5, 7 and 9 to 12).

Kestrelmoor writes lines 4, 5, 6, 7 and 8, direct business only.

## Public disclosure (Implementing Regulation (EU) 2023/895)

Applies from 31 December 2023 (it repealed 2015/2452). Amounts in thousands. A solo undertaking discloses S.02.01.02
(balance sheet), S.05.01.02 (premiums, claims and expenses by line of business), S.17.01.02 (non-life technical
provisions), S.23.01.01 (own funds), S.25.01.21 (SCR, standard formula), S.28.01.01 (MCR), among others, in its Solvency
and Financial Condition Report (SFCR). The row and column codes are in `tools/fixtures/insurer/qrt.mjs`. Note that
S.17.01.02's columns are shifted by one against S.05.01.02's (motor vehicle liability is C0040 in S.05.01.02, C0050 in
S.17.01.02). S.05.01.02 excludes premium taxes and levies from written premium (R0110).

## IFRS 17 under the premium allocation approach

- Eligibility: paragraph 53 (coverage of one year or less, or no material difference from the general model).
- Acquisition cash flows may be expensed when incurred for coverage of a year or less (59(a)); Kestrelmoor defers and
  amortises them over coverage. The LIC need not be discounted when paid within a year (59(b)); Kestrelmoor discounts
  all portfolios.
- Insurance revenue: the expected premium receipts allocated by the passage of time (B126).
- The reconciliation (paragraph 100): LRC excluding any loss component; any loss component; LIC as (i) the present
  value of future cash flows and (ii) the risk adjustment for non-financial risk. Its lines: opening; insurance revenue;
  insurance service expenses (incurred claims and other expenses, amortisation of acquisition cash flows, changes that
  relate to past service, losses on onerous groups); investment components; insurance finance income or expenses; cash
  flows (premiums received, acquisition cash flows paid, claims and other expenses paid); closing (103, 105).
- Separate reconciliations for reinsurance contracts held (98).
- In profit or loss (IAS 1 paragraph 82 as amended): insurance revenue; insurance service expenses; income or expenses
  from reinsurance contracts held; insurance finance income or expenses; finance income or expenses from reinsurance
  contracts held. "Net expenses from reinsurance contracts held" is market wording, not the standard's.
- The risk adjustment's confidence level is disclosed (paragraph 119).

## Insurance Product Information Document (Directive (EU) 2016/97, Article 20; Implementing Regulation (EU) 2017/1469)

Titled "Insurance Product Information Document" at the top of the first page; immediately after it the manufacturer's
name, the Member State where it is registered, its regulatory status and authorisation number; immediately below, a
prominent statement that complete pre-contractual and contractual information is given in other documents. Two sides
of A4 (exceptionally three). Headings, in this order: What is this type of insurance? · What is insured? · What is not
insured? · Are there any restrictions on cover? · Where am I covered? · What are my obligations? · When and how do I
pay? · When does the cover start and end? · How do I cancel the contract?

## Taxes and levies on premiums

- Ireland: a 3% levy on the gross premiums of certain non-life insurance (Stamp Duties Consolidation Act 1999, section
  125), not on reinsurance, marine, aviation and transit insurance, among others; collected with the Insurance
  Compensation Fund contribution (Insurance Act 1964, section 6, as amended), which was 2% of gross premiums on Irish
  risks up to 31 December 2025, 1% in 2026.
- The Netherlands: assurantiebelasting at 21% (since 1 January 2013). Whether a cargo risk is exempt was not checked;
  documents do not say.
- Premiums in the books (`facts.json`) exclude levies and taxes.

## Payments and identifiers

- Claims are paid by SEPA credit transfer, files in ISO 20022 pain.001.001.09 (namespace
  `urn:iso:std:iso:20022:tech:xsd:pain.001.001.09`), as the EPC's 2025 implementation guidelines (EPC132-08) use it:
  `PmtMtd` TRF, service level SEPA, charge bearer SLEV, EUR only, debtor and creditor accounts by IBAN.
- IBAN: Irish 22 characters (IEkk BBBB SSSS SSAA AAAA AA), Dutch 18 (NLkk BBBB AAAA AAAA AA); check digits MOD 97-10.
  Real banks' published sample IBANs do not all validate; none is used.
- LEI: 20 characters, the last two check digits (MOD 97-10 on the whole code gives 1).
- No telephone numbers: no fictional range for Ireland was confirmed. Contact is by `kestrelmoor.example` addresses.
- Domains: `.example` and `example.com/.net/.org` are reserved for documentation (RFC 2606, RFC 6761).

## Sources

EUR-Lex: Delegated Regulation (EU) 2015/35; Implementing Regulation (EU) 2023/895; Regulation (EU) 2021/2036 (IFRS 17
as endorsed); Implementing Regulation (EU) 2017/1469; Directive (EU) 2016/97. Revenue (revenue.ie), stamp duty levies;
Central Bank of Ireland, Insurance Compensation Fund and its press release of 3 October 2025; Belastingdienst,
assurantiebelasting tarief; European Payments Council, EPC132-08 SCT C2PSP IG 2025 v1.0; ISO 20022 pain.001.001.09
schema; OASIS UBL 2.1; GLEIF, ISO 17442; Betaalvereniging, Dutch IBAN; RFC 2606; RFC 6761.
