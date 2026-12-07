# Term suggestions: evaluation report

Written by `node tools/eval/suggest.mjs`; [Term suggestions](07-term-suggestions.md) says what is measured and why. Do not edit by hand.

- **Corpus:** fixtures/insurer (drive and docs), 1381 documents read by the page's own readers (images not read: no OCR); 1055 column names in the folder's tables. The registry: the built-in Kestrelmoor schema, 78 tables, 275 standard columns.
- **Gold:** the built-in Enterprise Business Dictionary, 838 terms in 111 subjects and 21 subject areas, in three parts: Business 244 terms in 36 subjects and 10 subject areas; Finance and risk 275 terms in 32 subjects and 3 subject areas; Insurance 319 terms in 43 subjects and 8 subject areas. A term's subject is predicted among all 111.
- **Protocol:** each term held out of the dictionary (leave one out); the space of meaning made again without a tenth of the dictionary at a time (10 folds), so the held-out term's names are never folded into it. **Cold:** the name only, as the owner types it. **Warm:** name, Korean name, definition and synonyms.
- **Held out:** weights, the calibration and the thresholds fitted on the terms of two parts and tested on the third part's, all three ways; the held-out numbers, pooled over the three, are the headline. The target selective accuracy is 0.8 for a subject and 0.9 for a subject area.
- 0 of 838 terms are alone in their subject: held out, their subject is gone and cannot be found (counted as misses).

## Groups: before and after (held out)

**Before:** the page now, the name's LSA cosine with the mean of each group's terms' names, a chip above 0.2, four at most; it reads the name only, so warm is cold. **After:** the fusion, fitted on the other two parts; the chip shown when its calibrated confidence reaches the threshold fitted on them.

| level | condition | method | top-1 | top-3 | MRR | threshold (Business / Finance and risk / Insurance held out) | coverage | selective accuracy |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| subject | cold | before | 0.328 | 0.519 | 0.460 | cos > 0.2 | 99.3% | 33.1% |
| subject | cold | **after** | **0.494** | **0.700** | **0.616** | 0.50 / 0.55 / 0.55 | **44.0%** | **73.2%** |
| subject | warm | before | 0.328 | 0.519 | 0.460 | cos > 0.2 | 99.3% | 33.1% |
| subject | warm | **after** | **0.674** | **0.864** | **0.779** | 0.50 / 0.55 / 0.55 | **58.5%** | **85.5%** |
| area | cold | before | 0.488 | 0.732 | 0.638 | cos > 0.2 | 99.3% | 49.2% |
| area | cold | **after** | **0.621** | **0.844** | **0.749** | 0.70 / 0.75 / 0.70 | **45.7%** | **81.2%** |
| area | warm | before | 0.488 | 0.732 | 0.638 | cos > 0.2 | 99.3% | 49.2% |
| area | warm | **after** | **0.801** | **0.961** | **0.880** | 0.70 / 0.75 / 0.70 | **57.0%** | **94.8%** |

A subject's coverage and accuracy are of the subject chip; a subject area's, of the best subject area (which the page shows alone when the subject is not sure enough). Before, a subject area is the first chip's.

### Per part, held out

| held out | condition | level | random top-1 / MRR | most frequent top-1 / MRR | before top-1 / MRR | after top-1 / top-3 / MRR | after coverage at selective accuracy |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Business | cold | subject | 0.028 / 0.116 | 0.000 / 0.024 | 0.336 / 0.470 | 0.549 / 0.709 / 0.646 | 50.8% at 77.4% |
| Business | cold | area | 0.100 / 0.293 | 0.000 / 0.100 | 0.496 / 0.629 | 0.631 / 0.811 / 0.742 | 50.8% at 83.9% |
| Business | warm | subject | 0.028 / 0.116 | 0.000 / 0.024 | 0.336 / 0.470 | 0.689 / 0.865 / 0.785 | 63.1% at 85.7% |
| Business | warm | area | 0.100 / 0.293 | 0.000 / 0.100 | 0.496 / 0.629 | 0.775 / 0.947 / 0.863 | 60.7% at 93.2% |
| Finance and risk | cold | subject | 0.031 / 0.127 | 0.000 / 0.074 | 0.342 / 0.462 | 0.549 / 0.749 / 0.670 | 37.8% at 85.6% |
| Finance and risk | cold | area | 0.333 / 0.611 | 0.585 / 0.759 | 0.545 / 0.688 | 0.709 / 0.898 / 0.814 | 37.1% at 92.2% |
| Finance and risk | warm | subject | 0.031 / 0.127 | 0.000 / 0.074 | 0.342 / 0.462 | 0.731 / 0.909 / 0.826 | 64.4% at 92.7% |
| Finance and risk | warm | area | 0.333 / 0.611 | 0.585 / 0.759 | 0.545 / 0.688 | 0.862 / 0.982 / 0.919 | 62.2% at 98.8% |
| Insurance | cold | subject | 0.023 / 0.101 | 0.060 / 0.088 | 0.310 / 0.450 | 0.404 / 0.652 / 0.547 | 44.2% at 60.3% |
| Insurance | cold | area | 0.125 / 0.340 | 0.000 / 0.189 | 0.433 / 0.601 | 0.536 / 0.821 / 0.698 | 49.2% at 72.0% |
| Insurance | warm | subject | 0.023 / 0.101 | 0.060 / 0.088 | 0.310 / 0.450 | 0.614 / 0.824 / 0.734 | 49.8% at 77.4% |
| Insurance | warm | area | 0.125 / 0.340 | 0.000 / 0.189 | 0.433 / 0.601 | 0.768 / 0.953 / 0.860 | 49.8% at 91.8% |

