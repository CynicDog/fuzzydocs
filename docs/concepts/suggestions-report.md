# Suggestions: evaluation report

Written by `node tools/eval/suggest.mjs`; docs/concepts/suggestions.md says what is measured and why. Do not edit by hand.

- **Corpus:** fixtures/insurer (drive and docs), 692 documents read by the page's own readers (images not read: no OCR); 551 column names in the folder's tables. The registry: the built-in Kestrelmoor schema, 78 tables, 275 standard columns.
- **Gold:** the built-in dictionaries, Enterprise 289 terms in 43 subjects and 11 subject areas; Insurance 191 terms in 33 subjects and 9 subject areas; Finance and actuarial 218 terms in 22 subjects and 4 subject areas.
- **Protocol:** each term held out of its dictionary (leave one out); the space of meaning made again without a tenth of the dictionary at a time (10 folds), so the held-out term's names are never folded into it. **Cold:** the name only, as the owner types it. **Warm:** name, Korean name, definition and synonyms.
- **Held out:** weights, the calibration and the thresholds fitted on two dictionaries and tested on the third, all three ways; the held-out numbers, pooled over the three, are the headline. The target selective accuracy is 0.8 for a subject and 0.9 for a subject area.
- 0 of 698 terms are alone in their subject: held out, their subject is gone and cannot be found (counted as misses).

## Groups: before and after (held out)

**Before:** the page now, the name's LSA cosine with the mean of each group's terms' names, a chip above 0.2, four at most; it reads the name only, so warm is cold. **After:** the fusion, fitted on the other two dictionaries; the chip shown when its calibrated confidence reaches the threshold fitted on them.

| level | condition | method | top-1 | top-3 | MRR | threshold (E / I / A held out) | coverage | selective accuracy |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| subject | cold | before | 0.461 | 0.685 | 0.602 | cos > 0.2 | 99.0% | 46.6% |
| subject | cold | **after** | **0.619** | **0.798** | **0.725** | 0.55 / 0.50 / 0.50 | **60.5%** | **76.5%** |
| subject | warm | before | 0.461 | 0.685 | 0.602 | cos > 0.2 | 99.0% | 46.6% |
| subject | warm | **after** | **0.756** | **0.908** | **0.841** | 0.55 / 0.50 / 0.50 | **80.8%** | **83.3%** |
| area | cold | before | 0.612 | 0.884 | 0.753 | cos > 0.2 | 99.0% | 61.6% |
| area | cold | **after** | **0.738** | **0.931** | **0.835** | 0.70 / 0.65 / 0.70 | **63.2%** | **84.8%** |
| area | warm | before | 0.612 | 0.884 | 0.753 | cos > 0.2 | 99.0% | 61.6% |
| area | warm | **after** | **0.857** | **0.976** | **0.915** | 0.70 / 0.65 / 0.70 | **78.7%** | **93.3%** |

A subject's coverage and accuracy are of the subject chip; a subject area's, of the best subject area (which the page shows alone when the subject is not sure enough). Before, a subject area is the first chip's.

### Per dictionary, held out

