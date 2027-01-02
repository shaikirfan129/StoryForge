# Module 02 — Storage and Data Management

**Status:** Complete and merged — PRs [#33](https://github.com/shaikirfan129/StoryForge/pull/33) and [#34](https://github.com/shaikirfan129/StoryForge/pull/34); final compatibility merge `68dc627a3a3d67181c0151a3557f53898aa8783b`  
**Owner:** Shared persistence and local-data services  
**Depends on:** Module 00 — Foundation and mobile UI shell; Module 01 — Core App and Navigation

## Purpose

Module 02 provides the central persistence boundary for every feature module. IndexedDB is the source of truth for structured story data. Feature modules must use the shared repositories and backup/migration services; they must not open the application database or create competing persistence layers directly.

## Responsibilities

- Own the versioned IndexedDB schema and database lifecycle.
- Provide repositories for books, series, chapters, editions, Story Bible entries, AI review proposals, canon revisions, writing-session history and Notes.
- Validate shared entity contracts without discarding module-owned fields.
- Preserve data across page reloads and compatible application updates.
- Migrate supported legacy `localStorage` formats without destructively deleting the source values.
- Quarantine malformed or incomplete legacy values for recovery.
- Export and restore a versioned JSON backup.
- Detect duplicate IDs on restore and remap IDs and relationships by default.
- Provide validated multi-store atomic batch writes for workflows that update canon and its audit history together.
- Keep API credentials in a separate encrypted local vault, outside story backups.
- Expose shared services through the Module 01 runtime.

## Architecture and public contract

The implementation lives under `src/storage/`:

- `constants.js`: database, store and backup identifiers.
- `database.js`: IndexedDB open/upgrade lifecycle and indexes.
- `repository.js`: validated CRUD repository contract.
- `storage-service.js`: lazy database provider, repositories, metadata access and validated `batchWrite({ puts, deletes })` transactions.
- `validation.js`: entity and backup envelope validation.
- `migration.js`: non-destructive legacy localStorage and previous IndexedDB library migration, nested record normalization and recovery quarantine.
- `backup.js`: versioned export/import and relationship-aware duplicate handling.
- `api-key-vault.js`: separate AES-GCM encrypted credential database, concurrent-safe key creation and migration from the previous browser credential store.
- `index.js`: stable public exports for other modules.

The Module 01 runtime exposes `runtime.storage`, `runtime.apiKeys`, `runtime.migration` and `runtime.apiKeyMigration`. During app bootstrap, the idempotent story-data migration and the previous API-key migration start as non-blocking promises; feature modules that immediately read imported data should await `runtime.migration`. The credential vault itself remains lazy until a key is accessed. The services may also be created directly for isolated tests or tools:

```js
import {
  createStorageService,
  createBackupService,
  migrateLegacyLocalStorage,
  createApiKeyVault,
} from './storage/index.js';

const storage = createStorageService();
const books = storage.repository('books');
await books.put({ id: 'book-1', title: 'Untitled book' });

const backups = createBackupService(storage);
const backup = await backups.exportBackup();

const apiKeys = createApiKeyVault();
await apiKeys.save('openrouter', userSuppliedKey);
```

Entity records use a stable string `id`. The shared minimum fields are:
- `books`: `id`, `title`; optional `seriesId`.
- `series`: `id`, `title`.
- `chapters`: `id`, `bookId`, `title`.
- `editions`: `id`, `bookId`, `title`.
- `storyBible`: `id`, `bookId`.
- `storyBibleProposals`: `id`, `bookId`, `sourceChapterId`, `kind`, `title`, `status`.
- `storyBibleRevisions`: `id`, `bookId`, `targetEntryId`, `action`.
- `notes`: `id`, `title`, `scope`, `type`; book-level notes include `bookId`, tags, pin/order metadata and stable chapter/Story Bible links.

Additional properties are preserved. Later feature modules own their domain-specific fields and should document them in their own module specifications.

## Database and schema versioning

The application database is `storyforge-data`, schema version **6**. It contains books, series, chapters, editions, Story Bible entries, Story Bible maintenance proposals/revisions, writing sessions, notes, `recovery` and `metadata`. Indexes support book, edition, proposal status, source-chapter, target-entry, session start time/status, note scope/category/pin state and update-time queries. Version 2 upgraded the previous StoryForge schema, which used a single `records` object store; version 4 added the two Module 09 stores, version 5 added `writingSessions`, and version 6 adds the indexed `notes` store without deleting or recreating existing stores. The upgrade deliberately preserves `records` for compatibility.

Schema changes must increment `DATABASE_VERSION` and add an explicit, forward-only `onupgradeneeded` migration. Never delete or recreate an existing store to make a schema change. New migrations must be covered by an upgrade test using a prior-version database fixture.

The credential vault is separate (`storyforge-secrets`). Its version is managed independently from story data.

## Legacy migration and recovery

The migration recognizes these legacy localStorage keys and the previous IndexedDB library record:

- `storyforge.library.v1` — an object containing one or more supported entity arrays; an array value is treated as a legacy books collection.
- `storyforge.books.v1`
- `storyforge.series.v1`
- `storyforge.chapters.v1`
- `storyforge.editions.v1`
- `storyforge.storyBible.v1`

It also reads the previous `storyforge-data` database's `records` store at key `library`, where the old app stored `{ version: 1, updatedAt, data: { books } }`. The old localStorage mirror is `storyforge.library.v1`, with its sync timestamp in `storyforge.library.updated-at.v1`. When both old copies are valid, the migration uses the same timestamp preference as the previous app loader. The original library source values and old `records` store are retained.

The individual entity keys may contain JSON arrays. Previous book records may embed `chapters`, `editions` and a `bible` object. Migration normalizes those nested values into the new chapter, edition and Story Bible repositories while preserving remaining book fields (including notes and planner data). Missing legacy IDs are derived deterministically so an interrupted migration can safely retry without multiplying records. Migration is idempotent through a database metadata marker. Existing IDs are not overwritten. The original localStorage values and previous IndexedDB `records` store are deliberately retained.

Malformed JSON, unsupported collection shapes, invalid records and per-record write failures are copied into the `recovery` store with the source key, payload and reason. The source key remains untouched. This gives a later recovery UI a durable queue to inspect.

## Backup and restore

The backup envelope is:

```json
{
  "format": "storyforge-backup",
  "version": 1,
  "exportedAt": "ISO-8601 timestamp",
  "data": {
    "books": [],
    "series": [],
    "chapters": [],
    "editions": [],
    "storyBible": [],
    "storyBibleProposals": [],
    "storyBibleRevisions": [],
    "writingSessions": [],
    "notes": []
  }
}
```

Backups include story entities only. They exclude recovery payloads, internal metadata, API keys and vault encryption material.

Import validates the envelope and every record before writing. Writes for all nine entity stores occur in one IndexedDB read/write transaction. Duplicate IDs are handled by the `duplicateIds` option:
- `remap` (default): assign a new ID and rewrite known references such as `seriesId` and `bookId`.
- `skip`: retain the existing record and skip the incoming record with the colliding ID.
- `overwrite`: replace the existing record with the imported record.

Duplicate IDs inside a single backup are rejected because their references are ambiguous. Missing referenced books or series abort the restore transaction; no partial writes are committed. Story Bible relationships are typed references between entries in the same book; restore remaps their target IDs when duplicate Story Bible records are remapped and rejects missing, self or cross-book targets before committing. Module 09 proposal and revision records are included in the same backup envelope; restore remaps their source chapter, target canon, proposal and revision IDs, including evidence references and before/after snapshots. Module 10 writing-session history is also included; restore remaps each session's book, edition and chapter references. Module 11 notes are included; restore remaps note book IDs and typed chapter/Story Bible links, then rejects missing or cross-book targets before committing.

## API-key vault and security boundary

The vault stores OpenRouter or other provider credentials in a separate IndexedDB database. It also migrates the previous OpenRouter key from `storyforge-secure-settings` / `secrets` / `openrouter_api_key`. After encrypting and reading the key back successfully, the old plaintext record is removed. If migration conflicts or fails, the old value is left intact. Web Crypto AES-GCM encrypts each value with a non-extractable AES-256 key stored as a CryptoKey in the vault database. The stored credential record contains the provider ID, random IV, ciphertext and update time; the plaintext key is returned only to the caller that requests it.

This is local browser-side encryption, not a promise of protection against malicious scripts executing on the same origin, browser-profile compromise, device compromise or userland debugging. Keep the key out of logs, ordinary data records, JSON backups and source control. Stronger platform-backed Android Keystore integration remains deferred until the Capacitor phase.

## Completion criteria

- [x] IndexedDB repositories persist supported records through reloads.
- [x] Entity validation and schema version contract are covered by tests.
- [x] Legacy migration is idempotent, preserves original localStorage and the previous `records` store, and normalizes nested chapters, editions and Story Bible data.
- [x] Malformed and incomplete legacy records are recoverable from the recovery store.
- [x] Versioned JSON exports include the nine story, audit, activity and notes entity collections and exclude secrets.
- [x] Restore handles duplicate IDs and rewrites record, proposal, snapshot and revision relationships.
- [x] Invalid imports fail before writes; valid imports commit atomically.
- [x] `batchWrite` validates every operation before opening one read/write transaction, so Story Bible approval and its revision audit can be committed together.
- [x] Writing sessions are a separate indexed collection, included in backups, with book/edition/chapter relationship remapping.
- [x] API keys are encrypted in the separate vault, can be saved/read/removed, and the previous plaintext OpenRouter key is migrated and verified before legacy cleanup.
- [x] Module 01 exposes the single shared storage and credential services.
- [x] Latest-head compatibility PR CI run #50 (`52899636765`) passed: 28 unit tests, 28 mobile Chromium browser tests, 3 static-host tests, syntax checks and production build.

## Boundaries

Module 02 does not implement book/series screens, manuscript editing, Story Bible authoring UI, Notes authoring UI, conflict-free multi-device sync, cloud backups, encryption of all manuscript data, background sync, service-worker caching, Capacitor or Android Keystore. Modules 03–11 consume the public storage contract to build feature workflows.


## Merge and verification record

- Initial implementation PR: [#33 — Module 02: Storage and Data Management](https://github.com/shaikirfan129/StoryForge/pull/33), merged as `81ddab67b345c29739634ecaa2b03c982e8cf967`.
- Compatibility audit PR: [#34 — Fix Module 02 legacy database and API-key migration](https://github.com/shaikirfan129/StoryForge/pull/34), merged as `68dc627a3a3d67181c0151a3557f53898aa8783b`.
- Tested compatibility PR head: `275ce95aaf384a65cb6e35be499ec4d911c297a2`.
- Latest-head CI run #50 (`52899636765`): both jobs succeeded. `unit-and-build` passed syntax checks, 28 unit tests and production build. `browser` passed 28 mobile Chromium tests and 3 static-host tests.
