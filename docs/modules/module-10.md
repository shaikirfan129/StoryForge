# Module 10 — Word Count and Writing Activity

**Status:** Complete — PR #52 implementation and PR #54 audit merged; final PR and post-merge acceptance plus Pages deployment verified  
**Owner:** Current manuscript statistics, saved writing sessions, historical activity and productivity targets  
**Depends on:** Module 02 — Storage and Data Management; Module 03 — Library Management; Module 05 — Edition Management; Module 06 — Reading and Writing Modes  
**Route:** `activity`  
**Runtime module:** `runtime.writingActivity`

## Purpose

Module 10 measures writing progress using saved manuscript text and a separate history of saved writing sessions. It gives the author reliable current word counts, historical editing activity and optional daily/weekly targets.

Current manuscript statistics and historical writing activity are separate data sets. Editing or deleting a chapter changes the current manuscript total immediately after refresh, but it does not erase the writing that happened in an earlier session.

## Word-count source of truth

- Chapter word counts are recalculated from the saved manuscript text, using the same Unicode-aware word counter as Module 06. A stored `chapter.wordCount` is a cache/compatibility field, not the authority for Module 10 statistics.
- The canonical `content` field is authoritative even when it is an empty string. A cleared manuscript must not fall back to old legacy fields.
- Legacy `text`, `body`, `manuscript`, `markdown`, `html` and `plainText` fields are read only when the canonical `content` field does not exist.
- Rich-text/HTML markup and script/style blocks are excluded from counts by the shared safe text normalisation.
- A book's headline word count represents the selected active edition, avoiding the double-counting of translated or alternate editions.
- The edition breakdown calculates every edition independently from its own saved chapters. Switching the active edition changes the headline total but does not merge chapter contents across editions.
- Chapter deletion removes that chapter from current statistics; its previous writing sessions remain in the historical activity ledger.

No daily historical word count is inferred from the current manuscript or from old `updatedAt` values. Module 10 begins collecting session history after it is installed; older chapters get correct current totals but no invented backdated sessions.

## Writing session model

Module 06's autosave pipeline notifies Module 10 when an author edits and when a manuscript save succeeds. Activity is recorded only after the chapter's save to Module 02 succeeds.

A session is associated with one book, edition and chapter and stores:

- Session ID and book/edition/chapter IDs plus chapter title at the time of writing.
- Start time, last input time, end time and calculated duration.
- Words added, words removed, net word change and number of successful save/edit events.
- Status: `active`, `completed` or `interrupted`, and an optional end reason.

Word additions and removals are calculated by comparing the prior saved manuscript snapshot with the newly saved text. The session therefore records actual saved text changes, not raw keypresses, cursor movement or repeated autosave calls with no manuscript difference. Every successful save with a non-zero word delta appends an `activityEntries` item containing its timestamp, gross words added and gross words removed. Daily and weekly summaries use those edit timestamps, splitting long sessions correctly across local dates and weeks. Older sessions without an event list remain readable and use the original session-start date.

The difference algorithm uses a Unicode word-token diff for normal chapter sizes. For very large chapter snapshots it uses a bounded prefix/suffix fallback to avoid unbounded quadratic CPU use. `wordsAdded` is gross inserted words, `wordsRemoved` is gross deleted words, and `netWords` is their difference. This means rewriting a sentence may have more gross additions than its final net word-count change.

### Session lifecycle

- A session begins when the author starts editing a saved chapter.
- Further input refreshes the five-minute idle window. Only successful saves increase the session's word/edit counters.
- A session closes after five minutes without input, when the author finishes it, changes chapter/book/edition, deletes the chapter, or replaces the manuscript from an imported file.
- An imported chapter or replacement file is not reported as words typed in a writing session.
- On app restart, a persisted session left in `active` state is marked `interrupted`, ending at its last persisted activity timestamp. The app does not claim that the author was writing while it was closed.
- Sessions with no saved manuscript changes are not added to history.

The duration measures elapsed active-session wall time from first editing activity to the final real input, bounded by the idle/session close rule. It is not keyboard-active time and does not count time after the last input.

## Historical activity and productivity

Daily and weekly summaries group session `wordsAdded` by local calendar date:

- Daily chart: the last seven local days.
- Weekly trend: the last eight local weeks, Monday through Sunday.
- Today and current-week totals contribute to the goal progress indicators.
- Session history displays chapter, start date, duration, status, words added, words removed and net change.

Goals are optional and book-specific. New books start with a 500-word daily target and a 3,000-word weekly target; the author can change either target or set it to zero to disable that indicator. Goals are stored in Module 02 metadata and are not confused with current manuscript totals.