| held out | condition | level | random top-1 / MRR | most frequent top-1 / MRR | before top-1 / MRR | after top-1 / top-3 / MRR | after coverage at selective accuracy |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Enterprise | cold | subject | 0.023 / 0.101 | 0.052 / 0.128 | 0.457 / 0.585 | 0.606 / 0.765 / 0.705 | 66.1% at 79.1% |
| Enterprise | cold | area | 0.091 / 0.275 | 0.187 / 0.367 | 0.574 / 0.712 | 0.685 / 0.869 / 0.792 | 70.2% at 82.3% |
| Enterprise | warm | subject | 0.023 / 0.101 | 0.052 / 0.128 | 0.457 / 0.585 | 0.751 / 0.889 / 0.831 | 77.2% at 84.8% |
| Enterprise | warm | area | 0.091 / 0.275 | 0.187 / 0.367 | 0.574 / 0.712 | 0.824 / 0.958 / 0.892 | 77.9% at 92.4% |
| Insurance | cold | subject | 0.030 / 0.124 | 0.000 / 0.109 | 0.545 / 0.686 | 0.644 / 0.843 / 0.757 | 71.7% at 73.0% |
| Insurance | cold | area | 0.111 / 0.314 | 0.188 / 0.406 | 0.681 / 0.807 | 0.785 / 0.963 / 0.871 | 75.4% at 85.4% |
| Insurance | warm | subject | 0.030 / 0.124 | 0.000 / 0.109 | 0.545 / 0.686 | 0.691 / 0.916 / 0.810 | 92.1% at 72.2% |
| Insurance | warm | area | 0.111 / 0.314 | 0.188 / 0.406 | 0.681 / 0.807 | 0.853 / 0.984 / 0.918 | 87.4% at 89.2% |
| Finance and actuarial | cold | subject | 0.045 / 0.168 | 0.078 / 0.189 | 0.394 / 0.551 | 0.615 / 0.803 / 0.724 | 43.1% at 76.6% |
| Finance and actuarial | cold | area | 0.250 / 0.521 | 0.367 / 0.629 | 0.601 / 0.761 | 0.766 / 0.986 / 0.861 | 43.1% at 89.4% |
| Finance and actuarial | warm | subject | 0.045 / 0.168 | 0.078 / 0.189 | 0.394 / 0.551 | 0.821 / 0.927 / 0.880 | 75.7% at 93.3% |
| Finance and actuarial | warm | area | 0.250 / 0.521 | 0.367 / 0.629 | 0.601 / 0.761 | 0.904 / 0.991 / 0.944 | 72.0% at 98.7% |

### The fits

| held out | words variant | meaning variant | fusion | weights (words, Korean, meaning, tables) | subject areas by | calibration subject [a, b, c] | calibration area | thresholds subject / area | train MRR |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Enterprise | aboutHigh | centroid-all | sum | 1, 0.25, 0.5, 0.25 | max | [-0.86, 1.21, 5.03] | [0.15, -0.04, 7.05] | 0.55 / 0.7 | 0.793 |
| Insurance | aboutHigh | centroid-all | sum | 1, 0.25, 0.5, 0.25 | max | [-1.93, 3.32, 4.57] | [-1.24, 2.37, 6.74] | 0.5 / 0.65 | 0.783 |
| Finance and actuarial | aboutHigh | centroid-all | sum | 1, 0.25, 0.5, 0.25 | max | [-1.8, 2.38, 4.91] | [-1.16, 1.89, 6.02] | 0.5 / 0.7 | 0.774 |

## Each signal alone (all three dictionaries, no fitting)

MRR, and top-1 in brackets, at each level. The words signal's variants: class words (Code, Date, Number, Amount, Rate…) weighed 1 (base), 0.5, 0.2 or 2; definitions left out of the terms' words (noAbout); k nearest terms 1, 3, 7 or 15. The meaning signal's: a group scored by the mean of its terms' vectors (centroid), its nearest term (max) or the mean of its three nearest (top); a term by its name, all its names, or its names and definition.

