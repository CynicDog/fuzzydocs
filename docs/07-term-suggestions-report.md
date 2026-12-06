# Term suggestions: evaluation report

Written by `node tools/eval/suggest.mjs`; [Term suggestions](07-term-suggestions.md) says what is measured and why. Do not edit by hand.

- **Corpus:** fixtures/insurer (drive and docs), 1381 documents read by the page's own readers (images not read: no OCR); 1055 column names in the folder's tables. The registry: the built-in Kestrelmoor schema, 78 tables, 275 standard columns.
- **Gold:** the built-in Enterprise Business Dictionary, 758 terms in 101 subjects and 20 subject areas, in three parts: Business 244 terms in 36 subjects and 10 subject areas; Finance and risk 275 terms in 32 subjects and 3 subject areas; Insurance 239 terms in 33 subjects and 7 subject areas. A term's subject is predicted among all 101.
- **Protocol:** each term held out of the dictionary (leave one out); the space of meaning made again without a tenth of the dictionary at a time (10 folds), so the held-out term's names are never folded into it. **Cold:** the name only, as the owner types it. **Warm:** name, Korean name, definition and synonyms.
- **Held out:** weights, the calibration and the thresholds fitted on the terms of two parts and tested on the third part's, all three ways; the held-out numbers, pooled over the three, are the headline. The target selective accuracy is 0.8 for a subject and 0.9 for a subject area.
- 0 of 758 terms are alone in their subject: held out, their subject is gone and cannot be found (counted as misses).

## Groups: before and after (held out)

**Before:** the page now, the name's LSA cosine with the mean of each group's terms' names, a chip above 0.2, four at most; it reads the name only, so warm is cold. **After:** the fusion, fitted on the other two parts; the chip shown when its calibrated confidence reaches the threshold fitted on them.

| level | condition | method | top-1 | top-3 | MRR | threshold (Business / Finance and risk / Insurance held out) | coverage | selective accuracy |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| subject | cold | before | 0.338 | 0.538 | 0.472 | cos > 0.2 | 99.3% | 34.0% |
| subject | cold | **after** | **0.533** | **0.741** | **0.652** | 0.55 / 0.60 / 0.50 | **48.0%** | **73.6%** |
| subject | warm | before | 0.338 | 0.538 | 0.472 | cos > 0.2 | 99.3% | 34.0% |
| subject | warm | **after** | **0.689** | **0.876** | **0.790** | 0.55 / 0.60 / 0.50 | **59.2%** | **85.5%** |
| area | cold | before | 0.509 | 0.739 | 0.652 | cos > 0.2 | 99.3% | 51.3% |
| area | cold | **after** | **0.661** | **0.865** | **0.775** | 0.75 / 0.75 / 0.70 | **49.2%** | **84.5%** |
| area | warm | before | 0.509 | 0.739 | 0.652 | cos > 0.2 | 99.3% | 51.3% |
| area | warm | **after** | **0.805** | **0.959** | **0.883** | 0.75 / 0.75 / 0.70 | **56.6%** | **94.6%** |

A subject's coverage and accuracy are of the subject chip; a subject area's, of the best subject area (which the page shows alone when the subject is not sure enough). Before, a subject area is the first chip's.

### Per part, held out

