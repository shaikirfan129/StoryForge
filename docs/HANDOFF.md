# StoryForge — Development Handoff

**Last updated:** 2026-12-29

## Repository and deployment

- Repository: [shaikirfan129/StoryForge](https://github.com/shaikirfan129/StoryForge)
- Live PWA: https://shaikirfan129.github.io/StoryForge/
- Architecture: static, browser-first PWA using native ES modules and GitHub Pages.
- Persistent manuscript storage: IndexedDB with a compatibility mirror at `storyforge.library.v1`.
- Daily writing goals: `storyforge.goals.v1`.
- API credentials: stored separately from manuscript data; never put keys in source code, commits, backups or logs.
- Module 04 merge commit: `aa816358efc873a19bd10c9c57d31743ded7aa69`.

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
| 03 | Library management | PR #24 open; browser acceptance still pending |
| 04 | Book overview | Completed and merged |
| 05 | Edition management | Not started |
| 06 | Reading and writing modes | Not started |
| 07 | Story Bible | Not started |
| 08 | Vihaan AI architecture | Not started |
| 09 | Vihaan Story Bible maintenance | Not started |
| 10–19 | Remaining roadmap modules | Not started |

## Module 04 — completed

PR: [#25 — Module 04: Book overview dashboard](https://github.com/shaikirfan129/StoryForge/pull/25)

Merged into `main` in commit `aa816358efc873a19bd10c9c57d31743ded7aa69`.

Delivered:
- Book Overview summary for author, synopsis, cover, writing status and genres.
- Multiple genres entered as comma-separated values, normalized and deduplicated case-insensitively.
- Legacy single-genre values migrate into the genre array without losing the original value.
- Overview statistics for editions, chapters, words, populated Story Bible sheets, notes and planner completion.
- Empty legacy books initialize their first chapter before overview statistics are calculated.
- Story Bible save action persists the active sheet and refreshes the overview.
- Fixed the undefined `refreshAiBookOptions` argument that previously interrupted application initialization before later controls were wired.
- Updated service-worker shell cache to v42.

Acceptance evidence:
- [GitHub Actions run #52498578191](https://github.com/shaikirfan129/StoryForge/actions/runs/52498578191) passed.
- JavaScript syntax check passed.
- All Node module tests passed.
- Chromium browser acceptance passed for create/edit, multi-genre behavior, chapter word counts, Story Bible persistence, Notes, Planner, Vihaan context and legacy-book compatibility.

## Current next work

### Finish Module 03 — Library Management

PR [#24](https://github.com/shaikirfan129/StoryForge/pull/24) is still open and unmerged.

Before merging:
- Browser-test search, status filters and sorting.
- Verify Standalone Books and Series separation.
- Verify existing create, edit, delete and import flows.
- Confirm no existing library data or navigation behavior regresses.

After Module 03 is accepted and merged, continue to Module 05 — Edition Management. Keep the master roadmap order; do not treat the Module 04 merge as proof that Module 03 is complete.

## Known longer-term work

- Android packaging through Capacitor.
- Native Android Keystore integration for the OpenRouter API key.
- The Forge AI/OpenRouter request engine and model-switching flow.
- Vihaan's full approval-based Story Bible maintenance.
- Audio narration and the planned Kokoro-based reader.
- Remaining roadmap modules and final Android/PWA QA.

## Handoff note

Module 04 is merged and its automated browser acceptance suite passed. Module 03 remains the next incomplete module and still needs its browser acceptance pass before merge. The live Pages deployment should be checked after the post-merge deployment workflow completes.
