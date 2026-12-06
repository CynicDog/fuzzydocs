# Changelog

All notable changes to this project are written here. The format follows Keep a Changelog 1.1.0, and versions follow
Semantic Versioning.

## Unreleased

### Added

- **The documentation, grouped by concept.** `docs/` holds ten documents in reading order, each opening with what it
  covers and linking its neighbours: Overview, Reading documents, Search and relevance, The meaning space (LSA),
  Business terms, Dictionary principles, Term suggestions (with its generated report), Data governance, Ask and AI,
  and Keeping. They replace the fifteen files of `docs/concepts/`, one per feature; overlapping parts are merged.
  The README has a Documentation section listing them.
- **The meaning space (LSA)**, a document of its own: why the page has it, with a small example run in Node; the rows
  (passages, at most 64 a document, definitions), the weights, the vocabulary and the folding; the randomized SVD as
  written, with its cost and timings; how a query is placed; everything that uses the space; when it is made again;
  and its limits.
- **`npm run check:docs`** (`tools/docs/check.mjs`), run by `npm run lint`: every relative link and anchor resolves,
  every repository path in a code span exists, a number written beside a constant's name is its value, the built-in
  dictionary's and registry's counts the docs quote are the code's and the data's, and the README lists every doc.
- **The wiki, published from `docs/`** by `.github/workflows/wiki.yml` on every push to main that changes the docs
  (and by hand): `tools/docs/wiki.mjs` writes each doc as a page, links to docs as wiki links with their anchors and
  links to code as github.com addresses, with Home, a sidebar in reading order and a footer saying where to edit. The
  wiki needs its first page created once in the web UI.
- **Inferred mentions** on a term's page (추정 언급): the forms of a term its dictionary does not list, an
  initialism (AR, IBNR), an abbreviation (cust_no, rsrv_typ_cd), a word cut short as a code (CUS, rcvbl), a standard
  abbreviation (the 공통표준's CO_NM, the IT meta's words joined), or a typo (ordre, Polciy), put forward only where the
  place says it is the term: the passage near the term in meaning, its name or its subject's terms nearby, a column among
  its subject's columns. Each shows where it is written, the evidence and a calibrated confidence; **Add as synonym**
  makes it an exact name, **Not this** dismisses it for the term, kept with the dictionary, both with an undo. They are
  a tier apart: the exact counts, the documents lit, the bridge and the pivot are unchanged. Found from the index's
  words and postings when a term's page opens, and kept: 5 to 40 ms of a term's page on 40 PDF books (27 million
  characters). Measured on the insurer folder by held-out synonyms, injected typos and a hand-labelled sample, the
  shown precision at the chosen threshold is 0.9 or more (docs/05-business-terms.md, docs/07-inferred-mentions-report.md, tools/eval/inferred.mjs).
- The built-in **Enterprise Business Dictionary in Korean.** Every term has a Korean definition and note, written by
  KS X ISO 704 as a Korean standard writes them (one noun phrase, the broader concept last; the note in sentences), the
  Korean sources they follow (보험업법 and its 시행령, 보험업감독규정, 상법 보험편, 개인정보 보호법, the tax laws,
  K-IFRS 한국어판, the 공공데이터 공통표준, the FSS, Bank of Korea and 손해보험협회 glossaries, cited by article,
  paragraph or entry), and its 공통표준 mapping: the standard term, abbreviation and domain a column for it takes
  (고객번호 · CUST_NO · 번호V10), registered or composed of standard words. A term's page shows the Korean definition
  and note first when the page speaks Korean, the English beneath; in English, the reverse. Dictionaries gain the
  field roles behind them (note, Korean definition, Korean note, Korean sources, 공통표준), which the JSON export keeps.
- 59 Korean-standard terms: Korea's identifiers and addresses (주민등록번호, 법인등록번호, 외국인등록번호, 여권번호,
  도로명주소, 법정동코드, 행정표준코드), the kinds of personal data (개인정보, 고유식별정보, 민감정보, 가명정보,
  정보주체, 개인신용정보) under a new subject Party › Personal data, value-added tax, tax invoices and withholding, the
  reporting frameworks under a new subject Finance and accounting › Reporting framework, the Commercial Act's insurance
  concepts (보험자, 피보험자, 보험수익자, 보험가액, 고지의무, 해약환급금), and K-ICS supervision (책임준비금,
  비상위험준비금, 기본자본, 보완자본, 적기시정조치, 자산건전성분류). 758 terms in all.
- The README tab says where the Korean comes from and what was decided, and has a section in Korean.

### Changed

- The docs are current with the code: masking is off until turned on, and personal data is the IT meta's, not the
  dictionary's; the semantic model is read from the IT meta (no Ossie page, no relationships accepted by hand); a term's
  mentions are whole words; related documents have no limit on neighbours by default; SQL is read in a pool of up to
  four workers; a standard named exactly by one term is sure; 스키마's sections are 표준 컬럼, 카탈로그, 개인정보 현황,
  시맨틱 모델 (Ossie) and 관리; the dictionary's counts (758 terms, 101 subjects) and the suggestion evaluation's
  numbers on them; the insurer corpus's 78 tables and 95 documents and 119 SQL files. `docs/concepts/ossie.md`, which
  #152 left with a heading run into a sentence and a stray code fence, is rewritten.
- `node tools/eval/suggest.mjs` writes `docs/07-term-suggestions-report.md`.
- Korean names are the official ones, the earlier or practice name kept as a synonym: K-ICS's legal names (지급여력비율,
  지급여력금액, 지급여력기준금액), K-IFRS's (수익, 발생기준, 비금융위험에 대한 위험조정, 보험금융수익(비용)), the
  상법's and 보험업법's (보험인수, 청구권대위, 모집수수료, 보험중개사번호), the 공통표준용어's (직원번호,
  이메일주소, 자동차등록번호, 성별코드, 국적코드). The Solvency II and Irish terms that held a K-ICS name take a
  rendering, and their notes say there is no official Korean term. National Identifier is the general
  국가개인식별번호, with Korea's 주민등록번호 a term of its own.