| held out | condition | level | random top-1 / MRR | most frequent top-1 / MRR | before top-1 / MRR | after top-1 / top-3 / MRR | after coverage at selective accuracy |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Business | cold | subject | 0.028 / 0.116 | 0.000 / 0.026 | 0.332 / 0.471 | 0.541 / 0.721 / 0.647 | 49.6% at 77.7% |
| Business | cold | area | 0.100 / 0.293 | 0.000 / 0.120 | 0.484 / 0.625 | 0.619 / 0.816 / 0.735 | 48.0% at 85.5% |
| Business | warm | subject | 0.028 / 0.116 | 0.000 / 0.026 | 0.332 / 0.471 | 0.693 / 0.869 / 0.790 | 56.6% at 87.0% |
| Business | warm | area | 0.100 / 0.293 | 0.000 / 0.120 | 0.484 / 0.625 | 0.779 / 0.951 / 0.867 | 50.8% at 92.7% |
| Finance and risk | cold | subject | 0.031 / 0.127 | 0.000 / 0.076 | 0.356 / 0.476 | 0.549 / 0.753 / 0.671 | 36.7% at 86.1% |
| Finance and risk | cold | area | 0.333 / 0.611 | 0.585 / 0.760 | 0.571 / 0.708 | 0.716 / 0.898 / 0.820 | 41.1% at 92.9% |
| Finance and risk | warm | subject | 0.031 / 0.127 | 0.000 / 0.076 | 0.356 / 0.476 | 0.724 / 0.905 / 0.822 | 57.1% at 93.6% |
| Finance and risk | warm | area | 0.333 / 0.611 | 0.585 / 0.760 | 0.571 / 0.708 | 0.855 / 0.982 / 0.915 | 59.6% at 98.8% |
| Insurance | cold | subject | 0.030 / 0.124 | 0.079 / 0.111 | 0.322 / 0.468 | 0.506 / 0.749 / 0.636 | 59.4% at 61.3% |
| Insurance | cold | area | 0.143 / 0.370 | 0.000 / 0.186 | 0.464 / 0.615 | 0.640 / 0.879 / 0.763 | 59.8% at 76.9% |
| Insurance | warm | subject | 0.030 / 0.124 | 0.079 / 0.111 | 0.322 / 0.468 | 0.644 / 0.849 / 0.753 | 64.4% at 76.0% |
| Insurance | warm | area | 0.143 / 0.370 | 0.000 / 0.186 | 0.464 / 0.615 | 0.774 / 0.941 / 0.863 | 59.0% at 91.5% |

### The fits

| held out | words variant | meaning variant | fusion | weights (words, Korean, meaning, tables) | subject areas by | calibration subject [a, b, c] | calibration area | thresholds subject / area | train MRR |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Business | aboutHigh | centroid-all | sum | 1, 0, 0.25, 0.25 | max | [-1.72, 2.99, 6.74] | [0.09, -1.69, 11.1] | 0.55 / 0.75 | 0.724 |
| Finance and risk | aboutHigh | centroid-all | sum | 1, 0.25, 0.25, 0.25 | max | [-1.92, 3.89, 4.35] | [-0.96, 1.96, 6.37] | 0.6 / 0.75 | 0.709 |
| Insurance | aboutHigh | centroid-all | sum | 1, 0, 0.25, 0.25 | max | [-2.41, 5.52, 5.71] | [-1.33, 3.37, 8.09] | 0.5 / 0.7 | 0.735 |

## Each signal alone (the whole dictionary, no fitting)

MRR, and top-1 in brackets, at each level. The words signal's variants: class words (Code, Date, Number, Amount, Rate…) weighed 1 (base), 0.5, 0.2 or 2; definitions left out of the terms' words (noAbout); k nearest terms 1, 3, 7 or 15. The meaning signal's: a group scored by the mean of its terms' vectors (centroid), its nearest term (max) or the mean of its three nearest (top); a term by its name, all its names, or its names and definition.