### The fits

| held out | words variant | meaning variant | fusion | weights (words, Korean, meaning, tables) | subject areas by | calibration subject [a, b, c] | calibration area | thresholds subject / area | train MRR |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Business | aboutHigher | centroid-all | sum | 1, 0.25, 0.25, 0.25 | max | [-2.38, 4.59, 6.31] | [-0.61, 0.21, 10.42] | 0.5 / 0.7 | 0.705 |
| Finance and risk | aboutHigher | centroid-all | sum | 1, 0.25, 0.25, 0.25 | max | [-2.29, 4.68, 4.92] | [-1.19, 2.59, 6.7] | 0.55 / 0.75 | 0.689 |
| Insurance | aboutHighK15 | centroid-all | sum | 1, 0, 0.25, 0 | max | [-2.48, 7.29, 5.9] | [-1.1, 2.81, 12.93] | 0.55 / 0.7 | 0.721 |

## Each signal alone (the whole dictionary, no fitting)

MRR, and top-1 in brackets, at each level. The words signal's variants: class words (Code, Date, Number, Amount, Rate…) weighed 1 (base), 0.5, 0.2 or 2; definitions left out of the terms' words (noAbout); k nearest terms 1, 3, 7 or 15. The meaning signal's: a group scored by the mean of its terms' vectors (centroid), its nearest term (max) or the mean of its three nearest (top); a term by its name, all its names, or its names and definition.

| signal | cold subject | cold area | warm subject | warm area |
| --- | ---: | ---: | ---: | ---: |
| before: the page now (centroid of names; warm text given) | 0.460 (0.328) | 0.638 (0.488) | 0.476 (0.320) | 0.699 (0.544) |
| words: base | 0.543 (0.453) | 0.688 (0.587) | 0.691 (0.591) | 0.817 (0.724) |
| words: classLow | 0.557 (0.467) | 0.702 (0.603) | 0.706 (0.600) | 0.842 (0.757) |
| words: classLower | 0.555 (0.467) | 0.700 (0.605) | 0.708 (0.605) | 0.840 (0.751) |
| words: classNone | 0.548 (0.465) | 0.687 (0.600) | 0.708 (0.605) | 0.842 (0.755) |
| words: classHigh | 0.503 (0.416) | 0.645 (0.538) | 0.641 (0.536) | 0.766 (0.658) |
| words: noAbout | 0.497 (0.425) | 0.650 (0.566) | 0.549 (0.462) | 0.716 (0.624) |
| words: aboutHigh | 0.570 (0.479) | 0.708 (0.611) | 0.759 (0.668) | 0.874 (0.805) |
| words: aboutHigher | 0.567 (0.480) | 0.706 (0.613) | 0.765 (0.679) | 0.879 (0.811) |
| words: aboutHighK15 | 0.574 (0.462) | 0.719 (0.611) | 0.756 (0.650) | 0.883 (0.809) |
| words: k1 | 0.447 (0.447) | 0.539 (0.539) | 0.598 (0.598) | 0.680 (0.680) |
| words: k3 | 0.521 (0.463) | 0.657 (0.591) | 0.673 (0.598) | 0.794 (0.721) |
| words: k15 | 0.568 (0.456) | 0.722 (0.618) | 0.709 (0.588) | 0.843 (0.747) |
| words: k15classLower | 0.569 (0.455) | 0.718 (0.613) | 0.712 (0.589) | 0.846 (0.747) |
| Korean names | 0.000 (0.000) | 0.000 (0.000) | 0.500 (0.420) | 0.640 (0.544) |
| meaning: centroid-name | 0.460 (0.328) | 0.489 (0.292) | 0.476 (0.320) | 0.433 (0.214) |
| meaning: centroid-names | 0.450 (0.316) | 0.485 (0.291) | 0.487 (0.333) | 0.435 (0.216) |
| meaning: centroid-all | 0.436 (0.303) | 0.448 (0.251) | 0.562 (0.422) | 0.416 (0.197) |
| meaning: max-name | 0.441 (0.327) | 0.457 (0.258) | 0.407 (0.264) | 0.409 (0.199) |
| meaning: max-names | 0.388 (0.260) | 0.443 (0.239) | 0.425 (0.295) | 0.412 (0.200) |
| meaning: max-all | 0.403 (0.271) | 0.433 (0.234) | 0.529 (0.400) | 0.407 (0.196) |
| meaning: top-name | 0.425 (0.286) | 0.465 (0.263) | 0.414 (0.254) | 0.421 (0.204) |
| meaning: top-names | 0.412 (0.285) | 0.458 (0.261) | 0.438 (0.290) | 0.422 (0.205) |
| meaning: top-all | 0.406 (0.265) | 0.435 (0.236) | 0.523 (0.383) | 0.409 (0.196) |
| tables: schema and folder | 0.137 (0.110) | 0.191 (0.168) | 0.139 (0.101) | 0.206 (0.165) |
| tables: schema only | 0.115 (0.089) | 0.162 (0.140) | 0.122 (0.095) | 0.174 (0.149) |
| tables: folder only | 0.028 (0.023) | 0.043 (0.039) | 0.051 (0.039) | 0.082 (0.066) |