- The Korean insurer registry's column descriptions (증권번호, 사고번호, 보종코드, 출재보험료) are synonyms of their
  terms: with fixtures/insurer/ko open and its schema loaded, 185 of its 274 standard columns take a term surely, up from
  93. The English registry's 187 are unchanged.
- A term that names a standard column exactly is sure over one whose name only begins it (부서명, not 부서): in Korean a
  compound begun by another term's name is the rule, and such pairs were left to be chosen.
- The built-in dictionaries are one, the **Enterprise Business Dictionary** (699 terms in 20 subject areas and 99
  subjects, 90 formulas): the enterprise, insurance and finance and actuarial dictionaries merged into one taxonomy in
  three parts (business; finance and risk; insurance), designed rather than put side by side. Finance and accounting
  holds the ledger and statements with IFRS 9, fair value and IFRS 17 (four subjects made from the insurance and
  actuarial ones); Treasury and investments is an area of its own; Risk and capital holds risk management and measures,
  risk categories, credit risk, Solvency II, K-ICS and Basel III; Actuarial holds reserves, claims development,
  reserving methods, ratemaking, credibility, life contingencies and financial mathematics; Reinsurance and
  Catastrophe gather the operational and the actuarial terms of their field. Every subject has three terms or more. +
  사전 추가 offers it alone: the insurance and finance and actuarial choices are gone. Dictionaries added from them
  before are kept in the browser as they were, with their own terms and README.
- No synonym of the built-in dictionary names another of its concepts. *retention* is Net Retention's (no longer
  Customer Retention Rate's), *severity* Claim Severity's (not Impact's), *line of business* and *lob* Line of Business
  Code's (not Business Unit's), *share* Reinsurer Share's (not Market Share's), *pv* Present Value's (not Planned
  Value's), and *discount rate* the IFRS 17 Valuation Discount Rate's: the price discount is renamed Price Discount
  Rate, so the registry's `lic_balance.discount_rate` takes the right term. Words that name different things in
  different parts of the business (estimate, outstanding, turnover, model, to date, tier 1, cat, team, life, benefits,
  band, contribution, probability, credit, line, discount, registration number, acquisitions, acquisition costs,
  required capital, category, stage, seq) are no term's synonym. Carrying Amount is a term, no longer a synonym of Net Book Value. Notes no
  longer name the dictionary a term came from.
- The built-in dictionary's Korean names are written in one style: a compound noun joined, as Korean data standards and
  the IT meta's logical names write it (고객번호, 계약상태코드); a phrase with a particle or a verb form spaced as K-IFRS
  writes it (신용이 손상된 금융자산); a space beside Latin letters or digits kept (K-ICS 비율).
- The built-in dictionary's data is a file per subject area (src/page/interface/terms/enterprise/), composed in one
  place (enterprise.js) with the parts' order; its README draws the tree with each subject's count, the sources by
  domain, and what it leaves out.
- With the built-in registry, 187 of its 275 standard columns get a sure term from the one dictionary; the enterprise,
  insurance and finance and actuarial dictionaries gave 63, 119 and 5.
- The suggestion evaluation (tools/eval/suggest.mjs) holds out the dictionary's parts, groups of subject areas, in
  place of the three dictionaries, and predicts a term's subject among all 99 rather than 22 to 43: held out, cold
  subject top-1 is 0.534 (0.619 with three dictionaries) against 0.372 for the page as it was (0.461), so the gain
  held; the synonyms barely moved. Its corpus leaves out the browser tests' test drive.
- 스키마 › 표준 컬럼 is master and detail, as 카탈로그 is, in one layout they share (.gmd): one workspace as tall as the
  window with no page scroll, its filter tabs kept above it; the standards, found by a box and picked with ↑ and ↓,
  scroll on their own and keep their place when one is picked; the standard picked keeps its name at the top of its
  pane, which scrolls on its own and opens at its top for another. The standard words fold under the list.
- The standard column of each term, in the dictionary's index and in the graph's 용어 panel, is a neutral chip
  (monospace, a light border, cut with … when long) in a column of its own; in the panel the bars and counts each keep
  a column too, and a term's ⋯ shows over its bar.
- The reader's 용어 tab: a term's name is cut with … (its whole name and place in its title) before its bar, its ↗ is
  centred in a square, and says where it goes inside the panel.
- 스키마 › 단어 is called 표준 컬럼 (Standard columns), its page heading too.
- Another dictionary picked is put in use a step at a time (the space of meaning, the standards' terms, the terms'
  documents, the overview), with the progress card up first.
- Every table of the page behaves the same (interface/table): 10, 25, 50 or 100 rows a page with page numbers; a
  header clicked sorts descending, then ascending, then as the rows came, an arrow saying which; one box finds rows
  in any column; each column is filtered from a small funnel in its header, which opens a popover (the values to
  tick where there are few, else a box for the text), marked while on, and one button clears every filter. A table
  keeps its page, sort and filters when the page is drawn again after an edit or a delete. Converted: a term's
  formula runs, columns in the database, near names (one row a column in a file, its count beside) and columns used;
  the dictionary's 용어 입력 list (a column for each level); 스키마's relationships (each table opening in the
  catalog), the tables using a standard (one table, the server a column), a table's columns, 개인정보 현황's columns
  and what the queries expose; 관리's schema and sensitive rows; the reader's SQL lineage (a row a column).
- 개인정보 현황's table no longer shows a row of filter boxes under its headers; its filters open from the headers.
- Long lists show their first items, then 더 보기 (N) and 접기: near names, suspects and stale entries in 개인정보
  현황, a table's joins and files in the catalog, the standard words, names not registered and terms not used, a
  term's folders. A term's 언급한 문서 shows 20 chips in a rounded card, then the rest on asking (it stopped at 60).
