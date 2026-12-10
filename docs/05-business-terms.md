# Business terms

This document covers the business dictionary in the page: the shapes a dictionary is read in, the built-in
Enterprise Business Dictionary, how a term is found in the folder (columns, mentions, near names, the pivot), what the
Voca view shows, formulas run on the folder's tables, and putting a term in. How the dictionary was organized, and
why, is in [Dictionary principles](06-dictionary-principles.md); how the suggestions while putting a term in were
measured is in [Term suggestions](07-term-suggestions.md); how terms meet the company's standard columns is in [Data
governance](08-data-governance.md).

Previous: [The meaning space (LSA)](04-meaning-space.md). Next: [Dictionary principles](06-dictionary-principles.md).

The code: `src/page/domain/glossary` (reading, names, types), `src/page/application/glossary` (usage, pivot, formulas,
suggestions), `src/page/interface/terms` (the view).

## A dictionary

A dictionary is a tree of levels with terms at its leaves. The usual shape is 대분류 › 중분류 › 소분류 › 용어, and each
term has 유사어 (synonyms), 계산식 (formula), 한글명 (Korean name), 데이터타입 (data type) and optionally 설명
(definition). A dictionary is read from JSON in any of these shapes (`parseGlossary`,
`src/page/domain/glossary/glossary.js`):

```json
{
  "재무": {
    "실적": {
      "매출": {
        "매출": {
          "유사어": ["매출액", "Revenue"],
          "계산식": "단가 × 수량",
          "한글명": "매출 금액",
          "데이터타입": "NUMBER(18,2)"
        }
      }
    }
  }
}
```

```json
[
  {
    "대분류": "재무",
    "중분류": [
      {
        "중분류": "실적",
        "소분류": [
          {
            "소분류": "매출",
            "용어": [
              {
                "용어": "매출",
                "유사어": "매출액, Revenue"
              }
            ]
          }
        ]
      }
    ]
  }
]
```

```json
[
  {
    "대분류": "재무",
    "중분류": "실적",
    "소분류": "매출",
    "용어": "매출",
    "유사어": "매출액; Revenue",
    "데이터타입": "NUMBER(18,2)"
  }
]
```

English keys are read too: `major`, `middle`, `minor`, `name`, `synonyms`, `formula`, `koreanName`, `dataType`,
`description`. Synonyms may be a list or a string split by commas, semicolons or slashes. A `개인정보` (or `민감정보`,
`sensitive`, `pii`) field is read and kept, but it masks nothing: personal data is the IT meta's to say ([Data
governance](08-data-governance.md#personal-data-and-masking)).

**Adding one.** **Voca › + 사전 추가** starts from the usual shape, an empty shape (drag in the fields, add the
levels), a JSON file, or the built-in Enterprise Business Dictionary. A shape is changed in its **Shape** view; rows can
be pasted from a sheet whose first row names the columns.

**The file.** A dictionary's JSON (`definitionJson`, `src/page/domain/glossary/dictionary.js`, version 5) is its shape
as one tree of fields, as the Shape view draws it. A level is a field of role `group` (an object keyed by its groups'
names, or an array of groups naming themselves) holding its groups' own fields and the level under it; a level holds
one level under it at most, so the levels are one chain. A **kind of entry** is a field of role `term`, named as its
entries are called, whose `fields` are theirs, on the level its entries belong to (or among the dictionary's own
fields). A dictionary has as many kinds as it wants, each where it is put: terms on the subject, code values on the
area, notices at the top, each with fields of its own. Nothing else says where a level or a kind is: it is where it is
put. An object's fields are under `fields` at any depth. The records (each with its `kind`) and the groups' values
follow. Files of version 4 (levels listed) and 3 (`top`, `termAt`, `termLabel`) are still read, as one kind; a file
whose level holds two levels is refused by name.

Each kind is shown as its own: in the tree and on its page, with more than one kind, an entry is tagged with its
kind's name; its page shows its kind's fields; **입력** picks the kind of a new entry, and the place and fields follow
it (a code value on the area asks for the area alone). In the **Shape** view, the library's **용어** makes a new kind
each time it is put somewhere.

**Views.** A file's `views` group the same entries other ways than by their places, for the tree to switch to (its
**Group by** above it). Each is named and groups by its ways in turn, outermost first: `kind` (the kind of entry),
`level:<key>` (the entry's group at a level), `field:<key>` (a field's value; a list's each value, so an entry may be
in several groups), `use:folder` and `use:family` (the top folders, and the kinds of file, of the documents of the
folder open that use it, in a column or in text). An entry with nothing to group by at a depth is under **(none)**
there, last. A view's groups have no page of their own; its entries open their pages as anywhere. Views are made in
the Shape view, under the levels (`viewPlaces`, `src/page/application/glossary/views.js`).

