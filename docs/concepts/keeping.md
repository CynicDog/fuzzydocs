# Keeping the folder across a reload

The folder read is kept in this browser's IndexedDB (database `fuzzydocs-folder`), never sent anywhere
(`src/page/infrastructure/store/folder.js`), so a reload shows it again before anything is read:

- **What the workers read of each file**: its document (text, blocks, tables, metadata, why it could not be read) and
  its terms, one record a file, keyed as the page's read cache is: folder, path, size and modified time.
- **The folders' state**: their names and their files' paths, sizes and times (not their contents), when they were
  read, how they were opened, and the folder picker's directory handles.
- **The view and the document picked**, in the page's own storage, as are the graph's shape (Network, Tree, Radial)
  and what it groups by, and the side tree's open folders.

A format number is kept with the state: a later page that keeps another format starts empty rather than misreading.

**After a reload** the kept folder is indexed again from what was kept, and Home says it is a kept copy, read when:

- **opened with the folder picker** (Chrome and Edge): *Read again* asks the browser for permission to read the
  folder, then lists it; only files whose size or time changed are read, new files are added and deleted ones dropped;
- **opened by the folder input or a drop**: the browser gives no lasting access, so the folder is opened again by
  hand, and again only changed files are read.

A file whose read is not kept (the page was closed while it was keeping) is left out of the kept copy. The reader's
*Open the file* has no file to open in a kept copy until the folder is read again.

**Writing** happens after the folder is shown, in batches of 100 files a transaction, with a pause between, writing
only new reads and deleting only those gone. The browser is asked once to keep the data under storage pressure
(`navigator.storage.persist`). Settings › Folder kept shows how much this browser holds for the page, and *Forget this
folder* clears it; closing the last folder clears it too.

**Measured** (Playwright, generated folders of text files, `file://`):

| | read | kept after shown | size | shown again after a reload |
|---|---|---|---|---|
| Chromium, 1,000 files | 0.34 s | 0.10 s | 4 MB | 0.26 s |
| WebKit, 1,000 files | 0.40 s | 0.12 s | 10 MB | 0.29 s |
| Chromium, 3,000 files | 0.94 s | 0.22 s | 12 MB | 0.66 s |
| WebKit, 3,000 files | 1.14 s | 0.35 s | 31 MB | 0.78 s |

IndexedDB works from a `file://` page in Chromium and WebKit (the browser tests run so); where it cannot be opened (a
private window in some browsers), nothing is kept and the page works as before.