| signal | cold subject | cold area | warm subject | warm area |
| --- | ---: | ---: | ---: | ---: |
| before: the page now (centroid of names; warm text given) | 0.472 (0.338) | 0.652 (0.509) | 0.499 (0.336) | 0.717 (0.574) |
| words: base | 0.562 (0.470) | 0.702 (0.607) | 0.708 (0.606) | 0.822 (0.730) |
| words: classLow | 0.581 (0.489) | 0.721 (0.629) | 0.724 (0.619) | 0.850 (0.770) |
| words: classLower | 0.576 (0.484) | 0.719 (0.628) | 0.726 (0.623) | 0.851 (0.769) |
| words: classNone | 0.569 (0.482) | 0.705 (0.624) | 0.728 (0.625) | 0.854 (0.773) |
| words: classHigh | 0.519 (0.435) | 0.650 (0.545) | 0.646 (0.534) | 0.770 (0.662) |
| words: noAbout | 0.509 (0.431) | 0.661 (0.584) | 0.565 (0.475) | 0.732 (0.645) |
| words: aboutHigh | 0.588 (0.495) | 0.722 (0.628) | 0.780 (0.698) | 0.884 (0.821) |
| words: aboutHigher | 0.582 (0.489) | 0.723 (0.633) | 0.777 (0.690) | 0.890 (0.830) |
| words: aboutHighK15 | 0.583 (0.466) | 0.738 (0.642) | 0.771 (0.669) | 0.893 (0.825) |
| words: k1 | 0.467 (0.467) | 0.563 (0.563) | 0.623 (0.623) | 0.706 (0.706) |
| words: k3 | 0.543 (0.482) | 0.681 (0.611) | 0.695 (0.621) | 0.813 (0.743) |
| words: k15 | 0.585 (0.474) | 0.736 (0.642) | 0.729 (0.613) | 0.859 (0.774) |
| words: k15classLower | 0.589 (0.478) | 0.736 (0.641) | 0.732 (0.617) | 0.862 (0.776) |
| Korean names | 0.000 (0.000) | 0.000 (0.000) | 0.504 (0.422) | 0.645 (0.553) |
| meaning: centroid-name | 0.472 (0.338) | 0.507 (0.311) | 0.499 (0.336) | 0.453 (0.243) |
| meaning: centroid-names | 0.464 (0.334) | 0.504 (0.314) | 0.511 (0.354) | 0.457 (0.248) |
| meaning: centroid-all | 0.455 (0.315) | 0.468 (0.276) | 0.567 (0.417) | 0.434 (0.219) |
| meaning: max-name | 0.455 (0.339) | 0.476 (0.280) | 0.425 (0.277) | 0.426 (0.222) |
| meaning: max-names | 0.417 (0.294) | 0.465 (0.269) | 0.446 (0.315) | 0.431 (0.224) |
| meaning: max-all | 0.412 (0.268) | 0.454 (0.263) | 0.534 (0.394) | 0.426 (0.218) |
| meaning: top-name | 0.439 (0.302) | 0.485 (0.290) | 0.442 (0.276) | 0.434 (0.224) |
| meaning: top-names | 0.428 (0.297) | 0.479 (0.286) | 0.462 (0.307) | 0.440 (0.234) |
| meaning: top-all | 0.429 (0.285) | 0.455 (0.264) | 0.532 (0.387) | 0.427 (0.219) |
| tables: schema and folder | 0.151 (0.121) | 0.211 (0.186) | 0.153 (0.112) | 0.228 (0.182) |
| tables: schema only | 0.127 (0.099) | 0.179 (0.154) | 0.135 (0.106) | 0.192 (0.165) |
| tables: folder only | 0.031 (0.025) | 0.047 (0.044) | 0.056 (0.044) | 0.091 (0.073) |

How often a signal has anything to say (cold / warm): words 96.7% / 100.0%, Korean 0.0% / 92.2%, meaning 99.3% / 100.0%, tables 31.7% / 40.9%.

### Fused, and each signal taken out (held out)

| fusion | cold subject | cold area | warm subject | warm area |
| --- | ---: | ---: | ---: | ---: |
| all four | 0.652 (0.533) | 0.775 (0.661) | 0.790 (0.689) | 0.883 (0.805) |
| without lexical | 0.484 (0.348) | 0.667 (0.529) | 0.669 (0.534) | 0.802 (0.689) |
| without korean | 0.652 (0.533) | 0.775 (0.661) | 0.792 (0.693) | 0.884 (0.807) |
| without meaning | 0.622 (0.524) | 0.757 (0.665) | 0.766 (0.669) | 0.877 (0.805) |
| without tables | 0.631 (0.508) | 0.755 (0.635) | 0.792 (0.697) | 0.890 (0.819) |

Each row fitted again without the signal, the same held-out way.

## Accuracy and coverage by threshold (held out)

Each held-out term's calibrated confidence for its best subject (or subject area), from the fit without its part. Coverage: the share of terms shown a suggestion at that threshold; selective accuracy: the share of those whose suggestion is right.

**subject**

