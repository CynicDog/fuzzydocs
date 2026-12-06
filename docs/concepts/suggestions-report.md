# Suggestions: evaluation report

Written by `node tools/eval/suggest.mjs`; docs/concepts/suggestions.md says what is measured and why. Do not edit by hand.

- **Corpus:** fixtures/insurer (drive and docs), 692 documents read by the page's own readers (images not read: no OCR); 551 column names in the folder's tables. The registry: the built-in Kestrelmoor schema, 78 tables, 275 standard columns.
- **Gold:** the built-in Enterprise Business Dictionary, 699 terms in 99 subjects and 20 subject areas, in three parts: Business 221 terms in 35 subjects and 10 subject areas; Finance and risk 255 terms in 31 subjects and 3 subject areas; Insurance 223 terms in 33 subjects and 7 subject areas. A term's subject is predicted among all 99.
- **Protocol:** each term held out of the dictionary (leave one out); the space of meaning made again without a tenth of the dictionary at a time (10 folds), so the held-out term's names are never folded into it. **Cold:** the name only, as the owner types it. **Warm:** name, Korean name, definition and synonyms.
- **Held out:** weights, the calibration and the thresholds fitted on the terms of two parts and tested on the third part's, all three ways; the held-out numbers, pooled over the three, are the headline. The target selective accuracy is 0.8 for a subject and 0.9 for a subject area.
- 0 of 699 terms are alone in their subject: held out, their subject is gone and cannot be found (counted as misses).

## Groups: before and after (held out)

**Before:** the page now, the name's LSA cosine with the mean of each group's terms' names, a chip above 0.2, four at most; it reads the name only, so warm is cold. **After:** the fusion, fitted on the other two parts; the chip shown when its calibrated confidence reaches the threshold fitted on them.

| level | condition | method | top-1 | top-3 | MRR | threshold (Business / Finance and risk / Insurance held out) | coverage | selective accuracy |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| subject | cold | before | 0.372 | 0.565 | 0.502 | cos > 0.2 | 99.4% | 37.4% |
| subject | cold | **after** | **0.534** | **0.741** | **0.655** | 0.50 / 0.55 / 0.50 | **49.2%** | **73.8%** |
| subject | warm | before | 0.372 | 0.565 | 0.502 | cos > 0.2 | 99.4% | 37.4% |
| subject | warm | **after** | **0.711** | **0.880** | **0.804** | 0.50 / 0.55 / 0.50 | **67.5%** | **85.6%** |
| area | cold | before | 0.515 | 0.750 | 0.662 | cos > 0.2 | 99.4% | 51.8% |
| area | cold | **after** | **0.657** | **0.866** | **0.774** | 0.70 / 0.75 / 0.70 | **48.2%** | **83.7%** |
| area | warm | before | 0.515 | 0.750 | 0.662 | cos > 0.2 | 99.4% | 51.8% |
| area | warm | **after** | **0.818** | **0.966** | **0.890** | 0.70 / 0.75 / 0.70 | **63.7%** | **94.8%** |

A subject's coverage and accuracy are of the subject chip; a subject area's, of the best subject area (which the page shows alone when the subject is not sure enough). Before, a subject area is the first chip's.

### Per part, held out

