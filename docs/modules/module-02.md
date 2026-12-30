# Module 02 — Storage and Data Management

**Status:** Complete and merged — PR [#33](https://github.com/shaikirfan129/StoryForge/pull/33), merge commit `81ddab67b345c29739634ecaa2b03c982e8cf967`  
**Owner:** Shared persistence and local-data services  
**Depends on:** Module 00 — Foundation and mobile UI shell; Module 01 — Core App and Navigation

## Purpose

Module 02 provides the central persistence boundary for every feature module. IndexedDB is the source of truth for structured story data. Feature modules must use the shared repositories and backup/migration services; they must not open the application database or create competing persistence layers directly.

## Responsibilities

- Own the versioned IndexedDB schema and database lifecycle.
- Provide repositories for books, series, chapters, editions and Story Bible records.
- Validate shared entity contracts without discarding module-owned fields.
- Preserve data across page reloads and compatible application updates.
- Migrate supported legacy `localStorage` formats without destructively deleting the source values.
- Quarantine malformed or incomplete legacy values for recovery.
- Export and restore a versioned JSON backup.
- Detect duplicate IDs on restore and remap IDs and relationships by default.
- Keep API credentials in a separate encrypted local vault, outside story backups.
- Expose shared services through the Module 01 runtime.

## Architecture and public contract

The implementation lives under `src/storage/`:

- `constants.js`: database, store and backup identifiers.
- `database.js`: IndexedDB open/upgrade lifecycle and indexes.
- `repository.js`: validated CRUD repository contract.
- `storage-service.js`: lazy database provider, repositories and metadata access.
- `validation.js`: entity and backup envelope validation.
- `migration.js`: non-destructive legacy localStorage migration and quarantine.
- `backup.js`: versioned export/import and relationship-aware duplicate handling.
- `api-key-vault.js`: separate AES-GCM encrypted credential database.
- `index.js`: stable public exports for other modules.

The Module 01 runtime exposes `runtime.storage` and `runtime.apiKeys`. The repository service is lazy when used directly. During app bootstrap, the runtime starts the idempotent legacy migration as a non-blocking promise exposed as `runtime.migration`; feature modules that immediately read imported data should await it. The credential vault remains lazy until a key is accessed. The services may also be created directly for isolated tests or tools:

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

Additional properties are preserved. Later feature modules own their domain-specific fields and should document them in their own module specifications.

## Database and schema versioning

The application database is `storyforge-data`, schema version **1**. It contains entity stores plus `recovery` and `metadata`. Indexes support series and book relationships and update-time queries.

Schema changes must increment `DATABASE_VERSION` and add an explicit, forward-only `onupgradeneeded` migration. Never delete or recreate an existing store to make a schema change. New migrations must be covered by an upgrade test using a prior-version database fixture.

The credential vault is separate (`storyforge-secrets`). Its version is managed independently from story data.

## Legacy migration and recovery

The initial migration recognizes these legacy keys:

- `storyforge.library.v1` — an object containing one or more supported entity arrays; an array value is treated as a legacy books collection.
- `storyforge.books.v1`
- `storyforge.series.v1`
- `storyforge.chapters.v1`
- `storyforge.editions.v1`
- `storyforge.storyBible.v1`

The individual entity keys may contain JSON arrays. Migration is idempotent through a database metadata marker. Existing IDs are not overwritten. The original localStorage values are deliberately retained; cleanup is a separate future decision after backup/recovery confidence is established.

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
    "storyBible": []
  }
}
```

Backups include story entities only. They exclude recovery payloads, internal metadata, API keys and vault encryption material.

Import validates the envelope and every record before writing. Writes for all five entity stores occur in one IndexedDB read/write transaction. Duplicate IDs are handled by the `duplicateIds` option:
- `remap` (default): assign a new ID and rewrite known references such as `seriesId` and `bookId`.
- `skip`: retain the existing record and skip the incoming record with the colliding ID.
- `overwrite`: replace the existing record with the imported record.

Duplicate IDs inside a single backup are rejected because their references are ambiguous. Missing referenced books or series abort the restore transaction; no partial writes are committed.

## API-key vault and security boundary

The vault stores OpenRouter or other provider credentials in a separate IndexedDB database. Web Crypto AES-GCM encrypts each value with a non-extractable AES-256 key stored as a CryptoKey in the vault database. The stored credential record contains the provider ID, random IV, ciphertext and update time; the plaintext key is returned only to the caller that requests it.

This is local browser-side encryption, not a promise of protection against malicious scripts executing on the same origin, browser-profile compromise, device compromise or userland debugging. Keep the key out of logs, ordinary data records, JSON backups and source control. Stronger platform-backed Android Keystore integration remains deferred until the Capacitor phase.

## Completion criteria

- [x] IndexedDB repositories persist supported records through reloads.
- [x] Entity validation and schema version contract are covered by tests.
- [x] Legacy migration is idempotent and leaves original localStorage values intact.
- [x] Malformed and incomplete legacy records are recoverable from the recovery store.
- [x] Versioned JSON exports include all five entity collections and exclude secrets.
- [x] Restore handles duplicate IDs and rewrites record relationships.
- [x] Invalid imports fail before writes; valid imports commit atomically.
- [x] API keys are encrypted in the separate vault and can be saved, read and removed.
- [x] Module 01 exposes the single shared storage and credential services.
- [x] Latest-head PR CI run #44 (`52855421180`) passed: 28 unit tests, 23 mobile Chromium browser tests, 3 static-host tests, syntax checks and production build.

## Boundaries

Module 02 does not implement book/series screens, manuscript editing, Story Bible authoring UI, conflict-free multi-device sync, cloud backups, encryption of all manuscript data, background sync, service-worker caching, Capacitor or Android Keystore. Modules 03–07 consume the public storage contract to build feature workflows.


## Merge and verification record

- PR: [#33 — Module 02: Storage and Data Management](https://github.com/shaikirfan129/StoryForge/pull/33)
- Tested PR head: `d8ca6ec01c0d040bb0c897d116f2535c829bb9d6`
- Squash merge commit: `81ddab67b345c29739634ecaa2b03c982e8cf967`
- Latest-head CI run #44 (`52855421180`): both jobs succeeded. `unit-and-build` passed syntax checks, 28 unit tests and production build. `browser` passed 23 mobile Chromium tests and 3 static-host tests.
- A separate post-merge push run was not returned by the workflow lookup when this record was written.
