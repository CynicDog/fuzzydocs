# Suggestions while putting a term in

Terms › a dictionary › **용어 입력** helps with each new term from the dictionary, the folder and the schema (the panel
"폴더 정보 기반 추천"):

- **가장 가까운 그룹**: the group (subject area › subject) the term most likely goes in, each chip with how likely it
  is; a filled dot marks a chip sure enough to take.
- **유사어 추천**: synonyms, from the schema's columns and the folder.
- **등록되지 않은 용어**: column names the data uses that no term names, to take as the next term.

The code is `src/page/application/glossary/suggestions.js`; `src/page/interface/terms/records.js` draws it. This page
says how the three were measured, what the numbers were before and after, which thresholds were chosen and why, and
what is still wrong. The numbers are written by `node tools/eval/suggest.mjs` into
[suggestions-report.md](suggestions-report.md); the ones quoted here are copied from it.

## What is measured

**Gold.** The built-in Enterprise Business Dictionary: 699 terms in 20 subject areas and 99 subjects, in three parts,
Business (221 terms, 10 subject areas, 35 subjects), Finance and risk (255, 3, 31) and Insurance (223, 7, 33). Every term
has its place and its synonyms, and its place is predicted among all 99 subjects. **Corpus.** The insurer folder
(`fixtures/insurer`: the drive and the docs, not the browser tests' test drive), 692 documents read by the page's own readers in Node (images are not read,
so no OCR), with the built-in Kestrelmoor schema (78 tables, 677 columns, 275 IT meta standards). The read folder is
cached in `build/eval/`, so a rerun takes a few minutes, or about twenty-five when the signals must be measured again (699 terms in one dictionary).

### Groups

**Leave one out.** Each term is taken out of the dictionary, and its place is predicted from the rest. The space of
meaning (LSA) folds the dictionary's names into concepts, so a term already in the dictionary would be found by its own
names. The space is therefore made again ten times, each time without a tenth of the terms, and each term is predicted
in the space made without it.

**Two conditions.** **Cold**: the name only, as the owner types it. **Warm**: the name, Korean name, definition and
synonyms, as once the form is filled.

**Two levels.** The subject area alone, and subject area › subject.

**Metrics.**

- **top-1, top-3**: the share of terms whose place is first, or among the first three.
- **MRR**: the mean of 1 / the rank of the right place.
- **Coverage at a threshold**: the share of terms shown a suggestion whose confidence reaches it.
- **Selective accuracy**: top-1 among the terms shown one. The accuracy–coverage table gives both for thresholds from
  0.1 to 0.9.
- **Calibration**: the terms bucketed by confidence, the mean confidence against the share right.
- **Baselines**: the most frequent group, and random (top-1 = 1 / groups, MRR = H(groups) / groups).

**Held out.** All weights, the variants, the calibration and the thresholds are fitted on the terms of two parts of the
dictionary (each a group of subject areas) and tested on the third part's terms, all three ways round. **The headline
numbers are the held-out ones**, pooled over the three rotations. Until the dictionary was one, the folds were the three
dictionaries; the parts are what they became, so the protocol holds out the same kinds of terms. The values the module
ships were fitted by the same steps on the three dictionaries; the report fits them again on the whole dictionary and
says whether they are the ones in the code.

### Utility

Putting a term in its place by hand takes two picks: the subject area, then the subject. A right subject chip turns them
into one click, and a right subject area chip fills one field.

- **One-click placement**: the first chip is the right subject.
- **Clicks saved per term**: the share of terms with a right subject among the chips (one click instead of two).
- **First chip sure, and wrong**: how often the dot misleads.

### Synonyms

The 264 terms that have a synonym the folder has: a word in two documents or more, or a column name of the folder or the
schema. Excluded: the name written another way (`branch_code` for Branch Code), the name's own words, and Korean.
Their synonyms are hidden, and the name is typed (cold). The metrics:

- **P@5 and P@10**: an empty place counts as a miss.
- **Shown P@k**: the precision of what is shown.
- **R@10**: the share of the hidden synonyms found in the first ten.
- **Unrecognised**: the proxy for noise. A suggestion counts when it is no name or synonym of any term of the
  dictionary, and no column name of the folder or the schema. It also counts real but unlisted words (country,
  clients), so it is an upper bound on noise.

### Columns no term names

The 14 chips shown with each part of the dictionary in use alone (as the three dictionaries were), and with the whole
dictionary in use, as the page has it. **Real** (the proxy) means the column is one of these, with or without a
currency or unit after it (`_eur`, `(EUR)`): a column or a REMARKS of the schema, or a name or synonym of a term of the
dictionary. Months, weekdays, ordinals and `column_N` are noise whatever the proxy says. The new
ranking puts the schema's columns first, and the proxy counts those as real. So a second precision leaves the schema
out of the proxy: that preference earns nothing there.

## Before and after

### Groups (held out)

Before is the page as it was: the name's LSA cosine with the mean of each group's terms' names, chips above 0.2, four at
most. It reads the name only, so its warm numbers are its cold ones. After is the fusion below, with the threshold
fitted on the other two parts (0.5–0.55 for a subject, 0.7–0.75 for a subject area).

| level | condition | method | top-1 | top-3 | MRR | coverage | selective accuracy |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| subject | cold | before | 0.372 | 0.565 | 0.502 | 99.4% (cos > 0.2) | 37.4% |
| subject | cold | **after** | **0.534** | **0.741** | **0.655** | **49.2%** | **73.8%** |
| subject | warm | before | 0.372 | 0.565 | 0.502 | 99.4% | 37.4% |
| subject | warm | **after** | **0.711** | **0.880** | **0.804** | **67.5%** | **85.6%** |
| subject area | cold | before | 0.515 | 0.750 | 0.662 | 99.4% | 51.8% |
| subject area | cold | **after** | **0.657** | **0.866** | **0.774** | **48.2%** | **83.7%** |
| subject area | warm | before | 0.515 | 0.750 | 0.662 | 99.4% | 51.8% |
| subject area | warm | **after** | **0.818** | **0.966** | **0.890** | **63.7%** | **94.8%** |

Baselines: the most frequent group is right 0% of the time for a subject, and random about 3%.
[suggestions-report.md](suggestions-report.md) has the numbers per part.

**The merge moved the numbers down, and the gain held.** With three dictionaries a term's subject was one of 22 to 43;
in one dictionary it is one of 99, and its subject area one of 20 rather than 4 to 11. Every method lost: cold subject
top-1 went from 0.461 to 0.372 before and from 0.619 to 0.534 after, warm from 0.756 to 0.711, and the cold subject
area from 0.738 to 0.657. What the fusion adds over the page as it was held (+0.16 cold subject top-1, as before; +0.15
MRR, from +0.12), and the confidence still means what it says: fewer terms reach the sure threshold (49.2% cold, 67.5% warm, from
60.5% and 80.8%), and those that do are right as often (73.8% and 85.6%, from 76.5% and 83.3%). The synonyms barely
moved (R@10 0.564 to 0.573; shown P@10 0.625 to 0.677): they come from the schema and the folder, not from the size of
the dictionary.

**Utility (held out).**

| condition | method | one-click placement | right subject among the chips | first chip sure (of which wrong) | clicks saved per term |
| --- | --- | ---: | ---: | ---: | ---: |
| cold | before | 37.2% | 59.8% | – | 0.60 |
| cold | after | **51.6%** | **71.4%** | 52.8% (13.4%) | **0.71** |
| warm | before | 37.2% | 59.8% | – | 0.60 |
| warm | after | **69.8%** | **86.6%** | 70.0% (9.7%) | **0.87** |

Before, more than half the first chips were wrong, and nothing said which ones to trust. After, 45% of the first chips
are wrong when cold, and those are mostly the unmarked ones. (With the three dictionaries: one-click placement 60.2%
cold and 74.2% warm.)

### Synonyms

| | P@5 | P@10 | shown P@10 | R@10 | any right in 10 | unrecognised | words shown |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| before | 0.008 | 0.006 | 0.007 | 0.055 | 6.4% | 82.2% | 9.7 |
| after (held out) | **0.141** | **0.070** | **0.677** | **0.573** | **61.7%** | **11.3%** | 1.2 |

For Branch Code, before: netherlands, country, verhagen, joost, advocaten, rijnhaven, bosch, kuijpers, sander,
contemplation. After: br_cd, branch, bc. Before took only the name's first word ("branch") into the space of meaning,
and that word's neighbours are the Rotterdam branch's people and places.

P@10 stays low because a term has one or two synonyms in the folder: ten places cannot be filled with right ones. The
page now shows about one word per term, and that word is right 68% of the time.

### Columns no term names

| in use | precision before | after | before, without the schema in the proxy | after |
| --- | ---: | ---: | ---: | ---: |
| Business alone | 50.0% | 78.6% | 42.9% | 64.3% |
| Finance and risk alone | 64.3% | 92.9% | 57.1% | 85.7% |
| Insurance alone | 50.0% | 57.1% | 42.9% | 42.9% |
| the whole dictionary | 21.4% | 14.3% | 14.3% | 0.0% |

No month, ordinal or `column_N` is left: `column_1` was a chip before. With the whole dictionary in use, the folder's
real columns are nearly all named already (Earned premium, Broker, Layer, Accident year are terms), so what is left is
mostly what the proxy cannot credit: Owner, Items, Paid, Claims notified, Movement in incurred. The low precision there
says the dictionary covers the folder, not that the chips got worse; one alone in use, a part shows what the others
would add, as the three dictionaries did.

## How each part works, and what helped

### Groups: four signals, fused

Each signal gives every group a score, and the weighted sum ranks them.

| signal | what it is | alone, held-out MRR subject cold / warm | the fusion without it |
| --- | --- | ---: | ---: |
| before (centroid of names) | | 0.502 / 0.539 | |
| **words** | TF-IDF over each term's name (×2), synonyms and definition (×1), class words ×0.5; the 7 nearest terms vote for their groups | 0.586 / 0.780 | 0.523 / 0.690 |
| **Korean** | the same over the Korean names' two-letter pieces | – / 0.471 | 0.655 / 0.796 |
| **meaning** | the LSA cosine with the mean of the group's terms (names, synonyms, definitions) | 0.495 / 0.606 | 0.614 / 0.774 |
| **tables** | the columns it names (by name, REMARKS or abbreviation) in the schema and the folder's tables; the groups of the terms naming the other columns there | 0.164 / 0.176 (it speaks for a third of the terms) | 0.622 / 0.796 |
| all four | weights 1, 0.25, 0.5, 0.25 shipped; 1, 0.25, 0.25, 0.25 fitted held out | **0.655 / 0.804** | |

**What helped:**

- **Words over the dictionary itself.** This is the largest gain. The terms' definitions count: leaving them out drops
  cold MRR from 0.586 to 0.506. Weighing them at 1 rather than 0.5 is best (1.5 is as good).
- **Class words weighed down.** Code, Date, Number, Amount, Rate, Identifier and the like are shared by groups that
  have little else in common. Weighing them ×2 loses (0.508); ×0.5 or ×0.2 wins (0.579).
- **Votes from several neighbours.** One nearest term (k = 1) scores 0.472; 7 to 15 score about 0.58.
- **Meaning, fused.** Alone it is no better than before, but taking it out of the fusion costs 0.04 MRR. Its errors are
  not the words' errors.
- **Tables.** When the schema has the column, its neighbours are telling: taking the signal out costs 0.033 cold MRR.
  The schema gives most of it; the folder's tables add a little.
- **A subject area by its best subject**, not the sum of its subjects.

**What did not help:**

- **Meaning by the nearest term (max), or the mean of the three nearest**, instead of the group's centroid. Both were
  worse in every condition.
- **Korean, cold.** Cold has no Korean name. Warm, Korean alone is fair (0.471), but fused it adds almost nothing,
  because the definition says the same.
- **Reciprocal-rank fusion.** The weighted sum won in every rotation.

### The confidence and the thresholds

The fused best score and its margin over the second are turned into a probability by a logistic fit:
`σ(a + b·best + c·(best − second))`, for each level. Held out, it is close to calibrated. In the bucket 0.5–0.6, 53% are
right; in 0.7–0.8, 77%; in 0.9–1.0, 94% (the report has every bucket).

- **Sure subject: confidence ≥ 0.5.** The lowest threshold whose selective accuracy reaches **0.8** on the parts
  fitted on. Held out it gives 73.8% cold and 85.6% warm, at 49% and 68% coverage. A subject marked sure is wrong about
  one time in five cold, one in seven warm.
- **Sure subject area: ≥ 0.7.** The target is **0.9**: the subject area alone is shown when the subject is not sure, so
  it must be the safer claim. Held out it gives 83.7% cold and 94.8% warm.
- **Floor: 0.1.** A chip less likely than one in ten is clutter. Above it the chips are useful (the right subject among
  them, or the right subject area first) for more than half the terms shown them. That held at every floor tried, so
  the lowest was taken.

**The policy.**

1. The best subject is sure: up to three subject chips, the first with a filled dot.
2. Else the best subject area is sure: that subject area alone first (filled dot; clicking it fills the first level and
   leaves the subject empty), then up to two of its subjects.
3. Else up to three subject chips, none marked.

Each chip's title gives its percentage.

### A column name dropped on the form

Dragging a column name onto the form (`suggestTerm`, `src/page/application/glossary/suggest.js`) fills in its place by
the same fusion. The name read from the column, its Korean name, its definition and its spellings are the draft. The
place is filled only when it is sure:

- the subject, when its confidence reaches 0.5;
- else the subject area alone, when its confidence reaches 0.7;
- else nothing.

A place filled in wrong costs more than an empty one, so it must be right about five times in six. Before, the place
was the group with the best sum of three scores: the LSA cosine of the name's specific words with the group's names, 0.6
× the share of those words its terms' names use, and 0.5 × the columns beside it. A group was filled in from a score of
0.3. Scored on the same held-out records, name only, it gave:

- top-1 0.567 and MRR 0.682;
- a place filled in for 99% of the terms, right for 57%.

The fusion gave top-1 0.619 and MRR 0.725 on the same records, and its sure places were right 76.5% of the time, at 60%
coverage (measured on the three dictionaries; on the one, 0.534, 0.655 and 73.8% at 49%). That comparison is approximate: the page's own cosine of the whole name stands in for that of the specific
words, and the tables' votes are scaled by the best.

### Synonyms

Candidates come from four places:

- the words of the space of meaning nearest the **whole** name (before, only its first word);
- the folder's column names, and the schema's and IT meta's columns;
- the name's initials, where the folder writes them;
- the column the schema describes with the name: `BR_CD` is described "Branch Code".

Each is scored by its meaning's cosine (×0.5), whether it abbreviates the name (×1.5; `BR_CD`, `POL_NO`, `GWP_AMT`,
MCR), how near it is spelled (×1), and being the described column (×2). It loses 1 for a proper name and 1 for a rare
word. Only a score of 0.5 or more is shown.