How often a signal has anything to say (cold / warm): words 96.9% / 100.0%, Korean 0.0% / 93.1%, meaning 99.3% / 100.0%, tables 29.1% / 38.4%.

### Fused, and each signal taken out (held out)

| fusion | cold subject | cold area | warm subject | warm area |
| --- | ---: | ---: | ---: | ---: |
| all four | 0.616 (0.494) | 0.749 (0.621) | 0.779 (0.674) | 0.880 (0.801) |
| without lexical | 0.461 (0.331) | 0.653 (0.506) | 0.673 (0.543) | 0.799 (0.683) |
| without korean | 0.616 (0.494) | 0.749 (0.621) | 0.778 (0.672) | 0.878 (0.796) |
| without meaning | 0.591 (0.489) | 0.739 (0.638) | 0.753 (0.648) | 0.872 (0.792) |
| without tables | 0.607 (0.482) | 0.741 (0.610) | 0.782 (0.680) | 0.885 (0.809) |

Each row fitted again without the signal, the same held-out way.

## Accuracy and coverage by threshold (held out)

Each held-out term's calibrated confidence for its best subject (or subject area), from the fit without its part. Coverage: the share of terms shown a suggestion at that threshold; selective accuracy: the share of those whose suggestion is right.

**subject**

| confidence ≥ | cold coverage | cold accuracy | warm coverage | warm accuracy |
| --- | ---: | ---: | ---: | ---: |
| 0.1 | 99.6% | 49.6% | 100.0% | 67.4% |
| 0.2 | 96.5% | 50.9% | 99.6% | 67.7% |
| 0.3 | 78.4% | 56.6% | 94.6% | 69.4% |
| 0.4 | 61.7% | 63.4% | 79.5% | 76.7% |
| 0.5 | 49.4% | 70.5% | 63.1% | 83.4% |
| 0.6 | 39.4% | 75.8% | 52.5% | 88.4% |
| 0.7 | 30.1% | 81.7% | 43.3% | 90.9% |
| 0.8 | 22.2% | 86.0% | 32.7% | 94.9% |
| 0.9 | 14.6% | 90.2% | 23.4% | 96.4% |

**area**

| confidence ≥ | cold coverage | cold accuracy | warm coverage | warm accuracy |
| --- | ---: | ---: | ---: | ---: |
| 0.1 | 100.0% | 62.1% | 100.0% | 80.1% |
| 0.2 | 100.0% | 62.1% | 100.0% | 80.1% |
| 0.3 | 99.5% | 62.4% | 100.0% | 80.1% |
| 0.4 | 90.6% | 66.3% | 97.3% | 81.3% |
| 0.5 | 70.8% | 71.8% | 84.6% | 86.5% |
| 0.6 | 57.9% | 77.3% | 70.2% | 90.5% |
| 0.7 | 47.0% | 81.5% | 58.8% | 94.9% |
| 0.8 | 37.1% | 86.5% | 47.4% | 96.5% |
| 0.9 | 24.0% | 90.5% | 34.4% | 97.9% |

