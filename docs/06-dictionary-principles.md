# Dictionary principles: lessons from building a dictionary

This document holds what building fuzzydocs' Terms page and its built-in Enterprise Business Dictionary taught about
organizing meaning: sixteen lessons, the principles without IT, and where this dictionary still falls short. What the
dictionary is and how the page uses it is in [Business terms](05-business-terms.md); how the page suggests a new
term's place and synonyms is in [Term suggestions](07-term-suggestions.md).

Previous: [Business terms](05-business-terms.md). Next: [Term suggestions](07-term-suggestions.md).

The dictionary has 838 terms in 21 subject areas and 111 subjects, with 91 formulas, each term in Korean too
([Business terms](05-business-terms.md#the-built-in-dictionary)). It was built first as three dictionaries
(enterprise, insurance, finance and actuarial) and then merged into one. The work was about a company's data, but most
of what it taught is older than computers and wider than IT. Librarians, terminologists, lexicographers and data
modellers have each solved parts of the same problem: how to give a growing body of knowledge names that many people
can find, agree on and keep using for years. The lessons below apply to a company glossary, a research group's shared
vocabulary, a library, a product catalogue or a person's own notes.

Each lesson states the principle, says why it holds, and says what we did (or failed to do) in this dictionary.

## Part 1. What a dictionary is for

### 1. Organize concepts, not words

A word, the idea it stands for and the things in the world it points at are three different things. Ogden and Richards
drew them as the semantic triangle [1]. ISO 704 [2] builds terminology work on the same separation. Objects are
"perceived or conceived", abstracted into concepts, and "the link between an object and its designation or definition
is made through the concept" (5.1). A designation is attributed to the concept, never to the objects themselves. Most
dictionary failures come from collapsing the three:

- One word, two concepts: "Revenue" in Sales (booked orders) and in Finance (recognized revenue). Treated as one entry,
  the two departments disagree forever and both think the dictionary is wrong.
- Two words, one concept: "Client", "Customer" and `CUST`. Treated as three entries, the same fact is counted three
  times.
- A concept with no word yet: the analyst's "accounts that bought once and never again". Until it has a name and a
  definition, nobody can ask for it.

**The principle:** each entry is a concept with a stable identity. Names, translations and abbreviations are attributes
of the concept, not the entry itself.

*In this dictionary:* each term is a record with an id. Its English name, Korean name and synonyms all hang from that
record, and a test enforces that no name or synonym belongs to two terms.

### 2. Many doors, one room

Furnas, Landauer, Gomez and Dumais [3] asked people to name the same objects and commands. Two people chose the same word
less than 20% of the time. This is the *vocabulary problem*, and no amount of training makes it go away: people will
always come at a concept from different words.

So a dictionary needs **one preferred name** (so that what is written down is consistent) and **many entry points** (so
that whatever word someone starts from, they arrive at the same place). SKOS [4] states this structure plainly:

- `prefLabel`: the one preferred name, at most one per language;
- `altLabel`: the other names people really use;
- `hiddenLabel`: forms that should be found but never shown, such as misspellings and abbreviations.

ISO 704 names the ideal *monosemy*: one term for one concept, and one concept for one term (7.2.1). Synonymy and
homonymy break it. Real vocabularies never reach it, which is why the doors are needed, but two of its distinctions keep
the doors honest:

- **Synonyms and quasi-synonyms.** Synonyms have the same intension and can be swapped anywhere. Quasi-synonyms have
  almost the same intension and can be swapped only in some contexts, like "dashboard" and "instrument panel" (7.2.4).
  A list of synonyms that mixes in quasi-synonyms leads people to the wrong concept part of the time.
- **Preferred, admitted and deprecated terms.** A standardized terminology marks each term's status (8.1). A deprecated
  term is still recorded, with the reason it was rejected, so that whoever still uses it is pointed at the right one.

Entry points must not overlap. When one word truly means two things, it becomes two entries, each marked with its
subject field (ISO 704 6.3.4: "⟨programming⟩ pointer" and "⟨user interface⟩ pointer") or with a qualifier
(ISO 25964 [5]: "Mercury (planet)" and "Mercury (element)"). Never let one alias lead to two rooms.

*In this dictionary:* every term has synonyms that include how columns are really written (`cust_id`, `qty`, `po_no`),
because a database column is just another person who chose a different word. Fuzzy and Korean-aware matching add
further doors that nobody had to list.

Merging the three built-in dictionaries into one tested the last rule. Each was clean alone, and together they let
one alias lead to two rooms: "retention" was a synonym of Customer Retention Rate in the enterprise dictionary, while
an insurer writes it for the part of a risk kept from reinsurance; "discount rate" named a price discount, while the
insurer's `lic_balance.discount_rate` is the IFRS 17 rate; "severity" was a risk's Impact and a claim's average cost;
"line of business" a business unit and a class of insurance. An audit set every synonym against every other term's
names, synonyms and definition words and against how the insurer's corpus uses it. Each such word now leads to the
concept the documents mean by it (Net Retention, Valuation Discount Rate, Claim Severity, Line of Business Code), and
the price discount was renamed Price Discount Rate. A word that means different things in different parts of the
business and none in particular (estimate, outstanding, turnover, model, to date) is no term's synonym.

The life and health terms met the same rule in Korean. 특약 was a synonym of the reinsurance Treaty, and a life
insurer's 특약 is a rider, the 특별약관 added to a 주계약 (보험업감독규정 제1-2조제9호). The rider has the bare word
now, since policy conditions, product codes and an agent's screens all say it that way. The treaty keeps 재보험특약
and 특약재보험, and the Korean registry's treaty column says 재보험특약. In the same way 해지 stays the Cancellation of
either party, and the policyholder's surrender of a long-term policy is 해약, a term of its own whose note says it is a
kind of Cancellation.

### 3. Every term must earn its place

What justifies adding a term? Library science calls it **warrant** [6, 7]:

- **Literary warrant** (Hulme, 1911): the term is used in the material being organized.
- **User warrant:** people search for it or ask about it.
- **Organizational warrant:** the institution needs it for a decision, a report or a law.

Dictionaries built from imagination get both ends wrong. They fill up with terms nobody uses, and they miss the words
that the documents are full of.

**The principle:** grow the dictionary from evidence, and measure the evidence rather than argue about it.

*In this dictionary:* the overview shows both ends of the warrant.
- "Terms in the data but not in the dictionary" (등록되지 않은 용어) are candidates with literary warrant.
- "Terms not used" (사용되지 않은 용어) are terms this corpus gives no warrant for. They aren't wrong, but they are
  the last ones to spend effort on.

## Part 2. Writing definitions

### 4. Define by genus and difference, and say only what the thing is

The oldest rule still works best. A definition names the broader class the concept belongs to (genus), then states what
sets this concept apart within that class (difference). ISO 704 calls this an *intensional definition* and prefers it to
every other kind (6.2.1): "lead pencil: pencil whose graphite core is fixed in a wooden casing that is removed for usage
by sharpening". An entry reads as a sentence with the copula left out: "[A] lead pencil [is a] pencil whose…" (6.3.1).
ISO/IEC 11179-4 [8] adds rules for data definitions. A definition:

- is stated in the singular;
- says what the concept is, not what it is for, how it is made or who handles it;
- is precise and concise;
- stands alone, without needing other definitions to be read first;
- is not circular, so it doesn't use its own term.

ISO 704 adds the ways a definition goes wrong:

- **Circular** (6.4.1), within one definition ("tree height: tree height measured from…") or across two that define each
  other. The **substitution principle** exposes both (6.3.5): a definition is valid only if it can replace its term in a
  text without loss of or change in meaning.
- **Too broad or too narrow** (6.4.2). "Writing instrument composed of a barrel and a refill" lets ball-point pens in.
  Adding "push-button" shuts some mechanical pencils out.
- **Negative** (6.4.3). Say what the concept is, not what it is not, unless the absence is itself essential
  ("nonconformity: non-fulfilment of a specified requirement").
- **Hidden definitions** (6.3.3). "Pencil whose wooden casing is fixed around graphite, a soft, black form of carbon"
  quietly defines graphite too. Each concept gets its own definition.
- **Open-ended lists** (6.4.2). "Conifer such as cedars, cypresses, firs, etc." is not a definition. Typical members go in
  a note.

ISO 704 also asks for definitions to be **systemic** (6.3.2). They should be coordinated so that the concept system can
be rebuilt from the definitions alone. In practice, the genus a definition names should itself be in the dictionary or be
one of the few concepts so basic that they need no definition (6.3.1).

Everything else a person wants to say about a term is valuable, but it belongs in a field of its own:

| Field | Changes | Example |
|---|---|---|
| Definition | Almost never | An invoice is a commercial document that states what a buyer owes a seller for goods or services. |
| Business rule | Each policy change | Invoices over 10M KRW need two approvals. |
| Procedure | Each system change | Issued from the billing system after shipment. |
| Example | Freely | INV-2026-00412 |
| Note | Freely | Called a "bill" in the retail division. |

Fields are split by **how fast they change**. A definition mixed with a rule has to be rewritten every time the rule
changes, and each rewrite risks changing the meaning by accident. ISO 704 draws the same line: "all secondary and extra
information on a concept … shall be given in a note that complements the definition" (6.5). That covers non-essential
characteristics, optional parts, typical members of the extension and explanations.

*In this dictionary:* the first version broke this. 32 of its 289 definitions carried their examples inside them ("A
three-letter code, from ISO 4217, for a currency, such as USD, EUR or KRW"). Three hid other definitions in parentheses,
and five ended in a contrast ("…, not their average") that is a remark rather than a characteristic. All 40 were
rewritten after a reading of ISO 704:2000. The examples and remarks moved to a new **Note** field, and a test now rejects
"such as", "e.g.", "etc.", "including", "for example", parentheses and trailing contrasts in any definition. Six negative
definitions stay, because there the absence is essential: a *Lead* is not yet qualified, an *Order Backlog* is not yet
delivered.

### 5. For a measure, define the calculation, not the idea

"Days Sales Outstanding" sounds well defined until two analysts compute it. One divides by receivables at the end of the
period and the other by the average, and their results differ by days. Published sources disagree too. A metric without
a formula, a convention, a period and a unit isn't defined: it's a negotiation that gets reopened in every meeting.

There is a second reason to be exact. Goodhart's law, in Strathern's phrasing: "When a measure becomes a target, it
ceases to be a good measure" [9]. Once a number drives rewards, people quietly adjust what goes into it. An explicit
formula is the only defence.

**The principle:** for every measure, write the formula over other defined terms, and name the convention wherever
sources differ. When the convention changes, record it as a new version rather than editing the old one in place.

*In this dictionary:* 90 metrics have formulas written over the dictionary's own terms, and the page runs them on the
folder's tables. Where CFA Institute, OpenStax, SHRM or PMI conventions differ, the definition says which convention is
used (DSO with receivables at the end of the period, DPO against cost of goods sold, churn against customers at the
start).

### 6. Compose names from a small set of parts

ISO/IEC 11179-5 and UN/CEFACT's Core Components [10] build a data element's name from parts:

```
object class   +  property      +  representation term
Customer          Birth             Date            → Customer Birth Date
Order             Line              Amount          → Order Line Amount
Employee          Identifier                        → Employee Identifier
```

The representation term comes from a short closed list: Identifier, Code, Date, Amount, Quantity, Rate, Name,
Indicator, Text.

This is the most important scaling lesson in the whole project: **list the primitives and compose the rest.** About 50
object classes, 100 properties and 10 representation terms generate tens of thousands of predictable names, and none of
those names had to be listed or memorized. A reader who has never seen "Supplier Postal Code" still knows what it is. A
machine can split `SUPP_PSTL_CD` into its parts and find it.

The same idea appears far from IT. Ranganathan's faceted classification builds a book's class number from facets instead
of listing every subject [11]. Chemistry names compounds by rule rather than by a list. ISO 704's principles for forming
terms say the same from the language side (7.3):
- *transparency*: build a term from a delimiting characteristic, so its meaning can be partly read from its form, but
  avoid characteristics that technology will soon change;
- *consistency*: new terms follow the pattern of the system they join, as nylon, orlon and dacron do;
- *linguistic economy*: keep terms as short as accuracy allows.

It also warns that well-established terms should not be changed without compelling reasons, even poorly formed ones
(7.3.1).

*In this dictionary:* data-element names end in a representation term wherever one fits, and synonyms carry the
abbreviated forms that column names use. What the dictionary does **not** do yet is store the parts as parts. A
dictionary that did could generate and check names rather than only list them.

## Part 3. Organizing

### 7. A tree is one axis; the world has several

Every hierarchy chooses one way to cut the world and forces everything else into that cut. Does "Invoice Amount" belong
under Billing or under Finance? Does "Employee Email" belong under People or under Contact details? In a single tree,
every such question gets an arbitrary answer, and each arbitrary answer hides the entry from whoever looks in the other
place.

ISO 704 builds this into its model of hierarchies (5.4.2). A concept can be subdivided by more than one *criterion of
subdivision*. Each criterion gives a *dimension*, and a system with several is *multidimensional*. Pencils divide by
their core (lead pencil, mechanical pencil) and, separately, by their use (office pencil, golf pencil). Ranganathan's
answer, faceted classification, is still the right one. Describe each item along several independent
facets, such as subject area, kind of value, owner, sensitivity and lifecycle stage, and let people combine them when
searching. Trees are for **browsing**; facets are for **finding**.

Also be honest about **what kind of hierarchy** you have. ISO 704 distinguishes generic relations (*is a kind of*),
partitive relations (*is a part of*) and associative relations, which are thematic links such as tool and action, or
cause and effect (5.4). It warns that an indented list "only indicates a hierarchical relationship; it does not allow
one to distinguish between generic and partitive relations". ISO 25964 separates three kinds of "broader":
- generic (*is a kind of*): Purchase Order → Order;
- partitive (*is a part of*): Order Line → Order;
- instance (*is an example of*): Incoterms 2020 → Trade term standard.

A tree that groups by topic ("everything about contracts") is none of these. It works well for navigation, but nothing
can be inferred from it.

*In this dictionary:* the two levels, subject area › subject, are a **topical grouping for navigation**, not a taxonomy.
"Contract Start Date" sits under Contract because that is where a person would look, not because it is a kind of
contract. The facets live elsewhere. Kind of value and sensitivity come from the IT meta, and usage comes from the
folder. The pivot crosses the tree with a second axis: the folder, the kind of file or the year it was changed.

### 8. Keep the tree shallow and its categories stable

Deep trees fail in practice. Every extra level is one more decision a reader must get right to find something, and one
more place where two curators file the same thing differently. Two or three levels, each with a few dozen children at
most, can be browsed. Seven levels can't.

Make the top level **stable**: categories that will still be right in ten years, such as Party, Product, Agreement,
Money, Work and Place. Silverston's universal data models [12], the Enterprise Ontology [13], REA [14] and TOVE [15] were
designed independently and arrive at nearly the same top level, which is good evidence that these categories are not
arbitrary.

Give cross-cutting concepts **one home of their own** instead of copying them into every branch. Dates, places, units,
currencies and identifiers are used everywhere and belong nowhere in particular.

Finally, accept the **residual category**. Bowker and Star [16] show that every classification has an "other". The honest
move is to name it, watch it, and promote whatever grows large in it into a category of its own.

*In this dictionary:* the business areas follow the core those enterprise models share, at two levels. "Reference"
(time, location, measure, identifier and status, document) is the home for cross-cutting concepts. When the three
dictionaries were merged, areas that were one domain became one area rather than standing side by side: the ledger,
IFRS 9 and IFRS 17 are subjects of Finance and accounting; Solvency II's provisions and requirements, K-ICS and Basel
III of Risk and capital; an insurer's reserves and the actuary's reserving methods of Actuarial. Each of the 101
subjects has three terms or more, so none is a category of one.

### 9. Name things at the level people speak

Rosch's work on categories [17] found a **basic level** at which people naturally name things: "chair", not "furniture"
and not "kitchen chair". The basic level is the most general level at which members still share a shape and a use.

Good dictionaries are **general underneath and basic on the surface**. Silverston's Party model is general: a person or
organization can play many roles, and a customer can later become a supplier. That model absorbs change without
restructuring. But nobody in a sales meeting says "party in the customer role". They say "customer".

So keep both. The general concept is the backbone, and the everyday concepts sit under it with the names people use.

*In this dictionary:* Party and Party Role are defined, and so are Customer, Supplier, Partner and Employee, each named as
people say it.

### 10. Each fact has one home, owned by whoever can verify it

William Kent's *Data and Reality* [18] is a long argument that any model of the world is partial and arbitrary in
places, and that trouble starts when the same fact is recorded in two places that disagree.

The fix is a strict separation of layers, with each fact living in exactly one of them:

| Layer | Answers | Owned by |
|---|---|---|
| Business meaning | What is a customer? | The business, through a steward |
| Data element | Which standard field records a customer's identifier, and in what form? | Data governance |
| Physical column | Which column in which table holds it? | Whoever runs that system |

*In this dictionary:* this was learned the hard way. Early versions let the business dictionary declare data types and
personal-data flags as well, so the same fact was stated in two places that could disagree. Now data type and sensitivity come only from the
IT meta (스키마). The business dictionary is left-joined to it, and mapping is done in one place only, on the IT meta
side. Each fact has one home, and the page shows where each fact came from.

## Part 4. Scaling over time and across people

### 11. Identifiers never change; labels may

Names change for good reasons: a merger, a rebrand, a better word. If the name is the identity, every reference breaks
when the name changes. Berners-Lee's rule for the web applies to any vocabulary: "Cool URIs don't change" [19].

- Give every concept an identifier that carries no meaning and is never reused.
- Change labels freely, and keep the old label as an alternative label so old searches still work.
- **Deprecate; don't delete.** Mark the entry as retired, point it to its replacement, and keep it, because documents
  written last year still use it. (OWL has `owl:deprecated`; Dublin Core has `dct:isReplacedBy`.)
- Record when each change happened and why.

*In this dictionary:* records have ids that edits keep. There is no deprecated state yet, so a term deleted today simply
disappears. That's a gap worth closing before the dictionary carries years of history.

### 12. One language per context, and a map between contexts

The search for one meaning of "Customer" that suits Marketing (anyone who might buy), Sales (anyone with an open
opportunity) and Finance (anyone who has been invoiced) fails, and it should. These are different concepts that share a
word. Evans' *Domain-Driven Design* [20] calls each area where a word has one meaning a **bounded context**. Inside a
context the language is strict; between contexts the relationships are written down explicitly.

For an organization, this means:

- A small **shared core** that is the same everywhere: identifiers, dates, money, parties and units. This is the lingua
  franca.
- **Local extensions** per department, inheriting from the core and allowed to specialize it.
- **Explicit mappings** where local meanings meet, such as "Marketing Lead becomes a Sales Opportunity when...".

A "universal" dictionary is the shared core, not a replacement for local language. Trying to make it everything is how
enterprise glossaries die.

ISO 704 supports the first half of this and sharpens the second. "Different subject fields view the same bodies of
knowledge in different ways", which gives different concept systems and distinct designations (5.5.1). A homonym is
labelled with its subject field (6.3.4). But a context must not quietly narrow a concept. "Organization: for the
purposes of this regulation, bodies not operating for profit" does not define 'organization'; it says how to read it in
one text (6.4.2). Such restrictions are interpretations, to be written beside the definition, not new concepts with a
smaller extension.

*In this dictionary:* the built-in dictionary is meant as that core, a starting backbone that a company copies and
extends; its three parts (business, finance and risk, insurance) share one set of names, so a column leads to one term
whatever part its table belongs to. The page keeps several dictionaries side by side, one in use at a time. It doesn't
yet support explicit mappings between them.

### 13. Every entry needs an owner who can say yes

A definition owned by a committee drifts toward whatever offends nobody, and so it ends up meaning nothing. DAMA-DMBOK
[21] calls the owner a **data steward**. That's one person per area who can approve a change, settle a dispute and be
asked. The process around them should be light. A heavy process means people stop proposing changes and start working
around the dictionary instead.

*In this dictionary:* there is no owner field yet. A dictionary's shape can add one, and the README can name who looks
after it.

### 14. Point to standards; don't copy them

Before writing a single definition, we looked for one to adopt. The open vocabularies that cover a company's everyday
concepts all had a licence that stopped us copying their text:
- UN/CEFACT's terms of use forbid redistribution and derivative works;
- the IFRS Taxonomy isn't for commercial use, and APQC forbids reproduction;
- the US GAAP Taxonomy and W3C ORG allow verbatim copies only;
- schema.org's CC BY-SA would make copied entries share-alike.

That constraint turned out to be good design, and ISO 704 says something close to it: an existing definition, even one
from an International Standard, "shall be adopted as it stands only if it reflects the concept system in question.
Otherwise, it shall be adapted" (6.3.1).

- **Reference standards by name and code; don't copy their text.** ISO 4217 is cited, not copied. When the standard is
  revised, nothing in your dictionary goes stale.
- **Reuse identifiers and code lists, which are usually free to use, and write your own prose.**
- **Record the provenance of every entry**: written here, adopted from a named source, or adapted from one.

*In this dictionary:* definitions are written fresh under the app's licence, and each term's Reference names the
standards it agrees with. The README explains why.

### 15. Rules the machine checks stay true; rules people check don't

At 50 terms, a careful person can keep a dictionary consistent. At 500 they can't, and at 5,000 nobody can. Any rule that
matters must be written as a check that runs on every change:
- no alias belongs to two entries;
- no definition uses its own term;
- every formula refers only to defined terms;
- every name ends in a known representation term;
- every entry has an owner and a source.

*In this dictionary:* the first three are unit tests that run before every merge. The others are the natural next
checks.

### 16. Measure use, and curate the head

Use of terms follows a Zipf-like distribution [22]. A small fraction of terms carries most of the use, and a long tail
is rarely touched. Curation effort should follow the same shape:
- define the **head** carefully, with examples, owners, formulas and mappings;
- keep the **tail** light, with a one-sentence definition and its aliases.

You can only do this if use is measured, so measure it. Count where each term is used, which searches find nothing, and
which entries nobody opens.

*In this dictionary:* the overview ranks terms by use, the pivot shows where in the folder each one appears, and the
"unregistered" and "unused" lists show the two ends.

## Part 5. The principles, stripped of IT

The same principles apply to any body of knowledge:

| Principle | In one line |
|---|---|
| Concepts, not words | The entry is an idea with an identity; words are its labels. |
| Many doors, one room | One preferred name, every alias anyone uses, and no alias shared. |
| Warrant | Add what the material and the people actually use; measure it. |
| Genus and difference | Say what the thing is, in one sentence, without its own name. |
| Notes, not asides | Examples, typical members and remarks go in a note, never in the definition. |
| Split by rate of change | Definition, rule, procedure and example each get a field of their own. |
| Compose from primitives | A few parts, combined by rule, beat a long list. |
| Trees for browsing, facets for finding | A shallow, stable tree, plus independent facets. |
| Know your hierarchy | "Is a", "part of" and "about" are different; say which one you mean. |
| Basic-level names on a general backbone | Speak as people speak; model generally enough to absorb change. |
| One home per fact | Each fact is recorded once, by whoever can verify it. |
| Stable identifiers | Rename freely; never reuse, never delete; deprecate and point onward. |
| Bounded contexts | A strict shared core, local extensions, and explicit maps between them. |
| An owner per entry | Someone who can say yes, and a process light enough that people use it. |
| Reference, don't copy | Cite standards by name; write your own prose; record provenance. |
| Executable rules | If a rule matters, a machine checks it on every change. |
| Curate the head | Measure use; spend effort where use is. |

A test for any organizing scheme, whether a company's dictionary, a library's catalogue or a person's notes: **a
newcomer, starting from their own word, finds the right entry, understands it without asking anyone, and can tell who to
ask when it's wrong.**

## Part 6. Where this dictionary falls short

Being honest about the gaps is part of the method:

- **Labels per language.** Each term has one Korean name, and a Korean definition and note, in fields of their own. SKOS's model, with one preferred label
  per language plus alternative labels per language, is better and would let more languages be added without changing
  the dictionary's shape.
- **Relationships beyond the tree.** There are no "related term" or "part of" links. The page finds related terms
  statistically (the space of meaning), which is useful but is no substitute for relationships a person has stated.
- **Name parts.** Names follow the object class, property and representation term pattern, but the parts aren't stored,
  so the pattern can't be checked or used to generate names.
- **Lifecycle.** There are no deprecated or replaced-by states, no history of changes, and no owner per term.
- **Term status.** Synonyms are all treated as admitted. ISO 704 asks for preferred, admitted and deprecated terms, with
  the reason for each deprecation (8.1), and quasi-synonyms aren't told apart from synonyms (7.2.4).
- **A systemic check.** No test yet checks that the genus each definition names is itself a term of the dictionary or a
  basic concept (6.3.2).
- **Contexts.** Several dictionaries can be kept side by side, one in use at a time, but there are no mappings between
  them.

Each of these is a small change to the dictionary's shape, and each one matters more as the dictionary grows.

## References

1. C. K. Ogden, I. A. Richards, *The Meaning of Meaning*, 1923.
2. ISO 704:2000, *Terminology work: principles and methods*, 2nd ed. Clause numbers above are this edition's; the 2009
   and 2022 editions were not read.
3. G. W. Furnas, T. K. Landauer, L. M. Gomez, S. T. Dumais, "The vocabulary problem in human-system communication,"
   *Communications of the ACM* 30(11), 1987.
4. W3C, *SKOS Simple Knowledge Organization System Reference*, 2009.
5. ISO 25964-1:2011, *Thesauri and interoperability with other vocabularies, Part 1: Thesauri for information
   retrieval*.
6. E. W. Hulme, "Principles of book classification," *Library Association Record*, 1911–1912.
7. E. Svenonius, *The Intellectual Foundation of Information Organization*, MIT Press, 2000.
8. ISO/IEC 11179-4, *Formulation of data definitions*.
9. M. Strathern, "'Improving ratings': audit in the British University system," *European Review* 5(3), 1997; after
   C. Goodhart, 1975.
10. ISO/IEC 11179-5, *Naming principles*; UN/CEFACT, *Core Components Technical Specification*.
11. S. R. Ranganathan, *Colon Classification*, 1933; *Prolegomena to Library Classification*, 1937.
12. L. Silverston, *The Data Model Resource Book, Vol. 1*, rev. ed., Wiley, 2001.
13. M. Uschold, M. King, S. Moralee, Y. Zorgios, "The Enterprise Ontology," *Knowledge Engineering Review* 13(1), 1998.
14. W. E. McCarthy, "The REA Accounting Model," *The Accounting Review* 57(3), 1982.
15. M. S. Fox, M. Grüninger, "Enterprise Modeling," *AI Magazine* 19(3), 1998.
16. G. C. Bowker, S. L. Star, *Sorting Things Out: Classification and Its Consequences*, MIT Press, 1999.
17. E. Rosch, "Principles of Categorization," in *Cognition and Categorization*, 1978.
18. W. Kent, *Data and Reality*, North-Holland, 1978.
19. T. Berners-Lee, "Cool URIs don't change," W3C, 1998.
20. E. Evans, *Domain-Driven Design*, Addison-Wesley, 2003.
21. DAMA International, *DAMA-DMBOK*, 2nd ed., 2017.
22. G. K. Zipf, *Human Behavior and the Principle of Least Effort*, Addison-Wesley, 1949.