| signal | cold subject | cold area | warm subject | warm area |
| --- | ---: | ---: | ---: | ---: |
| before: the page now (centroid of names; warm text given) | 0.602 (0.461) | 0.753 (0.612) | 0.624 (0.461) | 0.792 (0.655) |
| words: base | 0.622 (0.534) | 0.748 (0.653) | 0.763 (0.665) | 0.869 (0.789) |
| words: classLow | 0.646 (0.563) | 0.769 (0.691) | 0.783 (0.689) | 0.889 (0.821) |
| words: classLower | 0.647 (0.564) | 0.770 (0.692) | 0.786 (0.692) | 0.891 (0.824) |
| words: classNone | 0.630 (0.553) | 0.733 (0.665) | 0.790 (0.701) | 0.893 (0.827) |
| words: classHigh | 0.571 (0.473) | 0.709 (0.599) | 0.706 (0.600) | 0.819 (0.719) |
| words: noAbout | 0.558 (0.479) | 0.701 (0.623) | 0.628 (0.533) | 0.778 (0.685) |
| words: aboutHigh | 0.647 (0.562) | 0.772 (0.691) | 0.818 (0.741) | 0.909 (0.854) |
| words: aboutHigher | 0.644 (0.554) | 0.773 (0.695) | 0.809 (0.729) | 0.903 (0.848) |
| words: aboutHighK15 | 0.652 (0.552) | 0.777 (0.692) | 0.807 (0.709) | 0.911 (0.852) |
| words: k1 | 0.542 (0.542) | 0.645 (0.645) | 0.662 (0.662) | 0.759 (0.759) |
| words: k3 | 0.618 (0.567) | 0.738 (0.685) | 0.755 (0.683) | 0.858 (0.797) |
| words: k15 | 0.653 (0.560) | 0.777 (0.692) | 0.794 (0.699) | 0.891 (0.814) |
| words: k15classLower | 0.653 (0.557) | 0.778 (0.693) | 0.792 (0.693) | 0.899 (0.828) |
| Korean names | 0.000 (0.000) | 0.000 (0.000) | 0.531 (0.461) | 0.640 (0.563) |
| meaning: centroid-name | 0.602 (0.461) | 0.693 (0.523) | 0.624 (0.461) | 0.681 (0.510) |
| meaning: centroid-names | 0.600 (0.461) | 0.678 (0.500) | 0.635 (0.471) | 0.680 (0.506) |
| meaning: centroid-all | 0.598 (0.458) | 0.670 (0.491) | 0.689 (0.546) | 0.671 (0.494) |
| meaning: max-name | 0.575 (0.447) | 0.676 (0.501) | 0.571 (0.417) | 0.653 (0.473) |
| meaning: max-names | 0.549 (0.403) | 0.660 (0.480) | 0.591 (0.453) | 0.658 (0.479) |
| meaning: max-all | 0.571 (0.430) | 0.652 (0.476) | 0.667 (0.542) | 0.648 (0.461) |
| meaning: top-name | 0.582 (0.440) | 0.684 (0.510) | 0.591 (0.434) | 0.675 (0.504) |
| meaning: top-names | 0.581 (0.441) | 0.670 (0.490) | 0.607 (0.450) | 0.669 (0.490) |
| meaning: top-all | 0.585 (0.450) | 0.653 (0.473) | 0.674 (0.547) | 0.659 (0.476) |
| tables: schema and folder | 0.178 (0.146) | 0.237 (0.209) | 0.193 (0.153) | 0.262 (0.225) |
| tables: schema only | 0.148 (0.116) | 0.203 (0.176) | 0.155 (0.122) | 0.216 (0.188) |
| tables: folder only | 0.038 (0.033) | 0.053 (0.052) | 0.056 (0.046) | 0.079 (0.070) |

How often a signal has anything to say (cold / warm): words 95.8% / 100.0%, Korean 0.0% / 84.5%, meaning 99.3% / 100.0%, tables 32.2% / 37.5%.

### Fused, and each signal taken out (held out)

| fusion | cold subject | cold area | warm subject | warm area |
| --- | ---: | ---: | ---: | ---: |
| all four | 0.725 (0.619) | 0.835 (0.738) | 0.841 (0.756) | 0.915 (0.857) |
| without lexical | 0.616 (0.477) | 0.765 (0.630) | 0.728 (0.600) | 0.840 (0.734) |
| without korean | 0.725 (0.619) | 0.835 (0.738) | 0.838 (0.754) | 0.922 (0.871) |
| without meaning | 0.686 (0.597) | 0.800 (0.716) | 0.809 (0.718) | 0.899 (0.832) |
| without tables | 0.699 (0.582) | 0.814 (0.705) | 0.829 (0.742) | 0.909 (0.845) |

Each row fitted again without the signal, the same held-out way.