| confidence ≥ | cold coverage | cold accuracy | warm coverage | warm accuracy |
| --- | ---: | ---: | ---: | ---: |
| 0.1 | 100.0% | 53.3% | 100.0% | 68.9% |
| 0.2 | 98.7% | 53.9% | 100.0% | 68.9% |
| 0.3 | 86.8% | 57.8% | 96.6% | 70.5% |
| 0.4 | 68.6% | 65.0% | 81.0% | 78.2% |
| 0.5 | 54.5% | 71.2% | 65.8% | 83.6% |
| 0.6 | 43.8% | 77.4% | 54.1% | 88.0% |
| 0.7 | 34.6% | 81.3% | 44.6% | 91.7% |
| 0.8 | 25.6% | 85.6% | 35.2% | 93.6% |
| 0.9 | 15.8% | 89.2% | 22.0% | 98.2% |

**area**

| confidence ≥ | cold coverage | cold accuracy | warm coverage | warm accuracy |
| --- | ---: | ---: | ---: | ---: |
| 0.1 | 100.0% | 66.1% | 100.0% | 80.5% |
| 0.2 | 100.0% | 66.1% | 100.0% | 80.5% |
| 0.3 | 99.6% | 66.2% | 100.0% | 80.5% |
| 0.4 | 94.6% | 67.4% | 98.9% | 80.9% |
| 0.5 | 79.7% | 71.5% | 86.0% | 87.0% |
| 0.6 | 64.9% | 77.4% | 72.4% | 91.8% |
| 0.7 | 52.4% | 83.4% | 60.3% | 94.3% |
| 0.8 | 40.9% | 86.5% | 49.6% | 96.0% |
| 0.9 | 26.3% | 90.5% | 34.2% | 97.7% |

The page now, by its cosine (not a probability), for comparison: 

| cosine ≥ | coverage | subject accuracy |
| --- | ---: | ---: |
| 0.2 | 99.3% | 34.0% |
| 0.3 | 99.1% | 34.1% |
| 0.4 | 97.9% | 34.4% |
| 0.5 | 94.7% | 35.0% |
| 0.6 | 84.6% | 36.5% |
| 0.7 | 65.3% | 39.4% |
| 0.8 | 33.1% | 45.8% |

### Calibration (held out)

**subject** (cold and warm together)

| confidence | terms | mean confidence | observed accuracy |
| --- | ---: | ---: | ---: |
| 0.1–0.2 | 10 | 0.163 | 0.100 |
| 0.2–0.3 | 116 | 0.268 | 0.250 |
| 0.3–0.4 | 256 | 0.348 | 0.305 |
| 0.4–0.5 | 222 | 0.445 | 0.482 |
| 0.5–0.6 | 170 | 0.545 | 0.547 |
| 0.6–0.7 | 142 | 0.653 | 0.669 |
| 0.7–0.8 | 139 | 0.748 | 0.770 |
| 0.8–0.9 | 174 | 0.850 | 0.833 |
| 0.9–1.0 | 287 | 0.960 | 0.944 |

**area** (cold and warm together)

| confidence | terms | mean confidence | observed accuracy |
| --- | ---: | ---: | ---: |
| 0.2–0.3 | 3 | 0.276 | 0.333 |
| 0.3–0.4 | 46 | 0.377 | 0.435 |
| 0.4–0.5 | 211 | 0.453 | 0.431 |
| 0.5–0.6 | 215 | 0.549 | 0.530 |
| 0.6–0.7 | 187 | 0.645 | 0.658 |
| 0.7–0.8 | 168 | 0.751 | 0.792 |
| 0.8–0.9 | 228 | 0.853 | 0.860 |
| 0.9–1.0 | 458 | 0.964 | 0.945 |

## Utility: placing a term

Putting a term in its place by hand is two picks (subject area, subject). A right subject chip makes them one click; a right subject area chip fills one field. **One-click placement:** the first chip is the right subject. Before: the chips above 0.2, four at most, none marked sure. After, held out: the best subject marked sure when its confidence reaches the subject threshold; else, when its subject area's reaches the area threshold, that subject area alone first (sure), then its best subjects; else the best subjects while the first reaches the floor; three chips at most, a further one shown while its own confidence reaches the floor. The floor is the lowest (from 0.1: a chip right less than one time in ten is clutter) at which the chips shown are useful for at least half the terms shown them, on the two parts fitted on.

