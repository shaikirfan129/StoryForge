# Module 02 — Storage and Data Management Handoff

**Status:** Accepted and merged — PRs [#33](https://github.com/shaikirfan129/StoryForge/pull/33) and [#34](https://github.com/shaikirfan129/StoryForge/pull/34)  
**Implementation branch:** `module-02-storage-mainline` (merged)  
**Compatibility audit branch:** `fix/module-02-legacy-compatibility` (merged)  
**Base:** `main` at Module 01 audited merge `e1ca372f67f3d5958cb39729424df06678ce2d14`  
**Initial merge:** `81ddab67b345c29739634ecaa2b03c982e8cf967`  
**Final compatibility merge:** `68dc627a3a3d67181c0151a3557f53898aa8783b`

## Delivered in this implementation branch

- Version 5 IndexedDB schema with books, series, chapters, editions, Story Bible entries, Story Bible proposal/revision stores, writing-session history, recovery and metadata. The previous single `records` store is preserved when upgrading the old database.
- Validated repository interface for get, getAll, put, delete and count, plus `storage.batchWrite({ puts, deletes })` for multi-store atomic updates.
- Lazy shared storage service exposed as `runtime.storage` by Module 01 bootstrap.
- Non-destructive, idempotent migration of documented localStorage data and the old IndexedDB `records/library` entry; automatically started during bootstrap and exposed as `runtime.migration`.
- Migration normalizes the previous nested book format into separate chapter, edition and Story Bible records; missing IDs are deterministic so interrupted migrations can retry without duplicates.
- Recovery quarantine for malformed JSON, unsupported payloads, invalid records and failed record writes.
- Versioned JSON backup export and validated transactional restore.
- Duplicate-ID policies: remap (default), skip and overwrite.
- Relationship remapping for book-to-series and chapter/edition/Story Bible-to-book references, plus Module 09 source-chapter, canon-target, proposal/revision IDs and evidence/snapshot links.
- Module 10 writing-session storage and backup restore remapping for session book, edition and chapter references.
- Separate API-key vault using Web Crypto AES-GCM and a non-extractable AES-256 CryptoKey. The old `storyforge-secure-settings` OpenRouter key is encrypted, read-back verified and then removed from the old plaintext record; failed or conflicting migrations preserve the source.
- Cross-tab-safe API-key encryption-key initialization.
- Unit validation tests and mobile Chromium browser tests for reload persistence, migration, recovery, import/export and vault separation.

## Public contract

Feature modules should use `runtime.storage.repository(name)` or the documented `createStorageService()` factory and the public repository methods. Supported repository names are `books`, `series`, `chapters`, `editions`, `storyBible`, `storyBibleProposals`, `storyBibleRevisions`, `writingSessions` and `recovery`.

Use `createBackupService(storage)` for export and restore. Use `migrateLegacyLocalStorage({ storage })` once during application startup or an explicitly controlled migration step. Use `runtime.apiKeys` or `createApiKeyVault()` for provider credentials. Await `runtime.apiKeyMigration` when a feature needs to know whether the prior device key has migrated. Do not put secrets into entity records or story backups.

## Module 09 storage extension

- Schema v4 adds `storyBibleProposals` and `storyBibleRevisions` without deleting or recreating existing stores.
- `batchWrite` checks the complete operation set and validates every record before enqueuing puts/deletes inside one IndexedDB read/write transaction.
- Versioned story backups include proposal/revision stores. Duplicate-ID restore remaps proposal source chapters, target canon entries, related proposal/revision references, evidence links and before/after snapshots.
- `tests/browser/storage.spec.js` covers the schema version, all Module 09 stores, and that invalid multi-store batches leave existing data unchanged.

## Verification status

Automated tests are authored in:
- `tests/unit/storage-validation.test.js`
- `tests/browser/storage.spec.js`

The initial acceptance target is:
```bash
npm install
npm run check
npm test
npm run test:browser
npm run test:browser:static
npm run build
```

Final compatibility PR CI is verified in run #50 (`52899636765`): 28/28 unit tests passed, 28/28 mobile Chromium browser tests passed and 3/3 static-host tests passed. Syntax checks and the production build also passed. Both CI jobs succeeded on the latest PR head before merge.

## Known security and recovery boundaries

Web Crypto protects stored credential values at rest against casual inspection of the secrets store. It does not protect against malicious same-origin script execution or a compromised browser profile. Story data migration supports the documented legacy localStorage collection shapes and the former `records/library` IndexedDB envelope; unknown formats are preserved in the recovery queue rather than guessed or overwritten. Original story localStorage keys and the previous `records` object store are not deleted. The previous plaintext OpenRouter record is removed only after the encrypted copy has been read back and verified; on conflict or failure it remains untouched.

## Next module

Modules 03–10 consume the shared storage service. Module 10 uses the v5 `writingSessions` ledger and backup relationship remapping for book, edition and chapter provenance. The next planned milestone is Module 11 — Planning and Productivity.


## Final merge record

- Initial implementation PR #33: https://github.com/shaikirfan129/StoryForge/pull/33 (merge `81ddab67b345c29739634ecaa2b03c982e8cf967`).
- Compatibility audit PR #34: https://github.com/shaikirfan129/StoryForge/pull/34.
- Tested compatibility PR head: `275ce95aaf384a65cb6e35be499ec4d911c297a2`.
- Final compatibility merge: `68dc627a3a3d67181c0151a3557f53898aa8783b`.
- Latest-head CI run #50 (`52899636765`): both jobs succeeded; 28 unit, 28 mobile browser and 3 static-host tests passed; syntax checks and production build passed.


## Module 10 storage extension

- Schema v5 adds the indexed `writingSessions` store without changing existing records or removing the legacy `records` store.
- Writing sessions are included in `BACKUP_STORES`; duplicate-ID restore remaps each session's `bookId`, `editionId` and `chapterId` to the restored entities.
- `tests/browser/storage.spec.js` exercises schema v5 and restores a session into a database with colliding book, edition, chapter and session IDs.