| held out | condition | level | random top-1 / MRR | most frequent top-1 / MRR | before top-1 / MRR | after top-1 / top-3 / MRR | after coverage at selective accuracy |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Business | cold | subject | 0.029 / 0.118 | 0.000 / 0.026 | 0.357 / 0.483 | 0.516 / 0.697 / 0.625 | 53.8% at 73.9% |
| Business | cold | area | 0.100 / 0.293 | 0.000 / 0.105 | 0.489 / 0.624 | 0.588 / 0.796 / 0.713 | 51.6% at 82.5% |
| Business | warm | subject | 0.029 / 0.118 | 0.000 / 0.026 | 0.357 / 0.483 | 0.688 / 0.837 / 0.781 | 67.9% at 81.3% |
| Business | warm | area | 0.100 / 0.293 | 0.000 / 0.105 | 0.489 / 0.624 | 0.774 / 0.946 / 0.859 | 61.1% at 92.6% |
| Finance and risk | cold | subject | 0.032 / 0.130 | 0.000 / 0.079 | 0.380 / 0.508 | 0.549 / 0.761 / 0.674 | 40.0% at 83.3% |
| Finance and risk | cold | area | 0.333 / 0.611 | 0.600 / 0.764 | 0.569 / 0.712 | 0.714 / 0.902 / 0.818 | 38.0% at 90.7% |
| Finance and risk | warm | subject | 0.032 / 0.130 | 0.000 / 0.079 | 0.380 / 0.508 | 0.753 / 0.918 / 0.838 | 67.1% at 91.2% |
| Finance and risk | warm | area | 0.333 / 0.611 | 0.600 / 0.764 | 0.569 / 0.712 | 0.886 / 0.984 / 0.932 | 63.9% at 98.8% |
| Insurance | cold | subject | 0.030 / 0.124 | 0.000 / 0.063 | 0.377 / 0.513 | 0.534 / 0.762 / 0.663 | 55.2% at 65.9% |
| Insurance | cold | area | 0.143 / 0.370 | 0.000 / 0.198 | 0.480 / 0.643 | 0.659 / 0.892 / 0.783 | 56.5% at 79.4% |
| Insurance | warm | subject | 0.030 / 0.124 | 0.000 / 0.063 | 0.377 / 0.513 | 0.686 / 0.879 / 0.789 | 67.7% at 83.4% |
| Insurance | warm | area | 0.143 / 0.370 | 0.000 / 0.198 | 0.480 / 0.643 | 0.785 / 0.964 / 0.874 | 65.9% at 92.5% |

### The fits

| held out | words variant | meaning variant | fusion | weights (words, Korean, meaning, tables) | subject areas by | calibration subject [a, b, c] | calibration area | thresholds subject / area | train MRR |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Business | aboutHigher | centroid-all | sum | 1, 0.25, 0.25, 0.25 | max | [-1.84, 3.69, 6] | [-0.33, -0.16, 10.18] | 0.5 / 0.7 | 0.742 |
| Finance and risk | aboutHigher | centroid-all | sum | 1, 0.25, 0.25, 0.25 | max | [-2.07, 4.53, 4.43] | [-1.11, 2.26, 7.14] | 0.55 / 0.75 | 0.715 |
| Insurance | aboutHigher | centroid-all | sum | 1, 0.25, 0.25, 0.25 | max | [-2.51, 5.82, 5.17] | [-1.68, 4.57, 7.19] | 0.5 / 0.7 | 0.731 |

## Each signal alone (the whole dictionary, no fitting)

MRR, and top-1 in brackets, at each level. The words signal's variants: class words (Code, Date, Number, Amount, Rate…) weighed 1 (base), 0.5, 0.2 or 2; definitions left out of the terms' words (noAbout); k nearest terms 1, 3, 7 or 15. The meaning signal's: a group scored by the mean of its terms' vectors (centroid), its nearest term (max) or the mean of its three nearest (top); a term by its name, all its names, or its names and definition.

