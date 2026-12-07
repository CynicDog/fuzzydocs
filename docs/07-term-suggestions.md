# Term suggestions

This document covers what the page suggests while a term is put in, and how each suggestion was measured: the group a
term goes in, its synonyms, and the columns no term names; the numbers before and after; the thresholds chosen and
why; and what is still wrong. The numbers are written by `node tools/eval/suggest.mjs` into the [evaluation
report](07-term-suggestions-report.md); the ones quoted here are copied from it. Where the form and the panel sit in
the page is in [Business terms](05-business-terms.md#putting-a-term-in); the space of meaning the *meaning* signal
reads is in [The meaning space (LSA)](04-meaning-space.md). It also covers how a term's [inferred mentions](#inferred-mentions) were
measured: forms the dictionary does not list, put forward on a term's page.

Previous: [Dictionary principles](06-dictionary-principles.md). Next: [Data governance](08-data-governance.md).

Terms › a dictionary › **용어 입력** helps with each new term from the dictionary, the folder and the schema (the
panel *Suggested from the folder*):

- **가장 가까운 그룹**: the group (subject area › subject) the term most likely goes in, each chip with how likely it
  is; a filled dot marks a chip sure enough to take.
- **유사어 추천**: synonyms, from the schema's columns and the folder.
- **등록되지 않은 용어**: column names the data uses that no term names, to take as the next term.

The code is `src/page/application/glossary/suggestions.js`; `src/page/interface/terms/records.js` draws it.

## What is measured

**Gold.** The built-in Enterprise Business Dictionary: 838 terms in 21 subject areas and 111 subjects, in three parts,
Business (244 terms, 10 subject areas, 36 subjects), Finance and risk (275, 3, 32) and Insurance (319, 8, 43). Every
term has its place and its synonyms, and its place is predicted among all 111 subjects.

**Corpus.** The insurer folder as `tools/eval/corpus.mjs` reads it (`fixtures/insurer`: the English and Korean drives
and documents, not the browser tests' test drive): 1,381 documents read by the page's own readers in Node (images are
not read, so no OCR), 1,055 column names in the folder's tables, with the built-in Kestrelmoor schema (78 tables, 275
standard columns). The read folder is cached in `build/eval/`, so a rerun takes a few minutes, and much longer when
the signals must be measured again.

### Groups

**Leave one out.** Each term is taken out of the dictionary, and its place is predicted from the rest. The space of
meaning folds the dictionary's names into concepts, so a term already in the dictionary would be found by its own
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

**Held out.** All weights, the variants, the calibration and the thresholds are fitted on the terms of two parts of
the dictionary (each a group of subject areas) and tested on the third part's terms, all three ways round. **The
headline numbers are the held-out ones**, pooled over the three rotations. Until the dictionary was one, the folds were
the three dictionaries; the parts are what they became, so the protocol holds out the same kinds of terms. The values
the module ships were fitted by the same steps on the three dictionaries; the report fits them again on the whole
dictionary and says whether they are the ones in the code.

### Utility

Putting a term in its place by hand takes two picks: the subject area, then the subject. A right subject chip turns
them into one click, and a right subject area chip fills one field.

- **One-click placement**: the first chip is the right subject.
- **Clicks saved per term**: the share of terms with a right subject among the chips (one click instead of two).
- **First chip sure, and wrong**: how often the dot misleads.

### Synonyms

The 272 terms that have a synonym the folder has: a word in two documents or more, or a column name of the folder or
the schema. Excluded: the name written another way (`branch_code` for Branch Code), the name's own words, and Korean.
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
dictionary. Months, weekdays, ordinals and `column_N` are noise whatever the proxy says. The new ranking puts the
schema's columns first, and the proxy counts those as real. So a second precision leaves the schema out of the proxy:
that preference earns nothing there.

## Before and after

### Groups (held out)

Before is the page as it was: the name's LSA cosine with the mean of each group's terms' names, chips above 0.2, four
at most. It reads the name only, so its warm numbers are its cold ones. After is the fusion below, with the threshold
fitted on the other two parts (0.5–0.6 for a subject, 0.7–0.75 for a subject area).

| level | condition | method | top-1 | top-3 | MRR | coverage | selective accuracy |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| subject | cold | before | 0.328 | 0.519 | 0.460 | 99.3% (cos > 0.2) | 33.1% |
| subject | cold | **after** | **0.494** | **0.700** | **0.616** | **44.0%** | **73.2%** |
| subject | warm | before | 0.328 | 0.519 | 0.460 | 99.3% | 33.1% |
| subject | warm | **after** | **0.674** | **0.864** | **0.779** | **58.5%** | **85.5%** |
| subject area | cold | before | 0.488 | 0.732 | 0.638 | 99.3% | 49.2% |
| subject area | cold | **after** | **0.621** | **0.844** | **0.749** | **45.7%** | **81.2%** |
| subject area | warm | before | 0.488 | 0.732 | 0.638 | 99.3% | 49.2% |
| subject area | warm | **after** | **0.801** | **0.961** | **0.880** | **57.0%** | **94.8%** |

Baselines: the most frequent group is right at most 8% of the time for a subject (Insurance), and random about 3%. The
[report](07-term-suggestions-report.md#per-part-held-out) has the numbers per part.

**The gain held as the dictionary grew.** With three dictionaries a term's subject was one of 22 to 43; in one
dictionary it is one of 99, then 101 with the Korean-standard terms, then 111 with the life and health terms. The page
as it was lost each time: cold subject top-1 0.461, then 0.372 (699 terms), then 0.338 (758 terms), then 0.328 (838
terms). The fusion lost less: 0.619, then 0.534, then 0.533, then 0.494, ten more subjects to tell apart, most of them
near the non-life insurance ones. What it adds over the page as it was: +0.166 cold subject top-1 and +0.156 MRR (0.460
to 0.616). Fewer terms reach the sure threshold than with three dictionaries (44.0% cold and 58.5% warm, from 60.5%
and 80.8%), and those that do are right as often (73.2% and 85.5%, from 76.5% and 83.3%).

**Utility (held out).**

| condition | method | one-click placement | right subject among the chips | first chip sure (of which wrong) | clicks saved per term |
| --- | --- | ---: | ---: | ---: | ---: |
| cold | before | 32.8% | 56.4% | – | 0.56 |
| cold | after | **47.4%** | **67.4%** | 48.8% (12.9%) | **0.67** |
| warm | before | 32.8% | 56.4% | – | 0.56 |
| warm | after | **65.8%** | **84.4%** | 61.8% (8.6%) | **0.84** |

Before, about two first chips in three were wrong (66.5%), and nothing said which ones to trust. After, 49% of the
first chips are wrong when cold, and those are mostly the unmarked ones. (With the three dictionaries: one-click
placement 60.2% cold and 74.2% warm.)

### Synonyms

| | P@5 | P@10 | shown P@10 | R@10 | any right in 10 | unrecognised | words shown |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| before | 0.005 | 0.004 | 0.004 | 0.035 | 4.4% | 86.8% | 9.8 |
| after (held out) | **0.142** | **0.071** | **0.686** | **0.577** | **62.1%** | **12.1%** | 1.2 |

For Branch Code, before: netherlands, contemplation, extracts.marinebordereau2025q3, verhagen, kuijpers, sander,
joost, counsel, advocaten, rijnhaven. After: BR_CD, branch, bc. Before took only the name's first word ("branch")
into the space of meaning, and that word's neighbours are the Rotterdam branch's people and places.

P@10 stays low because a term has one or two synonyms in the folder: ten places cannot be filled with right ones. The
page shows about one word per term, and that word is right 69% of the time.

### Columns no term names

| in use | precision before | after | before, without the schema in the proxy | after |
| --- | ---: | ---: | ---: | ---: |
| Business alone | 35.7% | 50.0% | 28.6% | 42.9% |
| Finance and risk alone | 50.0% | 64.3% | 42.9% | 57.1% |
| Insurance alone | 50.0% | 50.0% | 42.9% | 42.9% |
| the whole dictionary | 35.7% | 7.1% | 28.6% | 0.0% |

No month, ordinal or `column_N` is a chip. With the whole dictionary in use, the folder's real columns are nearly all
named already (Earned premium, Broker, Layer, Accident year are terms), so what is left is mostly what the proxy cannot
credit: the Korean edition's generic headers (보종, 번호, 담당, 기한, 구분) and Owner, Items, Paid, Open claims at month
end. The low precision there says the dictionary covers the folder, not that the chips got worse; one alone in use, a
part shows what the others would add, as the three dictionaries did.

## How each part works, and what helped

### Groups: four signals, fused

Each signal gives every group a score, and the weighted sum ranks them (`GROUP_WEIGHTS`, `GROUP_OPTIONS`).

| signal | what it is | alone, MRR subject cold / warm | the fusion without it, held out |
| --- | --- | ---: | ---: |
| before (centroid of names) | | 0.460 / 0.476 | |
| **words** | TF-IDF over each term's name (×2), synonyms and definition (×1), class words ×0.5; the 7 nearest terms vote for their groups | 0.557 / 0.706 | 0.461 / 0.673 |
| **Korean** | the same over the Korean names' two-letter pieces | – / 0.500 | 0.616 / 0.778 |
| **meaning** | the LSA cosine with the mean of the group's terms (names, synonyms, definitions) | 0.436 / 0.562 | 0.591 / 0.753 |
| **tables** | the columns it names (by name, REMARKS or abbreviation) in the schema and the folder's tables; the groups of the terms naming the other columns there | 0.137 / 0.139 (it speaks for a third of the terms) | 0.607 / 0.782 |
| all four | weights 1, 0.25, 0.5, 0.25 shipped; 1, 0 to 0.25, 0.25, 0.25 fitted held out | **0.616 / 0.779** | |

**What helped:**

- **Words over the dictionary itself.** This is the largest gain: the fusion without it drops to 0.461 cold. The
  terms' definitions count: leaving them out drops cold MRR from 0.543 to 0.497; weighing them more raises it to
  0.570.
- **Class words weighed down.** Code, Date, Number, Amount, Rate, Identifier and the like are shared by groups that
  have little else in common. Weighing them ×2 loses (0.519); ×0.5 wins (0.581).
- **Votes from several neighbours.** One nearest term (k = 1) scores 0.467; 7 to 15 score 0.56 to 0.59.
- **Meaning, fused.** Alone it is weaker than the words, but taking it out of the fusion costs 0.030 MRR cold and 0.024
  warm. Its errors are not the words' errors ([The meaning space](04-meaning-space.md#what-uses-it)).
- **Tables.** When the schema has the column, its neighbours are telling: taking the signal out costs 0.021 cold MRR.
  The schema gives most of it (0.127 alone); the folder's tables add a little (0.031 alone).
- **A subject area by its best subject**, not the sum of its subjects.

**What did not help:**

- **Meaning by the nearest term (max), or the mean of the three nearest**, instead of the group's centroid. Both were
  worse in every condition.
- **Korean.** Cold has no Korean name. Warm, Korean alone is fair (0.504), but fused it adds nothing (taking it out
  moves MRR by 0.002), because the definition says the same. Two of the three held-out fits give it weight 0.
- **Reciprocal-rank fusion.** The weighted sum won in every rotation.

### The confidence and the thresholds

The fused best score and its margin over the second are turned into a probability by a logistic fit,
$\sigma(a + b \cdot \mathrm{best} + c \cdot (\mathrm{best} - \mathrm{second}))$, for each level
(`GROUP_CALIBRATION`). Held out, it is close to calibrated: in the bucket 0.5–0.6, 54% are right; in 0.7–0.8, 75%; in
0.9–1.0, 94% (the report has every bucket).

- **Sure subject: confidence ≥ 0.5** (`GROUP_SHOW`). The lowest threshold whose selective accuracy reaches **0.8** on
  the parts fitted on. Held out it gives 73.2% cold and 85.5% warm, at 44% and 59% coverage. A subject marked sure is
  wrong about one time in four cold, one in seven warm.
- **Sure subject area: ≥ 0.7.** The target is **0.9**: the subject area alone is shown when the subject is not sure,
  so it must be the safer claim. Held out it gives 81.2% cold and 94.8% warm.
- **Floor: 0.1.** A chip less likely than one in ten is clutter. Above it the chips are useful (the right subject among
  them, or the right subject area first) for more than half the terms shown them. That held at every floor tried, so
  the lowest was taken.

**The policy.**

1. The best subject is sure: up to three subject chips, the first with a filled dot.
2. Else the best subject area is sure: that subject area alone first (filled dot; clicking it fills the first level
   and leaves the subject empty), then up to two of its subjects.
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
was the group with the best sum of three scores: the LSA cosine of the name's specific words with the group's names,
0.6 × the share of those words its terms' names use, and 0.5 × the columns beside it. A group was filled in from a
score of 0.3. Scored on the same held-out records, name only, on the three dictionaries, it gave:

- top-1 0.567 and MRR 0.682;
- a place filled in for 99% of the terms, right for 57%.

The fusion gave top-1 0.619 and MRR 0.725 on the same records, and its sure places were right 76.5% of the time, at
60% coverage. On the 838 terms it gives 0.494 and 0.616, and 73.2% at 44%. That comparison is approximate: the page's
own cosine of the whole name stands in for that of the specific words, and the tables' votes are scaled by the best.

### Synonyms

Candidates come from four places (`synonymCandidates`):

- the words of the space of meaning nearest the **whole** name (before, only its first word), from a cosine of 0.3;
- the folder's column names, and the schema's and IT meta's columns;
- the name's initials, where the folder writes them;
- the column the schema describes with the name: `BR_CD` is described "Branch Code".

Each is scored (`SYNONYM_WEIGHTS`) by its meaning's cosine (×0.5), whether it abbreviates the name (×1.5; `BR_CD`,
`POL_NO`, `GWP_AMT`, MCR), how near it is spelled (×1), and being the described column (×2). It loses 1 for a proper
name and 1 for a rare word. Only a score of 0.5 or more is shown.

- **Abbreviation evidence.** Each part abbreviates a word of the name, in order: its first letter, then some of its
  others (BR, BRCH for branch). Or a part is the initials of several words. NO, ID, IND, QTY and a few others are
  taken by convention.
- **Proper names.** A word written capitalised (not in capitals throughout, which is an acronym) in the middle of a
  sentence more than 60% of the time, and never a column, is left out: Joost, Verhagen, Rijnhaven. Before the
  all-capitals case was told apart, MCR and SFCR were taken for names.
- **A word only near in meaning is rarely a synonym.** In the measurement on 699 terms, of the 352 hidden synonyms, 28
  were found only by meaning, and most of those were acronyms, which abbreviation now finds. The fit gives meaning
  weight 0.5, so a word with nothing else for it is not shown. "Near it in meaning" is therefore mostly empty. That is
  what the data supports.

### Columns no term names

The 80 most used columns that no term names are weighed. Left out:

- months, weekdays, ordinals, plain numbers and years, and `column_N`, `Unnamed`, `No.`;
- columns of notes (half their values five words or more: Action, Decision);
- a term's own name with a unit after it (`gross_written_premium_eur`, where Gross Written Premium is a term: it is
  registered).