- 스키마 › 카탈로그 is master and detail in one workspace as tall as the window, with no page scroll: the tables, by
  server, with each server's heading kept in view and a box finding them, scroll on their own and keep their place
  when a table is picked; ↑ and ↓ pick the table above or below; the picked table's name and standing chips stay at
  the top of its pane, which scrolls on its own and opens at its top for another table. A joined table's name opens
  it there, put in the list's view.
- The tests read the insurer's test drive (`fixtures/insurer/testdrive`, written by `tools/fixtures/make.mjs`) and its
  dictionary (`fixtures/insurer/glossary.test.json`): reinsurance, claims and hiring in Korean and English, with the
  same cases the old sample held (a near copy, a link to a sheet, a CSV in EUC-KR, a sheet of placed tables, the files
  refused). The broker's placement sheet (출재_집계.xlsx › Placement) is new: its Ceded Premium column holds text where
  the dictionary declares a number.

### Removed

- `fixtures/sample` and `fixtures/glossary.sample.json`, the budget, customer and hiring folder and its dictionary;
  the test drive replaces them.

### Fixed

- Text sent to an AI model or service (the question, the passages, the texts embedded) is masked always, not only while
  the screen's masking is on, which it is not when the page opens.
- Editing only a term's definition now remakes the space of meaning: its cache key read `definition`, where terms keep
  `about`.
- A term's name is found as a whole word at both ends, in the overview's mentions as everywhere else: "ar" (Accounts
  Receivable) is no longer counted in "are" or "area", "order" in "border" or "ordered", 출재 in 출재율. Only a plural
  or possessive may follow a name in Latin letters, and only a particle or an ending a Korean one; a name of three
  letters or fewer that is also an English word (so, as) counts only in capitals, as its acronym.
- The reader's 용어 tab no longer freezes the page the first time it opens: it finds the terms of the document open,
  not every term's documents across the folder; the folder's term index is kept while the terms' names are the same,
  and a one-word name outside a query is found by the index without reading the text.
- The graph in 3D: selecting a document no longer makes the documents and links away from it vanish; they stay as a
  dim field (2D's dimming times the fade of depth had rounded to nothing).
- The graph in 3D: a document clicked is brought forward: the camera flies to it, nearer, and the drag then turns
  round it.
- The 2D/3D switch sits beside the sliders at the foot of the graph, not in the toolbar.
- 스키마 › 표준 컬럼's list of standards no longer scrolls sideways: long names are cut short and descriptions wrap, at
  any width.

### Performance

- Folders of long PDFs (books of 400 pages and more) no longer make the business terms slow. On 40 books (27 million
  characters): adding a dictionary 10.3 s → 4.0 s, the graph's 용어 panel 6.5 s → 0.4 s, reading the folder 16.6 s →
  12.5 s.
  - A document gives the space of meaning at most 64 rows, each of neighbouring passages together, not one a passage.
  - The space keeps the 20,000 most frequent words, not 60,000.
  - The documents' rows of the space are kept from one dictionary to the next.
  - A term's name of several words, in Latin letters, is found by the word pairs a document holds, from one pass over its
    words, not by reading its text for each name.
- Putting another dictionary in use on the insurer corpus is done in about 5 s, not 7 s, with the progress card up at
  once, not after 3.4 s of a page that does not answer: the space of meaning is made once, not twice (the images'
  text is corrected toward the dictionary first, and the folder indexed again only when that changed its words), and
  the terms' proposals for the standards once, in the space they are used in. The space and the OCR correction are made
  from the dictionary's own names, not the standard columns its terms are given after.
- Opening a folder of many SQL files reads them in up to four metchurial-js workers, not one: the insurer corpus (759
  documents, 125 queries) is read in about 32 s, not 60 s.
- The terms of the side panel and the reader's 용어 tab find their documents from the index, with no passage or
  snippet made for each: the panel opens in about 1.2 s, not 6 s, on the insurer corpus.
- The space of meaning is not made again for a dictionary told again unchanged (its overview drawn, 1.3 s each time).
- The proposals of terms for the IT meta's standards measure a name's spelling only where the lengths allow a match,
  each column's name once, and each word's vector once: loading the schema takes about half the time.

### Fixed

- A term's documents and its count in a document are where one of its names is written as a phrase (Order Date,
  order_date, ORDER-DATE), not where a near spelling or its words apart are, nor a query's ORDER BY: "Order" was in
  all 759 documents of the insurer corpus.
- The graph's arrows show the way the data goes: from a sheet to the query that reads it, from a query to the table it
  writes, from a query that writes a table to one that reads it. Two queries that only read the same table are joined
  with no arrow (the arrow pointed at whichever file came later by path).

### Removed

- The example dictionary of 18 Korean terms, as a start for a new dictionary (it stays as a test fixture).
- A term's map in 2D: the map is 3D only, with no switch.
- 표준 단어 and its file: the IT meta's standards take the business terms, with no list of words beside them.
- The permission file and the employee id: the page reads the sensitive file and the schema (with the IT meta) only.

### Added

- The insurer corpus in Korean (`fixtures/insurer/ko`): the same company, facts and figures, each of its 214 documents
  written again as a Korean insurer's staff would write it (의사록, 개조식 reports, 조·항·호 policies, Korean business
  mail), its SQL the original's with Korean comments; a Korean shared drive rendered by the same pipeline
  (`render.mjs --lang ko`, the records and letters in Korean, PDFs and images in a Korean typeface); the registry's
  terms and descriptions in Korean (증권번호, 사고번호, 개별추산액, 출재보험료 …); its style rules and terms in
  `ko/WRITING.ko.md`. `check-ko.mjs` holds every Korean figure to the facts as Korean writes it (4,240만 유로,
  2억 9,300만 유로, 3.2%p, a table in 백만 유로) and the edition to one Korean document for each English one;
  `npm run corpus:insurer:ko` makes it again.