## Accuracy and coverage by threshold (held out)

Each held-out term's calibrated confidence for its best subject (or subject area), from the fit without its dictionary. Coverage: the share of terms shown a suggestion at that threshold; selective accuracy: the share of those whose suggestion is right.

**subject**

| confidence ≥ | cold coverage | cold accuracy | warm coverage | warm accuracy |
| --- | ---: | ---: | ---: | ---: |
| 0.1 | 100.0% | 61.9% | 100.0% | 75.6% |
| 0.2 | 99.6% | 62.0% | 100.0% | 75.6% |
| 0.3 | 95.3% | 63.0% | 99.6% | 76.0% |
| 0.4 | 81.7% | 66.5% | 95.3% | 77.4% |
| 0.5 | 63.8% | 74.4% | 84.5% | 81.7% |
| 0.6 | 50.7% | 80.5% | 69.1% | 86.7% |
| 0.7 | 41.0% | 86.4% | 58.0% | 90.1% |
| 0.8 | 32.8% | 87.3% | 46.6% | 93.8% |
| 0.9 | 21.1% | 93.2% | 31.7% | 95.9% |

**area**

| confidence ≥ | cold coverage | cold accuracy | warm coverage | warm accuracy |
| --- | ---: | ---: | ---: | ---: |
| 0.1 | 100.0% | 73.8% | 100.0% | 85.7% |
| 0.2 | 100.0% | 73.8% | 100.0% | 85.7% |
| 0.3 | 99.6% | 73.8% | 100.0% | 85.7% |
| 0.4 | 97.7% | 74.2% | 99.6% | 86.0% |
| 0.5 | 87.7% | 76.5% | 97.3% | 86.6% |
| 0.6 | 74.6% | 79.8% | 88.0% | 90.9% |
| 0.7 | 61.6% | 85.3% | 77.1% | 93.3% |
| 0.8 | 48.1% | 91.1% | 65.0% | 95.6% |
| 0.9 | 35.7% | 94.0% | 48.7% | 97.9% |

The page now, by its cosine (not a probability), for comparison: 

| cosine ≥ | coverage | subject accuracy |
| --- | ---: | ---: |
| 0.2 | 99.0% | 46.6% |
| 0.3 | 97.9% | 47.0% |
| 0.4 | 92.8% | 48.3% |
| 0.5 | 82.2% | 50.3% |
| 0.6 | 64.9% | 53.9% |
| 0.7 | 41.3% | 58.0% |
| 0.8 | 16.8% | 63.2% |

### Calibration (held out)

**subject** (cold and warm together)

| confidence | terms | mean confidence | observed accuracy |
| --- | ---: | ---: | ---: |
| 0.1–0.2 | 3 | 0.169 | 0.333 |
| 0.2–0.3 | 33 | 0.274 | 0.364 |
| 0.3–0.4 | 125 | 0.353 | 0.424 |
| 0.4–0.5 | 200 | 0.455 | 0.405 |
| 0.5–0.6 | 199 | 0.547 | 0.553 |
| 0.6–0.7 | 145 | 0.649 | 0.628 |
| 0.7–0.8 | 137 | 0.750 | 0.781 |
| 0.8–0.9 | 186 | 0.854 | 0.839 |
| 0.9–1.0 | 368 | 0.960 | 0.948 |

**area** (cold and warm together)

| confidence | terms | mean confidence | observed accuracy |
| --- | ---: | ---: | ---: |
| 0.2–0.3 | 3 | 0.269 | 0.667 |
| 0.3–0.4 | 16 | 0.367 | 0.438 |
| 0.4–0.5 | 86 | 0.449 | 0.558 |
| 0.5–0.6 | 156 | 0.559 | 0.526 |
| 0.6–0.7 | 167 | 0.650 | 0.629 |
| 0.7–0.8 | 178 | 0.752 | 0.725 |
| 0.8–0.9 | 201 | 0.853 | 0.861 |
| 0.9–1.0 | 589 | 0.969 | 0.963 |

