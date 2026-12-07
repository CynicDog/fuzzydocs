# Inferred mentions: evaluation report

Written by `node tools/eval/inferred.mjs --books <folder>`; [Term suggestions](07-term-suggestions.md#inferred-mentions) says what is measured and why, [Business terms](05-business-terms.md#inferred-mentions) what the page does. Do not edit by hand.

Corpus: 1381 documents of fixtures/insurer (English and Korean, images not read). Dictionary: the built-in one, 758 terms. IT meta: the Kestrelmoor schema's 20 standard words.

### Recall: held-out synonyms

873 synonyms held out (757 written like an abbreviation, 116 like a typo); 222 of them are written in the folder (as a word of its index or a column header), and only those can come back.

| held-out synonyms written in the folder | n | form found | with a context | shown (held-out τ) | shown (shipped weights) |
| --- | ---: | ---: | ---: | ---: | ---: |
| abbreviation-like | 203 | 59.6% | 41.4% | 38.9% | 38.4% |
| typo-like | 19 | 5.3% | 5.3% | 5.3% | 5.3% |
| all | 222 | 55.0% | 38.3% | 36.0% | 35.6% |

Held-out synonyms written in the folder that were not found as a form (the rules do not make them):

`party_id` (Party), `birthday` (Birth Date), `telephone` (Telephone Number), `postcode` (Postal Code), `enquiry` (Lead), `chnl_cd` (Sales Channel), `incoterm` (Incoterms Code), `incoterms` (Incoterms Code), `rop` (Reorder Point), `ageing` (Aging Bucket), `basic pay` (Base Salary), `dt` (Date), `ts` (Timestamp), `mon` (Month), `country` (Country Code), `city_nm` (City), `id` (Identifier), `desc` (Description), `ref` (Document Number), `ifrs_line` (Financial Statement Line), `cr` (Credit Amount), `accrual` (Accrual Basis), `amortisation` (Amortization), `actuals` (Actual Amount), `fvoci` (Fair Value Through Other Comprehensive Income), `group_id` (Group of Contracts Identifier), `deferred_acquisition` (Insurance Acquisition Cash Flows), `market_value_eur` (Market Value), `identified_staff_flag` (Identified Staff Indicator), `policyholder_party_id` (Policyholder), `term_seq` (Policy Term Sequence), `version_no` (Policy Version Number), `br_cd` (Branch Code), `rn` (Renewal), `lapse` (Policy Lapse), `cvr_typ_cd` (Motor Cover Type), `si_amt` (Sum Insured), `bldg_si_amt` (Buildings Sum Insured), `cnts_si_amt` (Contents Sum Insured), `bi_si_amt` (Business Interruption Sum Insured)

### Recall: injected typos

160 terms given a one-edit typo of their longest word in one or two documents (seeded; 13 typos change the first letter, 27 touch only the last two letters: both are left out by the rules on purpose).

| injected typos | n | form found | with a context | shown (held-out τ) | shown (shipped weights) |
| --- | ---: | ---: | ---: | ---: | ---: |
| all | 160 | 72.5% | 62.5% | 62.5% | 62.5% |
| first letter and the last two kept | 120 | 94.2% | 80.8% | 80.8% | 80.8% |

### Precision and the threshold

Candidates with a context, the runs together, each (folder, term, form) once: 426; labelled 426 (85 held-out synonyms, 100 injected typos, 49 another term's synonym, 192 by hand: 71 true, 121 false). Unlabelled candidates are left out of the fit and the precision; 0 of them would be shown with the shipped weights.

Out-of-fold (weights fitted on two parts of the dictionary, tested on the third):

| threshold τ | shown | true | precision |
| --- | ---: | ---: | ---: |
| 0.30 | 277 | 249 | 89.9% |
| 0.35 ← | 272 | 249 | 91.5% |
| 0.40 | 266 | 245 | 92.1% |
| 0.45 | 260 | 242 | 93.1% |
| 0.50 | 255 | 239 | 93.7% |
| 0.55 | 252 | 236 | 93.7% |
| 0.60 | 250 | 234 | 93.6% |
| 0.65 | 244 | 229 | 93.9% |
| 0.70 | 235 | 223 | 94.9% |
| 0.75 | 224 | 213 | 95.1% |
| 0.80 | 212 | 203 | 95.8% |
| 0.85 | 204 | 198 | 97.1% |
| 0.90 | 192 | 187 | 97.4% |

Of those shown at the chosen threshold: the insurer folder 248 true of 270 (91.9%), the books 1 of 2.

**Chosen threshold: 0.35**, the lowest whose out-of-fold shown precision is 90.0% or more (20 shown at least). The page ships 0.35; with the shipped weights on all labelled candidates, 271 are shown at it, precision 91.5%.

### Calibration (out-of-fold)

| confidence | candidates | mean confidence | share true |
| --- | ---: | ---: | ---: |
| 0.0–0.2 | 135 | 0.06 | 3.7% |
| 0.2–0.4 | 25 | 0.30 | 24.0% |
| 0.4–0.6 | 16 | 0.49 | 68.8% |
| 0.6–0.8 | 38 | 0.71 | 81.6% |
| 0.8–1.0 | 212 | 0.96 | 95.8% |

### Weights

| feature | fitted on all labelled | shipped |
| --- | ---: | ---: |
| initialism | -1.74 | -1.74 |
| abbreviation | -0.54 | -0.54 |
| truncation | -2.56 | -2.56 |
| standard | 1.28 | 1.28 |
| typo | 1.34 | 1.34 |
| short | -2.74 | -2.74 |
| meaning | 1.09 | 1.09 |
| near | 1.87 | 1.87 |
| subject | 1.16 | 1.16 |
| column | 1.24 | 1.24 |
| places | 0.68 | 0.68 |

The shipped weights are the ones fitted.

### Shown and false (out-of-fold, at τ)

- Identifier: `ientified` (typo, 0.99) — Ientified is identified, not identifier
- Claim Number: `clm_id` (abbreviation, 0.96) — CLM_ID is a surrogate key, not the claim number
- Payment Amount: `pay_amt` (abbreviation, 0.96) — another term's synonym
- Representative Name: `representative_nm` (abbreviation, 0.94) — another term's synonym
- MCR Coverage Ratio: `MCR` (initialism, 0.93) — another term's synonym
- Incurred Claims: `clm_id` (abbreviation, 0.87) — CLM_ID is a claim's key, not incurred claims
- Claimant: `clm` (truncation, 0.84) — another term's synonym
- Solvency Ratio: `SCR` (initialism, 0.84) — another term's synonym
- Notification Date: `rpt_dt` (abbreviation, 0.83) — RPT_DT is the adjuster's report date
- Payment Date: `val_dt` (abbreviation, 0.80) — VAL_DT is the valuation date, not the payment date
- Expiry Date: `exp_dt` (abbreviation, 0.79) — another term's synonym
- Law Enforcement Referral Date: `GRD` (initialism, 0.71) — GRD is a referral outcome, not its date
- Policy Term Sequence: `PTS` (initialism, 0.68) — PTS is an alias of unknown meaning
- Commission Amount: `brk` (truncation, 0.68) — BRK is the broker channel, not commission
- Loss-recovery Component: `LRC` (initialism, 0.67) — another term's synonym
- Complaint: `com` (truncation, 0.63) — COM is the commercial line in a claim number
- Invoice: `inc` (truncation, 0.49) — INC is an incident reference
- Inception Date: `inc` (truncation, 0.49) — INC is an incident reference
- Fiscal Period: `AP` (initialism, 0.45) — another term's synonym
- (books) Customer Churn Rate: `CCR` (initialism, 0.44) — CCR is a grant number
- Risk-free Interest Rate Term Structure: `RFC` (initialism, 0.43) — RFC is a request for comments
- Final Response Date: `FRD` (initialism, 0.38) — FRD is misrepresentation
- Policyholder: `ard` (truncation, 0.37) — ARD is a reference suffix

### Timing

Every term of the dictionary, one after another, in Node: held-out run 5092 ms (6.7 ms a term, the slowest 54 ms); typo run 4177 ms.

### The books: 40 PDF books, 27,055,245 characters

Every term 3288 ms (4.3 ms a term, the slowest 43 ms). Candidates with a context: 47, labelled 47; at τ, out-of-fold: 2 shown, 1 true. Shown with the shipped weights:

- Customer Churn Rate: `CCR` (initialism, 0.48, false) — …Foundation for support provided under grant CCR-9503322. My father, Kenneth Sipser, and…
- Month: `MM` (standard, 0.85, true) — …from pyspark.sql.functions import to_date dateFormat = "yyyy-dd-MM" cleanDateDF = spark . range ( 1 ) . select (…
