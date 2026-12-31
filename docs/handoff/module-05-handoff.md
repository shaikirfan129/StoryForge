# Module 05 — Edition Management Handoff

**Status:** Implementation pushed; awaiting PR-head acceptance checks  
**Branch:** module-05-edition-management-mainline  
**Base:** Module 04 accepted mainline

## Delivered

- Registered Edition Management on the existing editions route using its reserved screen-owner ID.
- Created a Standard Edition for books without editions and linked only legacy chapters whose editionId is missing.
- Added create, rename, description, language and locale editing.
- Added per-book active edition selection and a book-level default edition.
- Added edition-specific chapter previews and chapter/word statistics.
- Added switching, archive and restore while retaining edition chapter records.
- Prevented archiving the final available edition.
- Updated Book Overview progress and recent chapter activity to follow the active edition; all editions remain visible in the edition summary.
- Bumped IndexedDB schema to version 3 and added the chapters.editionId index.
- Updated backup restore to remap defaultEditionId and chapter editionId and reject cross-book edition references.
- Kept Story Bible shared at book level; Notes and Planner remain specified as book-level shared data.

## Contracts

runtime.editionManagement is the single active-edition contract. It exposes getActiveEditionId(), getActiveEdition(), getChapters(), setActiveEdition(id), setDefaultEdition(id) and refresh(). The active edition is saved in Module 02 metadata under editions.active:<bookId>. The book's defaultEditionId is backed up with the book record.

Legacy chapters missing editionId are assigned atomically to the default Standard Edition. Existing edition assignments and manuscript fields remain untouched. No Module 05 operation edits chapter content.

Module 06 must save pending editor changes before calling setActiveEdition. New chapters must include both bookId and editionId. Story Bible, Notes and Planner remain shared by bookId only.

## Acceptance coverage

- tests/unit/edition-management.test.js
- tests/browser/edition-management.spec.js
- tests/browser/storage.spec.js: schema version 3, backup reference remapping and cross-book reference rejection
- tests/browser/book-overview.spec.js: active-edition chapter scoping

## Verification

Run npm install, npm run check, npm test, npm run test:browser, npm run test:browser:static and npm run build. Record the exact PR head, latest-head CI result, test counts and merge commit after acceptance. Do not mark Module 05 complete or merge before all CI jobs pass on the latest PR head.

## Next milestone

Module 06 — Reading and Writing Modes. It must consume runtime.editionManagement, persist each chapter with both bookId and editionId, and save pending editor buffers before an edition switch.