**Layout.** A kind of entry says how its entries are shown in its `layout`, each part only when it says it: `card`,
the fields its cards show (the term of the day, Random), in order, a field off the cards by its look shown when listed;
`label`, the field whose value is beside an entry's name in the tree, on its page and its cards (else its Korean
name); `page`, its page's sections in order, one not listed left off: `fields`, `standard`, `formula`, `database`,
`use`, `near`, `mentions`, `inferred`, `columns`, `related` (`PAGE_SECTIONS`). The Shape view sets it in each kind's
**Layout**, each part back to as usual by its own button.

```json
{ "key": "word", "name": "Word", "type": "object", "role": "term", "fields": [ … ],
  "layout": { "label": "gloss", "card": ["gloss", "example"], "page": ["fields", "mentions", "columns"] } }
```

```json
"views": [{ "key": "bySystem", "name": "By system", "by": ["field:systems", "level:area"] },
          { "key": "byUse", "name": "By folder", "by": ["use:folder", "kind"] }]
```

```json
{ "fuzzydocs": "dictionary", "version": 5, "name": "Enterprise Business Dictionary",
  "fields": [
    { "key": "area", "name": "Subject area", "type": "object", "role": "group",
      "fields": [
        { "key": "def", "name": "Definition", "type": "string", "role": "about" },
        { "key": "subject", "name": "Subject", "type": "object", "role": "group",
          "fields": [
            { "key": "term", "name": "Term", "type": "object", "role": "term",
              "fields": [{ "key": "about", "name": "Definition", "type": "string", "role": "about" },
                         { "key": "synonyms", "name": "Synonyms", "type": "array", "role": "synonyms" }] }] },
        { "key": "code", "name": "Code value", "type": "object", "role": "term",
          "fields": [{ "key": "about", "name": "Meaning", "type": "string", "role": "about" }] }] }] }
```

