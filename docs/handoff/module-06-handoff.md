# Module 06 — Reading and Writing Modes Handoff

**Status:** In progress — implementation branch `module-06-reading-writing-modes-rebuild`  
**Base:** Accepted Module 05 mainline  
**Current starting commit:** `221328526dcc8ba1f1593b03ef3cc33a3be2e897`

## Delivered in the current implementation slice

- Added `src/modules/writing/writing-module.js` as the screen owner for the existing `chapters` and `editor` routes.
- Registered the writing module after Library and Edition Management in application bootstrap.
- Added a chapter list scoped by active book and active edition.
- Added explicit chapter creation, title editing, title search and move-up/move-down ordering.
- Opened selected chapters in Reading Mode by default; added a separate Writing Mode.
- Added Unicode word counting and idle autosave.
- Added a shell `beforeNavigate` hook and input-event dispatch so manuscript buffers can be saved before leaving the editor.
- Added a Module 05 edition-change guard that awaits pending Module 06 saves.
- Saved the active chapter preference per book and edition in Module 02 metadata.
- Preserved legacy manuscript fields by writing edits to canonical `content`, rather than overwriting legacy `text`/HTML fields.

## Contracts for follow-on work

- New chapters must include both `bookId` and the current `editionId`.
- Module 06 must only read/write the active book and active edition.
- Before switching chapters, leaving the editor or changing editions, await `runtime.writing.flushPendingSave()`.
- The Module 05 public edition-change guard must be used rather than directly changing `editions.active:<bookId>`.
- Story Bible, Notes and Planner remain book-scoped.

## Current verification status

Acceptance is not complete yet. The PR must not be merged until the latest PR head passes:

```bash
npm run check
npm test
npm run test:browser
npm run test:browser:static
npm run build
```

Record the latest tested commit, test counts, workflow URL, post-merge CI result and Pages deployment URL below after acceptance.

## Known first-slice boundaries

The editor is plain text, not a rich-text composer. Chapter deletion/archive, revision history, import/export, formatting tools, collaboration and audio are deferred. Legacy HTML is displayed as safe plain text; original legacy fields remain stored when new content is saved.

## Final acceptance and merge record

Pending.
