# StoryForge Architecture Decisions

## ADR-001 — Browser-first PWA

Use a mobile-first Progressive Web App as the first delivery target. Keep browser development and deployment simple. Defer Capacitor packaging until web feature development is complete and the application is stable.

## ADR-002 — JavaScript ES modules

Use native JavaScript ES modules with Vite for local development and production bundling. Avoid introducing a framework unless a concrete requirement justifies it.

## ADR-003 — Persistence boundary

IndexedDB is the source of truth for structured application data. Modules must access persistence through Module 02 repositories/services, not directly from UI components. Legacy localStorage and previous IndexedDB migration is a Module 02 responsibility.

## ADR-004 — AI boundary

OpenRouter is the initial AI provider direction. Provider credentials remain local and are not committed to source control or included in ordinary book exports. AI provider orchestration belongs to Module 08; AI conversations and user-facing interaction belong to Module 16.

## ADR-005 — Module ownership

Each module owns its UI and business rules and exposes documented interfaces. Cross-module access must use public services, events or contracts. No module may reach into another module's private implementation.

## ADR-006 — Verification before integration

Every module must pass its own unit and browser acceptance tests plus the full regression suite before being treated as complete. A module is not ready merely because it builds.

## ADR-007 — Incremental replacement

Do not remove or relocate a legacy implementation until its replacement is implemented, verified and all imports/references have been updated. In this clean rebuild, no legacy runtime is being carried forward from the old main tree.

## ADR-008 — Mobile shell begins in Module 00

Module 00 establishes the initial visual shell: a phone-first application frame, four primary bottom tabs, detail-screen navigation and Coming Soon placeholders. Module 01 must extend this baseline with the production routing/module-registration contract, global state and lifecycle rather than rebuilding a competing shell. This gives every later feature a stable destination without pulling storage or feature logic into the foundation.

## ADR-009 — Black and electric-blue visual system

Use near-black surfaces, electric-blue/cyan accents, restrained glow effects and high-contrast text throughout the mobile PWA. Keep controls touch-friendly, use safe-area insets for bottom navigation and respect reduced-motion preferences.


## ADR-010 — Central module registry, navigation and application state

Module 01 provides one runtime per mounted app root. Feature modules register route descriptors and screen renderers through the shared module registry. Route ownership and explicit screen ownership prevent duplicate routes and conflicting screen replacement. One navigation controller owns primary-tab navigation, detail history and URL fragments. One observable app-state store owns route, loading/error status and lifecycle state. The shell renders the screens and recovery states; feature modules do not create competing routers or app-wide stores.


## ADR-011 — Module 02 persistence and credential boundaries

Use one versioned IndexedDB database as the source of truth for structured story entities. Feature modules consume shared repositories through the Module 01 runtime. Version 2 upgrades the earlier single-store `records/library` schema without deleting that source store, migrates nested book chapters/editions/Story Bible into the new entity stores, and preserves legacy source data for recovery. Interrupted migrations use deterministic IDs to avoid duplicates on retry. Backup files use an explicitly versioned JSON envelope and never include credentials. Restore validates before writing and commits entity stores transactionally, remapping colliding IDs and known relationships by default.

Provider API keys use a separate local database and Web Crypto AES-GCM encryption. The previous browser-side OpenRouter key is migrated into the encrypted vault, read-back verified, and only then removed from the old plaintext store. Browser-side encryption does not protect against malicious same-origin scripts or a compromised browser profile; native Android Keystore support remains deferred to the later Capacitor phase.


## ADR-012 — Library ownership and non-destructive deletion

Module 03 owns book/series collection metadata and Library navigation, while manuscript chapters, editions and Story Bible records remain in their own Module 02 repositories and later feature modules. Book metadata edits must merge into the existing record to preserve properties owned by other modules. Removing a book from the visible Library is a soft delete to Trash; restoring it must not rewrite its related data. Deleting a series detaches its books in one IndexedDB read/write transaction and never cascades into book or manuscript deletion. A permanent book purge is deferred until all future book-linked stores can participate in one audited operation.


## ADR-013 — Central book overview and progress derivation

Module 04 owns the central `book-overview` screen and consumes the active-book contract from Module 03. It aggregates book/chapter/edition/Story Bible repository records for the selected `bookId`; it does not duplicate or edit those records. The last-selected book ID is a Module 02 metadata preference (`library.activeBookId`), not a property on the book entity.