**One in use.** One dictionary is in use at a time: the one last picked (`use`, `src/page/interface/terms/terms.js`).
Putting one in use folds its names into the space of meaning and makes the space again ([The meaning
space](04-meaning-space.md#folding-the-dictionary-leads)), corrects images' OCR toward its words again, and works out
the standard columns' terms and personal data again. It is done a step at a time, with the progress card up first.

**Kept.** Dictionaries are kept in this browser, in IndexedDB (database `fuzzydocs`, store `dictionaries`), else in
local storage, and never sent anywhere ([Keeping](10-keeping.md)); when fuzzydocs's server serves the page, they are
kept in its PostgreSQL repository instead, as typed tables ([The repository](11-repository.md)). Each keeps a **README** in Markdown (`readme` in its
JSON), shown first among its views and edited in place (`src/page/interface/terms/markdown.js`). Its views are README,
Overview (개요), Entry (입력) and As JSON, with Random (랜덤) and the Map of meaning (의미 지도) as a switch of their own beside them.

`fixtures/insurer/glossary.test.json` is a small dictionary matching the test drive (`fixtures/insurer/testdrive`),
used by the tests.

## The built-in dictionary

**The Enterprise Business Dictionary** is the one built-in dictionary: an English business dictionary of 838 terms in
21 subject areas and 111 subjects, with 91 formulas, each term in Korean too, for a company's corpus before it has a
dictionary of its own (`ENTERPRISE_COUNT` and `enterpriseReadme()` in `src/page/interface/terms/enterprise.js` count
them). It was three dictionaries (the enterprise standard, the non-life insurance dictionary, and the finance and
actuarial one, 재무·계리), made into one taxonomy in three parts (`ENTERPRISE_PARTS`):

- **Business** (244 terms): Party; Product and service; Sales and marketing; Agreements and orders; Logistics and
  inventory; Work and projects; Billing and payment; Human resources; Strategy and performance; Reference.
- **Finance and risk** (275 terms): Finance and accounting (the ledger and the statements, budget, tax and fixed assets,
  IFRS 9, fair value, IFRS 17, reporting frameworks); Treasury and investments; Risk and capital (risk management and
  measures, risk categories, credit risk, Solvency II, K-ICS, Basel III).
- **Insurance** (319 terms): Policy and cover; Underwriting; Claims; Life and health (life and health products,
  riders and benefits, the application and the issue of a policy, premium payment, persistency and lapse, life
  underwriting, the value of new business); Distribution and conduct (with the agency force: 보험설계사, 위촉, 해촉,
  설계사정착률, and its channels and commission); Reinsurance; Catastrophe; Actuarial (reserving, ratemaking,
  credibility, life contingencies, financial mathematics).

**Language dictionaries.** Two more start the same way, from 새 사전: *Spanish core 3000* (스페인어 핵심 3000) and
*German core 3000* (독일어 핵심 3000), for reading a folder of texts in that language
(`src/page/interface/terms/languages.js`, the words under `languages/`). Each is 3,000 words, grouped by frequency
band of 500 › part of speech. Each word has its lemma as its name; its inflected forms as synonyms, so a text's
*tiene* or *Häuser* is *tener* or *Haus*, folded into one concept of the space of meaning; its English meaning as the
definition and its Korean meaning as the Korean name; its rank; a noun's gender and plural; an example sentence with
English and Korean translations; and a note where a learner needs one (an irregular verb, a false friend, a
preposition's case). A form spelled like another word is that word's (Spanish *fue* is *ser*'s, *vino* the wine).
The words were chosen, ranked by an estimate of each word's frequency (a Zipf value judged word by word) and written
for the page; no published frequency dictionary was copied, and the ranks are approximate. A test holds the data to
its rules (`tests/unit/interface/terms/languages.test.js`).

**The dictionary as documents.** While a dictionary is in use, its terms are also read as a folder named after it:
one Markdown document per group of its levels (`Noun (501–1000).md`, `Claims development (Actuarial).md`), each term
with its names, meanings and its other fields as the shape shows them, in the dictionary's order
(`src/page/interface/terms/dictdocs.js`). So the graph relates them and Home's search finds a definition, a formula
or an example sentence, opening the document at it. The folder sits beside any folder opened (whose paths stay as
they are), is never kept as one of them, and changes with the dictionary; with only it, Home still offers to open a
folder, and 개요 still shows the dictionary's face. Its documents are marked as the dictionary's: a term's mentions,
the documents it lights, its inferred forms and the folder's word counts behind them are the folder's alone, and they
do not shape the space of meaning (they are placed in it after it is made).

**How fields are shown.** A dictionary's JSON says how each of its fields is shown, set in **설정** beside its type: a
`look` (`plain`, `quote`, `chips`, `bullets`, `code`, `codeblock`, `bold`, `muted`, or `hidden` to leave it off the
cards and off the term's and the group's pages, still filled in **입력** and kept in the JSON; a kind's `layout.card`
may still list it on its cards) and a `size` (`small`, `large`). The Random card, the term of the day, the map's card, the term's
page, a group's page and a language dictionary's documents draw every field from it, in the shape's order and under
the shape's names, nothing known by its role or name (`src/page/interface/terms/fields.js`): the field beside the
entry's name (its kind's `layout.label`, else its 한글명) is not repeated below it; on a page a field with no value is
a dash and an object's fields are nested under its name. Only the data type and personal data rows are the page's
own, worked out from the IT meta. Fields quoted one after another make one quote, titled by the first, in the
theme's colour (an example with its translations). A field without a look is shown by its role (a formula as a code
block, sources as a list, synonyms as chips), else by its type (a list as chips, a number fixed-width). The
language dictionaries come with theirs: the example and its translations as plain text, the forms as chips, the gender
small and fixed-width, the note muted, the rank left off.

**A group's page.** A group whose level has fields of its own (a subject area given a definition in 설정) is
picked by its name in the tree (its arrow still opens and closes it). Its page shows its own fields, how the terms
under it fall (by each level below it, by the dictionary's fields of a few values, and how many fill each field,
worked out from the shape) and those terms. Its address is `#/terms/<dictionary>/overview/g/<its path>`.

**입력.** 입력 opens on what is picked: a term, to edit its own fields (none of its groups'); a group, its place and its
level's own fields alone. **신규 입력** starts a new term in the place the form was at.

**Fields moved.** A field moved in 설정 between the term and a level (or from one level to another) is fitted to its
new place as well as it can be: each term takes its group's value where the field was the group's, and each group the
value most of its terms have where it was theirs. Values that differ within a group keep only the commonest; a field
taken away takes its values with it.

**Levels reordered.** Moving a level in 설정 keeps the term at its depth, so the groups above it change order
(band › part of speech becomes part of speech › band). A level that ends up below the term (the term moved up) keeps
each record's group there as `held`, in the JSON, so moving it back puts every term in its group again.

**A dictionary's face.** With no folder open, a dictionary's 개요 shows the dictionary itself: a term of the day
(the same all day, each dictionary its own) with its meaning and example, opened to its page; how its terms fall by each level and by its own fields of a few values (a noun's gender); and the terms still
without a definition or a Korean name, to fill in (`src/page/interface/terms/face.js`). With a folder open, 개요 shows
the folder's use of the terms instead.

**Random (랜덤).** A button beside a dictionary's views shows its terms one at a time in a shuffled order, to learn
them (`src/page/interface/terms/random.js`). The card fills the view with the word, its group and its meaning: the
Korean name, the definition, the forms, the example with its translations, and the note. → (or Space) goes to the next
word, ← to the one before, and pressing *Random* again starts a new order. A language
dictionary's word is no company column, so its page leaves out the data type, formula, personal-data row and
standard columns. The order and the place in it are kept for each
dictionary while the page is open. A dictionary's groups are listed by number where their names start with one
(`comparePaths`, `src/page/domain/glossary/dictionary.js`), so the bands run 1–500, 501–1000, … 2501–3000.

Its README tab draws the whole tree with each subject's count. Its insurance terms are the business terms the insurer
corpus's databases name in their remarks (`fixtures/insurer`), and Settings › Personal data › Built-in example loads
those databases' schema and personal data columns, so that a column, its standard, its business term and the
documents that use it connect from the start.

**The data.** Each subject area is a file of its own under `src/page/interface/terms/enterprise/`
(`src/page/interface/terms/enterprise/party.js`, `…/claims.js`, `…/finance.js` and the rest): the area's name, its
subjects in order and their terms, one line each. The taxonomy is defined there once; `enterprise.js` orders the areas
into the three parts, makes the dictionary and writes its README. A term is moved by moving its line; a subject is
renamed in one place.

**In Korean.** Each term's line ends with its Korean content: `{ about, note, sources, std }`, the Korean definition
(one noun phrase, by KS X ISO 704), the Korean note, the Korean sources by article, paragraph or entry, and the
공공데이터 공통표준 mapping (`{ term, abbr, domain, basis }`, `registered` or `composed`). The dictionary keeps them in
fields of their own roles (Korean definition, Korean note, Korean sources, 공통표준), which a term's page shows in the
shape's order under their names (named in the page's language when the dictionary is added), and which the JSON
export keeps. The Korean name is the
official one where a law, K-IFRS or the 공통표준용어 has one; the earlier or practice name is a synonym. 59 terms are
Korean standards of their own: Korea's identifiers and addresses (주민등록번호, 법인등록번호, 도로명주소), the kinds of
personal data (Party › Personal data), value-added tax and withholding, the Commercial Act's insurance concepts, and
K-ICS supervision. The README tab lists the Korean sources and the decisions, and has a section in Korean.

### One concept, one term, one name

No two terms are the same concept, and no name, Korean name or synonym belongs to two terms. A synonym that names
another term's concept is not admitted: *retention* is reinsurance's Net Retention, not Customer Retention Rate's;
*severity* is Claim Severity, not a risk's Impact; *discount rate* is the Valuation Discount Rate of IFRS 17 (the
registry's `lic_balance.discount_rate`), while a price reduction is Price Discount Rate; *line of business* and *lob*
are the class of insurance (Line of Business Code), not a Business Unit; *share* is a Reinsurer Share. Words that name
different concepts in different parts of the business and none in particular (*estimate*, *outstanding*, *turnover*,
*model*, *to date*, *tier 1*, *cat*) are no term's synonym. A synonym is matched wherever it is written, whatever it
means there, which is why this matters ([Where a term is found](#where-a-term-is-found)). A company's own dictionary
can still have such a synonym. The tests hold the built-in one to this.

### How it is written

It is not taken from one published vocabulary. The open ones that cover a company's everyday concepts either forbid
redistribution or derivative work (the UN/CEFACT vocabulary's terms of use, the IFRS Taxonomy, APQC's framework),
allow only verbatim copies (the US GAAP Taxonomy, the W3C ORG document licence), or make what is copied share-alike
(schema.org, CC BY-SA 3.0). So its definitions are written for this page, under its licence, and each term names the
standards, laws and texts it agrees with: by paragraph, article or chapter for IFRS Standards as endorsed in Regulation
(EU) 2023/1803, Directive 2009/138/EC as amended by Directive (EU) 2025/2, Delegated Regulations (EU) 2015/35 and
2026/269, 보험업감독규정, the Basel Framework, and Friedland, Werner and Modlin, Mack and Bühlmann.

- **Subject areas.** Two levels, subject area › subject. The business areas follow the enterprise models that agree on
  a core: Silverston's universal data models (parties, products, orders, shipments, work efforts, invoicing, accounting
  and budgeting, human resources) [1], the Enterprise Ontology's activity, organisation, strategy, marketing and time
  [2], REA's resources, events and agents [3], and TOVE [4]. Areas that are one domain are one area: Finance and
  accounting holds the ledger with IFRS 9 and IFRS 17; Risk and capital every capital regime; Actuarial the reserves,
  development and methods together. Every subject has three terms or more.
- **Definitions.** By ISO/IEC 11179-4 [5]: stated in the singular, as a descriptive phrase saying what the concept is,
  precise, concise, able to stand alone, without rationale, use or procedure, and not circular. By ISO 704:2000 [6],
  each is an intensional definition: it starts from the broader concept and adds what sets this one apart ("Invoice: a
  commercial document that states...") (6.2.1). It holds no examples, open-ended lists or hidden definitions (6.3.3,
  6.4.2), and it is negative only where an absence is essential (6.4.3). The tests hold every definition to one
  sentence that does not use its own term and has no "such as", "etc.", parentheses or trailing contrast.
- **Notes.** What ISO 704 keeps out of a definition goes in the Note field (6.5): typical members, common scales, values
  in force, the convention other sources use where it differs, and the broader or neighbouring term a concept is told
  apart from.
- **Fields.** Definition, note, synonyms, formula, Korean name and sources: the attributes DAMA-DMBOK [7], SBVR [8]
  and SKOS [9] give a glossary entry (preferred name, definition, synonyms, source), with the formula the page runs for
  a metric; and the Korean fields above. No data type and no personal-data flag: those are the IT meta's, as for any
  dictionary.
- **Names.** A data element's name ends in its CCTS / ISO/IEC 11179 representation term [10] where one fits: Customer
  Identifier, Order Date, Unit Price, Currency Code, Claim Number, Line of Business Code.
- **Synonyms.** Other names, and the abbreviations columns are written with: `cust_id`, `qty`, `po_no`, `clm_no`,
  `ibnr`. Matching names by such tables, and by splitting and expanding abbreviations, is the basic technique of schema
  matching [11, 12].
- **Korean names.** One style: a compound noun is joined, as Korean data standards and the IT meta's logical names
  write a term (고객번호, 계약상태코드); a phrase with a particle or a verb form keeps its spaces as K-IFRS writes it
  (신용이 손상된 금융자산); a space beside Latin letters or digits stays (K-ICS 비율).
- **Formulas.** The 91 formulas are over the dictionary's own terms (a test holds them to that), as published by the
  CFA Institute and OpenStax (margins, turnover, DSO, DPO, current ratio), SHRM and the BLS (employee turnover), PMI
  (earned value), Farris et al. (churn, market share), and for the insurance and finance terms the loss, expense and
  combined ratios, rate on line, the solvency, CET1 and liquidity ratios and the loss ratio method's indicated rate
  change. Where sources differ, the definition or the note says which convention is used.
- **References.** Names only (ISO 4217, ISO 3166-1, ISO 8601, ISO 17442, ISO 13616, ISO 9362, GS1, ICC Incoterms
  2020, UN/CEFACT Recommendation 20, UN/LOCODE, schema.org, Microsoft CDM, W3C ORG, IFRS and IAS paragraphs, EU and
  Korean regulations by article); no text is copied from them. 674 of the 838 terms cite an international or another
  country's source, under Sources (its Korean ones under Korean sources): EN 16931-1 business terms, UN/EDIFACT and ISO 20022 messages,
  the XBRL Global Ledger taxonomy, the IASB's Conceptual Framework, the ILO's classifications, the BLS, the SEC's and
  the NAIC's publications and model laws, the CAS texts, and the life insurance texts of Black, Skipper and Black
  and of Dickson, Hardy and Waters among them. Korean laws and standards are only ever Korean sources (국내):
  117 terms are Korean concepts cited by them alone (resident registration number, K-ICS, 부가가치세, 보장성보험). The 47 with no
  source are mostly a company's own codes, identifiers and housekeeping fields and metrics no standard defines; a few
  common insurance words (underwriting, sum insured, excess, hours clause, bordereau) wait for a source that could be
  checked.

Once added, it is a dictionary like any other: renamed, reshaped, its terms changed or deleted. Its README is written
by `enterpriseReadme()`, its counts taken from its terms. A dictionary added from one of the earlier built-in
dictionaries (the insurance or the finance and actuarial one) is kept in the browser as it was, with its own terms and
README: only what + 사전 추가 offers changed.

## Where a term is found

A term's **names** are its name, its Korean name (한글명) and its synonyms (`termNames`,
`src/page/domain/glossary/glossary.js`); once the IT meta has given it standard columns, also those standards'
physical and logical names ([Data governance](08-data-governance.md#what-the-term-then-takes)).

- **Columns.** Every column of every table the page found (sheets, CSV and TSV, tables in Word, PowerPoint and
  Markdown, the tables a SQL file uses) is indexed once by its name (`columnIndex`,
  `src/page/application/glossary/usage.js`), compared by `normalName`: lower case, without spaces, `_`, `-`, `.`,
  brackets and `·`. So `Claim Number`, `claim_number` and `CLAIMNUMBER` are one name. A term's columns are those its
  names head.
- **Type agreement.** The term's type (its standard's, [Data governance](08-data-governance.md#what-the-term-then-takes);
  else the dictionary's 데이터타입) maps to a kind of value: `NUMBER`, `DECIMAL`, `INT`, 금액, 수량 → numbers;
  `DATE`, `TIMESTAMP`, 일자 → dates; `VARCHAR`, `CHAR`, 문자, 코드 → text; `BOOLEAN`, Y/N, 여부 → true/false
  (`typeKind`). A column whose values are of another kind, as the table finder typed them, is flagged.
- **Mentions.** The documents whose text holds a name of two characters or more, written as a phrase, and how often
  (`usageOf`). A name is a phrase as `phrasePattern` (`src/page/domain/text/phrase.js`) reads it: its words in order,
  apart, joined or with `_ - . /` between (Order Date, order_date, ORDER-DATE, orderdate), a whole word at both ends.
  - In Latin letters only a plural or a possessive may follow (dates, order's): "ar" is not in "are", "order" is not
    in "border" or "ordered".
  - In Hangul only a particle or an ending may follow (출재는, 출재를, 출재이다): 출재 is not in 출재율.
  - A name of three letters or fewer is the word itself; one that is also a common English word (so, as, it) counts
    only in capitals, as the acronym it is.
  - A word followed by "by" is a query's keyword (`ORDER BY`, `GROUP BY`), not the name.
- **Spread.** The documents using the term, in a column or in text, by top folder and by kind of file; and each of the
  term's names, by how many columns and documents use it.
- **Near names** (`nearColumnsOf`). Columns whose name is a few edits from one of the term's names, apart from those
  named exactly: Levenshtein distance, a swap of two neighbouring letters counted as one edit (optimal string
  alignment), compared as above and with Hangul split into its letters (jamo, by Unicode NFD), so 매출액 and 매츨액 are
  one edit apart, not a whole syllable. By `editsAllowed`: a name of three letters or fewer must match exactly; up to
  six letters may be one edit off, up to eleven two, longer three. A name the IT meta knows as a standard column of its
  own is never a near name of another.
- **Gaps.** Column names the data uses that no term names, each pointed at the term it is nearest when one is near
  (perhaps a synonym the dictionary lacks); and terms no column names.

### The documents a term is in

The graph's side panel, the reader's Voca tab and a term's documents count a document when it writes one of the
term's names as a phrase (`Corpus.exactMatches`, `src/page/application/indexing/corpus.js`): the index narrows the
documents to those holding every word of the name, and the text decides. No near spelling and no word of the name alone
counts: a search's typo tolerance would find "Order Date" in every query with `ORDER BY` and a date. To stay fast:

- a one-word name in a document that is not a query is confirmed by the index alone; a query's text is still read, so
  `ORDER BY` is not "Order";
- a name of several words in Latin letters is looked up in the word pairs a document holds, found once by one pass over
  its words, not by reading its text for each name;
- the reader's Voca tab asks only of the document open (`Corpus.exactIn`), and a term clicked finds that one term's
  documents (`docsOfTerm`, `src/page/interface/app/termdocs.js`);
- the folder's index of terms to documents is kept while the terms' names are the same.

### Inferred mentions

A folder also writes terms in forms the dictionary does not list: AR in a receivables memo, `CUST_NO` and `rcvbl` in a
schema, "Polciy Status Code" in a catalogue. A term's page shows them under **추정 언급 / Inferred mentions**, a second
tier apart from the exact one (`src/page/domain/inferred/`, `src/page/application/glossary/inferred.js`).

- **Two tiers.** The exact names above alone feed the counts, the documents a term lights, the bridge and the pivot. An
  inferred mention changes none of them. Each inferred form shows where it is written (a document and a snippet of the
  passage, or a column), why it is a form of the term, the evidence of each place and a confidence.
- **Confirm or dismiss.** **Add as synonym** (유사어로 추가) puts the form in the term's synonyms in the dictionary in
  use: it is then an exact name, counted like the others. **Not this** (아님) dismisses the form for the term, kept with
  the dictionary (in the browser and in its JSON as `dismissed`, by record), never put forward again. Both can be undone
  from the page.

A word is put forward only when its letters could be the term (a **form**) and the place it is written says it is (a
**context**). The forms, made from each of the term's names written as words:

| kind | what | examples |
| --- | --- | --- |
| initialism | the first letters of the name's words, stop words aside or kept; in Hangul, the initial consonants (초성) of three syllables or more | AR, IBNR, CSM, DOB |
| abbreviation | each word, in order, cut to a prefix of four letters at most, to its first letter and half its consonants, to a prefix and one consonant, to a convention (no, id, txn, qty) or to its initial; the pieces apart (`_`, `-`, a space) or run together when one is more than a prefix | cust_no, CUSTNO, GWP_AMT, rsrv_typ_cd |
| truncation | a one-word name cut to three letters or more, three or more left out | rcvbl, recv, acct, CUS |
| standard abbreviation | the term's 공통표준 abbreviation; its names cut into the IT meta's standard words, joined by their abbreviations | CO_NM, ACDNT_YR; 고객 + 번호 → CUST_NO |
| typo | one edit from a word of a name, two from nine letters or more, the first letter kept; Hangul by its letters, the letters people mix up half | ordre, telephnoe, 메출액 |

Never a form: a word the letters spell (`cut` of customer, `court` of counterparty, a two-letter piece that is not a
word's first and last consonant, a prefix of five letters or more); a query's keyword or type (`INT`, `SET`) or a
dotted alias (`c.clsd_dt`); another form of the word (orders, ordered, complain of complaint, treats of treaty; in
Hangul a changed last syllable: 사고월 of 사고일); a typo in more than two documents or 0.2% of the folder, or in more
than a fifth as many as the word it mistypes (`spare` of share); a name or synonym of any term.

The context of each place, from the 600 characters around it (`WINDOW`, 300 either side):

- **meaning:** the cosine of the passage with the term's names in the space of meaning, only when the folder writes the
  term at all;
- **near:** a name of the term in the passage (1), or within its section (0.5; `SECTION`, 3,000 characters either side);
- **subject:** names of other terms of its subject in the passage, leaving out names whose words are in a quarter of the
  documents (Code, Date, Name);
- **column**, for a header: the share of its table's named columns that are of the term's subject (half for its subject
  area), halved when its values are not of the declared kind.

A place needs a context of `CONTEXT_MIN`, 0.25, and is never the term when it is a word cut short in running text (a
truncation counts only as a code: quoted, part of a reference such as `KM-CAT-2025`, or a qualified column), an acronym
the document spells out as other words ("augmented reality (AR)"), capitals that are an alias, a path's end or a change
log's initials, or a typo in a document that never writes the word right or that, corrected, writes another term's
longer name ("Email Addjress" is Email Address, not Postal Address). Initialisms, truncations and one-word standard
abbreviations count only in capitals (AR, never "ar" or "are").

A form's confidence is a logistic of its kind, whether it has two letters or fewer, its best place's signals and how
many places it has (`INFERRED_WEIGHTS`, `src/page/domain/inferred/decide.js`); it is shown from `INFERRED_SHOW`, 0.35,
the lowest confidence whose held-out shown precision was 0.9 or more. How it was measured is in [Term
suggestions](07-term-suggestions.md#inferred-mentions).

**Performance.** The forms come from the index, never by reading every text for every name: its words are grouped once
by first letter (and Hangul words by last syllable), and only the group of a name's first letter is looked through. A
form's places come from its postings, the `MAX_DOCS`, 6, documents writing it most, the first two places in each found
with `indexOf`. A term's inferred mentions are found when its page opens, a moment after the page is drawn, and kept for
the folder, the space of meaning and the dictionary. In Chromium they add 5 to 40 ms to a term's page the first time
and about 2 ms after: a term's page took a median of 191 ms on the insurer folder (1,508 documents), 166 ms on its
Korean edition and 239 ms on 40 PDF books (27 million characters), at most 321 ms.

### In the graph and the reader

The graph's side panel lists the dictionary's terms by subject area and subject, each with its documents and its
standard column as a chip; picked, a term lights every document that has it; its ⋯ menu (or a right click) goes to its
page, lights its documents or copies its name. The reader's **Voca** tab lists the terms found in the document open,
most often first; a term's ↗ opens its page. Opening a document from a term's mentions, or a term from the reader's
tab, opens Content at the first mention, marked, with ‹ › through the others.

## The Voca view

**Overview** (`renderOverview`, `src/page/interface/terms/terms.js`):

- **Used most:** the 12 terms naming the most columns, by name, Korean name and synonyms.
- **Used, by 대분류:** in each first-level group, the terms naming at least one column, of all its terms.
- **Not registered:** the column headers no term names, most used first, each pointed at its nearest term by edits
  when one is near; the first 25 shown, then 더 보기.
- **Not used:** terms naming no column; the first 30 shown, then 더 보기.
- **The folder by this dictionary:** a pivot of the folder, the dictionary's levels and terms as rows against its
  folders, kinds of file or years changed as columns, both drilled down and up. A cell counts the documents that
  mention the row's terms. The pivot counts a document when every word of one of a term's names is in the document's
  index (`termUses`, `src/page/application/glossary/pivot.js`), in any order: it skips "border" for "order" but still
  counts `ORDER BY`.

The number beside each term in the dictionary's index is its columns.

**A term's page** shows its place, names, type (by its standard), synonyms, formula, definition and note (in the
page's language first), its other fields (its sources under 출처, the international ones first and then the Korean, and the 공통표준 mapping), whether it is
personal data, the standard columns it is ([Data governance](08-data-governance.md#a-persons-choice)), its formula's
results, the database columns its names head, the folder's columns it names with their type agreement, near names,
the documents that mention it (20 at first, then the rest on asking), its spread by folder and kind, and its map: the
words nearest it in the space of meaning ([The meaning space](04-meaning-space.md#what-uses-it)).

**Map of meaning** (의미 지도) shows every term of the dictionary and the folder's strongest words as a field of
stars ([The meaning space](04-meaning-space.md#what-uses-it)): a drag turns it round the focal word, a click makes
another word the focus, a typed word or term is jumped to, a term double-clicked opens its page. With *Show all
terms* ticked (off at first), a term the folder's text does not name is there too, placed by its names and definition
and drawn as a ring.

Every table in these views is the shared table (`src/page/interface/table`): 10, 25, 50 or 100 rows a page; a header
clicked sorts descending, then ascending, then as the rows came; one box finds rows in any column; each column filtered
from a funnel in its header. Long lists show their first items, then 더 보기 (N) and 접기.

## Putting a term in

**Entry** (입력; `src/page/interface/terms/records.js`) is a form in the dictionary's shape, with a list of
its terms. Beside it, the panel *Suggested from the folder* (`src/page/application/glossary/suggestions.js`):

- **the group** the term most likely goes in (subject area › subject), each chip with how likely it is; a filled dot
  marks a chip sure enough to take;
- **synonyms**, from the schema's columns and the folder;
- **columns no term names** (*Not registered*), to take as the next term. A chip registered, or being registered, is
  greyed with its term's name; the pool is hidden while a term is edited.

Dragging a column chip onto the form, or pressing it, fills the form (`suggestTerm`,
`src/page/application/glossary/suggest.js`): `POL_NO` → Policy Number, from the schema's descriptions and
abbreviations, with synonyms, Korean name, definition and the place when it is sure, each marked *Suggested* until
edited. [Term suggestions](07-term-suggestions.md) has how each suggestion is made, how it was measured, and the
thresholds.

## Formulas the page runs

A term's 계산식 is read as a small expression (`src/page/domain/formula/`), not as SQL:

- numbers, `'text'`, and column names: a name of letters, digits and `_`, or any name in brackets (`[예산(백만원)]`);
- `+ - * /` (also `×` and `÷`), `%`, comparisons (`= <> != < <= > >=`), `AND`, `OR`, `NOT` (below comparisons, as in
  SQL), and parentheses;
- `SUM`, `AVG`, `COUNT`, `MIN`, `MAX`, and `Σ x` for `SUM(x)`; `IF(condition, then, else)`.

A formula with an aggregate gives one value for a table; one without gives a value for each row. A cell is read as a
number with thousands separators, spaces and currency signs aside. A blank cell, or `-`, makes that row's value blank,
and so does a division by zero.

Each name in the formula stands for a column. A name the dictionary knows stands for every name of its term (집행 for
집행, 집행액, 집행 금액); any other name stands for itself (`src/page/application/glossary/formulas.js`). The formula
runs on every table of the folder that has a column for each of its names. The term's page shows each table's result:

- a formula written in words (`부서별 배정액 합계`) is said to be so, with the place where the reading stopped marked;
- where no table has every column, the nearest table is named, with the names it lacks;
- an error names its cause and place: a column holding text (`부서 holds text in row 1: '영업부'`), an unknown
  function, a column outside an aggregate.

In the semantic model, the terms' formulas are metrics ([Data governance](08-data-governance.md#the-semantic-model-ossie)).

## Where each fact came from

- Passages carry the file, the place and line, and the document's date and author, in the reader, search, Ask and the
  passages export.
- Term usage shows each column's file with its date and author.
- The standard columns a term is say which signals made each match ([Data
  governance](08-data-governance.md#proposing-terms-the-bridge)).

## References

1. L. Silverston, *The Data Model Resource Book, Vol. 1*, rev. ed. Wiley, 2001.
2. M. Uschold, M. King, S. Moralee, Y. Zorgios, "The Enterprise Ontology," *Knowledge Engineering Review* 13(1), 1998.
3. W. E. McCarthy, "The REA Accounting Model," *The Accounting Review* 57(3), 1982; ISO/IEC 15944-4.
4. M. S. Fox, M. Grüninger, "Enterprise Modeling," *AI Magazine* 19(3), 1998.
5. ISO/IEC 11179-4, *Formulation of data definitions*.
6. ISO 704:2000, *Terminology work: principles and methods*, 2nd ed. (the edition checked; 2009 and 2022 not read).
7. DAMA International, *DAMA-DMBOK*, 2nd ed., 2017.
8. OMG, *Semantics of Business Vocabulary and Business Rules (SBVR)* 1.5, 2019.
9. W3C, *SKOS Simple Knowledge Organization System Reference*, 2009.
10. UN/CEFACT, *Core Components Technical Specification*; ISO/IEC 11179-5.
11. E. Rahm, P. A. Bernstein, "A survey of approaches to automatic schema matching," *VLDB Journal* 10(4), 2001.
12. S. Sorrentino, S. Bergamaschi, M. Gawinecki, L. Po, "Schema label normalization for improving schema matching,"
    *Data & Knowledge Engineering* 69(12), 2010.
