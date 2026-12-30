# StoryForge PRD v1.0 — Implementation baseline

This repository update begins implementation of the approved StoryForge product requirements. It is not a declaration that every PRD feature is complete.

## Locked product behavior
- Four primary destinations: Home, Library, AI, Account.
- Library sections: Standalone Books and Series; writing statuses Priority 1, Priority 2, Priority 3, Idea Stage, Completed.
- Each book owns one Story Bible shared by its editions, a Notes Chapter, and a Planner.
- Story Bible has twelve independently editable sheets: Story Overview; Lore and History; Characters; World-building; Story Arcs; Timeline; Factions and Relationships; Rules and Systems; Locations and Places; Objects and Important Items; Chapters and Events; Canon and Continuity.
- Vihaan is the maintainer of every book's Bible. He organizes information into the correct sheet, detects gaps and contradictions, and never silently promotes suggestions into canon.
- Entering a book loads only that book's detailed context. Exiting unloads the active context without deleting persistent data. AI-tab retrieval is on demand and book-scoped.
- Each book receives a numbered Notes Chapter and a Planner. Notes preserve inspiration; Planner turns ideas into tasks; neither is canon by itself.
- Daily writing challenge modes: Manual, Random (100–2,000 words, once per day), Weekly Plan. Missed targets remain recorded.
- Book/edition deadlines, priority-ranked Home goals, Reading Mode, Writing Mode, edition isolation, external research, and Vihaan's spear-to-chat entrance are part of the complete product target.
- Existing local data and versioned backups must remain compatible. Keep the static GitHub Pages native ES-module architecture.

## Implementation status for this branch
Implemented in this branch:
- A canonical twelve-sheet Bible schema with migration from the previous twelve legacy sheet labels.
- Per-book status, Standard Edition metadata, Notes Chapter records, and Planner task storage.
- Book-scoped context lifecycle service.
- Daily challenge persistence, once-per-day random target generation, and positive word-count delta tracking.
- Library status grouping, Notes and Planner interfaces, daily challenge Home card, Account daily target controls, and spear-entry interaction shell.
- Service-worker cache version and precache list updated for the new modules.
- Automated Node tests and syntax-check workflow.

Not yet complete:
- Dedicated full-screen Writing Mode and expanded formatting controls.
- Full Goal Planner with weekly schedules, deadline goals, goal ranking and overdue history.
- Vihaan's approval-based Bible maintenance workflow across all twelve sheets.
- Real external web research with citations and reference capture.
- AI-assisted note/planner creation from conversation.
- A true spear illustration/animation and polished chat transition.
- Browser/device end-to-end, PWA offline, OpenRouter and Android runtime testing.

## Module 01 — Core Application and Navigation

Implemented on the `module-01-core-navigation` branch:
- A dedicated core navigation controller owns the four locked primary destinations: Home, Library, AI and Account.
- Primary screen visibility and active navigation state are updated in one place, including `aria-current` for assistive technology.
- Navigation events are delegated centrally rather than owned by the Library view module.
- Application-level transition hooks preserve book/chapter and Story Bible cleanup when switching destinations. Re-selecting the current destination still runs cleanup so secondary book screens can be exited safely.
- The navigation controller is included in the PWA precache list with a new shell cache version.
- Automated tests cover allowed destinations, view state, accessible state, invalid/cancelled transitions, same-destination cleanup and delegated event teardown.

**Status: Completed implementation and merged.** The navigation controller and its regression tests are on `main` in merge commit `650f3adb445ee80fbc72a6dcef6066faa126a447`. A deployed browser smoke test remains a separate verification step.

## Module 02 — Storage and Data Management

**Status: Completed and merged.** Module 02 is on `main` in merge commit `c6fcb198b28fe54fb3271da6ec7fa3285e657099`.

Implemented in this module:
- Added a small IndexedDB adapter with explicit database and object-store ownership.
- Moved the library repository to IndexedDB while retaining the existing `storyforge.library.v1` localStorage key as a compatibility copy.
- Added timestamp comparison so startup selects the newest valid library copy.
- If a library save reaches IndexedDB but the compatibility copy cannot be updated, a stale-copy marker makes the newer IndexedDB record win on the next startup.
- Coalesced rapid editor input saves into a single IndexedDB write while keeping the compatibility copy current.
- Added automatic migration of existing localStorage-only libraries into IndexedDB.
- Preserved the existing daily-goal storage key (`storyforge.goals.v1`) and the separate API-key IndexedDB database; API keys are not part of manuscript backups.
- Added recovery behavior: if IndexedDB has a valid copy, it can restore the compatibility copy; malformed local data is archived before replacement.
- If the library is malformed and no valid IndexedDB copy exists, the app opens with an explanatory recovery warning and an empty in-memory library; the original stored value is left untouched. A later save must first archive the malformed value or successfully persist to IndexedDB.
- Updated app startup to wait for library hydration before drawing screens.
- Introduced version 2 JSON backups while keeping version 1 backup imports compatible.
- Improved import ID collision handling for chapters across editions.
- Added automated tests for migration, newest-copy selection, fallback saves, recovery, backup compatibility and edition chapter ID collisions.

