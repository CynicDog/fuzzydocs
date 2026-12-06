# Writing a Kestrelmoor document

Each document under `fixtures/insurer/docs/` is one Markdown file, written as one person in the company, on one date,
for one reader. `tools/fixtures/insurer/render.mjs` turns it into the file the company would hold (.docx, .pptx, .pdf,
.xlsx, .txt, .md, .sql), and `tools/fixtures/insurer/check.mjs` holds it to the world's facts.

Read `WORLD.md` first; quote figures only from `world/facts.json` and the tables in `world/tables/`.

## Front matter

```yaml
---
title: Extraordinary meeting of the Board of Directors: minutes
path: 01 Board and governance/2025-02-17 Board minutes (extraordinary).docx
render: docx
author: Orla Kinsella, Company Secretary
date: 2025-02-17
audience: Board of Directors
facts:
  - events.stormFennick.estimates.0
  - solvency.2024.solvencyRatio
  - reinsurance.programme.catastrophe
numbers:
  - "14 claims handlers: seconded to the storm desk, the Chief Claims Officer's figure"
  - "3 weeks: the storm desk's planned duration"
---
```

- `path`: where the file sits in the company's shared drive, with its extension. The top folders are fixed:
  `01 Board and governance`, `02 Finance`, `03 Actuarial`, `04 Underwriting`, `05 Claims`, `06 Reinsurance`,
  `07 Risk and compliance`, `08 People`, `09 IT and data`, `10 Distribution and products`, `11 Netherlands branch`.
- `render`: `docx`, `pptx`, `pdf`, `xlsx`, `txt`, `md` or `sql`. It matches the extension of `path`.
- `facts`: the paths in `facts.json` the document quotes, dot-separated (`portfolios.2025.motor`, array items by index:
  `events.stormFennick.estimates.0`). A path covers every number under it.
- `numbers`: every other figure the text states that is not a fact (a staff count in a meeting, a deadline in days, a
  clause's limit, a difference of two facts), each as `"<the figure as written>: <why it is true>"`. A difference or a
  ratio of facts says so: `"30.5 points: 241.0% less 210.5%"`.

The checker reads every figure in the body: amounts (`€42.4m`, `EUR 1,250,000`, `€615k`), percentages, ratios and
counts of 13 or more. Each must match a fact under `facts` (at the precision written) or begin an entry of `numbers`.
Years, dates, clause and article numbers, identifiers (`KM-MOT-2025-000123`, `S.05.01`, `R0110`) are not figures.

## Body

Markdown: `#` the title (once), `##` and `###` headings, paragraphs, `-` and `1.` lists, pipe tables, `**bold**`. For
`pptx`, each `##` is a slide: its bullets and at most one table; a line starting `Notes:` is the speaker's notes. For
`xlsx`, each `##` is a sheet holding one table. For `txt` emails, the body is the thread as a mail client exports it
(`From:`, `To:`, `Cc:`, `Date:` in RFC 5322 form, `Subject:`, then the text), newest first.

## Voice and truth

- Write as the author, to the reader, at the date. Know only what was known that day: a February minute knows the
  14 February storm estimate, not the year end. Use the estimate of the date (`events.stormFennick.estimates`).
- The genre's own structure: minutes have attendance, apologies, conflicts of interest, numbered items, decisions and
  actions with owners and dates; a policy has purpose, scope, roles, the rules, exceptions, review; a report has an
  executive summary first; a wording has definitions, cover, exclusions, conditions; an IPID has the headings of
  Implementing Regulation (EU) 2017/1469 and fits on two pages.
- Irish and EU English (organisation, programme, licence), euro amounts as `€42.4m`, `€615,000`; ratios to one decimal
  (`101.3%`); dates as `17 February 2025` in prose and ISO 8601 in tables.
- Name the law and the standard where the company would: the Consumer Protection Code 2012, GDPR Articles 33 and 34,
  Solvency II (Directive 2009/138/EC, Delegated Regulation (EU) 2015/35), IFRS 17, ISO 31000, the Insurance
  Distribution Directive. Quote no text from them; say what they require in your own words.
- Use the dictionary's terms as defined (Gross Written Premium, Insurance Revenue, Loss Ratio, Combined Ratio,
  Liability for Incurred Claims, Risk Adjustment, Solvency Capital Requirement), and the company's people by their
  names and roles in `WORLD.md`. Invent minor people (a claims handler, a broker's account executive) freely: give them
  a full name once and a role.
- Real places, real regulators and real laws as they are; no real company, person, product or brand. Contact details
  only on the reserved `kestrelmoor.example` domain.
- Depth over length: say what a person in that role would actually weigh, disagree about, decide and leave open. Every
  document should hold something only it knows: a judgement, a reason, a concern, a number from its own work.
