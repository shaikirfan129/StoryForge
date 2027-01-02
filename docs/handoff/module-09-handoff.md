# Module 09 — Vihaan Story Bible Maintenance Handoff

**Status:** Complete — PR #51 merged; PR acceptance, post-merge CI and Pages deployment verified.  
**Branch:** `feature/module09-vihaan-story-bible-maintenance` (merged)  
**Route:** `story-bible-maintenance`  
**Runtime module ID:** `module-09-story-bible-maintenance`  
**Cache key:** `20270102-module09-story-bible-maintenance-1`

## Delivered implementation

- Adds `src/modules/story-bible/story-bible-maintenance-module.js` as the Module 09 owner of manuscript analysis, review proposals, author decisions, revision history and reversals.
- Links Module 09 from the Module 07 Story Bible workspace.
- Calls the shared `runtime.ai.vihaan` / Module 08 architecture. The task is user-triggered; startup does not call the provider.
- Adds a task-specific Prompt Manager template requiring structured JSON, exact manuscript quotations, same-book canon references, explicit uncertainty and no claims that canon has been changed.
- Parses each suggestion and verifies exact, contiguous source quotations before creating a proposal. Unsupported or unverifiable items are discarded and reported.
- Saves pending proposal records only. No AI response can write to the Story Bible.
- Requires a service-level `confirmedByAuthor` approval flag as well as the UI confirmation step before a proposed canon change can be applied.
- Revalidates the source chapter, edition, update timestamp, normalised text fingerprint, exact evidence and existing canon snapshot before approval. Changed source/target information marks the proposal stale.
- Starts AI-created records in provisional canon state.
- Captures a before/after revision for ordinary manual Story Bible create/update/delete operations.
- Approves canon changes with an atomic batch containing the Story Bible record, proposal decision and revision history.
- Supports guarded reversal by writing a new `reverted` event rather than deleting history.
- Adds Module 09 review and history styling to `src/styles/base.css`.

## Module 02 schema v4

Two additive stores are added:
- `storyBibleProposals`: source provenance, exact quotes, canon comparison, base snapshot, proposed change and author decision.
- `storyBibleRevisions`: create/update/delete/revert events and before/after canon snapshots.

Module 02 also exposes `storage.batchWrite({ puts, deletes })` to prevalidate and commit multi-store operations in one read/write IndexedDB transaction. Existing books, chapters, editions, Story Bible entries and the legacy `records` store are preserved. The Module 02 backup envelope includes proposals and revisions and remaps their chapter, canon, proposal, revision, evidence and snapshot links when duplicate IDs are handled during restore.

## Important service contracts

- `parseMaintenanceAnalysis(content, { chapter, entries, bookId })` validates AI JSON and discards suggestions without exact source evidence.
- `runtime.storyBibleMaintenance.analyzeChapter(chapterId)` creates pending proposals only.
- `approveProposal(proposalId, { confirmedByAuthor: true })` is the only proposal-to-canon transition. The confirmation flag must only be supplied after the author explicitly approves.
- `rejectProposal(proposalId, reason)` records a rejection without changing canon.
- `revertRevision(revisionId, { confirmedByAuthor: true })` verifies the latest current snapshot and records an inverse event.
- Canon remains book-scoped, shared across editions. Analysis is limited to the selected chapter in the active edition.

## Changed paths

- `src/modules/story-bible/story-bible-maintenance-module.js`
- `src/modules/story-bible/story-bible-module.js`
- `src/app/routes.js`
- `src/app/bootstrap.js`
- `src/ai/prompt-manager.js`
- `src/ai/index.js`
- `src/storage/constants.js`
- `src/storage/database.js`
- `src/storage/validation.js`
- `src/storage/storage-service.js`
- `src/storage/backup.js`
- `src/styles/base.css`
- `src/main.js`, `index.html`
- Unit, browser, storage and raw-static-host tests
- Module 02, 07 and 09 documentation and architecture decisions

## Acceptance verification

Target CI workflow:
```bash
npm run check
npm test
npm run build
npm run test:browser
npm run test:browser:static
```

The accepted suite proves:
- Exact evidence verification and fabricated quote rejection.
- AI analysis adds pending proposals without changing canon.
- Explicit author approval creates a provisional Story Bible entry and evidence-linked revision.
- Explicit rejection leaves canon unchanged.
- Stale manuscript and canon snapshots block approval.
- Reverting a created/updated/deleted canon record records a new history event.
- Atomic Module 02 batch writes and schema-v4 storage.
- Browser workflow with a mocked OpenRouter response, including proposal review, approval, rejection and reversal.
- Module 09 and its Prompt Manager dependency load from the raw static host.

## Verified acceptance record

- **Pull request:** [#51 — Module 09: Vihaan Story Bible Maintenance](https://github.com/shaikirfan129/StoryForge/pull/51), squash merged.
- **Tested PR head:** `6356c3a85248928c6fce7b9afb895a5ce488efa5`.
- **Merge commit / main HEAD:** `bab1c786e3952412e7626295996a12be5a56ef07`.
- **PR acceptance CI:** [run #169](https://github.com/shaikirfan129/StoryForge/actions/runs/53264207784) passed syntax checks, unit tests (75/75), production build, mobile Chromium (67/67) and raw static-host (6/6) tests.
- **Post-merge mainline CI:** [run #170](https://github.com/shaikirfan129/StoryForge/actions/runs/53264378354) passed both jobs on the merge commit: 75/75 unit, 67/67 mobile browser and 6/6 static-host tests, syntax checks and production build.
- **GitHub Pages deployment:** [deployment #149](https://github.com/shaikirfan129/StoryForge/actions/runs/53264377276) succeeded for merge commit `bab1c786e3952412e7626295996a12be5a56ef07`.
- **Live application:** [Open StoryForge — Module 09](https://shaikirfan129.github.io/StoryForge/?v=20270102-module09-story-bible-maintenance-1).

The PR was merged only after its final-head acceptance checks passed. Mainline CI and Pages deployment were independently verified on the merge commit.

## Author authority and operational notes

- A pending proposal is not canon and is displayed as a suggestion.
- A finding can be confirmed without creating/changing a Story Bible entry.
- A stale proposal requires a fresh analysis; there is no force-apply option.
- New entries default to `provisional`, while updates preserve the target record's existing canon status.
- A revision can be reverted only once and only if the live record matches the revision's after snapshot. If a newer edit exists, reverse in order.
- API keys and credentials are not recorded in Module 09 data, tests, prompts, logs, or backups.

## Next module

Module 10 — Writing Activity can build writing-session history and progress metrics using the shared Module 02 repositories and the accepted chapter contract from Module 06.
