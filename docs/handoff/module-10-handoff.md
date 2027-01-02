# Module 10 — Word Count and Writing Activity Handoff

**Status:** Implementation in progress — do not merge until final-head acceptance CI passes.  
**Branch:** `feature/module10-word-count-writing-activity`  
**Route:** `activity`  
**Runtime module ID:** `module-10-writing-activity`  
**Cache key:** `20270102-module10-writing-activity-1`

## Delivered implementation

- Adds `src/modules/writing-activity/writing-activity-module.js` as the Module 10 owner of live manuscript statistics, session history and writing targets.
- Connects the existing `activity` route and Book Overview navigation link.
- Recalculates chapter totals from canonical saved text (with legacy text-field fallback), never trusting cached chapter `wordCount` as the source of truth.
- Shows the active edition's book total and chapter totals, plus separate current totals for every saved edition.
- Integrates with Module 06 autosave so a session records a diff only after a chapter save succeeds.
- Records gross inserted words, deleted words, net change, edit count, chapter/book/edition IDs, timestamps, duration and session status.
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
- The session duration is elapsed time bounded by the five-minute idle timeout. It is not keyboard-active time.

## Changed paths

- `src/modules/writing-activity/writing-activity-module.js`
- `src/modules/writing/writing-module.js`
- `src/modules/book-overview/book-overview-module.js`
- `src/app/bootstrap.js`, `src/main.js`, `index.html`
- `src/storage/constants.js`, `database.js`, `storage-service.js`, `validation.js`, `backup.js`, `index.js`
- `src/styles/base.css`
- Unit tests for counts, diffs, date aggregation and session lifecycle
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
- Reload marks a live session interrupted.
- Chapter deletion sets the current manuscript total to zero while keeping its prior session history.
- Backup restore remaps writing-session references.
- The raw static host loads Module 10 and its cache-busted dependencies.

Do not merge before both GitHub Actions jobs pass on the final PR head. After merge, verify mainline CI and Pages deployment, then add the exact PR/head/merge/test/deployment results and live link below.

## Final acceptance record

_Pending PR and CI verification._