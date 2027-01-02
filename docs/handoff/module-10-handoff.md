# Module 10 — Word Count and Writing Activity Handoff

**Status:** Complete — PR #52 implementation and PR #54 event-timestamp audit merged; final acceptance, mainline CI and Pages deployment verified.  
**Branch:** `audit/module10-event-timestamped-activity` (merged via PR #54)  
**Route:** `activity`  
**Runtime module ID:** `module-10-writing-activity`  
**Cache key:** `20270102-module10-activity-dates-1`

## Delivered implementation

- Adds `src/modules/writing-activity/writing-activity-module.js` as the Module 10 owner of live manuscript statistics, session history and writing targets.
- Connects the existing `activity` route and Book Overview navigation link.
- Recalculates chapter totals from canonical saved text (with legacy text-field fallback), never trusting cached chapter `wordCount` as the source of truth.
- Shows the active edition's book total and chapter totals, plus separate current totals for every saved edition.
- Integrates with Module 06 autosave so a session records a diff only after a chapter save succeeds.
- Records gross inserted words, deleted words, net change, edit count, chapter/book/edition IDs, timestamps, duration and session status.
- Stores timestamped `activityEntries` for successful saves with non-zero word deltas, preserving the actual local day/week when a session crosses a calendar boundary.
- Closes sessions after five idle minutes, manual finish, chapter/book/edition change, chapter deletion or manuscript file replacement. Imported content is not misreported as typed writing.
- Marks persisted active sessions interrupted on app restart, using their last real saved activity timestamp.
- Adds seven-day daily activity, eight-week weekly trends and editable per-book daily/weekly word goals.
- Prevents Activity-state notifications from re-rendering the editor on each key input.
- Adds mobile-first Activity UI styles.

## Module 02 schema v5

The additive `writingSessions` store is indexed by book, edition, chapter, start time and status. It is included in story backups. Restore remaps the session's book, edition and chapter references when duplicate IDs are remapped. Existing Module 02 stores and the legacy `records` store remain unchanged.

## Important interpretation

- Current manuscript totals always reflect saved chapter text. A deleted chapter no longer contributes to the present book/edition total.
- Historical session totals remain after chapter deletion because they represent work already performed. This is deliberate: current manuscript totals and historical writing effort answer different questions.
- Session activity begins collecting after Module 10 is installed. Earlier work is not fabricated or backfilled from chapter timestamps.
- `wordsAdded` is gross inserted words, `wordsRemoved` is gross deleted words and `netWords` is the difference. Rewrites can have a larger gross value than the final manuscript's net word-count change.
- Daily and weekly summaries use each saved edit's `activityEntries[].recordedAt`, not the containing session's start time.
- Older sessions created before the audit have no per-edit event list. They remain valid and retain their original start-date attribution; earlier precise edit dates cannot be reconstructed.
- The session duration is elapsed time bounded by the five-minute idle timeout. It is not keyboard-active time.

## Changed paths

- `src/modules/writing-activity/writing-activity-module.js`
- `src/modules/writing/writing-module.js`
- `src/modules/book-overview/book-overview-module.js`
- `src/app/bootstrap.js`, `src/main.js`, `index.html`
- `src/storage/constants.js`, `database.js`, `storage-service.js`, `validation.js`, `backup.js`, `index.js`
- `src/styles/base.css`
- Unit tests for counts, diffs, event-timestamped daily/weekly aggregation, legacy session compatibility and session lifecycle
- Session validation tests for optional event timestamp and word-delta fields
- Mobile browser tests for end-to-end session/save/delete consistency
- Storage tests for schema v5 and backup relationship remapping
- Raw-static-host cache assertions
- Module 02 and Module 10 specifications/handoffs and an architecture decision

## Acceptance test commands

```bash
npm run check
npm test
npm run build
npm run test:browser
npm run test:browser:static
```

Acceptance must demonstrate:
- Stale cached counts are ignored when manuscript text differs.
- Active-edition totals never include another edition or another book.
- Saved edits produce the correct added/removed/net word counts.
- Repeated saves with identical text do not inflate the session.
- Goals and daily/weekly summaries persist and use local calendar boundaries.
- A session spanning midnight or Monday is split using the timestamp of each saved word delta; records from before the audit retain the start-date fallback.
- Reload marks a live session interrupted.
- Chapter deletion sets the current manuscript total to zero while keeping its prior session history.
- Backup restore remaps writing-session references.
- The raw static host loads Module 10 and its cache-busted dependencies.

The PR acceptance, mainline CI and Pages deployment records are listed below.

## Verified acceptance record

- **Pull request:** [#52 — Module 10: Word Count and Writing Activity](https://github.com/shaikirfan129/StoryForge/pull/52), squash merged.
- **Tested PR head:** 157301cedd281ebe215899f2486638455a11bd35.
- **Merge commit / main HEAD:** aeb8763ea0aed31e867ef99287b9dffd0b4cfb0e.
- **PR acceptance CI:** [run #180](https://github.com/shaikirfan129/StoryForge/actions/runs/53270293251) passed both jobs: syntax checks, npm test (81/81 unit tests), production build, mobile Chromium (69/69) and raw static-host (6/6) tests.
- **Post-merge mainline CI:** [run #181](https://github.com/shaikirfan129/StoryForge/actions/runs/53270535694) passed both jobs on the merge commit: 81/81 unit tests, 69/69 mobile browser tests and 6/6 static-host tests, syntax checks and production build.
- **GitHub Pages deployment:** [deployment #151](https://github.com/shaikirfan129/StoryForge/actions/runs/53270534340) completed successfully for merge commit aeb8763ea0aed31e867ef99287b9dffd0b4cfb0e.
- **Live application:** [Open StoryForge — Writing Activity](https://shaikirfan129.github.io/StoryForge/?v=20270102-module10-writing-activity-1).

The original PR was merged only after all final-head acceptance checks passed. Its post-merge CI and Pages deployment were independently verified on the merge commit.

## Event-timestamp accuracy audit — PR #54

The audit found that the original daily/weekly aggregation assigned every word in a session to `startedAt`. A session can span midnight or a Monday boundary, which could put later saved edits in the wrong day or week. The audit adds a timestamped activity entry for each successful save that changes word tokens and groups progress by the entry timestamp. Older records remain readable using their original start date; no historical sessions are discarded and no old edit timestamps are fabricated.

- **Audit PR:** [#54 — Module 10: timestamp writing activity per saved edit](https://github.com/shaikirfan129/StoryForge/pull/54), squash merged.
- **Tested PR head:** `ece2635231bcb3755bcc35d7ec051c287f90934a`.
- **Audit merge commit / verified main HEAD:** `f5b3b87e9528237e70472216fcd03a6f1593108d`.
- **PR acceptance CI:** [run #193](https://github.com/shaikirfan129/StoryForge/actions/runs/53289274714) passed syntax checks, 86/86 unit tests, production build, 70/70 mobile Chromium tests and 6/6 raw static-host tests.
- **Post-merge mainline CI:** [run #194](https://github.com/shaikirfan129/StoryForge/actions/runs/53289450175) passed both jobs on the merge commit: the same 86/70/6 tests, syntax checks and production build.
- **GitHub Pages deployment:** [deployment #155](https://github.com/shaikirfan129/StoryForge/actions/runs/53289448792) completed successfully for merge commit `f5b3b87e9528237e70472216fcd03a6f1593108d`.
- **Live application:** [Open StoryForge — Writing Activity](https://shaikirfan129.github.io/StoryForge/?v=20270102-module10-activity-dates-1#activity).

The PR was merged only after all required checks passed on the final PR head. Post-merge CI and Pages deployment were independently verified on the merge commit.