The page now, by its cosine (not a probability), for comparison: 

| cosine ≥ | coverage | subject accuracy |
| --- | ---: | ---: |
| 0.2 | 99.3% | 33.1% |
| 0.3 | 98.9% | 33.2% |
| 0.4 | 97.4% | 33.5% |
| 0.5 | 94.4% | 34.0% |
| 0.6 | 85.7% | 35.0% |
| 0.7 | 67.8% | 37.1% |
| 0.8 | 36.3% | 39.1% |

### Calibration (held out)

**subject** (cold and warm together)

| confidence | terms | mean confidence | observed accuracy |
| --- | ---: | ---: | ---: |
| 0.0–0.1 | 3 | 0.087 | 0.000 |
| 0.1–0.2 | 29 | 0.178 | 0.069 |
| 0.2–0.3 | 194 | 0.258 | 0.284 |
| 0.3–0.4 | 267 | 0.349 | 0.311 |
| 0.4–0.5 | 240 | 0.452 | 0.442 |
| 0.5–0.6 | 173 | 0.546 | 0.543 |
| 0.6–0.7 | 155 | 0.650 | 0.665 |
| 0.7–0.8 | 155 | 0.751 | 0.748 |
| 0.8–0.9 | 142 | 0.851 | 0.852 |
| 0.9–1.0 | 318 | 0.963 | 0.940 |

**area** (cold and warm together)

| confidence | terms | mean confidence | observed accuracy |
| --- | ---: | ---: | ---: |
| 0.2–0.3 | 4 | 0.244 | 0.000 |
| 0.3–0.4 | 98 | 0.376 | 0.255 |
| 0.4–0.5 | 272 | 0.448 | 0.467 |
| 0.5–0.6 | 229 | 0.546 | 0.576 |
| 0.6–0.7 | 186 | 0.648 | 0.634 |
| 0.7–0.8 | 179 | 0.746 | 0.765 |
| 0.8–0.9 | 219 | 0.849 | 0.858 |
| 0.9–1.0 | 489 | 0.968 | 0.949 |

## Utility: placing a term

Putting a term in its place by hand is two picks (subject area, subject). A right subject chip makes them one click; a right subject area chip fills one field. **One-click placement:** the first chip is the right subject. Before: the chips above 0.2, four at most, none marked sure. After, held out: the best subject marked sure when its confidence reaches the subject threshold; else, when its subject area's reaches the area threshold, that subject area alone first (sure), then its best subjects; else the best subjects while the first reaches the floor; three chips at most, a further one shown while its own confidence reaches the floor. The floor is the lowest (from 0.1: a chip right less than one time in ten is clutter) at which the chips shown are useful for at least half the terms shown them, on the two parts fitted on.

| condition | method | chips shown | one-click placement | right subject among the chips | subject area first | first chip wrong | first chip sure | clicks saved per term | fields filled per term |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| cold | before | 99.3% | 32.8% | 56.4% | 0.0% (0.0% right) | 66.5% | 0.0% (0.0% wrong) | 0.56 | 1.13 |
| cold | after | 99.6% | 47.4% | 67.4% | 4.8% (3.7% right) | 48.6% | 48.8% (12.9% wrong) | 0.67 | 1.35 |
| warm | before | 99.3% | 32.8% | 56.4% | 0.0% (0.0% right) | 66.5% | 0.0% (0.0% wrong) | 0.56 | 1.13 |
| warm | after | 100.0% | 65.8% | 84.4% | 3.3% (3.2% right) | 31.0% | 61.8% (8.6% wrong) | 0.84 | 1.69 |

Floors fitted: Business held out 0.1, Finance and risk held out 0.1, Insurance held out 0.1.

## Synonyms

The 272 terms (of 838) with a synonym the folder has: a word in two documents or more, a column name of the folder or the schema; not the name written another way (branch_code for Branch Code), not one of its own words, not Korean. The synonyms hidden, the name typed (cold). **Unrecognised** stands in for noise: a suggestion that is no name or synonym of any term of the dictionary and no column name of the folder or the schema. It counts a real but unlisted word (country, clients) as noise too, so it is an upper bound.