| condition | method | chips shown | one-click placement | right subject among the chips | subject area first | first chip wrong | first chip sure | clicks saved per term | fields filled per term |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| cold | before | 99.3% | 33.8% | 57.8% | 0.0% (0.0% right) | 65.6% | 0.0% (0.0% wrong) | 0.58 | 1.16 |
| cold | after | 99.7% | 50.0% | 71.0% | 5.3% (4.6% right) | 45.1% | 53.3% (13.3% wrong) | 0.71 | 1.43 |
| warm | before | 99.3% | 33.8% | 57.8% | 0.0% (0.0% right) | 65.6% | 0.0% (0.0% wrong) | 0.58 | 1.16 |
| warm | after | 100.0% | 67.0% | 86.0% | 2.8% (2.6% right) | 30.3% | 62.0% (8.7% wrong) | 0.86 | 1.72 |

Floors fitted: Business held out 0.1, Finance and risk held out 0.1, Insurance held out 0.1.

## Synonyms

The 271 terms (of 758) with a synonym the folder has: a word in two documents or more, a column name of the folder or the schema; not the name written another way (branch_code for Branch Code), not one of its own words, not Korean. The synonyms hidden, the name typed (cold). **Unrecognised** stands in for noise: a suggestion that is no name or synonym of any term of the dictionary and no column name of the folder or the schema. It counts a real but unlisted word (country, clients) as noise too, so it is an upper bound.

P@k counts an empty place as a miss (a short list is penalised); "shown P@k" is the precision of what is shown.

| part | terms | method | P@5 | P@10 | shown P@5 | shown P@10 | R@10 | any right in 10 | unrecognised | words shown |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Business | 96 | before | 0.004 | 0.003 | 0.004 | 0.003 | 0.016 | 0.031 | 85.8% | 9.6 |
| Business | 96 | after | 0.092 | 0.046 | 0.472 | 0.468 | 0.337 | 0.375 | 11.4% | 1.2 |
| Finance and risk | 57 | before | 0.014 | 0.011 | 0.015 | 0.011 | 0.096 | 0.105 | 86.5% | 9.6 |
| Finance and risk | 57 | after | 0.130 | 0.065 | 0.841 | 0.841 | 0.596 | 0.632 | 6.7% | 0.8 |
| Insurance | 118 | before | 0.000 | 0.004 | 0.000 | 0.004 | 0.038 | 0.042 | 86.4% | 10.0 |
| Insurance | 118 | after | 0.190 | 0.095 | 0.754 | 0.754 | 0.768 | 0.822 | 12.9% | 1.4 |
| **all** | 271 | before | 0.004 | 0.005 | 0.005 | 0.005 | 0.042 | 0.052 | 86.2% | 9.8 |
| **all** | 271 | after | 0.142 | 0.071 | 0.693 | 0.692 | 0.579 | 0.624 | 11.6% | 1.2 |

Weights fitted held out (on the other two parts):

| held out | meaning | abbreviation | spelled | column | standard | proper | rare | minScore | minMeaning |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Business | 0.5 | 1.5 | 1 | 0 | 2 | 1 | 1 | 0.5 | 0.3 |
| Finance and risk | 0.5 | 1.5 | 1 | 0 | 2 | 1 | 1 | 0.5 | 0.3 |
| Insurance | 0.5 | 2 | 0.3 | 0 | 2 | 1 | 1 | 0.6 | 0.3 |

- **Branch Code** (hidden: br_cd). Before: netherlands, contemplation, extracts.marinebordereau2025q3, verhagen, kuijpers, sander, joost, counsel, advocaten, rijnhaven. After: BR_CD, branch, bc.
- **Policy Number** (hidden: pol_no, polno). Before: Policyholder, ireland, anything, read, once, wording, regulated, Insurance Intermediary, inclusive, meanings. After: POL_NO, legacy_policy_no.
- **Gross Written Premium** (hidden: gwp, gwp_amt). Before: written, 155.2m, eur, total, 207.3m, trading, 130.4m, 79.8m, Net Written Premium, net, Gross written premium (EUR), gross_written_premium_eur. After: gwp, GWP_AMT.
- **Customer Identifier** (hidden: customer id, cust_no, custno). Before: 소실된, 식별번호, refit, gold.customer_360, 주인, 고객당, deduct, honoured, disagrees, 것이기. After: CUSTOMER_ID, CUST_NO, legacy_customer_no, ci.
- **Birth Date** (hidden: dob, birth_dt, birthday). Before: candidates, apostrophes, fadas, hyphens, folding, spaces, valid_to, caoimhe, nestor, legacy_customer_no. After: birth_dt, BRTH_DT, DOB, date_of_birth.

