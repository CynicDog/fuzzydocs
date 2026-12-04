# PDF

PDF files are read for their text in the page's own code, with no library (`src/page/infrastructure/pdf`), after ISO
32000-1:

- **Objects.** Every `n g obj` in the file is parsed, in order, a later one of a number standing (so an incrementally
  updated file reads as its last version), with the objects packed in object streams (PDF 1.5). The trailer, or a
  cross-reference stream, gives the catalog and the document information. An encrypted file is refused by name.
- **Streams.** FlateDecode by the browser's own `DecompressionStream` (with the PNG and TIFF predictors; a stream cut
  short gives what it can), ASCIIHexDecode and ASCII85Decode. Image filters are not text and are passed over.
- **Fonts.** A font's codes become text by its ToUnicode map (bfchar and bfrange, codes of one to four bytes), which is
  how Korean PDFs written by Word, HWP or a printer driver carry their text. A simple font without one uses its encoding
  (WinAnsi, or a base with Differences naming glyphs, read by the Adobe Glyph List's common names and `uniXXXX`). A
  composite font without a map cannot be read as text, and the document says so.
- **Text.** The text operators (`Tj`, `TJ`, `'`, `"`) are followed with the text matrix, the leading and the pen's
  position across, from the fonts' glyph widths (`/Widths`, `/W`): a line breaks where the text moves down, a space
  stands where the next run begins past where the last ended; form XObjects are followed. Lines become paragraphs where
  the gap between them is wider than the page's usual (its lower quartile of gaps).
- **Pages.** Each page is a section of the document. A file whose pages hold no text (a scan) says so: text in images
  needs OCR.

Measured on the papers at hand (macOS, Node): a 482-page textbook (5.9 MB) in 0.9 s, 1.2 million characters; fifteen
conference and journal papers in 10 to 1,200 ms each, every one read with its title, authors and paragraphs.