Writing progress is a transparent chapter-coverage measure: chapters with non-zero saved or derived manuscript word counts divided by total saved chapters. It is not overall book completion and does not assume a target word count. Recent activity is derived from valid record timestamps; actual writing-session history remains owned by Module 10. Notes and planner remain navigational links until Modules 11 and 12 are implemented.


## ADR-014 — Edition ownership and manuscript isolation

Module 05 owns edition metadata and the active-edition contract. Every chapter is associated with both its book and one edition. Switching editions changes only a per-book active-edition preference; it must not copy, merge or rewrite another edition's manuscript. The book's defaultEditionId is included in backups, while the last active edition is stored in Module 02 metadata under editions.active:<bookId>. Legacy chapters without an editionId are atomically assigned to the default Standard Edition during edition setup; existing edition assignments remain unchanged. Story Bible, Notes and Planner are shared at book level unless a future, explicitly migrated feature introduces edition scope. Backup restore remaps edition references and rejects cross-book edition relationships.

## ADR-015 — Chapter ownership and safe editor transitions

Module 06 owns chapter list and manuscript editing on the existing `chapters` and `editor` routes. It reads the selected book through Module 03 and the active edition through Module 05; every chapter remains scoped by both `bookId` and `editionId`. Module 06 must flush its pending save buffer before an in-app route transition or an edition change. Module 05 exposes an edition-change guard for this purpose, and the shared application shell awaits module `beforeNavigate` hooks before changing routes. New and edited plain-text manuscript content is written to the canonical `content` field; legacy `text`, `body`, `html` and related fields remain available rather than being overwritten during the initial editor migration. Reading Mode renders chapter content as escaped text, never as raw stored HTML.

## ADR-016 — Startup completion follows module initialization

The HTML entry point must not declare startup complete when only the synchronous application shell has mounted. Bootstrap exposes one `runtime.initialized` promise that waits for Library, Edition Management, Writing Modes and Book Overview initialization. The entry point awaits that promise before clearing its HTML-level startup watchdog. If any required initializer rejects, bootstrap publishes the error to the central app-state store and rethrows it so the startup screen can show a recoverable diagnostic rather than leaving a deep-linked route stuck in a loading state. Successful initialization does not override the shell's ready-state lifecycle; the shared shell remains the owner of normal status transitions. The raw-static-host suite verifies an IndexedDB-unavailable startup failure.

## ADR-017 — Cache-coherent cross-module contracts

In the raw-static PWA, JavaScript modules are imported by URL and the browser may retain each module independently. When a module contract changes, versioning only the HTML entry point and bootstrap is insufficient: a new consumer can otherwise execute against an older cached provider. Every core module imported by bootstrap must receive the same release cache key when a cross-module contract or startup dependency changes. The static-host acceptance test must assert that Library, Book Overview, Edition Management and Writing module URLs carry the current key and that the application reaches its ready state.

## ADR-018 — Book-scoped Story Bible canon and links

Module 07 owns the Story Bible entry contract on the existing Module 02 `storyBible` store. Each entry belongs to one book, not one edition, and is classified in the fixed 12-section taxonomy. Entries carry structured fields, tags, a canon state, typed links to other Story Bible entries, source references, evidence notes, and creation/update timestamps. Module 07 validates these fields before using the Module 02 repository. Relationships must resolve to another entry in the same book and may not target the entry itself.

Story Bible is part of the existing versioned JSON backup envelope. When restore remaps duplicate Story Bible IDs, it must remap relationship target IDs using the same ID map and validate that all targets exist within the same restored book. Invalid relationships abort the existing atomic restore rather than creating broken or cross-book canon links. This requires no database schema bump.

## ADR-019 — Central Vihaan AI architecture and provider boundary

Module 08 owns a single AI service graph: Vihaan is the author-facing facade; SFIE and the Context Manager retrieve book-scoped story material; Prompt Manager constructs task messages; Forge owns request validation, token budgets, concurrency, cancellation, fallback and stream lifecycle; Model Manager owns provider model discovery and selection; provider adapters own all provider-specific transport and credential access. The first adapter is OpenRouter. Future providers implement the same adapter contract and are registered through the shared architecture.

The Module 02 encrypted API-key vault remains the only source of provider credentials. Model selections and public model catalogue metadata may be stored through Module 02 metadata. Module 08 does not store prompts or completions as conversation history: Module 16 owns conversation persistence and the chat UI. AI bootstrap is lazy and must not make network requests before an explicit user request or model-catalogue refresh. Feature modules must use the runtime's shared Vihaan/Forge services instead of implementing provider HTTP requests independently.