| signal | cold subject | cold area | warm subject | warm area |
| --- | ---: | ---: | ---: | ---: |
| before: the page now (centroid of names; warm text given) | 0.502 (0.372) | 0.662 (0.515) | 0.539 (0.381) | 0.738 (0.601) |
| words: base | 0.561 (0.472) | 0.701 (0.609) | 0.706 (0.602) | 0.819 (0.725) |
| words: classLow | 0.579 (0.488) | 0.719 (0.629) | 0.724 (0.615) | 0.850 (0.768) |
| words: classLower | 0.579 (0.489) | 0.719 (0.632) | 0.725 (0.618) | 0.849 (0.765) |
| words: classNone | 0.572 (0.488) | 0.702 (0.624) | 0.725 (0.619) | 0.849 (0.765) |
| words: classHigh | 0.508 (0.422) | 0.646 (0.536) | 0.645 (0.529) | 0.765 (0.657) |
| words: noAbout | 0.506 (0.429) | 0.658 (0.585) | 0.564 (0.474) | 0.727 (0.635) |
| words: aboutHigh | 0.586 (0.492) | 0.719 (0.627) | 0.780 (0.694) | 0.881 (0.817) |
| words: aboutHigher | 0.585 (0.495) | 0.719 (0.628) | 0.786 (0.705) | 0.887 (0.827) |
| words: aboutHighK15 | 0.589 (0.475) | 0.731 (0.634) | 0.772 (0.662) | 0.889 (0.818) |
| words: k1 | 0.472 (0.472) | 0.559 (0.559) | 0.632 (0.632) | 0.714 (0.714) |
| words: k3 | 0.542 (0.479) | 0.675 (0.605) | 0.701 (0.619) | 0.811 (0.734) |
| words: k15 | 0.585 (0.475) | 0.738 (0.649) | 0.729 (0.612) | 0.857 (0.773) |
| words: k15classLower | 0.589 (0.478) | 0.738 (0.648) | 0.733 (0.615) | 0.862 (0.775) |
| Korean names | 0.000 (0.000) | 0.000 (0.000) | 0.471 (0.392) | 0.603 (0.509) |
| meaning: centroid-name | 0.502 (0.372) | 0.525 (0.343) | 0.539 (0.381) | 0.471 (0.272) |
| meaning: centroid-names | 0.491 (0.356) | 0.522 (0.342) | 0.548 (0.388) | 0.466 (0.265) |
| meaning: centroid-all | 0.495 (0.359) | 0.486 (0.300) | 0.606 (0.464) | 0.447 (0.243) |
| meaning: max-name | 0.480 (0.362) | 0.491 (0.300) | 0.454 (0.310) | 0.442 (0.242) |
| meaning: max-names | 0.464 (0.338) | 0.476 (0.279) | 0.483 (0.349) | 0.439 (0.239) |
| meaning: max-all | 0.466 (0.330) | 0.464 (0.276) | 0.582 (0.458) | 0.436 (0.236) |
| meaning: top-name | 0.460 (0.316) | 0.498 (0.302) | 0.482 (0.329) | 0.451 (0.249) |
| meaning: top-names | 0.473 (0.349) | 0.491 (0.293) | 0.498 (0.348) | 0.451 (0.252) |
| meaning: top-all | 0.474 (0.339) | 0.469 (0.279) | 0.570 (0.433) | 0.439 (0.239) |
| tables: schema and folder | 0.164 (0.132) | 0.227 (0.200) | 0.176 (0.137) | 0.252 (0.215) |
| tables: schema only | 0.138 (0.107) | 0.193 (0.166) | 0.146 (0.114) | 0.207 (0.177) |
| tables: folder only | 0.034 (0.027) | 0.051 (0.047) | 0.050 (0.037) | 0.081 (0.070) |

How often a signal has anything to say (cold / warm): words 96.7% / 100.0%, Korean 0.0% / 89.3%, meaning 99.4% / 100.0%, tables 33.9% / 40.5%.

### Fused, and each signal taken out (held out)

| fusion | cold subject | cold area | warm subject | warm area |
| --- | ---: | ---: | ---: | ---: |
| all four | 0.655 (0.534) | 0.774 (0.657) | 0.804 (0.711) | 0.890 (0.818) |
| without lexical | 0.523 (0.389) | 0.683 (0.546) | 0.690 (0.558) | 0.814 (0.705) |
| without korean | 0.655 (0.534) | 0.774 (0.657) | 0.796 (0.697) | 0.887 (0.808) |
| without meaning | 0.614 (0.519) | 0.749 (0.658) | 0.774 (0.677) | 0.880 (0.807) |
| without tables | 0.622 (0.499) | 0.748 (0.625) | 0.796 (0.704) | 0.883 (0.808) |

Each row fitted again without the signal, the same held-out way.

## Accuracy and coverage by threshold (held out)

Each held-out term's calibrated confidence for its best subject (or subject area), from the fit without its part. Coverage: the share of terms shown a suggestion at that threshold; selective accuracy: the share of those whose suggestion is right.

**subject**