- A progress card for work that takes a while: reading a folder (listing, reading N of M with the kinds of file read
  so far, finding related documents) and putting another dictionary in use. It shows the phase, a bar, the time
  taken and an "In the background" button that leaves only the bar's progress (with a button there to bring it
  back); it sits at the bottom right, or over the middle of the empty page for a first read, takes the pointer only
  on itself, says "Done" for a moment with the pointer let through, and goes. Reduced motion stops its animations.
- 용어 입력: the column names no term names can be dragged onto the form (or pressed, or Enter): the form is filled
  from the name, POL_NO as Policy Number (the schema's and the IT meta's logical names, else its abbreviations spelled
  out as learned from them and from the dictionary), its other spellings in the folder as synonyms (pol_no,
  policy_number, Policy No), its place by the space of meaning, the words its group's terms share and the terms of the
  columns beside it in the schema, its definition and Korean name where they are known. Each field so filled is marked
  추천 until the person changes it; nothing is kept until 추가. A name being or having been registered stays in the
  list, greyed, saying the term it is ("Policy Number으로 등록됨"). The list is not shown while a term is edited.
- A document opened from a term's 언급한 문서, or from the reader's 용어 tab, opens on 내용 at the term's first mention,
  its names marked as phrases, with a bar to step to the other mentions and to stop the marking.
- The graph's network in 2D or 3D (a switch in its toolbar, remembered). In 3D each document keeps its place on the
  plane and takes a depth from the space of meaning's first main direction, relaxed so that linked documents lie near
  in depth and documents on one spot are set apart; a drag turns it, a right drag or Shift and a drag moves it, the
  wheel or a pinch zooms; a click selects and opens the reader as in 2D; nearer is larger and stronger, names only for
  the selection and, at rest, the nearest and most related; a small x, y, z in the corner. Switching turns the camera
  from the front over 0.65 s (at once with less motion asked for). Drawn on demand, far to near in eight slices of
  depth, each slice's documents one path a colour: about 1 ms a frame for the insurer corpus's 773 documents and
  25,260 links, 60 frames a second while turning.
- A dictionary's 의미 지도 (map of meaning), beside README and 개요: every word of the folder's space of meaning at
  once in 3D (the dictionary's concepts and the folder's 1,800 strongest words, about 2,000 on the insurer corpus),
  placed by a PCA of their unit vectors (it spreads them about half as wide again as the space's own first three
  directions, and more evenly), each coloured by a fourth direction, the same every time: a field of stars, all always
  there. It opens on the dictionary's term with the strongest loading in the space (the longest row of V Σ). The
  camera turns round the focal word (a drag whirls the field round it, right-drag or Shift-drag moves, the wheel
  zooms); its 12 nearest glow, joined to it by faint spokes with their cosines as a term's map of its words draws
  them; every other star is fainter and smaller the less alike it is and the farther from the camera; names on the
  focal word, its nearest and a few that stand out. A word clicked becomes the focal point, the camera's pivot flying
  to it, and only the light changes; a word typed is jumped to; a term double-clicked opens.
  About 0.7 ms a frame at rest, 0.4 ms while turning; 60 frames a second.
- The graph's Tree by the business terms while the side panel shows 용어: subject area › subject › term › documents,
  each document once, under its strongest term (the one whose names weigh most in it by TF-IDF), those of no term
  last; by the folders again on 폴더.
- `node tests/browser/run.mjs graph` runs one browser suite.

- The help for putting a term in (용어 입력), measured and improved (`node tools/eval/suggest.mjs`,
  docs/concepts/suggestions.md), each term of the three built-in dictionaries held out, the weights fitted on two
  dictionaries and tested on the third:
  - **Its group**: the dictionary's own words (TF-IDF, class words such as Code and Date weighing less), the Korean
    names, the space of meaning and the schema's tables fused, with a calibrated likelihood on each chip and a filled
    dot when sure; the subject area alone first when only it is sure. A column name dropped on the form takes its place
    from the same fusion, and only when sure. Held out, from the name only: top-1 0.46 → 0.62, MRR 0.60 → 0.73; with
    the definition and Korean name: top-1 0.76; the first chip is the right place for 60% of names typed (46% before),
    and a chip marked sure is right 77–83% of the time.
  - **Its synonyms**: the schema's column it describes (BR_CD for Branch Code), the columns and words that abbreviate it,
    and none of the proper names, places and rare words the space of meaning gave: recall in ten 0.04 → 0.56, a word
    shown right 63% of the time (0.5% before), unrecognised words 82% → 11%.
  - **The columns no term names**: months, ordinals, unnamed columns, columns of notes and a term's name with a unit
    after it left out, the schema's columns first: 50–64% → 64–93% real by the proxy.
- The insurer corpus grown to a committed shared drive of 522 files (`fixtures/insurer/drive`): 125 SQL files (102 of
  them queries that join by the estate's 86 declared relationships, held to them by the checker), 89 written documents
  (committees, minutes, audits, emails, reports), and records made from each record's own data (monthly packs, broker
  statements, claim files with scans, policy schedules and renewal notices, bordereaux, dashboards); Office files
  complete enough for Office to open, PDFs and images printed by Chromium.
- An English enterprise corpus of a fictional Irish non-life insurer, Kestrelmoor Insurance DAC (`fixtures/insurer`,
  `npm run corpus:insurer`): a simulated world whose books tie (claims, reinsurance, IFRS 17, Solvency II, the ledger),
  seven databases in four dialects with their schema and personal data columns, about fifty documents written by the
  company's people and held to the facts, SQL held to the databases by metchurial-js, and records kept as data (a
  pain.001.001.09 payment file valid against the ISO 20022 schema; the Solvency II disclosure templates).
