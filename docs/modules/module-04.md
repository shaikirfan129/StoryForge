# Module 04 — Book Overview

**Status:** Complete and merged — [PR #37](https://github.com/shaikirfan129/StoryForge/pull/37), merge commit `954209aaadf75e881b573990621a1397d3ee7e7c`  
**Depends on:** Module 01 — Core App and Navigation; Module 02 — Storage and Data Management; Module 03 — Library Management

## Purpose

Module 04 provides one central overview for the selected book. It joins the book's Library metadata with its edition, chapter and Story Bible records, calculates writing progress from the active edition's actual manuscript data, and provides book-specific navigation into writing and planning destinations.

It is a read-oriented aggregation workspace. It does not duplicate or own book, chapter, edition or Story Bible records.

## Delivered in this implementation

- Book identity and metadata: title, author, description, cover, status, genres and series.
- Chapter count, stored/derived word count and chapters-with-text progress.
- A chapter overview preview, using the selected book's chapter records only.
- An edition overview preview, using the selected book's edition records only.
- Story Bible record and section summary with navigation to the Story Bible destination.
- Book-specific links to Chapters, Editions, Story Bible, Notes and Book Planner.
- A direct **Edit book information** action that opens Module 03's existing metadata editor for the selected book, including local cover replacement.
- Recent updates derived from saved book/chapter/edition/Story Bible timestamps.
- A real book picker when the workspace is opened without an active selection.
- Persisted last-selected book context through Module 02 metadata so reloads and deep links can return to the same overview.
- Mobile-first layout integrated with the Module 01 shell and Module 03 selected-book contract.

## Public contract and ownership

Implementation:

- `src/modules/book-overview/book-overview-module.js`: Module 04 renderer, data aggregation, progress calculations and overview interactions.
- `src/app/bootstrap.js`: registers Module 04 and exposes `runtime.bookOverview`.
- `src/modules/library/library-module.js`: persists/restores the selected book and navigates book-card selection to the central overview.
- `src/app/shell.js`: labels the Home workspace shortcut as available and retains a non-fake fallback screen.
- `src/styles/base.css`: mobile overview, progress, detail, activity and picker styles.

Module 04 registers the screen for the existing `book-overview` route owned by `module-04-book-overview`. It uses the single navigation controller. It reads the selected book ID from `runtime.library` and its records from Module 02 repositories.

The selected book ID is saved in Module 02 metadata under `library.activeBookId`. It is not written into the book entity itself. When a selected book is moved to Trash, Module 03 clears the selected-book preference.

## Progress and statistics

Chapter statistics are scoped to records whose `bookId` matches the selected book and whose `editionId` matches the active edition exposed by Module 05. The edition preview continues to list all editions belonging to the book.

- Chapter count is the number of saved chapter records.
- A positive saved numeric `wordCount` takes precedence. Missing or zero counts are derived from saved manuscript content from the first available string manuscript field among `content`, `text`, `body`, `manuscript`, `html`, `markdown` or `plainText`.
- Rich-text markup and script/style blocks are stripped before derived word counting.
- A chapter is considered to contain manuscript text when its resolved word count is greater than zero.
- The percentage is `chapters with manuscript text / saved chapters × 100`. It is a chapter coverage measure, not a claim about a target word count or completed-book percentage. With no chapters, progress is 0%.

The overview shows the total saved editions for this book. It does not treat editions as additional chapters or add their words to the manuscript total.

## Recent activity

The Recent Activity panel is a best-effort summary derived from the latest valid `updatedAt` or `createdAt` timestamp on the selected book, its chapters, its editions and its Story Bible records. It is not a writing-session log. Module 10 remains the owner of session history, daily activity and historical writing analytics.

## Notes and planning access

Notes and Book Planner links navigate to their reserved Module 11 and Module 12 destinations. These modules are not implemented by Module 04; their existing Coming Soon screens remain until their own acceptance and merge.

## Empty and recovery states

- If the Library contains no books, the overview directs the author to create one.
- If books exist but none is selected, the overview provides a book picker.
- If the saved selected-book ID no longer resolves or the book is in Trash, the overview falls back to the picker instead of showing stale book details.
- If a repository read fails, the overview displays a recoverable error and a retry action. It does not write, repair or delete book content.

## Acceptance criteria

- [x] Open a selected book from Library into the Module 04 overview.
- [x] Show the selected book's identity and Library metadata.
- [x] Compute chapter count, words and manuscript-text coverage from the active edition's actual records.
- [x] Isolate overview chapters, editions and Story Bible records by `bookId`.
- [x] Show recent updates from valid record timestamps without fabricating activity events.
- [x] Navigate to Chapters, Editions, Story Bible, Notes and Book Planner through the shared router.
- [x] Open the selected book's Module 03 edit form directly from the overview and save updated metadata.
- [x] Offer a book picker when there is no selected book and a clear path to Library when there are no books.
- [x] Restore the last selected book after reload and deep-link navigation.
- [x] Keep progress at zero and render clear empty states when the selected book has no chapters or editions.
- [x] Preserve existing Module 00–03 behaviour and pass the full unit, mobile browser, static-host and production-build checks.

## Boundaries

Module 04 does not create or edit chapters, editions, Story Bible records, notes or planner entries. It does not implement writing-session history, goals, AI activity, a word-count target system or permanent deletion. Those remain with Modules 05–13 and their own data contracts.


## Merge and acceptance record

- Pull request: [#37 — Module 04: Book Overview](https://github.com/shaikirfan129/StoryForge/pull/37)
- Tested PR head: `867ca8724f42d80c7856deeadfb72204b9888a20`
- Squash merge commit: `954209aaadf75e881b573990621a1397d3ee7e7c`
- Latest-head CI run #71 (`52908624302`): both `unit-and-build` and `browser` jobs succeeded.
- Verification: 31 unit tests passed; 41 mobile Chromium browser tests passed; 5 static-host tests passed; syntax checks and production build passed.


## Module 05 integration update

When Edition Management is registered, Book Overview reads chapter statistics and recent chapter activity from the active edition only. It does not combine chapters from translations or alternate editions into one manuscript total; the edition preview remains book-wide.