## Columns no term names

The 14 chips for each part of the dictionary in use alone (the space folded with it), and for the whole dictionary in use, as the page has it. **Real** (the proxy): the column, with or without a currency or unit after it (`_eur`, `(EUR)`, `(€k)`), is a column (physical name) or a description (REMARKS) of the schema, or a name or synonym of a term of the dictionary. A column that is a term in use with a unit after it is not offered (it is registered). Months, weekdays, ordinals and unnamed columns (column_N) are noise whatever the proxy says. The after method prefers the IT meta's columns, which the proxy also counts as real: the second precision leaves the schema out of the proxy, so that preference earns nothing there.

| chips | Business in use: precision / no schema in the proxy / sure noise | Finance and risk in use: precision / no schema in the proxy / sure noise | Insurance in use: precision / no schema in the proxy / sure noise | The whole dictionary in use: precision / no schema in the proxy / sure noise |
| --- | ---: | ---: | ---: | ---: |
| before: the page now | 35.7% / 28.6% / 0 | 50.0% / 42.9% / 0 | 50.0% / 42.9% / 0 | 35.7% / 28.6% / 0 |
| noise left out | 35.7% / 28.6% / 0 | 50.0% / 42.9% / 0 | 50.0% / 42.9% / 0 | 7.1% / 0.0% / 0 |
| … and notes columns | 50.0% / 42.9% / 0 | 57.1% / 50.0% / 0 | 50.0% / 42.9% / 0 | 7.1% / 0.0% / 0 |
| … and the schema's columns first | 50.0% / 42.9% / 0 | 64.3% / 57.1% / 0 | 50.0% / 42.9% / 0 | 7.1% / 0.0% / 0 |
| … and no column far in meaning from every term (< 0.25) | 64.3% / 57.1% / 0 | 71.4% / 64.3% / 0 | 42.9% / 35.7% / 0 | 7.1% / 0.0% / 0 |
| … and no column far in meaning from every term (< 0.35) | 64.3% / 57.1% / 0 | 85.7% / 78.6% / 0 | 35.7% / 28.6% / 0 | 7.1% / 0.0% / 0 |
| … and no column far in meaning from every term (< 0.45) | 64.3% / 57.1% / 0 | 85.7% / 78.6% / 0 | 42.9% / 35.7% / 0 | 7.1% / 0.0% / 0 |
| … and no column far in meaning from every term (< 0.55) | 64.3% / 57.1% / 0 | 78.6% / 71.4% / 0 | 35.7% / 28.6% / 0 | 7.1% / 0.0% / 0 |
| **after, held out** (the variant best on the other two) | 64.3% / 57.1% / 0 | 71.4% / 64.3% / 0 | 35.7% / 28.6% / 0 | – |
| **after: shipped** | 50.0% / 42.9% / 0 | 64.3% / 57.1% / 0 | 50.0% / 42.9% / 0 | 7.1% / 0.0% / 0 |

The chips (struck through: not real by the proxy):