| confidence ≥ | cold coverage | cold accuracy | warm coverage | warm accuracy |
| --- | ---: | ---: | ---: | ---: |
| 0.1 | 100.0% | 53.4% | 100.0% | 71.1% |
| 0.2 | 98.0% | 54.0% | 100.0% | 71.1% |
| 0.3 | 84.4% | 58.0% | 96.4% | 73.0% |
| 0.4 | 65.8% | 66.7% | 82.4% | 79.2% |
| 0.5 | 52.9% | 72.7% | 69.4% | 84.7% |
| 0.6 | 42.1% | 78.6% | 59.4% | 89.6% |
| 0.7 | 33.2% | 81.9% | 49.4% | 91.9% |
| 0.8 | 25.0% | 86.3% | 39.2% | 93.8% |
| 0.9 | 14.9% | 89.4% | 27.9% | 96.4% |

**area**

| confidence ≥ | cold coverage | cold accuracy | warm coverage | warm accuracy |
| --- | ---: | ---: | ---: | ---: |
| 0.1 | 100.0% | 65.7% | 100.0% | 81.8% |
| 0.2 | 100.0% | 65.7% | 100.0% | 81.8% |
| 0.3 | 99.0% | 66.2% | 100.0% | 81.8% |
| 0.4 | 92.6% | 68.0% | 98.6% | 82.1% |
| 0.5 | 75.1% | 73.9% | 87.1% | 86.7% |
| 0.6 | 62.9% | 79.1% | 75.8% | 90.6% |
| 0.7 | 50.2% | 83.8% | 65.8% | 95.0% |
| 0.8 | 40.2% | 86.5% | 53.8% | 96.0% |
| 0.9 | 26.3% | 90.2% | 39.8% | 97.8% |

The page now, by its cosine (not a probability), for comparison: 

| cosine ≥ | coverage | subject accuracy |
| --- | ---: | ---: |
| 0.2 | 99.4% | 37.4% |
| 0.3 | 98.7% | 37.5% |
| 0.4 | 95.7% | 38.1% |
| 0.5 | 89.7% | 38.9% |
| 0.6 | 77.8% | 40.3% |
| 0.7 | 51.9% | 47.1% |
| 0.8 | 23.9% | 47.9% |

### Calibration (held out)

**subject** (cold and warm together)

| confidence | terms | mean confidence | observed accuracy |
| --- | ---: | ---: | ---: |
| 0.1–0.2 | 14 | 0.159 | 0.214 |
| 0.2–0.3 | 120 | 0.262 | 0.275 |
| 0.3–0.4 | 228 | 0.352 | 0.311 |
| 0.4–0.5 | 181 | 0.448 | 0.459 |
| 0.5–0.6 | 146 | 0.544 | 0.527 |
| 0.6–0.7 | 132 | 0.650 | 0.727 |
| 0.7–0.8 | 128 | 0.748 | 0.773 |
| 0.8–0.9 | 150 | 0.855 | 0.847 |
| 0.9–1.0 | 299 | 0.962 | 0.940 |

**area** (cold and warm together)

| confidence | terms | mean confidence | observed accuracy |
| --- | ---: | ---: | ---: |
| 0.2–0.3 | 7 | 0.251 | 0.143 |
| 0.3–0.4 | 55 | 0.362 | 0.436 |
| 0.4–0.5 | 202 | 0.451 | 0.446 |
| 0.5–0.6 | 164 | 0.545 | 0.537 |
| 0.6–0.7 | 159 | 0.647 | 0.610 |
| 0.7–0.8 | 154 | 0.749 | 0.825 |
| 0.8–0.9 | 195 | 0.852 | 0.851 |
| 0.9–1.0 | 462 | 0.968 | 0.948 |

## Utility: placing a term

Putting a term in its place by hand is two picks (subject area, subject). A right subject chip makes them one click; a right subject area chip fills one field. **One-click placement:** the first chip is the right subject. Before: the chips above 0.2, four at most, none marked sure. After, held out: the best subject marked sure when its confidence reaches the subject threshold; else, when its subject area's reaches the area threshold, that subject area alone first (sure), then its best subjects; else the best subjects while the first reaches the floor; three chips at most, a further one shown while its own confidence reaches the floor. The floor is the lowest (from 0.1: a chip right less than one time in ten is clutter) at which the chips shown are useful for at least half the terms shown them, on the two parts fitted on.

