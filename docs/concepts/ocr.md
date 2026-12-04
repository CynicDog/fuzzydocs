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
