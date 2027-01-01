# Module 06 — Reading and Writing Modes

**Status:** Acceptance passed on [PR #39](https://github.com/shaikirfan129/StoryForge/pull/39); merge pending  
**Depends on:** Modules 01–05 (shared shell, storage, Library, Book Overview and Edition Management)

## Purpose

Module 06 owns the working manuscript experience for a selected book and its active edition. It supplies the existing `chapters` and `editor` routes with a real chapter list, chapter creation and ordering, a focused Reading Mode, and an explicit Writing Mode.

The module consumes the selected-book contract from Module 03 and the active-edition contract from Module 05. It does not create a parallel book or edition store.

## Scope

- Show only chapters whose `bookId` and `editionId` match the selected book and active edition.
- Create a chapter only after the author submits a non-empty title. Creating an edition must not create a chapter.
- Save each new chapter with `bookId`, `editionId`, title, canonical `content`, `wordCount`, stable ID, timestamps and order.
- Show a searchable chapter list with word totals and saved order; let the author move a chapter up or down.
- Open a selected chapter in Reading Mode by default.
- Provide an explicit Writing Mode with a mobile-friendly text editor, Unicode word count and save status.
- Autosave manuscript edits after a short idle interval and flush them before route navigation or active-edition changes.
- Remember the selected chapter independently for each book and edition on the current device.
- Preserve earlier chapter fields during the transition to the canonical `content` field.

## Data ownership and contracts

Module 02 remains the only persistence layer. Module 06 uses `storage.repository('chapters')` and Module 02 metadata.

Chapter records retain their book and edition relationship:

- `bookId` identifies the owning book.
- `editionId` identifies the owning edition within that book.
- `content` is the canonical plain-text manuscript field for new edits.
- `wordCount` is recalculated from the saved content.
- `order` is the explicit chapter order within the edition.
- `createdAt` and `updatedAt` remain ISO date strings.

The active chapter preference is stored under `chapters.active:<bookId>:<editionId>`. It is device-local UI state, not a chapter property.

The public runtime contract is `runtime.writing`. It exposes its route descriptor, `initialize()`, `refresh()`, `flushPendingSave()` and observable state. It consumes:

- `runtime.library.getActiveBookId()`
- `runtime.library.getActiveBook()`
- `runtime.library.subscribe()`
- `runtime.editionManagement.getActiveEditionId()`
- `runtime.editionManagement.getActiveEdition()`
- `runtime.editionManagement.registerEditionChangeGuard()`

The Module 05 edition-change guard awaits Module 06's pending-save flush before the active-edition preference is changed. The shared shell also awaits each module's optional `beforeNavigate()` hook before changing routes.

## Manuscript compatibility and safety

Legacy chapter data may store manuscript text in `text`, `body`, `manuscript`, `markdown`, `html` or `plainText`. Reading Mode converts common legacy HTML markup to safe plain text; it never injects a chapter's stored markup into the page.

When a legacy chapter is edited, Module 06 writes the new plain text to `content` and leaves its original legacy field untouched. The first writing-mode slice is plain text; it does not claim to preserve rich-text formatting on editing.

The editor buffer must not be silently discarded. A failed save blocks route navigation or an edition switch and leaves the text in the editor for retry.

## Boundaries

Module 06 does not own book metadata, edition metadata, Story Bible, Notes, Planner, AI tools, writing-session history or goal tracking. It does not implement chapter deletion, rich-text formatting, collaborative editing, version history, export/import formats, or audio playback. Those require separate scope and acceptance tests.

## Acceptance criteria

- [x] Existing chapters from the active book and active edition appear in saved order; chapters from other books or editions never appear.
- [ ] Empty books and empty editions show a useful state without creating a chapter automatically.
- [ ] Creating a chapter requires a non-empty title and saves both bookId and editionId.
- [ ] Opening a chapter starts in Reading Mode.
- [ ] Switching to Writing Mode edits the selected chapter and updates its word count.
- [ ] Autosave persists edits after the idle interval.
- [ ] Navigating away immediately after typing flushes the pending buffer before the route changes.
- [ ] Switching editions flushes pending edits before Module 05 changes the active edition.
- [ ] The selected chapter is restored after reload for the same book and edition.
- [ ] Chapter ordering persists and remains isolated within the active edition.
- [ ] Legacy chapter text remains recoverable when the author edits the new canonical content field.
- [ ] Modules 00–05 continue to pass all unit, mobile browser, static-host and production-build checks.

## Deferred work

Rich-text editing, formatting toolbar, drag-and-drop chapter ordering, chapter deletion/archive, scene-level structure, revision history, import/export and editor preferences remain outside this first Module 06 acceptance slice.


## Acceptance record

- PR: [#39 — Module 06: Reading and Writing Modes](https://github.com/shaikirfan129/StoryForge/pull/39)
- Tested implementation head: `ac0c589735e8dc78a58c5a4d98988d9e0decce98`
- Current PR head after documentation updates: `57f1033452678c901ac1c7d9cf5ff3253bade8a1`
- Current-head GitHub Actions [run #102](https://github.com/shaikirfan129/StoryForge/actions/runs/53114583080): all jobs successful.
- Results: 39 unit tests, 52 mobile Chromium tests and 5 static-host tests passed; syntax checks and production build passed.
- PR is ready for review and has not been merged.
