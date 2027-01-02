# Module 10 — Word Count and Writing Activity Handoff

**Status:** Implementation is committed to module-10-writing-activity; acceptance verification is pending.  
**Branch:** module-10-writing-activity  
**Route:** activity  
**Runtime module:** module-10-writing-activity  
**Cache key:** 20270102-module10-writing-activity-1

## Implementation overview

Module 10 is a separate writing-activity module. It consumes the public Library and Edition Management contracts, reads manuscript records through Module 02 repositories, and listens to Module 06 editor lifecycle events through an optional adapter.

Module 06 remains responsible for the textarea, manuscript buffer, chapter replacement, autosave and navigation save guard. Activity tracking deliberately does not emit a shell render on every keystroke; this prevents the Activity module from replacing the textarea while the writer is typing. The session service keeps transient input state in memory, debounces persistence, and stores completed session records through the writingSessions repository.

## Delivered feature set

- Current book total across all editions.
- Active-edition total.
- Per-chapter word-count list with book and edition labels.
- Manuscript-derived word count and chapter-coverage progress.
- Today, seven-day and current-week activity.
- Four-week history and current-week versus previous-week trend.
- Writing streak, average words per session, average completed-session duration and total historical session words.
- Recent session list and current-book/all-books scope.
- Session tracking for first edit, autosave reconciliation and editor boundaries.
- Recovery of interrupted session records at the next startup.
- Session history retained when its source chapter is deleted.
- Module 02 IndexedDB schema v5 and backup export/restore support.

## Important contracts

- deriveWritingActivityStats accepts books, editions, chapters, sessions, the active book/edition, scope and an optional reference date.
- Live word totals use getChapterPlainText and countManuscriptWords from Module 06. Cached wordCount values are ignored.
- Book total means all current chapters across every edition of that book. Edition total means current chapters in the active edition.
- wordsWritten is max(0, endWordCount - startWordCount). It is net manuscript word-count growth, not a raw inserted-word count.
- Daily activity groups sessions by local start date. Weekly activity uses Monday as the local week start.
- A deleted chapter's historical session keeps its title snapshot and session record, but the deleted chapter contributes zero to current word totals.
- The backup envelope remains at version 1; writingSessions is an optional new collection so older backups remain importable.

## Module 02 schema and backup changes

- Database version changes from 4 to 5.
- writingSessions is a new object store indexed by bookId, editionId, chapterId, startedAt and lastActivityAt.
- Backup export includes writingSessions; restore remaps session book, edition and chapter references when the matching entities are included.
- Historical sessions referencing already-deleted chapters may preserve an orphan chapter ID; this must not recreate chapter data.

## Updated paths

- src/modules/writing-activity/writing-activity-module.js
- src/modules/writing/writing-module.js
- src/modules/book-overview/book-overview-module.js
- src/storage/constants.js, database.js, validation.js, backup.js and index.js
- src/app/bootstrap.js, routes.js, shell.js, main.js and index.html
- src/styles/base.css
- tests/unit/writing-activity.test.js
- tests/unit/book-overview.test.js and tests/unit/storage-validation.test.js
- tests/browser/writing-activity.spec.js, tests/browser/storage.spec.js and tests/browser/static-hosting.spec.js
- docs/modules/module-10.md
- docs/handoff/module-10-handoff.md
- docs/architecture/decisions.md and README.md

## Verification commands

    npm run check
    npm test
    npm run build
    npm run test:browser
    npm run test:browser:static

The unit suite covers manuscript-derived counts, edition scope, per-chapter counts, local daily/weekly grouping, trends, streaks, historical records after chapter deletion, session duration and net session growth. Browser coverage exercises the dashboard with deliberately stale cached counts, the real Module 06 editor-to-session flow, deletion-safe totals and session history. Storage tests cover schema upgrade, validation and backup relationship remapping. Static-hosting tests verify cache-versioned module loading.

Do not mark Module 10 complete or merge it until all checks pass on the latest PR head and the deployment build is verified. Add the PR number, workflow run, check totals and deployment URL after acceptance succeeds.