| condition | method | chips shown | one-click placement | right subject among the chips | subject area first | first chip wrong | first chip sure | clicks saved per term | fields filled per term |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| cold | before | 99.4% | 37.2% | 59.8% | 0.0% (0.0% right) | 62.2% | 0.0% (0.0% wrong) | 0.60 | 1.20 |
| cold | after | 99.7% | 51.6% | 71.4% | 3.6% (3.0% right) | 45.1% | 52.8% (13.4% wrong) | 0.71 | 1.43 |
| warm | before | 99.4% | 37.2% | 59.8% | 0.0% (0.0% right) | 62.2% | 0.0% (0.0% wrong) | 0.60 | 1.20 |
| warm | after | 100.0% | 69.8% | 86.6% | 2.4% (2.4% right) | 27.8% | 70.0% (9.7% wrong) | 0.87 | 1.73 |

Floors fitted: Business held out 0.1, Finance and risk held out 0.1, Insurance held out 0.1.

## Synonyms

The 264 terms (of 699) with a synonym the folder has: a word in two documents or more, a column name of the folder or the schema; not the name written another way (branch_code for Branch Code), not one of its own words, not Korean. The synonyms hidden, the name typed (cold). **Unrecognised** stands in for noise: a suggestion that is no name or synonym of any term of the dictionary and no column name of the folder or the schema. It counts a real but unlisted word (country, clients) as noise too, so it is an upper bound.

P@k counts an empty place as a miss (a short list is penalised); "shown P@k" is the precision of what is shown.

| part | terms | method | P@5 | P@10 | shown P@5 | shown P@10 | R@10 | any right in 10 | unrecognised | words shown |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Business | 96 | before | 0.002 | 0.004 | 0.002 | 0.004 | 0.026 | 0.042 | 83.0% | 9.6 |
| Business | 96 | after | 0.090 | 0.045 | 0.451 | 0.448 | 0.332 | 0.365 | 11.0% | 1.2 |
| Finance and risk | 53 | before | 0.011 | 0.009 | 0.012 | 0.010 | 0.085 | 0.094 | 84.5% | 9.5 |
| Finance and risk | 53 | after | 0.128 | 0.064 | 0.829 | 0.829 | 0.585 | 0.623 | 7.1% | 0.8 |
| Insurance | 115 | before | 0.010 | 0.007 | 0.010 | 0.007 | 0.065 | 0.070 | 80.6% | 9.9 |
| Insurance | 115 | after | 0.190 | 0.095 | 0.752 | 0.752 | 0.770 | 0.826 | 12.5% | 1.5 |
| **all** | 264 | before | 0.008 | 0.006 | 0.008 | 0.007 | 0.055 | 0.064 | 82.2% | 9.7 |
| **all** | 264 | after | 0.141 | 0.070 | 0.678 | 0.677 | 0.573 | 0.617 | 11.3% | 1.2 |

Weights fitted held out (on the other two parts):

| held out | meaning | abbreviation | spelled | column | standard | proper | rare | minScore | minMeaning |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Business | 0.5 | 1.5 | 1 | 0 | 2 | 1 | 1 | 0.5 | 0.3 |
| Finance and risk | 0.5 | 1.5 | 1 | 0 | 2 | 1 | 1 | 0.5 | 0.3 |
| Insurance | 0.5 | 1.5 | 0.3 | 0 | 2 | 1 | 1 | 0.55 | 0.3 |

- **Branch Code** (hidden: br_cd). Before: netherlands, Country Code, verhagen, bosch, joost, events.rotterdamcontainerfire.claim, kuijpers, sander, annelies, advocaten. After: BR_CD, branch, bc.
- **Policy Number** (hidden: pol_no, polno). Before: Policyholder, anything, w91, kinsale, marina, read, swords, maynooth, t12, d06. After: POL_NO, legacy_policy_no.
- **Gross Written Premium** (hidden: gwp, gwp_amt). Before: written, Premium, eur, total, trading, net, 207.3m, 155.2m, portfolio, 79.8m, Gross written premium (EUR), gross_written_premium_eur. After: GWP_AMT, gwp.
- **Customer Identifier** (hidden: customer id, cust_no, custno). Before: deduct, refit, gold.customer_360, collects, discussing, moment, notice, upgrade, angry, Contact Person. After: CUSTOMER_ID, CUST_NO, legacy_customer_no, ci.
- **Birth Date** (hidden: dob, birth_dt, birthday). Before: legacy_customer_no, valid_to, folding, twins, apostrophes, briain, fadas, hyphens, o'briain, organisations. After: birth_dt, BRTH_DT, DOB, date_of_birth.

