# Module 09 — Vihaan Story Bible Maintenance

**Status:** Complete — PR #51 implementation and PR #53 audit follow-up merged; acceptance verified on PR head and mainline  
**Owner:** Manuscript analysis proposals, continuity review, canon-change audit and author-controlled reversals  
**Depends on:** Module 02 — Storage and Data Management; Module 03 — Library Management; Module 05 — Edition Management; Module 06 — Reading and Writing Modes; Module 07 — Story Bible; Module 08 — Vihaan AI Architecture  
**Route:** `story-bible-maintenance`  
**Runtime module:** `runtime.storyBibleMaintenance`

## Purpose

Module 09 lets Vihaan compare one selected manuscript chapter with the current Story Bible and prepare evidence-backed suggestions for the author to review. It does not make editorial decisions or silently update established canon.

The author remains the authority on whether a discovery is new canon, a deliberate exception, an intentional mystery, an error, or a rejected suggestion.

## Non-negotiable canon rule

**AI analysis never writes to the Story Bible.** It may create only review-queue proposal records.

A proposed canon change requires all of the following:

1. An author explicitly chooses **Approve canon change**.
2. The author confirms the browser confirmation prompt.
3. Module 09 verifies that the source chapter, its edition, its evidence and the target canon snapshot have not changed since the proposal was prepared.
4. Module 02 commits the Story Bible update, proposal decision and revision snapshot together in one validated IndexedDB transaction.

New AI-created entries start as **provisional**. An AI response cannot promote them to canon. Rejected findings and stale proposals do not change canon.

## Manuscript analysis

The current acceptance slice analyses one chapter selected from the active book and active edition. Vihaan receives the selected chapter, the book/edition context and the book's ranked Story Bible context through Module 08. No provider request is made on application startup.

The task template instructs Vihaan to look for:

- Possible new characters, locations, organisations, systems, objects, events and terminology.
- New or changed facts that may need a Story Bible entry or update.
- Direct contradictions with established facts.
- Possible continuity errors involving names, ages, dates, chronology, geography, relationships, rules, abilities, objects, character presence and event order.
- Ambiguities, missing information and potential intentional mysteries that should remain questions rather than be asserted as errors.

A single-chapter run is deliberately scoped. Whole-book/background monitoring, automatic re-analysis and batch processing of every chapter are not part of this module's first accepted release.

## Structured proposal contract

Vihaan returns one JSON object containing a summary and a bounded list of proposals. Each proposal carries:

- `kind`: `new-entry`, `update-entry`, `contradiction` or `continuity-error`.
- `title`, `claim`, `summary` and numeric confidence.
- The proposed Story Bible section and, for an update/finding against existing canon, a same-book target entry ID.
- A concise comparison explaining which existing canon supports or conflicts with the claim.
- One or more exact manuscript quotations and an explanation of why each excerpt matters.
- An optional structured `proposedChange` for a new or updated Story Bible entry.

The application does not trust the AI's evidence assertions blindly. Every quotation must be an exact contiguous excerpt from the selected chapter after the same text normalisation used for AI context. Both consumers call Module 06's shared `getChapterContextText()` helper; Module 09 does not maintain a separate HTML/legacy-text normalizer. Quotes below the minimum evidence length, missing quotes, fabricated quotes, invalid section IDs, foreign-book targets, invalid relationships and malformed suggestions are discarded individually. Their discard reasons are counted for the author; they are not saved as facts.

Each stored proposal records its analysis ID, book ID, source chapter ID/title/edition, chapter update timestamp and manuscript fingerprint, evidence excerpts and offsets, target entry ID, target canon snapshot, proposed change, confidence, status and timestamps. Evidence is shown with its chapter title and source offset range. The stored quotation is the reviewable evidence; offsets refer to the normalised manuscript text supplied to Vihaan.

## Author review workflow