- **Business, before:** Portfolio, ~~보종~~, ~~번호~~, ~~Owner~~, ~~담당~~, ~~기한~~, ~~Action~~, ~~조치~~, 원수보험료(유로), ~~구분~~, 지급보험금(유로), ~~내용~~, Claims paid, commission_eur.
- **Finance and risk, before:** Portfolio, ~~보종~~, ~~번호~~, 직위, ~~Owner~~, 성명, ~~담당~~, ~~기한~~, Role, Ref, ~~Action~~, Name, ~~조치~~, Due.
- **Insurance, before:** Portfolio, ~~보종~~, ~~번호~~, 직위, ~~Owner~~, 성명, ~~담당~~, ~~기한~~, Role, Ref, ~~Action~~, Name, ~~조치~~, Due.
- **The whole dictionary, before:** Portfolio, ~~보종~~, ~~번호~~, ~~Owner~~, ~~담당~~, ~~기한~~, ~~Action~~, ~~조치~~, 원수보험료(유로), ~~구분~~, 지급보험금(유로), ~~내용~~, commission_eur, gross_written_premium_eur.
- **Business, after** (no column far in meaning from every term (< 0.45)): Portfolio, commission_rate, ~~Owner~~, Earned premium, Gross written premium, Broker, Claims paid, ~~Items~~, Layer, Accident year, ~~Open claims at month end~~, ~~Paid~~, IBNR, ~~Claims notified~~.
- **Finance and risk, after** (no column far in meaning from every term (< 0.25)): Portfolio, commission_rate, ~~번호~~, ~~Owner~~, ~~기한~~, Due, Ref, Role, 직위, 성명, Name, ~~구분~~, Earned premium, Month.
- **Insurance, after** (no column far in meaning from every term (< 0.35)): Portfolio, ~~보종~~, ~~Owner~~, Due, Role, Name, Month, ~~접수 건수~~, ~~Open claims at month end~~, ~~월말 미결 사고(건)~~, ~~Paid~~, ~~Claims notified~~, ~~Movement in incurred~~, ~~발생손해액 변동(유로)~~.
- **Business, shipped:** Portfolio, ~~보종~~, commission_rate, ~~번호~~, ~~담당~~, ~~Owner~~, ~~기한~~, 원수보험료(유로), ~~구분~~, commission_eur, gross_written_premium_eur, 수수료(유로), 수수료율, ~~배석 안건~~.
- **Finance and risk, shipped:** Portfolio, ~~보종~~, commission_rate, ~~번호~~, ~~담당~~, ~~Owner~~, ~~기한~~, Due, Ref, Role, 직위, 원수보험료(유로), 성명, Name.
- **Insurance, shipped:** Portfolio, ~~보종~~, ~~번호~~, ~~담당~~, ~~Owner~~, ~~기한~~, Due, Ref, Role, 직위, 성명, Name, ~~구분~~, ~~배석 안건~~.
- **The whole dictionary, shipped:** Portfolio, ~~보종~~, ~~번호~~, ~~담당~~, ~~Owner~~, ~~기한~~, ~~구분~~, ~~배석 안건~~, ~~Items~~, ~~접수 건수~~, ~~항목~~, ~~Open claims at month end~~, ~~월말 미결 사고(건)~~, ~~Paid~~.

## The shipped values

The module (src/page/application/glossary/suggestions.js) ships values fitted by the same steps (on the three dictionaries the dictionary was made from): weights {"lexical":1,"korean":0.25,"meaning":0.5,"tables":0.25}, options {"k":7,"koreanK":7,"classWeight":0.5,"nameWeight":2,"synonymWeight":1,"aboutWeight":1,"pool":"centroid","top":3,"members":"all","areaBy":"max"}, calibration {"subject":[-1.5,2.23,4.86],"area":[-0.77,1.44,6.56]}, thresholds {"subject":0.5,"area":0.7,"floor":0.1,"chips":3}; synonyms {"meaning":0.5,"abbreviation":1.5,"spelled":1,"column":0,"standard":2,"proper":1,"rare":1,"minScore":0.5,"minMeaning":0.3}; columns {"columns":1,"docs":1,"standard":1.5,"prose":1,"minMeaning":0}.

Fitted on the whole dictionary now: words aboutHigh ({"nameWeight":2,"synonymWeight":1,"aboutWeight":1,"classWeight":0.5,"k":7,"koreanK":7}), meaning centroid-all, sum, weights {"lexical":1,"korean":0.25,"meaning":0.25,"tables":0.25}, subject areas by max, calibration {"subject":[-2.16,4.42,4.94],"area":[-0.8,1.28,8.2]}, thresholds {"subject":0.55,"area":0.75}, floor 0.1; synonyms {"meaning":0.5,"abbreviation":1.5,"spelled":1,"column":0,"standard":2,"proper":1,"rare":1,"minScore":0.5,"minMeaning":0.3}.