## ADR-020 — Author-governed Story Bible maintenance

Module 09 analyses one selected chapter against the current book-scoped Story Bible through the shared Module 08 Vihaan pipeline. The AI response is untrusted proposal data, never a direct canon write. Every saved proposal must include at least one exact, contiguous excerpt verifiable against the selected manuscript. The application records source chapter/edition provenance, manuscript fingerprint and the target canon snapshot. Before approval, it revalidates the source text, edition, evidence and target snapshot; changes mark the proposal stale and require new analysis. Approval also requires an explicit author confirmation at the service boundary. New AI-created entries are provisional. A rejected or confirmed continuity finding does not modify canon.

## ADR-021 — Atomic canon audit and reversible revisions

The Story Bible entry store remains the live canon source. Module 02 schema v4 adds separate proposal and revision stores so suggestions are not conflated with canon. Module 02 exposes a validated batchWrite operation that commits the Story Bible entry, proposal decision and before/after revision snapshot in one IndexedDB read/write transaction. Module 07 manual create/update/delete and relationship-cleanup operations write the same revision ledger. A reversal is an additional reverted revision event, not history deletion. Revert is allowed only when the live record matches the revision's after snapshot, preventing an older snapshot from overwriting a later author edit. Proposal and revision records are included in story backups and their IDs and evidence references are remapped on restore.


## ADR-022 — Manuscript-derived word counts and saved-session activity

Module 10 treats saved manuscript text as the source of truth for current chapter, active-edition and edition word counts. Cached chapter word-count fields are not authoritative because they can become stale after editing, importing or deleting text. Historical writing activity is stored separately in the Module 02 writingSessions store: each session records successful saved-text insertions/deletions, net change, duration, chapter/book/edition provenance and a completion/interruption state. The Module 06 autosave boundary is the only source of writing-session word deltas; imported/replaced manuscripts are not reported as typed text. Current manuscript totals therefore recalculate after chapter deletion while historical sessions remain. Module 02 schema v5 adds the indexed store and includes session references in backup/restore remapping.


## ADR-023 — Shared manuscript context and safe Module 09 refresh

Module 06 owns canonical manuscript-to-plain-text conversion. AI context construction and Module 09 evidence/fingerprint verification must call the same `getChapterContextText()` helper so that HTML boundaries, legacy fields, entities and whitespace are normalized identically. Module 09 treats AI payloads as untrusted: contradiction and continuity-error findings cannot carry structured canon changes; canon edits require a distinct new-entry or update-entry proposal. All proposals from one analysis are written in one Module 02 `batchWrite` transaction.

Module 09 refreshes its active-edition chapter list when the author enters or returns to the maintenance route after working in Chapters or Editions. It observes the central Module 01 application route state rather than Module 06's general editor notifications, avoiding unrelated rerenders while preserving fresh workspace data. The audit does not add a cross-tab compare-and-swap or collaborative editing guarantee.


## ADR-024 — Event-timestamped writing activity

Module 10's current manuscript totals remain derived from saved chapter text. Historical daily/weekly writing activity is derived from the saved word deltas produced by Module 06 autosaves. A writing session can span multiple local calendar days or weeks, so each non-zero saved word delta is retained in the session's optional `activityEntries` array with its own timestamp, words added and words removed. Daily/weekly aggregation buckets these entries by their saved-edit timestamps rather than the session's start time. Older v5 session records without event entries remain valid and use their original `startedAt` attribution, preserving backwards compatibility without inventing historical per-edit data. The event array is part of the existing writingSessions record and therefore follows the existing backup/restore path; no IndexedDB object-store migration is required.


## ADR-025 — Dedicated, book-aware Notes Management

Module 11 owns a dedicated `notes` repository rather than storing new notes inside book metadata or manuscript chapters. Notes are either general (no book relationship and no story links) or book-level, and are shared by all editions of that book. Each note has one of five categories (General, Character, Location, Plot idea or Research), tags, pin state, deterministic insertion order and optional typed links to chapters or Story Bible entries. Link targets must exist and belong to the same book as the note; links store stable IDs rather than titles.

Module 02 schema v6 adds an indexed notes store and includes it in JSON backups. Restore remaps book, chapter, Story Bible and note IDs, then validates that every linked target belongs to the restored note's book. The Notes module can migrate pre-existing `book.notes` arrays once into this canonical store without deleting the original source field.
