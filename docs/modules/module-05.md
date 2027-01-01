# Module 05 — Edition Management

**Status:** Accepted and merged — [PR #38](https://github.com/shaikirfan129/StoryForge/pull/38)  
**Depends on:** Modules 01–04 (shared runtime, storage, Library and Book Overview)

## Purpose

Module 05 lets one book contain multiple independent manuscript editions. An edition owns its chapter collection. Switching the active edition changes which chapters are presented as the current manuscript; it does not copy, merge, overwrite or delete another edition's content.

Story Bible, Notes and Book Planner remain shared at book level. Module 05 must never add an edition identifier to those records.

## Delivered

- Create editions with a required unique name, optional description, language and locale.
- Edit edition metadata without changing chapter records.
- Persist the active edition per book on the current device.
- Persist a default opening edition on the book record.
- Show edition-specific chapter and word totals and a preview of its chapters.
- Switch between available editions without rewriting manuscript data.
- Archive and restore editions while preserving all their chapters.
- Prevent archiving the final available edition.
- Create a Standard Edition for books that have no edition records.
- Atomically assign legacy chapters that have no editionId to the book's default edition; leave existing edition assignments untouched.
- Keep the Book Overview manuscript progress scoped to the active edition.

## Data model and ownership

- Edition records require id, bookId and title. Description, language, locale, status, archivedAt and isDefault are optional metadata.
- Chapter records keep bookId and carry editionId. A chapter belongs to one edition within its book.
- books.defaultEditionId stores the default opening edition and travels with the book in JSON backups.
- Module 02 metadata key editions.active:<bookId> stores the active edition selection on this device. It takes precedence over the default when it still refers to an available edition.
- IndexedDB schema version 3 adds an index for chapters.editionId. Existing object stores and chapter data are retained.
- Story Bible records remain keyed to bookId only. Notes and Planner will use the same book-level rule when their modules are introduced.

## Legacy data and recovery

Edition setup runs an IndexedDB read/write transaction across books, editions and chapters. Books without editions receive a deterministic Standard Edition. Chapters whose editionId is absent are assigned to the selected default edition in that same transaction. Existing chapter IDs, book IDs, manuscript fields, formatting and timestamps are retained. Chapters already carrying an editionId are not rewritten.

If legacy edition data has no available edition because all are archived, the setup restores one existing edition so the book has a usable manuscript context. An explicit editionId that points to an unknown or different-book edition is not silently reassigned.

## Active and default selection

The active edition is device-specific and stored separately for each book. It survives reloads on that device. The default edition is stored on the book and is used when there is no valid active selection, such as on a fresh device after restore. Changing the default updates the book and its edition default flags in one IndexedDB transaction.

## Manuscript safety

Creating an edition starts with an empty chapter collection. Switching editions changes only the active-edition preference. Editing edition metadata changes only that edition record. Archiving/restoring changes edition metadata only. No Module 05 action writes chapter text or moves a chapter between editions.

Module 06 owns chapter authoring. Before switching editions, a future editor must save any dirty editor buffer. Every new chapter must be persisted with both bookId and the active editionId. If the save fails, the switch must not proceed.

## Shared book-level data

Story Bible, Notes and Planner are shared at book level. Module 05 does not clone these records, attach editionId to them, or create separate copies when an edition is added or switched. Edition-specific variants require a future explicit data-model decision, migration and backup coverage.

## Backup compatibility

The existing versioned backup continues to export editions and chapters. Restore remaps books.defaultEditionId and chapters.editionId along with their primary record IDs. It rejects an edition reference that does not belong to the corresponding book, preventing cross-book chapter attachment.

## Public runtime contract

runtime.editionManagement exposes getActiveEditionId(), getActiveEdition(), getChapters(), setActiveEdition(id), setDefaultEdition(id) and refresh(). Downstream writing modules must consume this single contract rather than maintaining a second active-edition store.

## Acceptance criteria

- [x] Open an existing book and create a Standard Edition when none exists.
- [x] Create a second edition with its own name, description and language metadata.
- [x] Edit edition metadata without changing manuscript records.
- [x] Switch editions and show only the active edition's chapter collection.
- [x] Preserve chapter IDs, text and editionId assignments during repeated switching.
- [x] Restore the active edition after reload.
- [x] Set and restore a default edition.
- [x] Archive and restore editions without deleting their chapters.
- [x] Prevent archiving the final available edition.
- [x] Keep Story Bible, Notes and Planner book-scoped.
- [x] Remap edition references during backup restore and reject cross-book edition references.
- [x] Preserve Modules 00–04 and pass syntax, unit, mobile browser, static-host and production-build checks.

## Boundaries

Module 05 does not author chapter text, merge editions, compare manuscript diffs, create edition-specific Story Bible/Notes/Planner data, or implement edition-specific publishing formats.

## Acceptance record

- Pull request: [#38 — Module 05: Edition Management](https://github.com/shaikirfan129/StoryForge/pull/38)
- Tested PR head: `173e1110c03db35c5f9100f438f60f835ac617bb`
- Latest-head GitHub Actions run #84: [all jobs successful](https://github.com/shaikirfan129/StoryForge/actions/runs/53110681484)
- Results: 34 unit tests, 47 mobile Chromium browser tests and 5 static-host browser tests passed; syntax checks and production build passed.
- Squash merge commit: `346c15d05ec4bc9f0aaf0c32d5af2157f60368dc`
- Module 05 is merged into `main`. The merge occurred only after all latest-head acceptance checks passed.