- A built-in finance and actuarial dictionary (재무·계리) of 218 terms beside the enterprise and insurance
  dictionaries, repeating neither: IFRS 9, IFRS 17 measurement, IFRS 13 and the statements; Solvency II, K-ICS and Basel
  III capital; reserving, ratemaking, credibility, life contingencies, risk measures and catastrophe modelling; treasury.
  Written to ISO 704:2000, each term citing the paragraph or article it agrees with, with Korean names from the K-IFRS
  texts and Korean regulations, 20 formulas, and the Solvency II values that change on 30 January 2027 given before and
  after.
- A built-in insurance (non-life) dictionary of 191 terms beside the enterprise standard, written to ISO 704:2000.
- Settings › Privacy offers a built-in example of the schema and the sensitive file (the insurer's).
- SQL dialects guessed from SQL Server's exporter marks (EXEC sp_…, N'…', NVARCHAR, APPLY) and db2look's CONNECT TO.
- The Terms page's two left panels (the menus and the dictionary's index) sized by dragging their grips (or the
  arrow keys) and folded to a rail by « or a double click on the grip, opened again by the rail; each remembered.
- `docs/concepts/dictionary.md`: lessons from building the enterprise dictionary about organizing meaning so it scales,
  from terminology (ISO 704:2000, read in full), library science and data modelling.
- A dictionary's README: Markdown kept with the dictionary (and in its JSON), shown first among its views (README |
  개요 | 용어 입력 | JSON) and edited in place. The enterprise standard's says where it came from: why it is written
  rather than copied, the models its subject areas follow, how each term is written, and its references.

### Changed

