# Module 05 — Edition Management

## Goal

Allow one StoryForge book to contain multiple independently editable manuscript editions while keeping the book identity and book-level planning context shared.

## Existing-data compatibility

- Every existing book with a legacy `chapters` array is migrated into one `Standard Edition`.
- Existing chapter objects, IDs, titles, text, formatting and order are preserved.
- The first/Standard Edition remains the legacy `book.chapters` compatibility collection.
- The currently selected edition is represented by `activeEditionId`; `defaultEditionId` controls which edition opens when the book is opened.
- The compatibility `book.chapters` reference is set to the active edition in the live in-memory book so existing chapter, editor and AI workflows continue to operate on the selected manuscript. It is not a second independently saved chapter collection.
- Story Bible, Notes, Planner, book identity, author, synopsis, genres and cover remain book-level shared data.

## User-facing scope

1. Show an edition selector in the book workspace.
2. Create a new blank edition with a required, unique name and optional description. It starts with its own empty Chapter 1 and becomes the active edition; it does not copy or modify another edition's chapters.
3. Switch editions without losing unsaved chapter text. The previous edition's chapter is saved before switching.
4. Rename an edition and edit its description.
5. Set a non-archived edition as the default opening edition.
6. Archive and restore editions. Archived editions remain in backups and statistics but cannot be selected for writing.
7. Delete an edition only after confirmation and never allow deletion of the final remaining edition. When deleting the default or active edition, select a valid replacement.
8. Keep chapter create, edit, delete, document import, reading/writing and Vihaan context bound to the active edition.
9. Show edition count and aggregate chapter/word statistics across all editions in Book Overview.

## Out of scope

- Automatic chapter synchronization or merging between editions.
- A visual edition-difference editor.
- Publishing/export layouts specific to each edition.
- Cross-book edition templates or cloud synchronization.

## Acceptance tests

### Data and migration
- A legacy book with only `chapters` becomes one Standard Edition with the same chapter objects and content.
- A book already containing multiple editions keeps every edition and chapter unchanged.
- Default and active edition IDs normalize to valid, non-archived editions.
- Legacy `book.chapters` continues to resolve to the active edition for current app workflows.
- Creating, switching, archiving, restoring and deleting editions never changes chapter data in other editions.
- The final edition cannot be deleted or archived.
- Edition names are trimmed, required and unique without case sensitivity.
- JSON backup round-trip preserves edition metadata, selection/default IDs and all chapter collections; conflicting book, edition and chapter IDs are remapped.

### Browser behavior
- Open an existing legacy book and verify Standard Edition and original manuscript content.
- Create a second edition and verify it starts independently.
- Write content in both editions, switch repeatedly, and verify text and chapter lists remain isolated.
- Rename an edition, edit its description, set a default, close/reopen the book and verify the default is selected.
- Archive and restore an edition and verify it cannot be selected while archived.
- Delete a non-final edition and verify other editions remain intact.
- Confirm existing Book Overview, Story Bible, Notes, Planner, document import, backup and Vihaan flows still work.
- No browser-side JavaScript errors.

## Merge gate

Do not merge Module 05 until JavaScript syntax checks, the complete Node test suite, Module 03 browser acceptance, Module 04 browser acceptance and the new Module 05 browser acceptance suite all pass in GitHub Actions.