## Utility: placing a term

Putting a term in its place by hand is two picks (subject area, subject). A right subject chip makes them one click; a right subject area chip fills one field. **One-click placement:** the first chip is the right subject. Before: the chips above 0.2, four at most, none marked sure. After, held out: the best subject marked sure when its confidence reaches the subject threshold; else, when its subject area's reaches the area threshold, that subject area alone first (sure), then its best subjects; else the best subjects while the first reaches the floor; three chips at most, a further one shown while its own confidence reaches the floor. The floor is the lowest (from 0.1: a chip right less than one time in ten is clutter) at which the chips shown are useful for at least half the terms shown them, on the two dictionaries fitted on.

| condition | method | chips shown | one-click placement | right subject among the chips | subject area first | first chip wrong | first chip sure | clicks saved per term | fields filled per term |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| cold | before | 99.0% | 46.1% | 72.3% | 0.0% (0.0% right) | 52.9% | 0.0% (0.0% wrong) | 0.72 | 1.45 |
| cold | after | 99.7% | 60.2% | 76.5% | 4.7% (3.0% right) | 36.5% | 65.2% (15.9% wrong) | 0.77 | 1.54 |
| warm | before | 99.0% | 46.1% | 72.3% | 0.0% (0.0% right) | 52.9% | 0.0% (0.0% wrong) | 0.72 | 1.45 |
| warm | after | 100.0% | 74.2% | 89.7% | 2.6% (2.3% right) | 23.5% | 83.4% (13.8% wrong) | 0.90 | 1.80 |

Floors fitted: Enterprise held out 0.1, Insurance held out 0.1, Finance and actuarial held out 0.1.

## Synonyms

The 267 terms (of 698) with a synonym the folder has: a word in two documents or more, a column name of the folder or the schema; not the name written another way (branch_code for Branch Code), not one of its own words, not Korean. The synonyms hidden, the name typed (cold). **Unrecognised** stands in for noise: a suggestion that is no name or synonym of any term of the three dictionaries and no column name of the folder or the schema. It counts a real but unlisted word (country, clients) as noise too, so it is an upper bound.

P@k counts an empty place as a miss (a short list is penalised); "shown P@k" is the precision of what is shown.

| dictionary | terms | method | P@5 | P@10 | shown P@5 | shown P@10 | R@10 | any right in 10 | unrecognised | words shown |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Enterprise | 120 | before | 0.002 | 0.003 | 0.002 | 0.003 | 0.017 | 0.025 | 84.5% | 9.5 |
| Enterprise | 120 | after | 0.080 | 0.040 | 0.454 | 0.451 | 0.303 | 0.333 | 11.5% | 1.1 |
| Insurance | 128 | before | 0.006 | 0.005 | 0.006 | 0.005 | 0.047 | 0.055 | 79.6% | 9.9 |
| Insurance | 128 | after | 0.197 | 0.098 | 0.704 | 0.703 | 0.798 | 0.867 | 10.1% | 1.6 |
| Finance and actuarial | 19 | before | 0.032 | 0.016 | 0.035 | 0.018 | 0.158 | 0.158 | 84.1% | 8.9 |
| Finance and actuarial | 19 | after | 0.126 | 0.063 | 0.808 | 0.808 | 0.632 | 0.632 | 6.3% | 0.8 |
| **all** | 267 | before | 0.006 | 0.005 | 0.006 | 0.005 | 0.041 | 0.049 | 82.1% | 9.7 |
| **all** | 267 | after | 0.139 | 0.070 | 0.626 | 0.625 | 0.564 | 0.610 | 10.5% | 1.3 |

Weights fitted held out (on the other two dictionaries):

| held out | meaning | abbreviation | spelled | column | standard | proper | rare | minScore | minMeaning |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Enterprise | 0.5 | 1.5 | 1 | 0 | 2 | 1 | 1 | 0.5 | 0.3 |
| Insurance | 0.5 | 2 | 0.3 | 0 | 2 | 1 | 1 | 0.55 | 0.3 |
| Finance and actuarial | 0.5 | 1.5 | 1 | 0 | 2 | 1 | 1 | 0.5 | 0.3 |

