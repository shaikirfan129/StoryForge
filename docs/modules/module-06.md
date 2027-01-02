# Module 06 — Reading and Writing Modes

**Status:** Accepted and merged — [PR #39](https://github.com/shaikirfan129/StoryForge/pull/39), squash merge into `main` (commit `b902bcba06759883962e72a91a20711196d4fc9c`)  
**Depends on:** Modules 01–05 (shared shell, storage, Library, Book Overview and Edition Management)

## Purpose

Module 06 owns the working manuscript experience for a selected book and its active edition. It supplies the existing `chapters` and `editor` routes with a real chapter list, chapter creation and ordering, a focused Reading Mode, and an explicit Writing Mode.

The module consumes the selected-book contract from Module 03 and the active-edition contract from Module 05. It does not create a parallel book or edition store.

## Scope

- Show only chapters whose `bookId` and `editionId` match the selected book and active edition.
- Create a chapter only after the author submits a non-empty title. Creating an edition must not create a chapter.
- Save each new chapter with `bookId`, `editionId`, title, canonical `content`, `wordCount`, stable ID, timestamps and order.
- Show a searchable chapter list with word totals and saved order; let the author move a chapter up or down.
- Allow permanent deletion of an individual chapter from the active book and edition, with an explicit confirmation step.
- Open a selected chapter in Reading Mode by default.
- Replace the currently open chapter's manuscript from a local .txt, .md, .markdown, .html, .htm or .odt file without creating a new chapter.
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

The editor buffer must not be silently discarded. A failed save blocks route navigation or an edition switch and leaves the text in the editor for retry. File replacement is previewed before confirmation, limited to 5 MB uploaded files (with extracted ODT content capped at 20 MB), and updates only the currently open chapter's canonical content and word count. The existing chapter ID, title, order, book and edition relationships remain unchanged. HTML uploads are converted to plain text with script and style blocks removed. ODT uploads are unpacked from their ZIP container and their text paragraphs/headings are converted to plain text; rich formatting is not retained. Chapter deletion requires explicit confirmation, flushes any pending editor save, verifies stored book and edition ownership again, and removes only that chapter record. Deleting the currently selected chapter clears its saved selection preference.

## Boundaries

Module 06 does not own book metadata, edition metadata, Story Bible, Notes, Planner, AI tools, writing-session history or goal tracking. It does not implement rich-text formatting, collaborative editing, version history, export/import formats, or audio playback. Chapter deletion is permanent (not an archive/trash workflow) and is limited to the selected book and active edition.

## Acceptance criteria

- [x] Existing chapters from the active book and active edition appear in saved order; chapters from other books or editions never appear.
- [x] Empty books and empty editions show a useful state without creating a chapter automatically.
- [x] Creating a chapter requires a non-empty title and saves both bookId and editionId.
- [x] Opening a chapter starts in Reading Mode.
- [x] An uploaded text/Markdown/HTML/ODT file can replace the open chapter after preview and confirmation, preserving its identity, title, order and book/edition links.
- [x] Switching to Writing Mode edits the selected chapter and updates its word count.
- [x] Autosave persists edits after the idle interval.
- [x] Navigating away immediately after typing flushes the pending buffer before the route changes.
- [x] Switching editions flushes pending edits before Module 05 changes the active edition.
- [x] The selected chapter is restored after reload for the same book and edition.
- [x] Chapter ordering persists and remains isolated within the active edition.
- [x] Chapter deletion requires confirmation, removes only the selected book/edition chapter, preserves other editions and books, and clears the active-chapter preference when applicable.
- [x] Legacy chapter text remains recoverable when the author edits the new canonical content field.
- [x] Modules 00–05 continue to pass all unit, mobile browser, static-host and production-build checks.

## Deferred work

Rich-text editing, formatting toolbar, drag-and-drop chapter ordering, chapter deletion/archive, scene-level structure, revision history, import/export and editor preferences remain outside this first Module 06 acceptance slice.


## Acceptance record

- PR: [#39 — Module 06: Reading and Writing Modes](https://github.com/shaikirfan129/StoryForge/pull/39), merged into `main`.
- Final tested PR head: `a082c9745efb13eeb4cb9e8e6bf4c2042e2a174a`.
- GitHub Actions [run #105](https://github.com/shaikirfan129/StoryForge/actions/runs/53160296759): both jobs successful.
- Results: **40/40 unit**, **53/53 mobile Chromium**, and **5/5 static-host** browser tests passed; `npm run check` and `npm run build` passed.
- Regression coverage verifies explicitly clearing legacy manuscript content remains empty after autosave and reload while the original legacy field remains preserved.
- Squash merge commit: `b902bcba06759883962e72a91a20711196d4fc9c`.