- **Abbreviation evidence.** Each part abbreviates a word of the name, in order: its first letter, then some of its
  others (BR, BRCH for branch). Or a part is the initials of several words. NO, ID, IND, QTY and a few others are
  taken by convention.
- **Proper names.** A word written capitalised (not in capitals throughout, which is an acronym) in the middle of a
  sentence more than 60% of the time, and never a column, is left out: Joost, Verhagen, Rijnhaven. Before the
  all-capitals case was told apart, MCR and SFCR were taken for names.
- **A word only near in meaning is rarely a synonym.** Of the 352 hidden synonyms, 28 were found only by meaning, and
  most of those were acronyms, which abbreviation now finds. The fit gives meaning weight 0.5, so a word with nothing
  else for it is not shown. "Near it in meaning" is therefore mostly empty now. That is what the data supports.

### Columns no term names

The 80 most used columns that no term names are weighed. Left out:

- months, weekdays, ordinals, plain numbers and years, and `column_N`, `Unnamed`, `No.`;
- columns of notes (half their values five words or more: Action, Decision);
- a term's own name with a unit after it (`gross_written_premium_eur`, where Gross Written Premium is a term: it is
  registered).

Then a column of the schema or the IT meta ranks first, then by how many columns and how many files use it.

Dropping a generic word that sits far from every term in meaning was measured at four cutoffs. It helped no rotation
held out, so it is off.

