# StoryForge — Development Handoff

**Last updated:** 2026-12-30

## Repository and deployment

- Repository: [shaikirfan129/StoryForge](https://github.com/shaikirfan129/StoryForge)
- Live PWA: https://shaikirfan129.github.io/StoryForge/
- Architecture: static, browser-first PWA using native ES modules and GitHub Pages.
- Persistent manuscript storage: IndexedDB with a compatibility mirror at `storyforge.library.v1`.
- Daily writing goals: `storyforge.goals.v1`.
- API credentials: stored separately from manuscript data; never put keys in source code, commits, backups or logs.
- Module 03 merge commit: `f5060f4baca23b6abc0dae77df6aea8937939ea7`.
- Module 04 merge commit: `aa816358efc873a19bd10c9c57d31743ded7aa69`.
- Module 05 merge commit: `2e2eb03043cd1b1aa620e3cc7102c882de6384d2`.

## Development rules

1. Keep the code clean and understandable: descriptive names, small focused functions, simple control flow, consistent formatting and comments only where they explain non-obvious decisions.
2. Preserve working app behavior. Do not delete or move legacy code until its replacement is implemented and verified.
3. Keep modules isolated and extensible. Use a separate branch and pull request for each roadmap module.
4. Run syntax checks, all module tests and relevant browser acceptance tests before merging.
5. Do not merge a module while its required acceptance tests are failing or unverified.
6. Keep the app static and zero-budget friendly; do not introduce paid infrastructure or a required backend without an explicit decision.

## Roadmap status

| Module | Scope | Status |
|---|---|---|
| 00 | Stabilization | Completed and merged |
| 01 | Core app and navigation | Completed and merged |
| 02 | Storage and data management | Completed and merged |
| 03 | Library management | Completed and merged |
| 04 | Book overview | Completed and merged |
| 05 | Edition management | Completed and merged |
| 06 | Reading and writing modes | Next module |
| 07 | Story Bible | Not started |
| 08 | Vihaan AI architecture | Not started |
| 09 | Vihaan Story Bible maintenance | Not started |
| 10–19 | Remaining roadmap modules | Not started |

## Module 03 — completed

PR: [#24 — Module 03: Library management and organization](https://github.com/shaikirfan129/StoryForge/pull/24)

Merged into `main` in commit `f5060f4baca23b6abc0dae77df6aea8937939ea7`.

Delivered:
- Separate Standalone books and Series collections.
- Live search by title, author and synopsis.
- Status filters for Priority 1–3, Idea Stage and Completed.
- Priority, title ascending and title descending sorting.
- Responsive Library controls and result summary.
- Status-grouped cards with pointer and keyboard activation.
- Pure catalog functions in `src/modules/library/catalog.js`.
- In-memory search/filter/sort state that does not rewrite saved records.
- Service-worker shell cache v43 with the catalog module precached.
- Preserved existing create, edit, delete, document import and JSON backup workflows.

Acceptance evidence:
- [GitHub Actions run #52505387874](https://github.com/shaikirfan129/StoryForge/actions/runs/52505387874) passed.
- JavaScript syntax check and all Node module tests passed.
- Chromium acceptance passed for search, filtering, sorting, collection separation, pointer/keyboard activation, create/edit/delete, TXT import, backup export/import, duplicate ID remapping and preservation of existing records.
- The same run also passed the Module 04 browser acceptance suite on the combined branch.

## Module 04 — completed

PR: [#25 — Module 04: Book overview dashboard](https://github.com/shaikirfan129/StoryForge/pull/25)

Merged into `main` in commit `aa816358efc873a19bd10c9c57d31743ded7aa69`.

Delivered:
- Book Overview summary for author, synopsis, cover, writing status and genres.
- Multiple genres entered as comma-separated values, normalized and deduplicated case-insensitively.
- Legacy single-genre migration without losing existing values.
- Overview statistics for editions, chapters, words, populated Story Bible sheets, notes and planner completion.
- Empty legacy-book chapter initialization.
- Reliable Story Bible sheet saving and overview refresh.
- Fixed direct-chat initialization so later book controls are registered.

Acceptance evidence:
- [GitHub Actions run #52498578191](https://github.com/shaikirfan129/StoryForge/actions/runs/52498578191) passed.
- JavaScript syntax checks, all Node module tests and Chromium browser acceptance passed.

## Module 05 — completed

PR: [#26 — Module 05: Edition Management](https://github.com/shaikirfan129/StoryForge/pull/26)

Merged into `main` in commit `2e2eb03043cd1b1aa620e3cc7102c882de6384d2`.

Delivered:
- Migrated legacy chapter arrays into Standard Edition while preserving existing chapter objects, IDs, titles, text, formatting and order.
- Added independent manuscript editions with create, switch, rename and description editing.
- Added default opening edition selection.
- Added archive/restore and guarded deletion; the final edition cannot be archived or deleted.
- Kept Story Bible, Notes and Planner shared at book level.
- Kept the existing `book.chapters` interface pointed at the active edition for compatibility with editor, chapter, reading/writing and AI workflows.
- Preserved edition metadata and chapter collections in JSON backups; remapped edition IDs and active/default references when imported IDs collide.
- Added service-layer unit tests, browser acceptance coverage, CI integration and service-worker precaching.

Acceptance evidence:
- Final feature-branch CI: [run #52523986952](https://github.com/shaikirfan129/StoryForge/actions/runs/52523986952) passed.
- Final PR CI: [run #52524196514](https://github.com/shaikirfan129/StoryForge/actions/runs/52524196514) passed.
- JavaScript syntax check and complete Node test suite passed.
- Module 03, Module 04 and Module 05 Chromium browser acceptance suites all passed on the final PR head before merge.

## Current next work

### Module 06 — Reading and Writing Modes

Begin Module 06 next, following the master roadmap. Inspect the existing editor, reading view, chapter navigation, autosave and formatting behavior before changing them. Preserve all edition isolation and current manuscript data. Use a separate feature branch and PR, add focused tests and browser acceptance, and merge only after syntax checks, the full Node suite and relevant browser acceptance all pass.

## Known longer-term work

- Android packaging through Capacitor.
- Native Android Keystore integration for the OpenRouter API key.
- The Forge AI/OpenRouter request engine and model-switching flow.
- Vihaan's full approval-based Story Bible maintenance.
- Audio narration and the planned Kokoro-based reader.
- Remaining roadmap modules and final Android/PWA QA.

## Handoff note

Modules 03, 04 and 05 are merged and have passed their automated browser acceptance suites. Module 06 — Reading and Writing Modes — is next. Preserve the current working app and existing user data while implementing it.