Historical writing statistics describe saved edits during Module 10's collection period. They are not retroactively reconstructed for chapters written before this module was installed.

## Storage and backup

Module 02 schema version 5 adds the indexed `writingSessions` object store. It is separate from chapter records, so deletion of a chapter does not erase its historical activity.

The Module 02 backup includes `writingSessions`. Restore remaps each session's `bookId`, `editionId` and `chapterId` when duplicate entity IDs are resolved. Session records contain no API keys or provider credentials.

## UI

The Activity screen contains:

- Headline current word count for the active edition and the number/progress of chapters with manuscript text.
- Current word counts for each chapter in the active edition.
- A word-count breakdown for every saved edition.
- Daily and weekly writing goal progress with editable targets.
- Daily and weekly activity charts.
- Session history with gross additions, removals, net change, duration and completion/interruption state.
- A finish-session action and a route back to the book workspace.

The Book Overview links to Writing Activity. The mobile layout is designed for the existing 390-pixel viewport and responsive phone sizes.

## Acceptance criteria

- [x] Module 10 owns the existing `activity` route and is exposed as `runtime.writingActivity`.
- [x] Chapter, active-edition and edition word totals are derived from saved manuscript text and ignore stale cached `wordCount` values.
- [x] Empty canonical manuscript text remains zero words and does not revive legacy content.
- [x] Different books and editions are isolated in all current manuscript statistics.
- [x] Editing a chapter updates its current word count after save.
- [x] Deleting a chapter removes its words from current totals without deleting the session history.
- [x] Replacing/importing a chapter does not count imported words as words typed in a writing session.
- [x] Sessions record actual saved word insertions, deletions, net change, duration and chapter provenance.
- [x] Repeated saves with unchanged text do not increase session word counts.
- [x] Idle timeout, chapter/book/edition switch, explicit finish and app restart close sessions correctly.
- [x] Daily/weekly activity aggregates from per-edit saved timestamps using local calendar dates, including sessions crossing midnight and Monday week boundaries; older records without event entries remain readable.
- [x] Daily/weekly goals are configurable, book-specific and persist through reload.
- [x] Module 02 schema v5 preserves existing data, indexes sessions and includes them in backups with ID relationship remapping.
- [x] Unit, mobile browser, storage restore, static-host, syntax and production-build acceptance checks pass before merge.

## Boundaries

Module 10 does not provide collaborative/shared team activity, cloud sync, a remote analytics service, keystroke-level telemetry, automated historical reconstruction before installation, deadlines, calendar scheduling or a full project planning/scene outline editor. Those remain separate roadmap modules.

## Acceptance evidence

- **PR:** [#52 — Module 10: Word Count and Writing Activity](https://github.com/shaikirfan129/StoryForge/pull/52), squash merged.
- **Tested PR head:** 157301cedd281ebe215899f2486638455a11bd35.
- **Merge commit:** aeb8763ea0aed31e867ef99287b9dffd0b4cfb0e.
- **PR CI:** [run #180](https://github.com/shaikirfan129/StoryForge/actions/runs/53270293251) passed 81/81 unit tests, 69/69 mobile Chromium tests, 6/6 static-host tests, syntax checks and production build.
- **Post-merge CI:** [run #181](https://github.com/shaikirfan129/StoryForge/actions/runs/53270535694) passed the same checks on the merge commit.
- **Pages deployment:** [deployment #151](https://github.com/shaikirfan129/StoryForge/actions/runs/53270534340) succeeded.
- **Live app:** [StoryForge Writing Activity](https://shaikirfan129.github.io/StoryForge/?v=20270102-module10-activity-dates-1).
- **Audit PR:** [#54 — event-timestamped activity](https://github.com/shaikirfan129/StoryForge/pull/54), squash merged.
- **Audit tested PR head:** `ece2635231bcb3755bcc35d7ec051c287f90934a`; **merge commit:** `f5b3b87e9528237e70472216fcd03a6f1593108d`.
- **Audit PR CI:** [run #193](https://github.com/shaikirfan129/StoryForge/actions/runs/53289274714) passed 86/86 unit, 70/70 mobile Chromium and 6/6 static-host tests, syntax checks and production build.
- **Audit post-merge CI:** [run #194](https://github.com/shaikirfan129/StoryForge/actions/runs/53289450175) passed the same checks on `main`.
- **Audit Pages deployment:** [deployment #155](https://github.com/shaikirfan129/StoryForge/actions/runs/53289448792) succeeded.
- **Live app:** [StoryForge Writing Activity](https://shaikirfan129.github.io/StoryForge/?v=20270102-module10-activity-dates-1#activity).
