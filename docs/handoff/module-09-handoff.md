# Module 09 — Vihaan Story Bible Maintenance Handoff

**Status:** Complete — PR #51 implementation and PR #53 audit follow-up merged; final-head acceptance, post-merge CI and Pages deployment verified.  
**Branch:** `feature/module09-vihaan-story-bible-maintenance` (merged)  
**Route:** `story-bible-maintenance`  
**Runtime module ID:** `module-09-story-bible-maintenance`  
**Cache key:** `20270102-module09-audit-1`

## Delivered implementation

- Adds `src/modules/story-bible/story-bible-maintenance-module.js` as the Module 09 owner of manuscript analysis, review proposals, author decisions, revision history and reversals.
- Links Module 09 from the Module 07 Story Bible workspace.
- Calls the shared `runtime.ai.vihaan` / Module 08 architecture. The task is user-triggered; startup does not call the provider.
- Adds a task-specific Prompt Manager template requiring structured JSON, exact manuscript quotations, same-book canon references, explicit uncertainty and no claims that canon has been changed.
- Parses each suggestion and verifies exact, contiguous source quotations before creating a proposal. Unsupported or unverifiable items are discarded and reported.
- Uses the shared Module 06 `getChapterContextText()` normalizer for both Vihaan context and evidence/fingerprint verification, preventing formatting-only differences from invalidating legitimate quotes.
- Rejects `proposedChange` payloads on `contradiction` and `continuity-error` findings. Only explicit `new-entry` and `update-entry` proposals can carry structured canon changes.
- Persists all proposals from one analysis through one Module 02 `batchWrite` transaction; a failed write cannot leave a partial review queue.
- Refreshes the chapter selector when the author enters or returns to the Module 09 workspace, so changes made in Chapters or Editions are reflected without coupling editor input notifications to the review screen.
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

- `parseMaintenanceAnalysis(content, { chapter, entries, bookId })` validates AI JSON and discards suggestions without exact source evidence. Contradiction and continuity findings with any canon-change payload are rejected; a canon edit must be a separate structured new-entry/update-entry proposal.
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

### Audit follow-up — PR #53

- **Purpose:** harden Module 09 evidence/context consistency, proposal persistence and workspace refresh without changing the author-authority rule.
- **Pull request:** [#53 — Module 09 audit: evidence normalization and edition refresh](https://github.com/shaikirfan129/StoryForge/pull/53), squash merged.
- **Tested PR head:** `e11a8af896106255e9f65b0e9ce2810456cc48bd`.
- **Merge commit / main HEAD:** `5c15375a82e17b801e856df1345b2006bdc82094`.
- **PR acceptance CI:** [run #53287019162](https://github.com/shaikirfan129/StoryForge/actions/runs/53287019162) passed `npm run check`, 85/85 unit tests, production build, 70/70 mobile Chromium tests and 6/6 raw-static-host tests.
- **Post-merge mainline CI:** [run #53287200787](https://github.com/shaikirfan129/StoryForge/actions/runs/53287200787) passed the same checks on the merge commit: 85/85 unit, 70/70 mobile browser and 6/6 static-host tests, syntax checks and production build.
- **GitHub Pages deployment:** [deployment #53287199750](https://github.com/shaikirfan129/StoryForge/actions/runs/53287199750) completed successfully for merge commit `5c15375a82e17b801e856df1345b2006bdc82094`.
- **Current release URL:** [Open StoryForge — Module 09](https://shaikirfan129.github.io/StoryForge/?v=20270102-module09-audit-1#story-bible-maintenance).

The audit also records one boundary: Module 09 groups each canon update, proposal decision and revision history into an atomic batch, but the browser-local store does not yet provide a cross-tab compare-and-swap protocol for simultaneous approval/revert actions. Multi-tab concurrent editing is not a collaboration guarantee.

## Author authority and operational notes

- A pending proposal is not canon and is displayed as a suggestion.
- A finding can be confirmed without creating/changing a Story Bible entry.
- A stale proposal requires a fresh analysis; there is no force-apply option.
- New entries default to `provisional`, while updates preserve the target record's existing canon status.
- A revision can be reverted only once and only if the live record matches the revision's after snapshot. If a newer edit exists, reverse in order.
- API keys and credentials are not recorded in Module 09 data, tests, prompts, logs, or backups.

## Next module

Module 11 — Planning and Productivity can build on the accepted book/edition, manuscript, Story Bible and writing-activity contracts.