## Columns no term names

The 14 chips for each part of the dictionary in use alone (the space folded with it), and for the whole dictionary in use, as the page has it. **Real** (the proxy): the column, with or without a currency or unit after it (`_eur`, `(EUR)`, `(€k)`), is a column (physical name) or a description (REMARKS) of the schema, or a name or synonym of a term of the dictionary. A column that is a term in use with a unit after it is not offered (it is registered). Months, weekdays, ordinals and unnamed columns (column_N) are noise whatever the proxy says. The after method prefers the IT meta's columns, which the proxy also counts as real: the second precision leaves the schema out of the proxy, so that preference earns nothing there.

| chips | Business in use: precision / no schema in the proxy / sure noise | Finance and risk in use: precision / no schema in the proxy / sure noise | Insurance in use: precision / no schema in the proxy / sure noise | The whole dictionary in use: precision / no schema in the proxy / sure noise |
| --- | ---: | ---: | ---: | ---: |
| before: the page now | 50.0% / 42.9% / 1 | 64.3% / 57.1% / 1 | 50.0% / 42.9% / 1 | 21.4% / 14.3% / 2 |
| noise left out | 50.0% / 42.9% / 0 | 64.3% / 57.1% / 0 | 42.9% / 35.7% / 0 | 7.1% / 0.0% / 0 |
| … and notes columns | 57.1% / 50.0% / 0 | 71.4% / 64.3% / 0 | 50.0% / 42.9% / 0 | 7.1% / 0.0% / 0 |
| … and the schema's columns first | 78.6% / 64.3% / 0 | 92.9% / 85.7% / 0 | 57.1% / 42.9% / 0 | 14.3% / 0.0% / 0 |
| … and no column far in meaning from every term (< 0.25) | 71.4% / 57.1% / 0 | 85.7% / 78.6% / 0 | 57.1% / 42.9% / 0 | 14.3% / 0.0% / 0 |
| … and no column far in meaning from every term (< 0.35) | 71.4% / 57.1% / 0 | 85.7% / 78.6% / 0 | 64.3% / 50.0% / 0 | 14.3% / 0.0% / 0 |
| … and no column far in meaning from every term (< 0.45) | 71.4% / 57.1% / 0 | 85.7% / 71.4% / 0 | 64.3% / 50.0% / 0 | 14.3% / 0.0% / 0 |
| … and no column far in meaning from every term (< 0.55) | 78.6% / 64.3% / 0 | 78.6% / 64.3% / 0 | 50.0% / 35.7% / 0 | 14.3% / 0.0% / 0 |
| **after, held out** (the variant best on the other two) | 78.6% / 64.3% / 0 | 92.9% / 85.7% / 0 | 57.1% / 42.9% / 0 | – |
| **after: shipped** | 78.6% / 64.3% / 0 | 92.9% / 85.7% / 0 | 57.1% / 42.9% / 0 | 14.3% / 0.0% / 0 |

The chips (struck through: not real by the proxy):

