# Module 03 — Library Management

**Status:** Complete and merged — [PR #36](https://github.com/shaikirfan129/StoryForge/pull/36), merge commit `35896f5da67c5cfeab7edaac1fa4a2295ef353ed`  
**Depends on:** Module 01 — Core App and Navigation; Module 02 — Storage and Data Management

## Purpose

Module 03 is the collection manager for StoryForge. It gives the author a mobile-first place to create, describe, organise, find and reopen books and series. It owns Library screens and book-level library navigation, while manuscript chapters, editions and Story Bible content remain owned by their later modules and stored in their Module 02 repositories.

## Delivered in this implementation

- Create and edit books with title, author, synopsis/description, cover image, genres, status and series relationship. Covers can be uploaded from the device (JPG, PNG or WebP) or supplied as an image URL.
- Create and edit series with title and description.
- Assign or remove a book's series relationship.
- Delete a series without deleting its books: books are detached and become standalone.
- Search across title, author, description, genre and series.
- Filter by status, genre and series; sort by last update, creation time, title or author.
- Separate Library and Trash views.
- Book detail screen with module navigation to Chapters & Manuscript, Editions, Story Bible, and Notes & Planning.
- A shared selected-book contract exposed through `runtime.library.getActiveBookId()`, `runtime.library.getActiveBook()` and `runtime.library.openBook(id)`. Opening a book now navigates to the Module 04 `book-overview` route, and the selected ID is saved in Module 02 metadata as `library.activeBookId`.
- Persistence through Module 02 IndexedDB repositories, including reloads.
- Preservation of unknown/book-module-owned fields when known Library metadata is edited.

## Public contract

Implementation files:

- `src/modules/library/library-service.js`: repository-backed book and series operations.
- `src/modules/library/library-module.js`: Module 03 descriptor, screen renderers, interaction handlers and active-book context.
- `src/app/bootstrap.js`: creates Module 03 and exposes it as `runtime.library`.
- `src/app/shell.js`: delegates module-owned click and form events without creating another router.
- `src/styles/base.css`: mobile-first Library and book-workspace styles.

Uploaded cover files are validated and converted in the browser to a bounded JPEG data URL (maximum 1.4 MB output image) before being written to the existing Module 02 book repository. This keeps covers available offline and within the current book-record size limit. The original file is never uploaded to a server. The URL field remains as an alternative; a newly selected local file takes priority for that save.

The module registers the existing `library` route, whose screen ownership was reserved for `module-03-library`, and retains `library-book` as a supplemental detail route. Opening a book card selects it and navigates to Module 04's central `book-overview` route. It uses the shared Module 01 navigation controller and Module 02 repositories. It does not open a separate database or copy manuscript data into the Library.

### Book record fields

The shared book record requires `id` and `title`. Module 03 maintains:

- `author`
- `description` and the legacy-compatible `synopsis`
- `cover`
- `genres` (array)
- `status`
- optional `seriesId`
- `createdAt` and `updatedAt`
- optional `deletedAt` for Trash

Other properties are preserved by spreading the existing record into updates before applying the changed Library fields. Do not replace a book record with a newly constructed metadata-only object.

### Series relationship and deletion semantics

A book may belong to one series or be standalone. Saving a book with a series validates the target inside a read/write transaction spanning `books` and `series`, so a simultaneous series deletion cannot leave a new orphaned relationship.

Deleting a series runs a transaction over `books` and `series`: it clears `seriesId` on each linked book and then deletes the series record. Books and their other fields are retained.

### Book deletion and recovery

The Library's Delete action is labelled **Move to Trash**. It sets `deletedAt` and updates the timestamp; it never deletes the book record or any related chapter, edition or Story Bible record. Trash is excluded from the ordinary collection and can be restored. Permanent deletion is intentionally not exposed by Module 03 because later modules may add more book-linked data stores that must participate in a separately designed, fully audited purge.

### Search, filters and sorting

Search is case-insensitive and checks title, author, description/synopsis, genres and the current series title. Filters combine status, genre and series. Sort orders are recently updated, recently created, title and author. Filters are local to the library view and do not mutate stored records.

## Acceptance criteria

- [x] Create and edit book metadata, cover, genres and status.
- [x] Upload a local cover image with preview; resize and optimise it before saving it in the local book record, while retaining URL entry as an alternative.
- [x] Create and edit series and assign books to a series.
- [x] Delete a series while preserving its books and detaching their relationships.
- [x] Search, filter and sort the book collection.
- [x] Open a book detail screen and navigate to the reserved book-level feature routes.
- [x] Move a book to Trash and restore it without changing chapters, editions or Story Bible records.
- [x] Editing metadata preserves unknown book fields and every related manuscript/metadata record.
- [x] Books and series persist through a page reload.
- [x] Existing foundation, storage, mobile browser, static-host and production-build checks pass.

## Boundaries

Module 03 does not implement manuscript editing, chapter organisation, edition authoring, Story Bible authoring, notes, planner, AI, permanent book purging or multi-device sync. Book-level destinations are links to the routes reserved for later modules; their placeholder screens remain until those modules are implemented.


## Merge and acceptance record

- Pull request: [#36 — Module 03: Library Management](https://github.com/shaikirfan129/StoryForge/pull/36)
- Tested PR head: `b610114a089a0fdd333c288475369b4d04ff2435`
- Squash merge commit: `35896f5da67c5cfeab7edaac1fa4a2295ef353ed`
- Latest-head CI run #65 (`52906042545`): both `unit-and-build` and `browser` jobs succeeded.
- Verification: 28 unit tests passed; 35 mobile Chromium browser tests passed; 5 static-host browser tests passed; syntax checks and production build passed.