P@k counts an empty place as a miss (a short list is penalised); "shown P@k" is the precision of what is shown.

| part | terms | method | P@5 | P@10 | shown P@5 | shown P@10 | R@10 | any right in 10 | unrecognised | words shown |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Business | 96 | before | 0.004 | 0.004 | 0.004 | 0.004 | 0.021 | 0.042 | 87.3% | 9.6 |
| Business | 96 | after | 0.092 | 0.046 | 0.456 | 0.452 | 0.337 | 0.375 | 12.1% | 1.2 |
| Finance and risk | 57 | before | 0.011 | 0.011 | 0.011 | 0.011 | 0.096 | 0.105 | 85.3% | 9.6 |
| Finance and risk | 57 | after | 0.130 | 0.065 | 0.863 | 0.863 | 0.596 | 0.632 | 6.8% | 0.8 |
| Insurance | 119 | before | 0.003 | 0.002 | 0.003 | 0.002 | 0.017 | 0.017 | 87.1% | 10.0 |
| Insurance | 119 | after | 0.188 | 0.094 | 0.749 | 0.749 | 0.762 | 0.815 | 13.5% | 1.4 |
| **all** | 272 | before | 0.005 | 0.004 | 0.005 | 0.005 | 0.035 | 0.044 | 86.8% | 9.8 |
| **all** | 272 | after | 0.142 | 0.071 | 0.687 | 0.686 | 0.577 | 0.621 | 12.1% | 1.2 |

Weights fitted held out (on the other two parts):

| held out | meaning | abbreviation | spelled | column | standard | proper | rare | minScore | minMeaning |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Business | 0.5 | 1.5 | 1 | 0 | 2 | 1 | 1 | 0.5 | 0.3 |
| Finance and risk | 0.5 | 1.5 | 1 | 0 | 2 | 1 | 1 | 0.5 | 0.3 |
| Insurance | 0.5 | 2 | 0.3 | 0 | 2 | 1 | 1 | 0.55 | 0.3 |

- **Branch Code** (hidden: br_cd). Before: netherlands, contemplation, extracts.marinebordereau2025q3, Country Code, kuijpers, sander, shipments, verhagen, joost, halves. After: br_cd, branch, bc.
- **Policy Number** (hidden: pol_no, polno). Before: Policyholder, anything, wording, once, payable, Insurance Intermediary, wrong, inclusive, read, tell. After: POL_NO, legacy_policy_no.
- **Gross Written Premium** (hidden: gwp, gwp_amt). Before: written, 155.2m, trading, 17.0m, total, eur, net, 207.3m, 130.4m, Net Written Premium, Gross written premium (EUR), gross_written_premium_eur. After: gwp, GWP_AMT.
- **Customer Identifier** (hidden: customer id, cust_no, custno). Before: 소실된, 식별번호, refit, 고객당, gold.customer_360, 주인, 마케팅, 동네, deduct, 고객별. After: CUSTOMER_ID, CUST_NO, legacy_customer_no, ci.
- **Birth Date** (hidden: dob, birth_dt, birthday). Before: candidates, apostrophes, fadas, hyphens, folding, caoimhe, nestor, briain, o'briain, names. After: birth_dt, BRTH_DT, DOB, date_of_birth.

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
| … and no column far in meaning from every term (< 0.45) | 64.3% / 57.1% / 0 | 85.7% / 78.6% / 0 | 35.7% / 28.6% / 0 | 7.1% / 0.0% / 0 |
| … and no column far in meaning from every term (< 0.55) | 64.3% / 57.1% / 0 | 78.6% / 71.4% / 0 | 42.9% / 35.7% / 0 | 7.1% / 0.0% / 0 |
| **after, held out** (the variant best on the other two) | 64.3% / 57.1% / 0 | 71.4% / 64.3% / 0 | 35.7% / 28.6% / 0 | – |
| **after: shipped** | 50.0% / 42.9% / 0 | 64.3% / 57.1% / 0 | 50.0% / 42.9% / 0 | 7.1% / 0.0% / 0 |

The chips (struck through: not real by the proxy):

