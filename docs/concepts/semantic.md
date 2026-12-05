# The semantic bridge: business dictionary ↔ IT meta ↔ schema

It all starts from the **business dictionary**: the company's terms and what they mean. The **IT meta** defines the
centralized standard columns: physical name, logical name, type and length, and which are personal data under which
masking rule. The **schema** of every database (each server's SYSCAT) shows the standard columns in use across the
servers. The **semantic layer is the bridge** between the business dictionary and the IT meta
(`src/page/application/semantic/`).

## The schema against the meta

Each database column is measured against the standard its physical name is (`conformance.js`):

- **standard**: its type, length and scale as the standard says (a length given for a type the standard gives none,
  such as DATE, is no difference);
- **deviates**: named as a standard, but its type, length or scale differ (`DW.D_CUST.ADDR`: 200 → 100);
- **non-standard**: no standard is named so; one spelt the same but for `_` and case is given as near it
  (`MBL_TELNO` for `MBL_TEL_NO`).

Each standard column lists where it is used: the servers, schemas and tables.

## The bridge

For each term, its standard columns are proposed by signals, each from 0 to 1, fused as independent evidence
(1 − Π(1 − s)), and each link says which signals made it (`bridge.js`):

| signal | what | score |
|---|---|---|
| name | a name of the term (name, 한글명, synonyms) is the logical name, spaces aside | 1 |
| | a name begins the logical name (고객등급 of 고객등급코드) | 0.6 |
| spelling | nearly the same by letters (jamo); in Hangul a syllable apart is another word, so never alone | 0.45 at most |
| words | the name cut into the words the standards' names are made of (learned from the schema), joined by their abbreviations: the physical name (고객 + 번호 = `CUST_NO`) | 0.9 |
| | the physical name but for a last part of its domain (고객 + 등급 = `CUST_GRD` of `CUST_GRD_CD`) | 0.75 |
| | the share of the physical name's parts it has | 0.6 at most |
| meaning | how near the names sit in the folder's space of meaning (LSA) | 0.5 at most |
| context | a folder column's values under the term's name, found under the standard's name (a sheet's 주문번호 in an extract's `ORD_NO`) | 0.8 at most |

Links under 0.5 are left out, and a term keeps its three best. A link is **sure** at 0.9 or more, when the next is
well below it.

On the corporate corpus (`npm run corpus`), 27 of the 29 terms are linked, 26 of them sure. The two left are metrics
(매출액, 객단가), which are calculations, not columns.

## Through the bridge

Once a term is linked to its standard column:

- **personal data** is checked both ways: a sensitive standard column whose term is not marked 개인정보, and a term
  marked 개인정보 whose standard is not sensitive;
- **types** are checked: the term's declared type against the standard's;
- the schema's columns take their business meaning from the term (its names, its definition).