## Known limits

- **One corpus, written with the dictionary.** The insurer folder and its schema were generated, and the
  dictionary's synonyms were partly written from the same schema (`pol_no`, `br_cd`). The synonym numbers, and the
  tables signal, are higher than a real company's folder would give. Held out, the parts differ, but the corpus is
  shared.
- **Group sizes differ.** Finance and risk has 3 subject areas, so its subject-area numbers are easy (the most frequent
  area alone is right 60% of the time).
- **Insurance and Business miss the subject target cold.** At the threshold fitted on the other two parts, the sure
  subjects are right 66% of the time for Insurance and 74% for Business, cold; warm, 83% and 81%. Insurance's
  subjects (Policy, Policy lifecycle, Cover; Claim, Claim handling) share many words.
- **The shipped values are the three dictionaries' fit.** Fitted again on the whole dictionary, the weights give meaning
  0.25 rather than 0.5, the words take definitions at 1.5, and the calibration is steeper (subject [-2.14, 4.67,
  5.17]) and the sure subject's threshold 0.55 rather than 0.5; the subject area's (0.7) and the floor (0.1) are the
  same. The module was not changed with the merge: refitting
  it is a separate step, to be measured on its own.
- **The meaning signal is the folder's.** With no folder open, the words, Korean and schema signals still work, but the
  panel is shown only with a folder, as before.
- **The proxies.** Unrecognised overstates noise. Real columns are judged by names alone: `Owner`, `Paid` and `Claims
  notified` are struck through, though `Paid` is a business measure.
- **A synonym's precision is per word shown.** About one word is shown per term. The owner sees fewer suggestions, but
  most of them are right.
- **Calibration is for the first chip.** The confidence of the second and third chips comes from the same curve, at
  their score and a negative margin. It is a reasonable reading, not a calibrated one.
- **Cost.** The group model is made once per dictionary, folder and schema. The first name typed after a change pays for
  it: a few tens of milliseconds on the insurer folder. The case of the folder's words is counted once per folder, for
  the proper-name test.

## Rerunning

```
node tools/eval/suggest.mjs            # docs/concepts/suggestions-report.md
node tools/eval/suggest.mjs --fresh    # the signals measured again
```

The cache keys hold the folder's files and the code that makes the signals. The shipped constants (the `export const`
lines of `suggestions.js`) are left out of the keys, so changing a weight reruns in about two minutes. The script says
whether the shipped values are the ones fitted on the whole dictionary.
