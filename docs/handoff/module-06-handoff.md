# Module 06 — Reading and Writing Modes Handoff

**Status:** Accepted and merged — [PR #39](https://github.com/shaikirfan129/StoryForge/pull/39)  
**Branch:** `module-06-reading-writing-modes-rebuild` (squash merged into `main`)  
**Base:** Accepted Module 05 mainline at `221328526dcc8ba1f1593b03ef3cc33a3be2e897`  
**Merge commit:** `b902bcba06759883962e72a91a20711196d4fc9c`

## Delivered

- Added `src/modules/writing/writing-module.js` as the screen owner for the existing `chapters` and `editor` routes.
- Registered the writing module after Library and Edition Management in application bootstrap and exposed it as `runtime.writing`.
- Added an active-book and active-edition scoped chapter list with title search, word totals and persisted order.
- Added a per-chapter Delete action with native confirmation, ownership revalidation, pending-save flush and active-selection cleanup. Deletion is permanent and scoped to the current book/edition.
- Added **Replace chapter from file** inside the open chapter editor for .txt, .md, .markdown, .html, .htm and .odt uploads. It previews the selected file, requires confirmation, flushes pending edits, and replaces the existing record's manuscript in place while preserving its ID, title, order and book/edition links.
- Added explicit chapter creation with a required title, chapter title editing, and move-up/move-down ordering.
- Opened selected chapters in Reading Mode by default; added a separate mobile-friendly plain-text Writing Mode.
- Added Unicode-aware word counting, live word-count feedback and idle autosave.
- Added shell `beforeNavigate` flushing so unsaved manuscript text is persisted before in-app navigation.
- Added a Module 05 edition-change guard that awaits pending Module 06 saves before changing the active-edition preference.
- Saved the active chapter preference independently per book and edition in Module 02 metadata.
- Preserved legacy manuscript fields by writing new edits to canonical `content` and retaining old `text`, `body`, `html` and related fields.
- Made the canonical `content` field authoritative when present, including an intentionally empty string, so clearing a legacy manuscript does not revive its old text on reload.
- Updated existing route regression tests to assert the now-functional chapter and editor screens instead of the former Coming Soon placeholders.
- Added Module 06 specification, this handoff and ADR-015.

## Contracts for follow-on work

- Every new chapter must include both `bookId` and the current `editionId`.
- Module 06 reads and writes only the active book and active edition.
- The active chapter preference is `chapters.active:<bookId>:<editionId>`; it is device-local UI state, not a chapter property.
- Before switching chapters, leaving the editor or changing editions, await `runtime.writing.flushPendingSave()`.
- Module 05's `registerEditionChangeGuard()` is the public contract for edition changes; do not modify `editions.active:<bookId>` directly.
- Story Bible, Notes and Planner remain book-scoped and shared.
- Reading Mode renders escaped text, never raw stored HTML. The current writer is plain text; legacy fields remain stored when content is edited.
- If a canonical `content` string exists, it is authoritative even when empty; legacy fields are only the fallback for records without canonical content.

## Acceptance coverage

- `tests/unit/writing-module.test.js`: Unicode word counting, safe legacy HTML-to-text display, canonical content field precedence (including an explicitly empty value), stable ordering, and edition-change guard save behavior including preservation of legacy text.
- `tests/browser/writing-module.spec.js`: chapter creation, default Reading Mode, immediate navigation flush, reload persistence, active-edition isolation, empty-book picker, idle autosave, persistent chapter reordering, chapter deletion confirmation/scope/selection cleanup, in-place chapter file replacement and unsupported-file rejection, and clearing a legacy manuscript through autosave and reload.
- `tests/unit/writing-module.test.js`: supported text upload parsing, HTML sanitisation, unsupported extension, empty-file and 5 MB limit validation.
- Updated regressions: `tests/browser/foundation.spec.js`, `tests/browser/book-overview.spec.js` and `tests/browser/library.spec.js`.

## Verification

The final PR head `a082c9745efb13eeb4cb9e8e6bf4c2042e2a174a` passed the full acceptance suite in [GitHub Actions run #105](https://github.com/shaikirfan129/StoryForge/actions/runs/53160296759). Both CI jobs completed successfully on that exact commit.

- Unit tests: **40/40 passed**
- Mobile Chromium browser tests: **53/53 passed**
- Static-host browser tests: **5/5 passed**
- `npm run check`: passed
- `npm run build`: passed
- Regression coverage confirms that intentionally clearing a legacy manuscript persists as canonical `content: ""` while preserving the original legacy `text` field for recovery.

## Follow-up — replace the current chapter from file

- Release cache key: `20270102-module06-chapter-file-replace-1`.
- The chapter editor accepts .txt, .md, .markdown, .html, .htm and .odt files up to 5 MB.
- Selecting a file creates a local preview only; it does not modify the chapter.
- Confirming replacement first flushes pending editor text, then revalidates the chapter's book/edition ownership and updates the same record's canonical `content`, word count and updated timestamp.
- Chapter ID, title, order, bookId and editionId are preserved; no additional chapter is created.
- HTML is reduced to plain text with script/style blocks removed. ODT files are unpacked as ZIP archives and text paragraphs/headings are extracted from content.xml; styling, images and page layout are not retained. DOCX and PDF remain unsupported.
- CI covers in-place replacement, cancel/confirm behaviour, existing record identity, sibling preservation, real ODT extraction, malformed archive rejection and unsupported file rejection.

## First-slice boundaries

The editor is plain text, not a rich-text composer. Chapter deletion is implemented as a confirmed permanent deletion; it is not a recoverable archive/trash action. Revision history, import/export, formatting tools, collaboration, scene-level structure and audio remain deferred.

## Post-acceptance startup recovery

After Module 06 was merged, a production startup issue was reported. The entry point cleared the HTML startup watchdog immediately after synchronous shell mounting, even though storage, edition, writing and Book Overview initialization continued asynchronously. A rejected initializer on a deep link could therefore leave the app on its loading screen without a visible error.

- Fix PR: [#40 — Fix async StoryForge startup failures](https://github.com/shaikirfan129/StoryForge/pull/40), merged into `main`.
- Merge commit: `71fb338d4c49f6811cb12dae82b3c0ad3dea5529`.
- Bootstrap exposes `runtime.initialized`, which awaits the required feature-module initialization chain and publishes rejected initialization errors through the shared app state.
- `src/main.js` awaits `runtime.initialized` before clearing the HTML startup watchdog. The watchdog now allows 20 seconds for startup and remains active until initialization succeeds or fails.
- Cache keys refreshed to `20270101-module06-startup-2`.
- Added raw-static-host browser coverage that disables IndexedDB and verifies the app shows the actual recoverable startup error instead of remaining stuck on a deep-linked loading screen.
- PR acceptance [run #112](https://github.com/shaikirfan129/StoryForge/actions/runs/53166060893): 40/40 unit, 53/53 mobile Chromium and 6/6 static-host tests passed; syntax and production build passed.
- Post-merge [run #113](https://github.com/shaikirfan129/StoryForge/actions/runs/53166269296): 40/40 unit, 53/53 mobile Chromium and 6/6 static-host tests passed; syntax and production build passed.

## Follow-up: module contract cache coherence

The production startup screen was then reported with the dependency message from the Writing Modes constructor: “Writing Modes requires Module 02 storage, Module 03 Library and Module 05 Edition Management.”

Inspection of the current source confirmed the expected public methods exist in the storage service, Library module and Edition Management module. The remaining mismatch was the raw-static module cache strategy: the previous startup recovery release versioned the entry point, bootstrap and storage entry, while the four feature-module imports made by bootstrap remained unversioned. A browser could therefore combine the new Module 06 consumer with an older cached Module 05 provider (which predates the edition-change guard contract).

- Fix branch: `fix/module06-module-cache-coherence`.
- Use one cache key, `20270101-module06-startup-3`, for the entry point, bootstrap and all four core module imports.
- Added static-host assertions that verify Library, Book Overview, Edition Management and Writing module URLs use that exact key on a successful startup.
- This is a cache-coherence fix; it does not change the Module 02/03/05 public APIs or manuscript data.
- PR #41 — [Fix mixed cached module contracts at startup](https://github.com/shaikirfan129/StoryForge/pull/41) — merged by squash as `438450f8a8de73fb2854b88171e077648fa3d719`.
- PR acceptance CI [run #117](https://github.com/shaikirfan129/StoryForge/actions/runs/53167335024): 40/40 unit, 53/53 mobile Chromium and 6/6 static-host tests passed; `npm run check` and `npm run build` passed.
- Post-merge CI [run #118](https://github.com/shaikirfan129/StoryForge/actions/runs/53167582531): both jobs succeeded with the same 40/40 unit, 53/53 mobile Chromium and 6/6 static-host results; syntax check and production build passed.
- GitHub Pages automatic build/deploy [run #127](https://github.com/shaikirfan129/StoryForge/actions/runs/53167581412): build, deploy and build-status reporting jobs all succeeded for the merged commit.
- Published cache-busted entry: https://shaikirfan129.github.io/StoryForge/?v=20270101-module06-startup-3. The Pages deploy job succeeded, but direct HTTP inspection of the live page was unavailable from this environment.

## Production publication

- Project Pages address: [https://shaikirfan129.github.io/StoryForge/](https://shaikirfan129.github.io/StoryForge/).
- The current `main` entry point references the module-cache-coherence version `20270101-module06-startup-3`.
- GitHub Pages' automatic build/deploy workflow completed successfully for startup-recovery merge commit `71fb338d4c49f6811cb12dae82b3c0ad3dea5529` in [run #123](https://github.com/shaikirfan129/StoryForge/actions/runs/53166267374), including the deploy job.
- The published page URL is `https://shaikirfan129.github.io/StoryForge/`. Direct HTTP inspection from this environment is unavailable, but the Pages deploy workflow completed successfully.

## Merge record

- PR: [#39 — Module 06: Reading and Writing Modes](https://github.com/shaikirfan129/StoryForge/pull/39)
- Status: **merged** into `main` by squash merge.
- Merge commit: `b902bcba06759883962e72a91a20711196d4fc9c`.
- PR acceptance CI: [run #105](https://github.com/shaikirfan129/StoryForge/actions/runs/53160296759) — all tests and both jobs passed.
- Post-merge CI: [run #106](https://github.com/shaikirfan129/StoryForge/actions/runs/53160464317) passed on the squash merge commit (40/40 unit, 53/53 mobile Chromium, 5/5 static-host, syntax check and build).
- Documentation reconciliation CI: [run #109](https://github.com/shaikirfan129/StoryForge/actions/runs/53160565962) passed after the handoff, specification and README updates.
- Startup recovery PR: [#40](https://github.com/shaikirfan129/StoryForge/pull/40) merged as `71fb338d4c49f6811cb12dae82b3c0ad3dea5529`.
- Next module: **Module 07 — Story Bible**.


## Module 10 saved-session integration

Module 10 subscribes to the Module 06 chapter autosave boundary. Input activity starts or refreshes an in-memory session; only a successful chapter save triggers a saved-text diff and a persisted writingSessions update. Chapter, book or edition changes, deletion and external manuscript replacement close the current session; imported text is not recorded as typed words. The session ledger lives in Module 02 schema v5 and is separate from the current chapter record, so deleting a chapter does not erase historical writing activity.
