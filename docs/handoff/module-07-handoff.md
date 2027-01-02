# Module 07 — Story Bible Handoff

**Status:** Accepted and merged — feature PR [#42](https://github.com/shaikirfan129/StoryForge/pull/42), audit fix [#43](https://github.com/shaikirfan129/StoryForge/pull/43)  
**Branch:** \`module-07-story-bible\`  
**Route:** \`story-bible\`  
**Runtime module ID:** \`module-07-story-bible\`

## Implemented scope

- Reuses Module 02's existing \`storyBible\` repository; no storage schema change or second persistence layer.
- Uses Module 03's active-book contract. Story Bible data is book-scoped and shared across Module 05 editions.
- Implements the 12-section taxonomy, All sections view, section counts and canon-state summaries.
- Adds create/edit/delete for canon entries with title, description, structured fields, tags, canon status, relationships, references, evidence and timestamps.
- Adds relationship resolution by exact in-book entry title, with missing and ambiguous targets rejected. Relationships are stored as typed target IDs.
- Deletes clean up incoming relationships within the same book.
- Adds search across record titles, descriptions, structured fields, tags, canon status, references, evidence and linked-entry titles.
- Keeps older grouped \`sections\` / \`entries\` / \`data\` records intact and surfaces them under Additional Canon & References.
- Updates Module 04's Story Bible summary to count new section-based entries while retaining compatibility with older aggregate records.
- Extends Module 02 backup import so Story Bible relationship IDs follow duplicate-ID remapping and invalid cross-book/self/missing targets abort before any write.

## Files

- Runtime: \`src/modules/story-bible/story-bible-module.js\`
- Styling: Story Bible section in \`src/styles/base.css\`
- Integration: \`src/app/bootstrap.js\`, \`src/app/routes.js\`, \`src/main.js\`, \`index.html\`
- Backup integrity: \`src/storage/backup.js\`
- Unit tests: \`tests/unit/story-bible-module.test.js\`
- Browser tests: \`tests/browser/story-bible.spec.js\`
- Storage regression tests: \`tests/browser/storage.spec.js\`
- Static hosting assertions: \`tests/browser/static-hosting.spec.js\`
- Specification: \`docs/modules/module-07.md\`
- Architecture decision: ADR-018

## Cache release

The corrected Module 07 release uses the cache key `20270102-module07-story-bible-2`. The key is applied consistently to the application entry point and stylesheet in `index.html`, the bootstrap import in `src/main.js`, and the storage plus core feature-module imports in `src/app/bootstrap.js`. The raw-static-host browser suite asserts that the feature-module asset URLs use the same release key. Keep these cache-busted URLs in sync whenever a bootstrap-loaded module changes.

## Verification and merge record

Latest PR head: `4cb31f1bd4c135a085ca353d46e107c3d4cda242`.

- PR #42 acceptance workflow [run #125](https://github.com/shaikirfan129/StoryForge/actions/runs/53182976267): both jobs completed successfully.
- Unit tests: **48/48 passed**.
- Mobile Chromium browser tests: **58/58 passed**, including create/edit/search/delete, book isolation, reload persistence, and shared canon across edition changes.
- Raw-static-host browser tests: **6/6 passed**, including the versioned Story Bible module URL.
- `npm run check`: passed.
- `npm run build`: passed.
- Module 02 backup regression: Story Bible relationship IDs remap during duplicate-ID restore; missing, self and cross-book targets reject the entire restore before partial writes.

## Merge and production publication

- PR: [#42 — Module 07: Story Bible](https://github.com/shaikirfan129/StoryForge/pull/42), squash merged.
- Merge commit: `eb2f479745d6843a507e06122df2c982474af73d`.
- Post-merge CI [run #129](https://github.com/shaikirfan129/StoryForge/actions/runs/53183508187): **48/48 unit**, **58/58 mobile Chromium**, **6/6 raw-static-host** tests passed; syntax check and production build passed.
- GitHub Pages automatic build/deploy [run #130](https://github.com/shaikirfan129/StoryForge/actions/runs/53183506473): build, deploy and status-report jobs succeeded.
- Initial published URL with cache key `20270102-module07-story-bible-1` was superseded by the audit release documented below. Direct HTTP inspection of the live page was unavailable from this environment.



## Post-acceptance audit and correction

A code audit after PR #42 found a reference-edit round-trip defect: the editor formatter removed an empty middle locator field. For references containing a label, an empty locator and a note, reopening the record could move the note into the locator on the next save.

- Fixed the formatter to preserve all three positional fields, including an empty locator.
- The parser now preserves additional pipe characters in the note field.
- Added a unit regression for an empty locator and a note containing a pipe.
- Added a browser regression that edits and reopens a note-only reference without shifting its fields.
- Added browser acceptance that creates records in and filters each of the 12 sections.
- Added browser verification that deleting a target removes incoming relationship links.
- Bumped the deployed release URL from `20270102-module07-story-bible-1` to `20270102-module07-story-bible-2` so browsers fetch the corrected module.

Audit fix: [PR #43 — Fix Module 07 reference round-tripping](https://github.com/shaikirfan129/StoryForge/pull/43), squash merged as `ef4702c2ca489b4bdafe69d184e26aad756d68c1`.

### PR #43 latest-head acceptance and post-merge verification

- Latest tested PR head: `43e8fadbc0d52f4589c4847bdbb9a08852404908`.
- Latest-head acceptance workflow [run #140](https://github.com/shaikirfan129/StoryForge/actions/runs/53190693257): **48/48 unit**, **59/59 mobile Chromium**, **6/6 raw-static-host** tests passed; `npm run check` and `npm run build` passed.
- Post-merge mainline CI [run #141](https://github.com/shaikirfan129/StoryForge/actions/runs/53190935005): the same **48/48**, **59/59** and **6/6** suites passed; syntax check and production build passed.
- GitHub Pages build/deploy [run #134](https://github.com/shaikirfan129/StoryForge/actions/runs/53190933654): build, deploy and status-report jobs succeeded.
- Published URL: `https://shaikirfan129.github.io/StoryForge/?v=20270102-module07-story-bible-2`. The Pages deployment workflow succeeded; the live page could not be independently opened by the web inspection tool in this session.

## Current mainline verification — 2027-01-02

- Current verified `main` head before this handoff update: `effe7c00986fa20996a19f5ca6ad0662cb9736ac`.
- Latest mainline CI [run #145](https://github.com/shaikirfan129/StoryForge/actions/runs/53191383526), on that exact commit: both `unit-and-build` and `browser` jobs completed successfully. The workflow ran `npm run check`, `npm test`, `npm run build`, `npm run test:browser` and `npm run test:browser:static`.
- Latest GitHub Pages build/deploy [run #138](https://github.com/shaikirfan129/StoryForge/actions/runs/53191381982), on the same commit: build, deploy and status-report jobs all completed successfully.
- Published URL: [https://shaikirfan129.github.io/StoryForge/?v=20270102-module07-story-bible-2](https://shaikirfan129.github.io/StoryForge/?v=20270102-module07-story-bible-2).
- Deployment status is confirmed by the successful Pages workflow. Direct HTTP page inspection was unavailable from the verification environment, so this handoff does not claim an independent live-browser smoke test.

## Next milestone

Module 08 — Vihaan AI Architecture.


## Module 09 integration

Module 09 adds a review-only Vihaan maintenance workspace from the Story Bible screen. Module 07 continues to own canon entries; Module 09 owns manuscript analysis proposals and revision history.

- Manual entry create/update/delete operations in Module 07 now write their entry changes and associated before/after revision records through Module 02 batchWrite.
- Incoming relationship cleanup during deletion is also captured as revision records for the affected entries.
- AI proposals are stored separately in storyBibleProposals; they do not write to the storyBible store until an author explicitly approves.
- Module 09 writes the approved entry, proposal decision and revision record atomically. Newly suggested records remain provisional.
- Module 02 schema v4 adds storyBibleProposals and storyBibleRevisions without changing the Module 07 entry shape.
