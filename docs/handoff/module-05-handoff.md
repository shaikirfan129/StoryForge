# Module 05 — Edition Management Handoff

**Status:** Accepted and merged — [PR #38](https://github.com/shaikirfan129/StoryForge/pull/38)  
**Branch:** `module-05-edition-management-mainline` (squash merged)  
**Base:** `main` after Module 04 merge and handoff reconciliation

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

## Audit findings

The final review found no remaining blocking defects in the Module 05 scope. It verified edition ownership and isolation, the single runtime active-edition contract, per-book active/default selection, legacy Standard Edition setup, archive/restore protections, IndexedDB v3 indexing, backup reference remapping and cross-book validation, and the active-edition filtering added to Book Overview.

The review also caught and fixed stale cache-busting query strings in `index.html`: the entry module and stylesheet now use the Module 05 asset version so deployed browsers are prompted to fetch the updated application shell and styles.

The current module boundaries remain intentional: Module 05 manages edition metadata and edition-to-chapter relationships; Module 06 owns chapter writing and must save pending editor buffers before switching editions. Story Bible, Notes and Planner remain book-scoped and shared.

## Final acceptance and merge record

- Pull request: [#38 — Module 05: Edition Management](https://github.com/shaikirfan129/StoryForge/pull/38)
- Tested PR head: `173e1110c03db35c5f9100f438f60f835ac617bb`
- Latest-head acceptance workflow: [run #84 — successful](https://github.com/shaikirfan129/StoryForge/actions/runs/53110681484)
- Results: **34/34** unit tests, **47/47** mobile Chromium browser tests and **5/5** static-host browser tests passed; `npm run check` and `npm run build` passed.
- Squash merge commit: `346c15d05ec4bc9f0aaf0c32d5af2157f60368dc`
- Merged to `main` on 2027-01-01, only after all acceptance checks passed.
- Next milestone: Module 06 — Reading and Writing Modes.

## Post-merge verification

GitHub Actions run #85 and GitHub Pages deployment run #114 were triggered by the merge. Their completion status and the published deployment revision are recorded in the repository workflow history.
