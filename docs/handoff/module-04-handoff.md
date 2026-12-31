# Module 04 — Book Overview Handoff

**Status:** Implementation in progress; latest-head CI validation pending  
**Branch:** `module-04-book-overview-mainline`  
**Base:** Current `main` after Module 03 merge `35896f5da67c5cfeab7edaac1fa4a2295ef353ed`

## Delivered in this branch

- Module 04 screen ownership on the existing `book-overview` route.
- Selected-book identity and metadata from Module 03 Library records.
- Chapter count and word statistics from Module 02 chapter records.
- Chapter-text progress percentage with a precise definition: chapters containing manuscript text divided by total saved chapters.
- Chapter and edition preview lists, filtered strictly to the active `bookId`.
- Story Bible record/section summary and navigation.
- Book-specific links to Chapters, Editions, Story Bible, Notes and Book Planner.
- Recent activity assembled from saved timestamps; no synthetic writing sessions or fabricated events.
- A real book picker for missing active selection and an empty-library path back to Library.
- Last-selected book persistence through Module 02 metadata.
- Unit tests for word counting/progress and browser tests for record isolation, summary views, empty states, navigation and reload persistence.

## Shared data contracts

Module 04 consumes:

- `runtime.library.getActiveBookId()`
- `runtime.library.getActiveBook()`
- `runtime.library.openBook(id)`
- `runtime.storage.repository('books')`
- `runtime.storage.repository('chapters')`
- `runtime.storage.repository('editions')`
- `runtime.storage.repository('storyBible')`

Module 03 stores the selected book ID in Module 02 metadata key `library.activeBookId`. Do not add a second selected-book store or put navigation state into book entity records.

## Data interpretation

A positive saved chapter `wordCount` takes precedence. If it is missing or zero, Module 04 derives a word count from saved manuscript string fields, preventing stale zero counts from hiding text. Progress means chapters with non-zero manuscript words divided by saved chapter count. It is intentionally not labelled as overall book completion or target-word completion.

Recent activity uses existing book/chapter/edition/Story Bible `updatedAt` or `createdAt` fields. It is a recent-record-update panel, not the session/activity history owned by Module 10.

Notes and Book Planner remain links to Modules 11 and 12; their current reserved screens may still show Coming Soon.

## Verification

Acceptance tests are authored in:
- `tests/unit/book-overview.test.js`
- `tests/browser/book-overview.spec.js`
- Updated regression coverage in `tests/browser/foundation.spec.js` and `tests/browser/library.spec.js`

Run:
```bash
npm install
npm run check
npm test
npm run test:browser
npm run test:browser:static
npm run build
```

Record the exact final PR head, test counts, merge commit and post-merge CI evidence here after the checks pass. Do not mark Module 04 complete solely because its screen renders or the production build succeeds.

## Next module

After Module 04 acceptance, Module 05 — Edition Management can build the full edition workflows on the same selected-book context while keeping edition chapter content isolated from the original manuscript.