Verification completed before merge:
- JavaScript syntax checks and the full module test suite passed in GitHub Actions run [#47](https://github.com/shaikirfan129/StoryForge/actions/runs/51186986158).
- IndexedDB migration, recovery and backup compatibility were covered by automated regression tests.
- The localStorage compatibility mirror remains available; API-key storage remains separate and excluded from manuscript backups.
- Module 02 was merged into `main` in commit `c6fcb198b28fe54fb3271da6ec7fa3285e657099`.

The migration is deliberately non-destructive: the existing localStorage key is retained, old data is not deleted, and API-key storage remains separate from manuscript data.

## Data safety
The migration retains legacy Bible text by mapping and combining it into the closest canonical sheets. Existing chapter arrays are retained as the Standard Edition manuscript. No existing books are deleted by migration.


## Module 03 — Library Management

**Status: Completed and merged** through PR [#24](https://github.com/shaikirfan129/StoryForge/pull/24), merge commit `f5060f4baca23b6abc0dae77df6aea8937939ea7`.

Delivered:
- Kept Standalone books and Series as separate Library collections.
- Added live search across title, author and synopsis.
- Added filters for Priority 1–3, Idea Stage and Completed.
- Added Priority, Title A–Z and Title Z–A sorting.
- Preserved status-grouped presentation and accessible pointer/keyboard book-card activation.
- Added responsive controls and a live result summary.
- Kept catalog operations as in-memory view state; filtering and sorting do not rewrite saved records.
- Added pure catalog helpers in `src/modules/library/catalog.js`.
- Added the catalog module to the PWA precache list and updated the service-worker shell cache to v43.
- Preserved the Module 04 Book Overview and multi-genre work already merged into `main`.

Verification — passed before merge:
- JavaScript syntax checks and the full Node module test suite passed.
- Chromium browser acceptance passed for search by title/author/synopsis, status filtering, priority/title sorting, standalone/series separation, empty results, pointer and keyboard activation, create/edit/delete, TXT document import, JSON backup export/import, ID collision remapping and preservation of existing stories.
- The Module 04 browser acceptance suite also passed on the combined branch, including genre migration and Book Overview behavior.
- Successful GitHub Actions run: [#52505387874](https://github.com/shaikirfan129/StoryForge/actions/runs/52505387874).

## Module 04 — Book Overview

**Status: Completed and merged** into `main` by PR [#25](https://github.com/shaikirfan129/StoryForge/pull/25), merge commit `aa816358efc873a19bd10c9c57d31743ded7aa69`.

Scope:
- Show a clear at-a-glance overview when a book is opened.
- Show author and one or more genres alongside the existing title, synopsis, cover and writing status.
- Allow genres to be entered and edited as comma-separated values, stored as a normalized array, and display them in the overview.
- Summarize edition count, chapter count, total words, populated Story Bible sheets, notes and completed planner tasks.
- Keep manuscript editing, Story Bible, Notes, Planner and Vihaan workflows available.

Implementation boundaries:
- Read-only statistics are calculated in `src/modules/library/book-overview.js`.
- The application shell renders the summary; the calculation module does not mutate saved book data.
- Existing book records, storage keys, chapter text, editions and backup formats remain compatible; older single-genre values are normalized into the new genre array.
- The new module is included in the PWA precache with shell cache version v42.

Verification — passed before merge:
- Focused unit tests cover multi-edition chapter/word totals, missing optional data, Bible sheet counts, notes, planner completion, legacy genre migration and case-insensitive deduplication.
- JavaScript syntax checks and the complete Node test suite passed.
- Chromium browser acceptance passed for book create/edit, multiple genres, chapter word counts, Story Bible persistence, Notes, Planner, Vihaan context, and legacy single-genre/empty-book compatibility.
- Successful CI run: [#52498578191](https://github.com/shaikirfan129/StoryForge/actions/runs/52498578191).
- Browser acceptance also exposed and fixed a direct-chat initialization error that had prevented later book controls from being registered.

## Module 05 — Edition Management

**Status: Completed and merged** through PR [#26](https://github.com/shaikirfan129/StoryForge/pull/26), merge commit `2e2eb03043cd1b1aa620e3cc7102c882de6384d2`.

Implemented:
- Migrates legacy chapter arrays into a Standard Edition without changing existing chapter objects, IDs, titles, text, formatting or order.
- Stores active and default edition identifiers while keeping the existing `book.chapters` interface pointed at the active edition for compatibility with the current editor and AI flows.
- Adds independent edition creation, switching, renaming, description editing, default selection, archive/restore and guarded deletion.
- Keeps Story Bible, Notes and Planner shared at the book level.
- Preserves edition metadata and chapter collections in JSON backups and remaps edition references when imported IDs collide.
- Adds focused edition service tests and browser acceptance coverage.
- Updates the service-worker precache and CI workflow.

Verification passed before merge:
- JavaScript syntax check and complete Node module test suite.
- Module 03 browser acceptance.
- Module 04 browser acceptance.
- Module 05 browser acceptance, including migration, independent chapter content, switching, metadata, default selection, archive/restore, backup export and deletion.
- Final feature-branch CI: [#52523986952](https://github.com/shaikirfan129/StoryForge/actions/runs/52523986952).
- Final PR CI: [#52524196514](https://github.com/shaikirfan129/StoryForge/actions/runs/52524196514).
