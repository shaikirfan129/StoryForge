# Module 10 — Word Count and Writing Activity

**Status:** Implemented on the feature branch; CI and acceptance verification are pending.  
**Branch:** module-10-writing-activity  
**Dependencies:** Module 02 — Storage and Data Management; Module 03 — Library Management; Module 05 — Edition Management; Module 06 — Reading and Writing Modes  
**Route:** activity  
**Runtime service:** runtime.writingActivity

## Purpose

Measure writing progress from the actual saved manuscript and provide a trustworthy view of writing activity over time. Module 10 reports book, edition and chapter word counts, records writing sessions, and shows daily/weekly history, trends and progress indicators.

Module 10 does not become a second editor or persistence implementation. Module 06 remains the owner of manuscript editing and autosave. Module 02 remains the only persistence boundary.

## Word-count contract

- All live word counts use the same Unicode-aware manuscript word counter and plain-text extraction used by Module 06.
- The canonical chapter content field takes precedence whenever it exists, including when its value is an empty string. Legacy manuscript fields are only fallback sources when canonical content is absent.
- Cached chapter wordCount properties are never authoritative for Module 10 or the Module 04 chapter progress helper.
- Book word count is the sum of saved chapters across all editions of that book. This definition is explicit because translations and alternate editions can contain different text.
- Edition word count is the sum of saved chapter manuscript text in the active edition.
- The chapter breakdown lists each chapter's derived count and the book/edition context.
- Chapter coverage is a separate progress indicator: chapters containing at least one manuscript word divided by chapters in the active edition. It is not a target-word-count completion percentage.
- A saved edit, file replacement or chapter deletion changes current totals because they are recalculated from the current chapter records. No denormalised activity count needs to be repaired.

## Writing-session contract

A session begins automatically on the first text input in Writing Mode. Merely opening or reading a chapter does not create a writing session.

Each session stores:
- A stable session ID and the owning book, edition and chapter IDs.
- Book, edition and chapter title snapshots so history remains readable if a chapter is renamed or deleted.
- Start time, last input time, end time, duration and start/end manuscript word counts.
- Net words added and a completion reason.

The session metric is net non-negative word-count growth for the chapter during that session: max(0, ending word count minus starting word count). It is not a raw keystroke count, a character count, a provider token count or an exact count of inserted words. Rewriting at the same length or shortening a chapter therefore does not inflate the productivity total.

Module 06 sends input and save observations to the Module 10 adapter without handing over editor state or rendering responsibility. Session persistence is debounced independently of the 450 ms Module 06 manuscript autosave. Sessions end when the user navigates away from the editor, switches to Reading Mode, changes chapter or edition, replaces a file, closes the page, or reaches the two-minute input-idle timeout. An interrupted persisted session is finalized at its last recorded activity time during the next startup.

## Activity periods and statistics

- Today and daily bars use the user's local calendar date at session start.
- Weekly totals use local Monday-to-Sunday calendar weeks. The trend compares the current week with the previous week.
- The seven-day chart, four-week chart, week-over-week change, writing streak, average words/session, average completed-session duration and recent session list are derived from stored session records.
- The dashboard can switch between the selected book and all books.
- A historical session remains after its source chapter is deleted. It records that a writing session occurred; the deleted chapter is not recreated and its words are not added to current manuscript totals.

## Storage and backup

Module 02 schema version 5 adds the writingSessions object store with indexes for book, edition, chapter, session start and last activity. The upgrade is additive and does not delete the legacy records store or any Module 02 collections.

The existing backup envelope version remains backward compatible. New backups include writingSessions. Older version-1 backups without that collection import it as empty. Restore remaps session book, edition and chapter references when the corresponding records are included and remapped. A session referring to a chapter already deleted retains its original chapter ID and title snapshot as historical provenance. When referenced chapters or editions are present, cross-book or cross-edition references are rejected.

## UI and navigation

The activity route replaces the Module 10 placeholder and is linked from Home, Book Overview and the Writing Mode editor. It displays:
- Book word count across all editions and active-edition word count.
- Per-chapter word counts with edition context.
- Today's and this week's net session additions.
- Chapter-coverage progress.
- Seven-day daily bars and a four-week history chart.
- Week-over-week change, writing streak, average session words, average completed-session duration and total historical session words.
- Recent sessions with chapter, book, edition, start time, duration and words.

## Planning and productivity boundary

This module measures activity and progress. Daily/weekly goals, goal targets, deadlines, reminders and goal-completion planning remain the responsibility of Module 13 — Goal Planner. Historical manuscript snapshots, device-to-device session merging and exact keystroke-delta word attribution are not part of this module.

## Acceptance criteria

- [ ] Schema v5 adds the writingSessions store without replacing existing stores.
- [ ] Book, edition and chapter word counts use current manuscript text rather than stale cached wordCount fields.
- [ ] Daily and weekly totals group sessions by local date and Monday-based local week.
- [ ] First editor input creates a session; subsequent input updates it without repainting the writing editor.
- [ ] Session word additions use documented net word-count growth.
- [ ] Navigation, Reading Mode, chapter/edition changes, file replacement, page exit and idle timeout close sessions.
- [ ] Interrupted sessions are safely finalized at last recorded activity on next startup.
- [ ] Editing, replacing and deleting chapters update current word totals and chapter coverage.
- [ ] Historical session records remain readable after source-chapter deletion.
- [ ] Backup export and restore include sessions and correctly remap references while remaining compatible with older backups.
- [ ] Home, Book Overview and Writing Mode expose the Activity route.
- [ ] Full unit, browser, static-hosting, syntax and production-build checks pass on the final PR head.