- A term's 3D map of its words and the graph's 3D share one camera (domain/graph/orbit.js: the turn, the perspective,
  the projection of many points at once, the corner's axes, the turn that faces a word) and one way of turning it by
  the pointer (interface/orbit).
- The enterprise standard: "title" no longer a synonym of Job Title, "market value" no longer of Market Size (a
  salutation and an investment's value are other concepts).
- The enterprise standard checked against ISO 704:2000: 40 definitions rewritten so that examples, open-ended lists,
  hidden definitions in parentheses and non-essential contrasts move to a new Note field (6.3.3, 6.4.2, 6.4.3, 6.5), with
  a test that keeps them out. Its README and docs cite ISO 704:2000, the edition read, instead of 2022.
- The Terms page in three columns: the menus, then the picked dictionary's index (its tree and find box) in a tall
  panel of its own, then the page. The index no longer shares the menus' column.
- A new dictionary can start from the enterprise standard: an English business dictionary of 289 terms in 11 subject
  areas (after Silverston's universal data models, the Enterprise Ontology, REA and TOVE), with definitions written to
  ISO/IEC 11179-4 and ISO 704, synonyms and column abbreviations, Korean names, 48 metric formulas (CFA Institute,
  OpenStax, SHRM and BLS, PMI) and the standards each term agrees with.
- A term's page shows its dictionary's own fields (such as the enterprise dictionary's Reference) under its definition.
- 스키마 › 개인정보 현황: the columns found as a pivot (유형 › 컬럼 down, 폴더 › 파일 across, opened and folded, a count
  listing its files) above their table, sorted by several columns one after another, filtered by each, a page at a
  time. The Terms page's long tables share one pager.
- The space of meaning folds out where its numbers come from, in four steps with the folder's own counts, written in
  Korean and English each. 컬럼으로 사용된 문서 turns by page numbers, how many a page from a menu (10개씩 ▾).
- A term's 컬럼으로 사용된 문서 a page at a time: 10 rows first, or 30, 50, 100 or all. Its map of words as wide as its
  column (its text and dots their own size), drawn again as the window changes; in 3D a small x, y, z in the corner
  showing the angle looked at, and a word clicked turned to the front. No colour legend.
- A term's map of its words in 2D or 3D: 3D along the vectors' three main directions, turned by a drag; in both, each
  word coloured by one more direction (blue to red), so that two words close on the map but far in colour are told
  apart. In 2D the links are straight. A SQL file's tables are 원천 테이블 and 타겟 테이블.
- A term's map of its words drawn as the network draws (its curves, widths and pills, no two labels meeting), at the
  bottom of its page; no folded explanation. The graph's side: 펼치기 / 접기; each term and group with its files'
  kinds as a bar. No 맞음/고름 badge.
- The dictionary's pivot finds a column's children from a map made once, not by scanning every document's path for
  every column: drilled down on 3,000 documents, a table in 8 ms instead of 3 s. The popup has no keywords pane and
  opens at the top right corner; the search dialog stays on the screen.
- 스키마 › 관리 edits the schema and the sensitive file as rows (found, added, edited, copied, deleted, saved as CSV);
  the IT meta is made again from every change.
- 스키마's IT 메타 is named 단어; 시맨틱 모델 (Ossie) is one of its sections. A term's page shows its standards, read
  only: a standard's term is set in 스키마 only. The pivot's 소계 ends each drilled column group. The reader opens at its
  default place for every document. A dictionary's shape is saved by 저장 in its top bar.
- The IT meta is made from the schema and the sensitive file: a standard by the most of a name's columns (type,
  length, the DDL's description as its logical name), names near another by description or spelling set aside,
  domains by the name's last part, personal data from the sensitive file. it-meta.csv is gone; 스키마 › 관리 holds the
  schema and the sensitive file only.
- The graph's legend has 전체, every type on or off at once; the Tree has a 키워드 수 slider, 1 to 10.
- A standard's business term is shown as text with 바꾸기 and 해제; no chips or round icons.
- The dictionary's overview has no stat cards; its sections are 가장 많이 쓰인 용어, 등록되지 않은 용어 (a name clicked
  opens 용어 입력 with it) and 사용되지 않은 용어. Entry help reads 폴더 정보 기반 추천, 유사어 추천, 예시 값; 그룹, not 묶음.
- The graph's side panel switches between 폴더 (first) and 용어: the dictionary by its groups, a term or a group lighting
  its documents.
- A standard's business term is mapped by a + picker (suggested terms, any term found by name, or a new one registered
  by the standard's logical name), and taken off by ×; its other names are shown as words. No toggles.
- The reader opens anew at its default place and size; resized by its left border, it grows to the left.
- Group keys no longer hold NUL in attributes: nested groups fold and unfold in large dictionaries.
- Ossie is read from the IT meta: the schema's tables as datasets, their columns named by the business terms through
  their standards, relationships from key standards to their home tables (KEYSEQ), confirmed by the folder's SQL. It is
  a view of 스키마 (*시맨틱 모델로 보기*), no longer a page of its own; the relationships proposed from values, and their
  drawing, are gone. A table's joins are listed in 카탈로그.
- The file tree's menu closes when the tree scrolls.
- The data type is the IT meta's too: a term's type is its key standard's, and a new dictionary has no 데이터타입
  field; the entry form asks for neither type nor 개인정보.
- A column's DDL description (REMARKS, its Korean name) is read from the schema, shown in 카탈로그, and puts a
  non-standard column near the standard whose logical name it is (CUST_EMAIL, described 이메일주소, near EMAIL_ADDR).
- The reader opens on Related, is wider, and is resized by its left and bottom borders (kept in this browser).
- The IT meta is the source of truth, the business dictionary left-joined to it: each standard column has at most one
  term, a term may be several standards (its key, its label, its values), and a standard's term is chosen by the
  standard. Personal data is the IT meta's to say: the dictionary's 개인정보 no longer masks, and is gone from a new
  dictionary's fields.
- 거버넌스 is now 스키마, its sections (IT 메타, 카탈로그, 개인정보, 파일) listed under it in the side panel; no stat
  cards on it, on the dictionary's front page against the IT meta, or on a term's page, where the columns table comes
  last; a term's standard is chosen inside its card. Korean wording: 리니지, SQL, 민감정보.
- Masking is off when the page opens; it is turned on in Settings.

### Added

- SQL statements in the reader in GitHub's colours (light and dark): keywords, strings, names, numbers, functions,
  comments. A table named in 스키마 › 단어 leads to 카탈로그 with that table picked.
- A term's words in the folder's space of meaning shown with their numbers: on a plane (the best flat view of their
  vectors), each with its cosine; for the word picked, the two vectors, their products and the cosine worked out. Codes and numbers are left out of the words.
- The business term as the source of the company's data: its page shows the IT meta's standard column it defines, its
  personal data and the servers' tables that have the column; a column named by the standard is the term's
  everywhere; a term marked 개인정보 masks its standard on every server. 거버넌스 has an IT 메타 tab, and its IT meta
  and schema are lists with the item picked shown in full.
- Relationships on the Ossie page drawn by term: the key tables, the tables pointing to them and a line each with the
  share found; a term's relationships written at once, single lines left out by click or key; copies and links the
  key implies set aside.
- One 거버넌스 page: the bridge (sure links by themselves, choices only where uncertain, fixes at hand), the schema's
  datasets with every column's standard, term and masking, personal data, and the registry files; personal data
  carried through the bridge to every name of a term.
- The semantic bridge between the business dictionary and the IT meta, proposed by names, standard words, spelling,
  meaning and context; the schema measured against the IT meta (standard, deviating, non-standard columns across
  servers).
- The IT meta (standard columns with logical names, types, personal data and masking rules) and the standard words,
  opened in Settings; personal data and masking from the meta by physical and logical name; columns marked as personal
  data in the page, kept in this browser.
- An embedding model from a folder on the PC (multilingual-e5-small), run by the page's own code in a worker:
  the folder embedded in the background and kept, Ask fusing words, LSA and the model (R-precision 0.780 → 0.871).
- Ossie marks sensitive fields with their type, rule and source; the passages export and AI prompts are masked by
  type and by form.
- Terms › Governance: the registry files and what they mean for the folder: sensitive columns and how each was
  matched, near names to check, suspects saved as entries, what the folder's queries expose, stale entries.
- Sensitive values found by their form in running text (주민번호, 이메일, 전화번호, 여권번호, …) for the types the
  sensitive file lists; columns that look sensitive but no entry names, proposed as entries.
- The company's database schema (schema.json or the managed CSV, after metchurial): sheets tied to the tables they
  are extracts of, queries' columns resolved, Ossie sources and types from the database, a Schema view, and a term's
  columns in the database.
- The company's sensitive.json and permission.json (after metchurial), opened in Settings: columns matched by name,
  near name or strictly, wherever they are read, masked by their type and rule; an employee's permissions unmask
  what they grant.
- AI, off unless turned on in Settings › AI: hand a question and its passages off to any AI (Copilot too) and paste
  the reply back with its citations linked; or send them, after seeing what is sent, to a model server on this PC or
  an API (OpenAI-compatible or Anthropic), the answer citing the passages. One network gate; a badge while on.
- OCR's misreads corrected toward the dictionary and the folder's own words, underlined in the reader with what was
  read; both forms searched; set in Settings › OCR. Word accuracy 0.392 → 0.456 on the OCR evaluation.
- The folder read survives a reload: kept in this browser's IndexedDB, shown again at once with the view as it was;
  read again (by the picker's handle, or opened again), only changed files are read. Settings shows the storage used
  and forgets the folder.
- Personal data masked: a term marked 개인정보 masks its columns' values wherever they are shown or exported, for the
  session unless turned off in Settings; each fact carries its file, date and author, and each Ossie dataset its
  source.
- Meaning (LSA) over passages: a long document's passages are its rows and a query scores it by its nearest passage;
  each dictionary term's definition ties its words in the space.
- Passages: Search and Ask answer with the passage that matched and its place (a page, slide, sheet range, heading
  or chat turn), and open the reader there; every passage can be saved as JSON Lines from Settings.
- A term's 계산식 runs on the folder's tables: arithmetic, comparisons, IF, SUM, AVG, COUNT, MIN, MAX and Σ, with
  columns found by the dictionary's names. The term's page shows each table's result or why it could not run, and
  Ossie marks the metrics that ran as checked.
- Relationships proposed from the dictionary on the Ossie page: columns of two tables named by one term, one of them
  a key holding the other's values, with the share found as evidence. A person accepts or rejects each one, and only
  accepted ones are written to Ossie.
- Korean compounds are one whether spaced or not (매출보고서, 매출 보고서), each listing only the documents that hold
  it; a word typed in English mode with a Shift letter (dptks for 예산) is found; a Korean evaluation set measures
  each way Korean is typed.
- SQL files (`.sql`) as documents, read by metchurial-js (inlined as text, started in a worker only for SQL files):
  - the dialect (Db2, Spark, PostgreSQL, T-SQL), guessed from its marks, else the one that reads with fewest errors;
  - the tables a script reads and writes, its CTEs, the columns it names through aliases, its joins and aggregates;
  - each output column's lineage.

  A script is searched by those names, the dictionary counts its columns, it is joined to the documents holding the
  tables it uses, and its tables, aggregates and joins go into the Ossie model as datasets, metrics and relationships.
- Meaning, led by the dictionary: a latent semantic space of the folder (a randomized truncated SVD, our own code), with
  each term's names and synonyms folded into one concept. It is used by:
  - Search: documents near in meaning;
  - Ask: the words and the meaning fused;
  - 용어: the folder's own candidates for a term's synonyms.

  On the new evaluation set (`tests/eval`), R-precision goes from 0.486 for the words to 0.780.
- Images (`.png .jpg .jpeg .webp .gif .bmp`), their text read by the page's own OCR (no model, no library): Otsu's
  threshold, lines and atoms by profiles, glyphs drawn from the computer's fonts (Hangul syllables of KS X 1001, ASCII),
  matched by zoning, each word read as Latin and as Hangul, characters joined by dynamic programming; PNG by its own
  decoder. About 78% of characters right in Chromium and 75% in WebKit on screenshots of print; see
  `docs/concepts/ocr.md`. The build's check of top-level names now reads every name a declaration lists.
- Export as Ossie, in 용어: the folder's tables and the dictionary as an Apache Ossie (OSI 0.1.1) semantic model in
  YAML: datasets, fields with their terms' synonyms, place, type and agreement, metrics from formulas.
- Ask, a corner at the bottom right (closed to a circle): a question in words becomes a search of the folder, in the
  page's own rules, not a language model. The asking words and Korean particles are left out; a word naming a term of
  the dictionary is also searched by the term's names and synonyms in its place; when no document holds every word,
  those holding the most are found, and it says so. The answer: how many, the closest documents with the line each
  matched, the term's definition; for "how many" the count by kind, for "latest" the newest first, for "who" the
  writers. A document opens in the graph's reader; all can be lit on the graph.
- Conversations with AI assistants as documents (AI chat, teal): Claude Code's transcripts (`~/.claude/projects`),
  Codex CLI's rollouts (`~/.codex/sessions`), ChatGPT's and Claude.ai's exports (`conversations.json`). Each
  conversation a section, each message with who and when, tool calls in brief; thinking, tool results and system
  reminders left out. The popup shows the tool, the numbers of conversations, messages and tool calls, the branch, and
  for Claude Code the tokens: in, out, read from and written to the cache. A .json or .jsonl that is no conversation is
  not listed.
- PDF, read for its text in the page's own code (no library): objects and object streams, Flate and ASCII filters,
  fonts by their ToUnicode maps (Korean included) or encodings, text lines and word gaps from the glyph widths,
  paragraphs by spacing; each page a section. An encrypted PDF is refused by name; a scanned one says it holds no text.
  PDF is a kind of its own, in red. See `docs/concepts/pdf.md`.
- 용어 (Terms), a third view beside Home and Graph: the company's dictionary of terms (대분류 › 중분류 › 소분류 › 용어,
  with 유사어, 계산식, 한글명, 데이터타입), opened from JSON in any of the shapes it is kept in, and how each term is
  used in the folder: the columns it names (by which of its names), whether their values are the kind its type
  declares, the documents mentioning it, and the spread over folders, kinds of file and names; with an overview of the
  terms used most, how much of each 대분류 is used, and the column names no term names. Columns with a near name
  (Levenshtein, Hangul by its letters) are listed apart, and an unknown column name is pointed at the term it is
  nearest. See `docs/concepts/terms.md`.
- The folder tree in the side panel holds the files too, each with its heaviest words. A document selected in the
  graph is shown in it, its folders opened.
- Network keeps its groups apart, and a group is dragged by its outline, whole.
- Topics and Folders group independently; with both, a topic's folders are outlined within it. Radial groups by them
  too: by topic, by folder, or by topic and then folder.
- How alike and Links each under the graph, as in Settings.
- A link is clicked, in any shape: the reader shows its two documents as cards, how alike they are and the words they
  share; a card opens its document, a word lights every document that holds it.
- Collapse all and Expand all on the side panel's folder tree; they open or fold every folder of the Tree too. A document selected anywhere (the search, the
  side tree, a card) opens its folders in the Tree.
- A group clicked in Network (inside its outline, off a node and a link): its documents lit, and the popup tells about
  it: how many documents, links within it and out of it, size, dates, kinds, its heaviest words (each lighting its
  documents), the folders it spans, and its documents, each opening on a click. Its words are bars with how many of
  its links share each; a word clicked lights only those links and their documents.
- Open file and Copy path in a document's popup: the file itself, from the folder read (in a tab when the browser shows
  it, else handed to the computer to open), or its path to paste in Explorer or Finder. A web page cannot open those
  itself.
- The popup has a switch, Document and Keywords: Keywords lists the folder's keywords, each with how many documents
  have it, found by a box; one clicked lights every document holding it.
- `tests/bench/frames.mjs`: how long a frame takes and a pointer move costs in each shape over a large folder.

### Removed

- Write, its view and its buttons.
- The Documents tab: the documents are listed at the bottom of Home.
- The Tables tab (the Data grid and SQL) and the reader's Query buttons; the page no longer carries the SQL engine and
  its front-end.
- The SQL engine itself: the vendored paris-parquet release (with its PostgreSQL front-end), `infrastructure/sql`, the
  table catalog and the grid's query builder (`application/tables`), their tests and the build's engine composition.
  The repository holds no third-party code; a module of the page may import nothing outside `src/page`.

### Changed

- The word on a focused edge sits on a neutral pill, whatever the colour set; the selection's 12 strongest edges get
  one.
- The side panel no longer lists the unreadable files apart; they are in the folder tree, hollow.
- The types are filtered from the legend under the graph, each a toggle with its count, not from the side panel.
- The header begins with Home and Graph, then the name and version.
- The Tree moves only up and down, and zooms, stopping at its first and last rows; it sits a little left of the middle,
  clear of the popup. Folding a folder moves the
  rows at once; selecting scrolls to the row instead of zooming out.
- The reader is a popup over the graph instead of a panel on the right: at the top right at first, dragged by its head,
  and kept where it was put; Esc closes it.
- Nothing in the graph is dragged about but the view: not a node, not a group.
- Faster with thousands of documents (3,000 documents, 158,630 links, Chromium; WebKit alike): a frame takes 3 ms in
  Network (was 36), 4 in Tree (76) and 2 in Radial (402); a pointer move 1 ms (34). The links behind are the strongest
  2,500 in view, drawn in a few batches; the pointer looks only at the links drawn; a group's outline is one path; the
  layout pulls on each document's 12 strongest links and takes at most 6 ms of a frame.
- On a dark ground, crossing links no longer add up to white.
- A selected document lights only its own links to its 12 closest documents (Related still lists every one); many
  documents lit at once (a search, a keyword, a group) light each its 3 strongest links among them; a keyword clicked
  in the folder's keywords lets a selected document go, so only its documents are lit. Names around the circle take
  turns by angle, the selected and hovered first, none within 11 px of another.
- Copy path writes Windows paths with backslashes on Windows.
- Less ink with thousands of documents: behind the lit links, each document draws its 4 strongest links in Network and
  its 2 strongest in Tree and Radial (in Tree, only rows on screen); bundles on the circle are fainter the more
  documents there are. Names on the circle show only where they have room (files 11 px apart, a group's arc wide
  enough), the largest groups first, none over another; zooming in brings the rest.
- Text saved under an Office name (a CSV renamed .xlsx) is reported as not what its name says, not as protected.

## 0.3.0 - 2026-12-04

### Added

- The graph in three shapes, Network, Tree (folders and files as rows, relations as arcs, each file's top words) and
  Radial (files on a circle by folder, relations bundled through their folders), every node easing to its new place.
- Write: notes in Markdown beside their preview, `[[` to link a document, saved into the folder where the browser
  allows it, else as a download; the note then joins the folder's documents.
- Data: a grid of any table with a card a column, filters and sorting, and columns added by joining another table or
  by where each value is mentioned in documents (`mentioned_at`, `name:line`), by drag and drop or a form.
- The `lines` table: every line of every document, which mentions point to.

### Changed

- Links have no cap by default: every document as alike as the threshold is linked (Settings › Links each).
- Group outlines are drawn with round joins, so they have no corners.
- The README is short, with the link to try the page.

## 0.2.0 - 2026-12-04

### Added

- Tables found in a sheet: several a sheet, put anywhere, each with its title, header (two rows under merged cells
  too), column types, total row and notes; Excel's own tables taken as Excel defines them. Word, PowerPoint, Markdown,
  CSV and TSV tables in the same list.
- Tables: everything read, as tables to query with PostgreSQL's SQL, run in the page by paris-parquet's engine
  (vendored, v0.4.0): documents, folders, parts, blocks, cells, found tables (each also its own table), styles,
  keywords, edges, links and the XML elements; examples to start from, the result to copy or save as CSV.
- The folder tree in the side panel, every level, with counts and the families' colours, by mouse or keyboard.
- In the reader, a table found shows its range and title and opens in Tables.

### Changed

- The graph, redrawn: curved edges coloured by their ends, nodes sized by how related they are with their type's
  letter, labels by importance on pills, focus that eases the rest back, topics (or folders) as soft outlines, a dot
  grid, a floating toolbar and a minimap.
- The page carries the SQL engine and its PostgreSQL front-end: 4.8 MB (1.2 MB gzipped), from 0.2 MB.

## 0.1.0 - 2026-12-04

### Added

- One HTML file, built by `tools/build/compose.mjs` from `src/page` in the order the imports give.
- Reading a folder and every folder under it: the folder picker, the folder upload, or a folder dropped on the page.
- Readers for Word, Excel and PowerPoint (Office Open XML and its macro and template variants), Markdown, text, CSV and
  TSV, into one document shape; text files in UTF-8, UTF-16 or EUC-KR.
- Files the page lists and does not read, each with its reason: the old binary Office formats, a password, a document
  security program (DRM), a file over 300 MB.
- Keywords by TF-IDF, related documents by cosine similarity (near copies marked), and links between documents.
- Search over names and contents: typos forgiven, Korean particles ignored, BM25 ranking, the matched line shown.
- The graph: a force layout on a canvas, coloured by family; a document clicked lights its neighbours.
- The reader: content in one layout, keywords, related documents with their reasons, and an Office file's XML parts.
- The Documents list, Settings (language, theme, colour, how alike, links per document, trace), Korean and English.
- Tests: unit and architecture on `node:test`, the page in Chromium and WebKit with axe, and a 3,000-document
  measurement.