- Open Story Bible and select **Open maintenance**.
- Choose a chapter from the active edition and explicitly run **Analyse with Vihaan**.
- Review each pending proposal, including its type, confidence, canon comparison, source quotation and any proposed field changes.
- Approve a structured change, confirm a finding, or reject the proposal.
- Pending proposals remain visible in the review queue. Approved, rejected and stale proposals remain available in the reviewed list.
- A stale proposal must be re-analysed; it cannot be force-applied to a changed manuscript or changed canon target.

Approval of a contradiction or continuity finding confirms the finding for the author's review record only. It does not modify a Story Bible entry unless a separate, structured canon-change proposal is approved. The parser enforces this rule: a contradiction or continuity-error payload containing `proposedChange` is discarded, even if the AI supplies it.

## Stale proposal protection

Before approval, Module 09 re-reads the source chapter and target entry from Module 02. It checks:

- The source chapter still exists in the same book.
- The source chapter remains in the edition used for analysis.
- The source update timestamp and normalised manuscript fingerprint still match the analysed source.
- Every stored evidence quotation still occurs in the current manuscript.
- An update target still exists and exactly matches the proposal's base snapshot.
- A new entry has not been created in the same section with the proposed title since analysis.

If any check fails, the proposal is marked **stale** and the author is asked to analyse again. Module 09 does not attempt an automatic merge or guess which version should win.

## Revision history and reversibility

Module 02 adds two indexed object stores in schema version 4:

- `storyBibleProposals`: author-review queue, evidence, canon comparison, snapshots and proposal decisions.
- `storyBibleRevisions`: append-only change events with target entry ID, before/after snapshots, source, timestamp and (for AI-approved changes) proposal ID, source chapter and evidence.

Module 07 manual create/update/delete operations also write revision records. Relationship cleanup caused by deletion is captured as updates to the affected entries. Module 09 approvals write the canon entry, proposal status and revision record atomically using Module 02 `batchWrite`.

A revision can be reverted only when the current Story Bible record still matches the snapshot created by that revision. The reversal is saved as a new `reverted` history event; prior history is not erased. A revision can be reverted only once. When a later edit has changed the target record, the author must reverse changes in order rather than overwrite newer work.

## Storage and backup contract

- Module 02 remains the only IndexedDB owner. Module 09 uses its repositories and validated atomic batch-write API.
- Story Bible entries remain book-scoped and shared across editions.
- Proposals are book-scoped and retain their source chapter/edition for provenance.
- Revision snapshots are durable audit records; they do not mutate the live Story Bible when inspected.
- Module 02 backup version 1 includes the two new collections. Restore remaps source chapter IDs, Story Bible target IDs, proposal/revision references, evidence chapter links, relationship IDs and IDs inside before/after snapshots. Invalid or missing book references abort restore before commit.
- API keys and raw provider credentials are not stored in proposal, revision or backup records.

## UI and accessibility

The Module 09 workspace contains:
- A chapter selector and explicit analysis button.
- A clear author-authority notice that analysis does not change canon.
- Pending review cards with evidence and proposed structured fields.
- Approve, confirm-finding and reject actions.
- A reviewed proposals list.
- Canon-change history with a guarded Revert action.
- Clear notices when the provider is unavailable, the source changed, a proposal was rejected or a reversal was recorded.

The feature is usable on the existing mobile-first layout. Analysis is user-initiated and shows a busy state. A failure leaves Story Bible entries unchanged.

## Audit follow-up — PR #53

The follow-up audit preserves author-controlled canon changes and adds these verified safeguards:

- All proposals from one AI analysis are saved in one atomic Module 02 `batchWrite`; a storage failure does not leave partial proposals.
- Contradiction and continuity-error findings cannot carry a structured canon-change payload.
- The review workspace refreshes its active-edition chapter list when it is entered or revisited after chapter or edition changes in other modules. It uses the central Module 01 route-state event rather than subscribing to the editor's general notifications.
- Vihaan's prompt context and evidence verification use the same Module 06 normalized manuscript text.

## Acceptance criteria

