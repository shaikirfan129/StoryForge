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
- Full edition creation/switching and Edition Differences editor.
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

**Status: Implementation merged.** The IndexedDB migration and backup improvements are on `main` in merge commit `c6fcb198b28fe54fb3271da6ec7fa3285e657099`. Real-browser storage and backup smoke testing remains a separate verification step.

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

Still required before completion:
- GitHub Actions run [#47](https://github.com/shaikirfan129/StoryForge/actions/runs/51186986158) passed on application-code commit `0bda80a`, including JavaScript syntax checks and all module tests. The later branch update only changes this status document.
- Verify IndexedDB migration and recovery in a real browser using a copy of existing StoryForge data.
- Test browser storage quota and unavailable-storage behavior.
- Verify that normalized legacy Story Bible data is saved after the first successful library edit.
- Confirm backup export/import in the deployed PWA and verify that API keys remain excluded.
- Inspect all changes for readability and remove any superseded active storage paths only after their replacements pass regression tests.

The migration is deliberately non-destructive: the existing localStorage key is retained, old data is not deleted, and API-key storage remains separate from manuscript data.

## Data safety
The migration retains legacy Bible text by mapping and combining it into the closest canonical sheets. Existing chapter arrays are retained as the Standard Edition manuscript. No existing books are deleted by migration.


## Module 03 — Library Management

**Status: In progress** on the `module-03-library-management` branch.

Scope for this module:
- Keep Standalone books and Series as separate library collections.
- Search the current collection by title, author or synopsis.
- Filter the current collection by its existing workflow status.
- Sort results by workflow priority or title in either direction.
- Keep the existing status-grouped presentation and make group counts clear.
- Preserve existing create, document import, JSON backup import/export, edit and delete flows.
- Keep search and organization controls in the Library view rather than mixing them into the manuscript workspace.

Implementation boundaries:
- Catalog filtering and sorting are pure functions in `src/modules/library/catalog.js`.
- The Library view owns rendering and delegated card activation.
- Search, filter and sort are view state only; they do not rewrite or migrate saved books.
- Existing storage keys, book records, chapter data, editions and backup formats remain unchanged.

Verification:
- Automated tests cover search fields, standalone/series separation, status filtering, priority ordering and title sorting.
- Full JavaScript syntax checks and the complete module test suite must pass before merge.
- Browser checks must verify search/filter/sort behavior, create/edit/delete, document import, backup import/export and existing-book preservation.


## Module 04 — Book Overview

**Status: In progress** on the `module-04-book-overview` branch, stacked on the Module 03 Library Management branch.

Scope for this module:
- Provide a clear at-a-glance overview when a book is opened.
- Show the author alongside the existing title, synopsis, cover and writing status.
- Summarize edition count, chapter count, total words, populated Story Bible sheets, notes and completed planner tasks.
- Keep manuscript editing, Story Bible, Notes, Planner and Vihaan workflows available as they are today.

Implementation boundaries:
- Read-only statistics are calculated in `src/modules/library/book-overview.js`.
- The application shell renders the summary; the calculation module does not own UI or mutate book data.
- Existing book records, storage keys, chapter text, editions and backup formats remain unchanged.
- The new module is included in the service-worker precache with shell cache version v42.

Verification:
- Focused tests cover multi-edition chapter/word totals, missing optional data, Bible sheet counts, notes and planner completion.
- Full syntax checks and the complete test suite must pass before merge.
- Browser testing must verify the overview against existing books, including multi-edition books, and confirm manuscript, Bible, Notes, Planner and Vihaan actions remain usable.