- **Business, before:** Portfolio, ~~Owner~~, ~~Action~~, Claims paid, commission_eur, commission_rate, gross_written_premium_eur, ~~Decision~~, ~~Items~~, ~~column_1~~, Earned premium, ~~Paid~~, Accident year, ~~Claims notified~~.
- **Finance and risk, before:** Portfolio, ~~Owner~~, Role, Ref, ~~Action~~, Name, Due, Claims paid, commission_eur, commission_rate, gross_written_premium_eur, ~~Decision~~, ~~Items~~, ~~column_1~~.
- **Insurance, before:** Portfolio, ~~Owner~~, Role, Ref, ~~Action~~, Name, Due, commission_eur, gross_written_premium_eur, ~~Decision~~, ~~Items~~, ~~column_1~~, ~~Paid~~, ~~Claims notified~~.
- **The whole dictionary, before:** Portfolio, ~~Owner~~, ~~Action~~, commission_eur, gross_written_premium_eur, ~~Decision~~, ~~Items~~, ~~column_1~~, ~~Paid~~, ~~Claims notified~~, ~~Movement in incurred~~, ~~Open claims at month end~~, ~~No.~~, ~~Plan~~.
- **Business, after** (the schema's columns first): Portfolio, commission_rate, ~~Owner~~, commission_eur, gross_written_premium_eur, Earned premium, Gross written premium, Broker, Claims paid, ~~Items~~, Layer, Accident year, Category, ~~Open claims at month end~~.
- **Finance and risk, after** (the schema's columns first): Portfolio, commission_rate, ~~Owner~~, Due, Ref, Role, Name, commission_eur, gross_written_premium_eur, Earned premium, Month, Gross written premium, Broker, Claims paid.
- **Insurance, after** (the schema's columns first): Portfolio, ~~Owner~~, Due, Ref, Role, Name, Month, ~~Items~~, Category, ~~Open claims at month end~~, ~~Paid~~, Amount, ~~Claims notified~~, ~~Movement in incurred~~.
- **Business, shipped:** Portfolio, commission_rate, ~~Owner~~, commission_eur, gross_written_premium_eur, Earned premium, Gross written premium, Broker, Claims paid, ~~Items~~, Layer, Accident year, Category, ~~Open claims at month end~~.
- **Finance and risk, shipped:** Portfolio, commission_rate, ~~Owner~~, Due, Ref, Role, Name, commission_eur, gross_written_premium_eur, Earned premium, Month, Gross written premium, Broker, Claims paid.
- **Insurance, shipped:** Portfolio, ~~Owner~~, Due, Ref, Role, Name, Month, ~~Items~~, Category, ~~Open claims at month end~~, ~~Paid~~, Amount, ~~Claims notified~~, ~~Movement in incurred~~.
- **The whole dictionary, shipped:** Portfolio, ~~Owner~~, ~~Items~~, Category, ~~Open claims at month end~~, ~~Paid~~, ~~Claims notified~~, ~~Movement in incurred~~, ~~Plan~~, ~~EAC~~, ~~Earned~~, ~~Incurred movement~~, ~~Incurred to earned~~, ~~Large~~.

## The shipped values

The module (src/page/application/glossary/suggestions.js) ships values fitted by the same steps (on the three dictionaries the dictionary was made from): weights {"lexical":1,"korean":0.25,"meaning":0.5,"tables":0.25}, options {"k":7,"koreanK":7,"classWeight":0.5,"nameWeight":2,"synonymWeight":1,"aboutWeight":1,"pool":"centroid","top":3,"members":"all","areaBy":"max"}, calibration {"subject":[-1.5,2.23,4.86],"area":[-0.77,1.44,6.56]}, thresholds {"subject":0.5,"area":0.7,"floor":0.1,"chips":3}; synonyms {"meaning":0.5,"abbreviation":1.5,"spelled":1,"column":0,"standard":2,"proper":1,"rare":1,"minScore":0.5,"minMeaning":0.3}; columns {"columns":1,"docs":1,"standard":1.5,"prose":1,"minMeaning":0}.

Fitted on the whole dictionary now: words aboutHigher ({"nameWeight":2,"synonymWeight":1,"aboutWeight":1.5,"classWeight":0.5,"k":7,"koreanK":7}), meaning centroid-all, sum, weights {"lexical":1,"korean":0.25,"meaning":0.25,"tables":0.25}, subject areas by max, calibration {"subject":[-2.14,4.67,5.17],"area":[-1,2.01,8.33]}, thresholds {"subject":0.55,"area":0.7}, floor 0.1; synonyms {"meaning":0.5,"abbreviation":1.5,"spelled":1,"column":0,"standard":2,"proper":1,"rare":1,"minScore":0.5,"minMeaning":0.3}.