- **Branch Code** (hidden: br_cd). Before: netherlands, country, verhagen, joost, advocaten, rijnhaven, bosch, kuijpers, sander, contemplation. After: br_cd, branch, bc.
- **Policy Number** (hidden: pol_no, polno). Before: number, Policyholder, address, anything, successive, kildare, once, w91, wording, document. After: POL_NO, legacy_policy_no.
- **Gross Written Premium** (hidden: gwp, gwp_amt). Before: written, Premium, eur, total, trading, 155.2m, 130.4m, commercial, 207.3m, net, Gross written premium (EUR), gross_written_premium_eur. After: gwp, GWP_AMT.
- **Customer Identifier** (hidden: customer id, cust_no, custno). Before: Customer Churn Rate, 청구, 기초, deduct, 획득, assured, upgrade, prefix, gold.customer_360, angry. After: CUSTOMER_ID, CUST_NO, legacy_customer_no, ci.
- **Birth Date** (hidden: dob, birth_dt, birthday). Before: candidates, legacy_customer_no, valid_to, folding, twins, apostrophes, briain, fadas, hyphens, o'briain. After: birth_dt, BRTH_DT, DOB, date_of_birth.

## Columns no term names

The 14 chips for each dictionary in use (the space folded with that dictionary). **Real** (the proxy): the column, with or without a currency or unit after it (`_eur`, `(EUR)`, `(€k)`), is a column (physical name) or a description (REMARKS) of the schema, or a name or synonym of a term of any of the three dictionaries. A column that is the dictionary in use's own term with a unit after it is not offered (it is registered). Months, weekdays, ordinals and unnamed columns (column_N) are noise whatever the proxy says. The after method prefers the IT meta's columns, which the proxy also counts as real: the second precision leaves the schema out of the proxy, so that preference earns nothing there.

| chips | Enterprise in use: precision / no schema in the proxy / sure noise | Insurance in use: precision / no schema in the proxy / sure noise | Finance and actuarial in use: precision / no schema in the proxy / sure noise |
| --- | ---: | ---: | ---: |
| before: the page now | 50.0% / 42.9% / 1 | 50.0% / 42.9% / 1 | 64.3% / 57.1% / 1 |
| noise left out | 50.0% / 42.9% / 0 | 42.9% / 35.7% / 0 | 64.3% / 57.1% / 0 |
| … and notes columns | 57.1% / 50.0% / 0 | 50.0% / 42.9% / 0 | 71.4% / 64.3% / 0 |
| … and the schema's columns first | 71.4% / 64.3% / 0 | 64.3% / 57.1% / 0 | 92.9% / 85.7% / 0 |
| … and no column far in meaning from every term (< 0.25) | 71.4% / 64.3% / 0 | 64.3% / 57.1% / 0 | 85.7% / 78.6% / 0 |
| … and no column far in meaning from every term (< 0.35) | 71.4% / 64.3% / 0 | 64.3% / 57.1% / 0 | 85.7% / 78.6% / 0 |
| … and no column far in meaning from every term (< 0.45) | 71.4% / 64.3% / 0 | 64.3% / 57.1% / 0 | 78.6% / 71.4% / 0 |
| … and no column far in meaning from every term (< 0.55) | 71.4% / 64.3% / 0 | 57.1% / 50.0% / 0 | 78.6% / 71.4% / 0 |
| **after, held out** (the variant best on the other two) | 71.4% / 64.3% / 0 | 64.3% / 57.1% / 0 | 92.9% / 85.7% / 0 |
| **after: shipped** | 71.4% / 64.3% / 0 | 64.3% / 57.1% / 0 | 92.9% / 85.7% / 0 |

The chips (struck through: not real by the proxy):

