# OCR

Text in images (`.png .jpg .jpeg .webp .gif .bmp`) is read by the page's own code, with no model and no library: the
classical method, template matching against glyphs drawn from the computer's own fonts.

1. **Decoding.** A PNG by the page's own decoder (`infrastructure/ocr/png.js`: chunks, IDAT inflated by the browser's
   `DecompressionStream`, the five row filters, every colour type at 8 and 16 bits, alpha over white; not interlaced),
   alike in every browser; other kinds by the browser (`createImageBitmap`). WebKit cannot decode those from a page
   opened as a file, and says so.
2. **Ink.** Grey made black and white by Otsu's threshold; light text on dark turned over. An image whose text lines
   are under 36 pixels high is enlarged (up to three times) first.
3. **Lines** by the horizontal profile; **atoms** by blank columns, a wide atom also cut at its thinnest columns
   (kerned letters touching).
4. **Glyphs.** The 2,350 Hangul syllables of KS X 1001 (the EUC-KR table, decoded by the browser), printable ASCII and
   common signs, drawn in the computer's sans serif and serif fonts, each described by where its ink sits in the line
   and by its density in 4×4 and 10×10 grids.
5. **Reading.** A line's words (gaps wider than its usual letter gap) are each read twice, by Latin glyphs and by
   Hangul ones, the cheaper kept; in each, atoms are joined into characters by dynamic programming over where
   characters begin, each compared coarsely to keep 24 and finely to pick one.

Measured (Playwright, sentences drawn at 18 and 28 pixels, sans and serif, Korean and English): 78% of characters right
in Chromium, 75% in WebKit; Korean sans at 28 px 86–91%, English sans 76–82%, English serif 63–68%. Five images in
under a second. Good enough to find a screenshot by its words; not a transcript. Photographs, skewed scans,
handwriting and fonts unlike the computer's read poorly. A modern OCR would need a trained model, which this page does
not carry.

## Misreads corrected toward known words

A misread word misses search, keywords and term usage. The page corrects it toward words known to be right
(`src/page/domain/ocr/correct.js`, `src/page/application/indexing/ocrfix.js`): first the dictionary's terms and
synonyms, then the words of the folder's documents not read by OCR, with how often they occur. It is done on the
page, once every file is read, because a correction needs the whole folder's words; the worker's reading is kept as
read (`doc.ocr.original`), and the correction is done again from it when the dictionary or the setting changes.

- **The distance** is the optimal string alignment distance (Damerau), where OCR's usual swaps cost less than an
  edit: l, 1, | and I; O and 0; S and 5; e and c; a pair read as one letter (rn as m, cl as d, li as h); and in
  Hangul, by jamo, the letters drawn alike (ㅡ/ㅜ, ㅏ/ㅓ, ㅇ/ㅁ, ㄴ/ㄷ, ㅐ/ㅒ, ㅒ/ㅖ, …).
- **The reach** grows with the word's length: none for three letters or fewer, one edit for four or five, one and a
  half to nine, two beyond. Settings › OCR scales it: off, cautious (half), usual, bold (one and a half).
- **Ties** at the same distance and of like frequency are left as read. A word the index cuts in two (3분기 is 3 and
  분기) is left as read. A Korean word whose particle was misread too (보고서룰) has its stem corrected and its last
  syllable put as the particle nearest it (보고서를).
- **Kept with its origin.** The reader underlines each correction, what was read in its title (`delivery ← dehvery`).
  The index holds both forms, so the misread word still finds the image. Term usage marks a mention that a correction
  made (`OCR`). The passages export carries each correction (`"ocr": [{ "read": "dehvery", "as": "delivery" }]`). The
  Ossie export holds no text, so it has nothing to carry.

**Measured** (`node tests/eval/ocr.mjs`, and `--webkit`): 20 sentences in Korean and English, each drawn at 18 and 28
pixels in sans serif and serif (80 images); word accuracy is the share of the sentences' words read right. *Folder*
adds a text file holding the same words in other sentences.

| known words | reach | Chromium | WebKit | corrections that harmed a right word |
|---|---|---|---|---|
| (as read) | off | 0.392 | 0.371 | 0 |
| dictionary alone | usual | 0.405 | 0.385 | 0 |
| dictionary and folder | cautious | 0.451 | 0.409 | 0 |
| dictionary and folder | usual | 0.456 | 0.417 | 0 |
| dictionary and folder | bold | 0.481 | 0.443 | 0 |

The gains are modest because most misread words are more than two letters off (`C@omer` for customer), or are
symbols where letters were; those are left as read rather than guessed at.
