# Module 06 — Reading and Writing Modes Handoff

**Status:** Acceptance passed — [PR #39 ready for review](https://github.com/shaikirfan129/StoryForge/pull/39); merge pending  
**Branch:** `module-06-reading-writing-modes-rebuild`  
**Base:** Accepted Module 05 mainline at `221328526dcc8ba1f1593b03ef3cc33a3be2e897`

## Delivered

- Added `src/modules/writing/writing-module.js` as the screen owner for the existing `chapters` and `editor` routes.
- Registered the writing module after Library and Edition Management in application bootstrap.
- Added an active-book and active-edition scoped chapter list with title search, word totals and persisted order.
- Added explicit chapter creation, title editing, and move-up/move-down ordering.
- Opened selected chapters in Reading Mode by default; added a separate mobile-friendly plain-text Writing Mode.
- Added Unicode-aware word counting, live word-count feedback and idle autosave.
- Added shell `beforeNavigate` flushing so unsaved manuscript text is persisted before in-app navigation.
- Added a Module 05 edition-change guard that awaits pending Module 06 saves before changing the active-edition preference.
- Saved the active chapter preference independently per book and edition in Module 02 metadata.
- Preserved legacy manuscript data by writing new edits to canonical `content` and retaining old `text`, `body`, `html` and related fields.
- Updated existing route regression tests to assert the now-functional chapter and editor screens instead of the former Coming Soon placeholders.
- Added Module 06 specification, this handoff and ADR-015.

## Contracts for follow-on work

- Every new chapter must include both `bookId` and the current `editionId`.
- Module 06 reads and writes only the active book and active edition.
- The active chapter preference is `chapters.active:<bookId>:<editionId>`; it is device-local UI state, not a chapter property.
- Before switching chapters, leaving the editor or changing editions, await `runtime.writing.flushPendingSave()`.
- Module 05's `registerEditionChangeGuard()` is the public contract for edition changes; do not modify `editions.active:<bookId>` directly.
- Story Bible, Notes and Planner remain book-scoped and shared.
- Reading Mode renders escaped text, never raw stored HTML. The current writer is plain text; legacy fields remain stored when content is edited.

## Acceptance coverage

- `tests/unit/writing-module.test.js`: Unicode word counting, safe legacy HTML-to-text display, canonical content field, stable ordering, and edition-change guard save behavior including preservation of legacy text.
- `tests/browser/writing-module.spec.js`: chapter creation, default Reading Mode, immediate navigation flush, reload persistence, active-edition isolation, empty-book picker, idle autosave and persistent chapter reordering.
- Updated regressions: `tests/browser/foundation.spec.js`, `tests/browser/book-overview.spec.js` and `tests/browser/library.spec.js`.

## Verification

The implementation head `ac0c589735e8dc78a58c5a4d98988d9e0decce98` passed full acceptance in [GitHub Actions run #101](https://github.com/shaikirfan129/StoryForge/actions/runs/53114350196). After the handoff/specification/README updates, the current PR head `57f1033452678c901ac1c7d9cf5ff3253bade8a1` also passed in [run #102](https://github.com/shaikirfan129/StoryForge/actions/runs/53114583080).

- Unit tests: **39/39 passed**
- Mobile Chromium browser tests: **52/52 passed**
- Static-host browser tests: **5/5 passed**
- `npm run check`: passed
- `npm run build`: passed
- Both CI jobs succeeded on the current branch; the current PR head contains only documentation/status changes after the tested implementation head.

## First-slice boundaries

The editor is plain text, not a rich-text composer. Chapter deletion/archive, revision history, import/export, formatting tools, collaboration, scene-level structure and audio are deferred.

## Merge record

- PR: [#39 — Module 06: Reading and Writing Modes](https://github.com/shaikirfan129/StoryForge/pull/39)
- Current status: ready for review; **not merged**
- Merge commit: pending user review and merge
- Post-merge CI and Pages deployment: pending merge
- Next module after Module 06 review/merge: Module 07 — Story Bible