- **Enterprise, before:** Portfolio, ~~Owner~~, ~~Action~~, Claims paid, commission_eur, commission_rate, gross_written_premium_eur, ~~Decision~~, ~~Items~~, ~~column_1~~, Earned premium, ~~Paid~~, Accident year, ~~Claims notified~~.
- **Insurance, before:** Portfolio, ~~Owner~~, Role, Ref, ~~Action~~, Name, Due, commission_eur, gross_written_premium_eur, ~~Decision~~, ~~Items~~, ~~column_1~~, ~~Paid~~, ~~Claims notified~~.
- **Finance and actuarial, before:** Portfolio, ~~Owner~~, Role, Ref, ~~Action~~, Name, Due, Claims paid, commission_eur, commission_rate, gross_written_premium_eur, ~~Decision~~, ~~Items~~, ~~column_1~~.
- **Enterprise, after** (the schema's columns first): Portfolio, commission_rate, ~~Owner~~, commission_eur, gross_written_premium_eur, Earned premium, Gross written premium, Broker, Claims paid, ~~Items~~, Layer, Accident year, ~~Open claims at month end~~, ~~Paid~~.
- **Insurance, after** (the schema's columns first): Portfolio, ~~Owner~~, Due, Ref, Role, Name, Month, ~~Items~~, Category, ~~Open claims at month end~~, ~~Paid~~, Amount, Share, ~~Claims notified~~.
- **Finance and actuarial, after** (the schema's columns first): Portfolio, commission_rate, ~~Owner~~, Due, Ref, Role, Name, commission_eur, gross_written_premium_eur, Earned premium, Month, Gross written premium, Broker, Claims paid.
- **Enterprise, shipped:** Portfolio, commission_rate, ~~Owner~~, commission_eur, gross_written_premium_eur, Earned premium, Gross written premium, Broker, Claims paid, ~~Items~~, Layer, Accident year, ~~Open claims at month end~~, ~~Paid~~.
- **Insurance, shipped:** Portfolio, ~~Owner~~, Due, Ref, Role, Name, Month, ~~Items~~, Category, ~~Open claims at month end~~, ~~Paid~~, Amount, Share, ~~Claims notified~~.
- **Finance and actuarial, shipped:** Portfolio, commission_rate, ~~Owner~~, Due, Ref, Role, Name, commission_eur, gross_written_premium_eur, Earned premium, Month, Gross written premium, Broker, Claims paid.

## The shipped values

The module (src/page/application/glossary/suggestions.js) ships values fitted on all three dictionaries by the same steps: weights {"lexical":1,"korean":0.25,"meaning":0.5,"tables":0.25}, options {"k":7,"koreanK":7,"classWeight":0.5,"nameWeight":2,"synonymWeight":1,"aboutWeight":1,"pool":"centroid","top":3,"members":"all","areaBy":"max"}, calibration {"subject":[-1.5,2.23,4.86],"area":[-0.77,1.44,6.56]}, thresholds {"subject":0.5,"area":0.7,"floor":0.1,"chips":3}; synonyms {"meaning":0.5,"abbreviation":1.5,"spelled":1,"column":0,"standard":2,"proper":1,"rare":1,"minScore":0.5,"minMeaning":0.3}; columns {"columns":1,"docs":1,"standard":1.5,"prose":1,"minMeaning":0}.

Fitted on all three now: words aboutHigh ({"nameWeight":2,"synonymWeight":1,"aboutWeight":1,"classWeight":0.5,"k":7,"koreanK":7}), meaning centroid-all, sum, weights {"lexical":1,"korean":0.25,"meaning":0.5,"tables":0.25}, subject areas by max, calibration {"subject":[-1.5,2.23,4.86],"area":[-0.77,1.44,6.56]}, thresholds {"subject":0.5,"area":0.7}, floor 0.1; synonyms {"meaning":0.5,"abbreviation":1.5,"spelled":1,"column":0,"standard":2,"proper":1,"rare":1,"minScore":0.5,"minMeaning":0.3}.