- **Business, before:** Portfolio, ~~보종~~, ~~번호~~, ~~Owner~~, ~~담당~~, ~~기한~~, ~~Action~~, ~~조치~~, 원수보험료(유로), ~~구분~~, 지급보험금(유로), ~~내용~~, Claims paid, commission_eur.
- **Finance and risk, before:** Portfolio, ~~보종~~, ~~번호~~, 직위, ~~Owner~~, 성명, ~~담당~~, ~~기한~~, Role, Ref, ~~Action~~, Name, ~~조치~~, Due.
- **Insurance, before:** Portfolio, ~~보종~~, ~~번호~~, 직위, ~~Owner~~, 성명, ~~담당~~, ~~기한~~, Role, Ref, ~~Action~~, Name, ~~조치~~, Due.
- **The whole dictionary, before:** Portfolio, ~~보종~~, ~~번호~~, ~~Owner~~, ~~담당~~, ~~기한~~, ~~Action~~, ~~조치~~, 원수보험료(유로), ~~구분~~, 지급보험금(유로), ~~내용~~, commission_eur, gross_written_premium_eur.
- **Business, after** (no column far in meaning from every term (< 0.35)): Portfolio, commission_rate, ~~Owner~~, Earned premium, Gross written premium, Broker, Claims paid, ~~Items~~, Layer, Accident year, ~~항목~~, ~~Open claims at month end~~, ~~Paid~~, IBNR.
- **Finance and risk, after** (no column far in meaning from every term (< 0.25)): Portfolio, commission_rate, ~~번호~~, ~~Owner~~, ~~기한~~, Due, Ref, Role, 직위, 성명, Name, ~~구분~~, Earned premium, Month.
- **Insurance, after** (no column far in meaning from every term (< 0.35)): Portfolio, ~~보종~~, ~~기한~~, Due, Role, Name, Month, ~~Items~~, ~~접수 건수~~, ~~Open claims at month end~~, ~~월말 미결 사고(건)~~, ~~Paid~~, ~~Claims notified~~, ~~Movement in incurred~~.
- **Business, shipped:** Portfolio, ~~보종~~, commission_rate, ~~번호~~, ~~담당~~, ~~Owner~~, ~~기한~~, 원수보험료(유로), ~~구분~~, commission_eur, gross_written_premium_eur, 수수료(유로), 수수료율, ~~배석 안건~~.
- **Finance and risk, shipped:** Portfolio, ~~보종~~, commission_rate, ~~번호~~, ~~담당~~, ~~Owner~~, ~~기한~~, Due, Ref, Role, 직위, 원수보험료(유로), 성명, Name.
- **Insurance, shipped:** Portfolio, ~~보종~~, ~~번호~~, ~~담당~~, ~~Owner~~, ~~기한~~, Due, Ref, Role, 직위, 성명, Name, ~~구분~~, ~~배석 안건~~.
- **The whole dictionary, shipped:** Portfolio, ~~보종~~, ~~번호~~, ~~담당~~, ~~Owner~~, ~~기한~~, ~~구분~~, ~~배석 안건~~, ~~Items~~, ~~접수 건수~~, ~~항목~~, ~~Open claims at month end~~, ~~월말 미결 사고(건)~~, ~~Paid~~.

## The shipped values

The module (src/page/application/glossary/suggestions.js) ships values fitted by the same steps (on the three dictionaries the dictionary was made from): weights {"lexical":1,"korean":0.25,"meaning":0.5,"tables":0.25}, options {"k":7,"koreanK":7,"classWeight":0.5,"nameWeight":2,"synonymWeight":1,"aboutWeight":1,"pool":"centroid","top":3,"members":"all","areaBy":"max"}, calibration {"subject":[-1.5,2.23,4.86],"area":[-0.77,1.44,6.56]}, thresholds {"subject":0.5,"area":0.7,"floor":0.1,"chips":3}; synonyms {"meaning":0.5,"abbreviation":1.5,"spelled":1,"column":0,"standard":2,"proper":1,"rare":1,"minScore":0.5,"minMeaning":0.3}; columns {"columns":1,"docs":1,"standard":1.5,"prose":1,"minMeaning":0}.

Fitted on the whole dictionary now: words aboutHigher ({"nameWeight":2,"synonymWeight":1,"aboutWeight":1.5,"classWeight":0.5,"k":7,"koreanK":7}), meaning centroid-all, sum, weights {"lexical":1,"korean":0.25,"meaning":0.25,"tables":0.25}, subject areas by max, calibration {"subject":[-2.39,4.96,5.49],"area":[-1.05,2,8.38]}, thresholds {"subject":0.5,"area":0.7}, floor 0.1; synonyms {"meaning":0.5,"abbreviation":1.5,"spelled":1,"column":0,"standard":2,"proper":1,"rare":1,"minScore":0.5,"minMeaning":0.3}.
