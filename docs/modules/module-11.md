# Module 11 — Notes Management

**Status:** Complete and merged — [PR #55](https://github.com/shaikirfan129/StoryForge/pull/55), merge commit `c8f01f574e040fca373886def8fd579d81a4f652`  
**Owner:** Captured ideas and research, book-level notes, note organisation and story-material references  
**Depends on:** Module 02 — Storage and Data Management; Module 03 — Library Management; Module 06 — Reading and Writing Modes; Module 07 — Story Bible  
**Route:** `notes`  
**Runtime module:** `runtime.notes`  
**Release cache:** `20270102-module11-notes-1`

## Purpose

Notes provides a quick capture area for ideas, reminders, research and story details without adding them to the manuscript or directly changing canon. Notes remain independently editable and searchable, and can reference the chapter or Story Bible entry they relate to.

## Note scopes and categories

Each note is one of two scopes:

- **General:** not owned by a book. General notes appear in the general workspace and alongside book notes in a selected book workspace. They cannot link to book-specific story material.
- **Book-level:** owned by one book, shared across all of that book's editions. A book-level note can link to chapters and Story Bible entries belonging to that same book.

Categories are General, Character, Location, Plot idea and Research. Category is a filter and an organisational label; it does not create or mutate the related Story Bible entity.

## Note record contract

The canonical record is stored in the Module 02 `notes` repository:

- `id`: stable string identity.
- `scope`: `general` or `book`.
- `bookId`: required for book-level notes and null for general notes.
- `type`: `general`, `character`, `location`, `plot` or `research`.
- `title`: required, maximum 160 characters.
- `content`: free-form text, maximum 50,000 characters.
- `tags`: up to 30 unique tags; each tag is at most 40 characters. Comma and newline separated input is accepted; duplicate tags are removed case-insensitively.
- `pinned`: boolean; pinned notes sort before unpinned notes.
- `sortOrder`: creation-order value used after pin priority.
- `links`: up to 12 typed references, each `{ type: 'chapter' | 'storyBible', targetId }`.
- `createdAt`, `updatedAt`: ISO timestamps.

General notes must not carry a book ID or book-specific links. Each book-level link must resolve to an existing chapter or Story Bible entry in the selected book. Stable IDs are stored instead of display titles, so renaming a target does not break the reference. The link validation is enforced in the module draft validator, the Module 02 record validator and backup restore integrity checks.

## Workspace and organisation

The Notes route provides:

- Book workspace selection and a separate general-only workspace.
- New, edit and delete actions with a confirmation before deletion.
- Category filters, pinned-only filtering and pinned-first ordering.
- Case-insensitive full-text search across note title, body, tags and linked chapter/Story Bible titles.
- Tag chips, category and scope indicators, update time and visible linked story references.
- Responsive controls and note cards sized for mobile use.

General notes remain visible when a book workspace is selected. Choosing a category filter narrows by category; choosing Pinned narrows to pinned notes. Search and filters are local to the Notes view and do not alter note content.

## Persistence, migration and backup

Module 02 owns the database and transaction boundary. Module 11 uses only its repositories and metadata/batch-write services.

Schema version 6 adds the indexed `notes` object store with book, scope, category, pinned and update-time indexes. It is an additive migration; existing stores and records are preserved.

A one-time idempotent migration recognizes pre-existing `book.notes` arrays retained on legacy book records. It imports supported string/object note shapes into the dedicated Notes store using deterministic IDs and a Module 02 metadata marker. The source book field is deliberately not deleted or rewritten.

Notes are included in the ordinary JSON backup envelope. Restore remaps note book IDs and typed chapter/Story Bible target IDs using the same relationship ID maps as the corresponding restored entities. Before the atomic import commits, each book-level note and every link is checked against the restored book, chapter and Story Bible collections. Missing, duplicate or cross-book links reject the restore rather than silently creating broken references.

## Module boundaries

Module 11 does not write to chapter manuscript content or Story Bible canon. It stores references to chapters and Story Bible entries, not copies of their content. General notes are not automatically attached to a book. Notes are not edition-specific. Multi-device sync, cloud notes, collaboration and full-text indexing outside the local IndexedDB collection remain outside this module.

## Completion criteria

- [x] General and book-level notes can be created, edited and deleted.
- [x] Character, location, plot idea, research and general categories are available.
- [x] Tags are normalized, deduplicated and searchable.
- [x] Notes can be searched by title, content, tag and linked story-item title.
- [x] Pinned notes are visibly marked, filterable and sorted before unpinned notes.
- [x] Notes are organized by active book, general scope and category.
- [x] Book-level notes can link to same-book chapters and Story Bible entries.
- [x] Schema v6 persists notes independently and preserves prior data.
- [x] Legacy embedded book notes migrate once without deleting source data.
- [x] Backup/restore preserves note data and remaps all note references safely.
- [x] Unit, mobile browser and static-host acceptance suites pass.

## Verification record

- Feature PR: [#55 — Module 11: Notes Management](https://github.com/shaikirfan129/StoryForge/pull/55).
- Tested PR head: `b670c0a1ea2f30249aa5b619a05c734b00d39966`.
- PR CI run [#53295189427](https://github.com/shaikirfan129/StoryForge/actions/runs/53295189427): 90/90 unit tests; 73/73 mobile Chromium browser tests; 6/6 static-host tests; syntax checks and production build succeeded.
- Merge commit: `c8f01f574e040fca373886def8fd579d81a4f652`.
- Post-merge mainline CI run [#53295427441](https://github.com/shaikirfan129/StoryForge/actions/runs/53295427441) passed both jobs.
- GitHub Pages deployment [#157](https://github.com/shaikirfan129/StoryForge/actions/runs/53295426157) succeeded for the merge commit; documentation deployment [#166](https://github.com/shaikirfan129/StoryForge/actions/runs/53295855510) also succeeded.