Then a column of the schema or the IT meta ranks first, then by how many columns and how many files use it.

Dropping a generic word that sits far from every term in meaning was measured at four cutoffs. Held out, the cutoff
fitted on the other two parts helped two rotations and hurt the third (Insurance, 50.0% to 35.7%), so it is off.

## Known limits

- **One corpus, written with the dictionary.** The insurer folder and its schema were generated, and the dictionary's
  synonyms were partly written from the same schema (`pol_no`, `br_cd`). The synonym numbers, and the tables signal,
  are higher than a real company's folder would give. Held out, the parts differ, but the corpus is shared. Since the
  Korean edition (#186), the corpus holds both editions of each document.
- **Group sizes differ.** Finance and risk has 3 subject areas, so its subject-area numbers are easy (the most frequent
  area alone is right 58.5% of the time).
- **Insurance and Business miss the subject target.** At the threshold fitted on the other two parts, the sure
  subjects are right 61% of the time for Insurance and 78% for Business, cold; warm, 76% and 87%. Insurance's subjects
  (Policy, Policy lifecycle, Cover; Claim, Claim handling) share many words.
- **The shipped values are the three dictionaries' fit.** Fitted again on the whole dictionary, the weights give
  meaning 0.25 rather than 0.5, the words weigh definitions higher, the calibration is steeper (subject
  [−2.16, 4.42, 4.94]), and the thresholds are 0.55 for a subject and 0.75 for a subject area rather than 0.5 and 0.7;
  the floor (0.1) is the same. The module was not changed with the merge: refitting it is a separate step, to be
  measured on its own.
- **The meaning signal is the folder's.** With no folder open, the words, Korean and schema signals still work, but the
  panel is shown only with a folder.
- **The proxies.** Unrecognised overstates noise. Real columns are judged by names alone: `Owner`, `Paid` and `Claims
  notified` are struck through, though `Paid` is a business measure.
- **A synonym's precision is per word shown.** About one word is shown per term. The owner sees fewer suggestions, but
  most of them are right.
- **Calibration is for the first chip.** The confidence of the second and third chips comes from the same curve, at
  their score and a negative margin. It is a reasonable reading, not a calibrated one.
- **Cost.** The group model is made once per dictionary, folder and schema. The first name typed after a change pays
  for it: a few tens of milliseconds on the insurer folder. The case of the folder's words is counted once per folder,
  for the proper-name test.

## Inferred mentions

A term's page puts forward forms of the term its dictionary does not list, where the context says they are the term
([Business terms](05-business-terms.md#inferred-mentions)). `node tools/eval/inferred.mjs --books <folder>` measures
them and writes the [inferred mentions report](07-term-suggestions-inferred-report.md); the numbers below are copied
from it. The hand labels are in `tools/eval/inferred-labels.json`.

### The protocol

The corpus is the insurer folder (`fixtures/insurer`, English and Korean, 1,381 documents, images not read) with the
built-in dictionary and the Kestrelmoor schema's standard words; and, as an out-of-domain sample, 40 PDF books on
computing (ANTLR, distributed systems, Spark, Trino, asyncio, the theory of computation, database internals,
terminology work), each five times, 27 million characters. Three runs:

- **Held-out synonyms.** Each term's synonyms written like an abbreviation (one token: a code with `_` or `-`, or its
  letters, in order, those of another of its names, from its first letter, two or more fewer, and not a word of it) or
  like a typo (five letters or more, one or two edits from another of its names) are taken out of the dictionary, all
  at once, and the space of meaning is made without them. The test is broader than the form rules, so the recall says
  what the rules miss. A held-out synonym the folder writes is to come back as its term's candidate.
- **Injected typos.** 160 terms, by a seeded draw among those whose name the folder writes, each given a one-edit typo of
  the longest word of its name (a random edit at a random place, never a word the folder has) in one or two documents,
  in memory; the documents are cut into words again and the corpus made again. The typo is to come back.
- **The books**, with the whole dictionary: what is put forward in a folder that is not about its business.

The weights are fitted on the labelled candidates of two parts of the dictionary (business; finance and risk;
insurance) and tested on the third, all three ways; the threshold, the calibration and the precision are those
out-of-fold. The shipped weights (`INFERRED_WEIGHTS`) are fitted on all of them, and the report says whether the code
holds them.

### Labelling

A candidate (a term and a form with a context) is true when it is a held-out synonym or an injected typo of its term,
and false when it is another term's held-out synonym. Every other candidate, 192 of 426, was labelled by hand from its
place, by meaning: true when the place writes the term's concept (`'CUS' customer request` for Customer, `PERIL_CD` for
Cause of Loss Code, "Polciy Status Code" for Insurance Contract, LDAP's `OU` for Organizational Unit), false otherwise:
a person's initials, an alias, an acronym of something else, or a related but other concept (`RPT_DT` is the adjuster's
report date, not the notification date; "Excgss of Loss" is excess of loss, not the excess). Each label says why. One
person labelled them; some of the true typos are injected ones seen by another term (Ptyment in "Claim Ptyment Amount",
for Payment).

### The numbers

- **Precision:** at the chosen threshold, `INFERRED_SHOW`, 0.35, the lowest whose out-of-fold shown precision is 0.9 or
  more, 249 of 272 shown candidates are true (91.5%): 248 of 270 in the insurer folder, 1 of 2 in the books. At 0.9 it
  is 97.4%.
- **Held-out synonyms:** of the 222 written in the folder, 55.0% are found as a form, 38.3% with a context, 36.0% shown
  (abbreviation-like 38.9%; typo-like 5.3%, mostly spellings a folder writes throughout, such as amortisation, which
  the rarity rule leaves out on purpose).
- **Injected typos:** 62.5% shown; 80.8% of those keeping the first letter and the last two (94.2% found as a form).

| confidence (out-of-fold) | candidates | mean confidence | share true |
| --- | ---: | ---: | ---: |
| 0.0–0.2 | 135 | 0.06 | 3.7% |
| 0.2–0.4 | 25 | 0.30 | 24.0% |
| 0.4–0.6 | 16 | 0.49 | 68.8% |
| 0.6–0.8 | 38 | 0.71 | 81.6% |
| 0.8–1.0 | 212 | 0.96 | 95.8% |

### Noise and its filters

| noise | example | filter |
| --- | --- | --- |
| a prefix that is a word | cut, art, court, custom, broke, claim | the prefix and skeleton rules |
| a query's alias or qualified column | c.clsd_dt, HD.FIRST_NAME, RR.RAISED_AMT | dotted tokens are no form; capitals before `.` are an alias |
| a query's keyword or type | INT, SET, END | a reserved list |
| people's initials in change logs | 2025-03-14 DL First version | capitals after a date |
| a common word as a truncation or standard abbreviation | set, act, pre, art, GIVE | capitals only, and only as a code |
| an acronym of something else | CDN, BAN, SFS, DES, CRL in the books | the document spells it out as other words |
| another form of the word as a typo | complain, treats, reinsured, 사고월 | the last two letters, the last syllable |
| a real word as a typo | spare, slate, saves, older, assumed, 실계약 | rare in the folder; the word written right in the document |
| a typo inside another term's name | Email Addjress for Postal Address | corrected, it is the other term's longer name |
| generic names as the subject's | Code, Date, Name near anything | names in a quarter of the documents or more do not count |
| a term the folder never writes, near anything in meaning | Representative Name in the books | no meaning signal unless the term is written |

### What is still wrong

- **The term's letters, another concept.** `CLM_ID` is a claim's key, not its number; `VAL_DT` the valuation date, not
  the payment date; two-letter initialisms that happen to fit (`LP` lapsed).
- **Another term's synonym**, hidden by the held-out run, is counted false; in use, a form that is another term's name is
  never put forward.
- **Recall by design.** Two-letter pieces that are not a word's first and last consonant (`br` of branch) come only
  through the IT meta's standard words; a word cut short in lower case in prose is never shown; spellings a folder
  writes throughout are no typos; abbreviations written as separate words ("acct rec") are not looked for.
- **Injected typos are non-words** by construction, easier than real slips.

## Rerunning

```
node tools/eval/suggest.mjs            # docs/07-term-suggestions-report.md
node tools/eval/suggest.mjs --fresh    # the signals measured again
node tools/eval/inferred.mjs --books <folder of PDF books>    # docs/07-term-suggestions-inferred-report.md
```

The cache keys hold the folder's files and the code that makes the signals. The shipped constants (the `export const`
lines of `src/page/application/glossary/suggestions.js`) are left out of the keys, so changing a weight reruns in a
few minutes. The script says whether the shipped values are the ones fitted on the whole dictionary.