- [x] Module 09 is registered as the owner of `story-bible-maintenance` and linked from Module 07.
- [x] Vihaan analyses only the selected book/edition/chapter using the shared Module 08 pipeline.
- [x] Proposals are created only after parsing a structured response; every saved proposal has at least one exact, verifiable manuscript quotation.
- [x] The parser rejects fabricated/missing evidence, invalid kinds, invalid sections, missing update targets and invalid relationship targets.
- [x] Contradiction and continuity-error findings containing any `proposedChange` payload are discarded and cannot mutate canon.
- [x] Analysis stores pending proposals only and never writes to `storyBible`.
- [x] Proposal persistence for one analysis is atomic; a failed batch leaves no partial review queue.
- [x] New proposed records remain provisional until the author separately changes status through the normal Story Bible editor.
- [x] Approval requires an explicit author-confirmation flag in the service as well as a visible confirmation step in the UI.
- [x] Approval verifies source chapter, edition, timestamp/fingerprint, evidence excerpts and target canon snapshot.
- [x] Changed or duplicate target information makes the proposal stale rather than force-applying a change.
- [x] Approved structured changes, proposal decision and revision event are committed by one Module 02 batch transaction.
- [x] Rejection changes only proposal status; author-confirmed findings do not modify canon.
- [x] Manual Story Bible create/update/delete actions also write before/after revision records.
- [x] Revert is guarded by the current after-snapshot, writes a new reversal event and cannot revert the same revision twice.
- [x] Module 02 schema v4 preserves existing stores and includes proposal/revision data in backups with relationship remapping.
- [x] Unit, mobile browser, storage browser, raw-static-host, syntax and production-build checks all pass before merge.
- [x] AI context and proposal evidence share the canonical Module 06 text normalizer.
- [x] Returning to Module 09 after changing chapters or editions refreshes the active-edition chapter selector without page reload.

## Boundaries

Module 09 does not generate manuscript prose, edit chapters, auto-merge competing canon, promote canon without the author, perform background monitoring or analyse all chapters in a single run. It does not implement collaborative review, conflict-free sync, visual timelines or rich-text inline annotations. The review queue and history are local to the existing StoryForge IndexedDB backup/sync model.

## Acceptance evidence

- **PR:** [#51 — Module 09: Vihaan Story Bible Maintenance](https://github.com/shaikirfan129/StoryForge/pull/51), squash merged.
- **Tested PR head:** `6356c3a85248928c6fce7b9afb895a5ce488efa5`.
- **Merge commit:** `bab1c786e3952412e7626295996a12be5a56ef07`.
- **PR CI:** [run #169](https://github.com/shaikirfan129/StoryForge/actions/runs/53264207784) passed syntax, unit (75/75), build, mobile browser (67/67) and static-host (6/6) checks.
- **Post-merge main CI:** [run #170](https://github.com/shaikirfan129/StoryForge/actions/runs/53264378354) passed the same checks on the merge commit: 75/75 unit, 67/67 mobile and 6/6 static-host tests.
- **GitHub Pages:** [deployment #149](https://github.com/shaikirfan129/StoryForge/actions/runs/53264377276) succeeded for the merge commit.
- **Live app:** [StoryForge — Module 09](https://shaikirfan129.github.io/StoryForge/?v=20270102-module09-audit-1#story-bible-maintenance).
- **Audit follow-up PR:** [#53](https://github.com/shaikirfan129/StoryForge/pull/53), tested head `e11a8af896106255e9f65b0e9ce2810456cc48bd`, merge `5c15375a82e17b801e856df1345b2006bdc82094`.
- **Audit PR CI:** [run #53287019162](https://github.com/shaikirfan129/StoryForge/actions/runs/53287019162) passed 85/85 unit, 70/70 mobile browser and 6/6 static-host tests, plus syntax and build.
- **Audit post-merge CI:** [run #53287200787](https://github.com/shaikirfan129/StoryForge/actions/runs/53287200787) passed the same tests on main.
- **Audit Pages deployment:** [run #53287199750](https://github.com/shaikirfan129/StoryForge/actions/runs/53287199750) succeeded.
