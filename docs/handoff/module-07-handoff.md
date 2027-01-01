# Module 07 — Story Bible Handoff

**Status:** Implementation in progress  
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

All bootstrap-loaded core modules, the entry point and stylesheet use the release cache key \`20270102-module07-story-bible-1\`. The static-host suite asserts the Story Bible module URL carries the same key.

## Verification and merge record

Pending latest-head CI. Do not merge until all of these pass on the latest PR head:
- \`npm run check\`
- \`npm test\`
- \`npm run test:browser\`
- \`npm run test:browser:static\`
- \`npm run build\`

Record exact test counts, workflow URLs, PR head, squash merge SHA and Pages deployment run after verification.

## Next milestone

Module 08 — Vihaan AI Architecture, after Module 07 is accepted.
