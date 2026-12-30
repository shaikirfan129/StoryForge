import { LEGACY_STORAGE_KEYS } from './constants.js';
import { createId } from './idb-utils.js';
import { validateRecord } from './validation.js';

const MIGRATION_KEY = 'legacy-local-storage-v1';
const ENTITY_STORES = ['books', 'series', 'chapters', 'editions', 'storyBible'];

function collectionsFromLegacy(key, parsed) {
  if (Array.isArray(parsed)) {
    const keyStore = ({
      'storyforge.books.v1': 'books',
      'storyforge.series.v1': 'series',
      'storyforge.chapters.v1': 'chapters',
      'storyforge.editions.v1': 'editions',
      'storyforge.storyBible.v1': 'storyBible',
    })[key];
    return key === 'storyforge.library.v1' ? { books: parsed } : (keyStore ? { [keyStore]: parsed } : {});
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const result = {};
  for (const storeName of ENTITY_STORES) {
    const candidate = parsed[storeName] ?? (storeName === 'storyBible' ? parsed.story_bible : undefined);
    if (candidate !== undefined) {
      if (!Array.isArray(candidate)) return null;
      result[storeName] = candidate;
    }
  }
  if (key === 'storyforge.library.v1' && Object.keys(result).length === 0) return null;
  return result;
}

export async function migrateLegacyLocalStorage({
  storage,
  storageRef = globalThis.localStorage,
  keys = LEGACY_STORAGE_KEYS,
  cryptoRef = globalThis.crypto,
} = {}) {
  if (!storage?.getMetadata || !storage?.setMetadata || !storage?.repositories) {
    throw new TypeError('Legacy migration requires the Module 02 storage service.');
  }
  if (!storageRef) {
    return { migrated: false, skipped: 0, imported: {}, recovered: 0, warnings: ['localStorage is unavailable.'] };
  }
  if (await storage.getMetadata(MIGRATION_KEY)) {
    return { migrated: false, alreadyMigrated: true, skipped: 0, imported: {}, recovered: 0, warnings: [] };
  }

  const imported = Object.fromEntries(ENTITY_STORES.map(name => [name, 0]));
  const warnings = [];
  let skipped = 0;
  let recovered = 0;
  const recovery = storage.repository('recovery');

  async function quarantine(legacyKey, payload, reason) {
    await recovery.put({
      id: createId(cryptoRef),
      createdAt: new Date().toISOString(),
      legacyKey,
      reason,
      payload,
    });
    recovered += 1;
    warnings.push(`${legacyKey}: ${reason}`);
  }

  for (const key of keys) {
    let raw;
    try { raw = storageRef.getItem(key); }
    catch (error) {
      await quarantine(key, null, `Could not read localStorage: ${error.message}`);
      continue;
    }
    if (raw === null) continue;

    let parsed;
    try { parsed = JSON.parse(raw); }
    catch (error) {
      await quarantine(key, raw, `Malformed JSON was preserved for recovery: ${error.message}`);
      continue;
    }

    const collections = collectionsFromLegacy(key, parsed);
    if (!collections) {
      await quarantine(key, parsed, 'Legacy value did not match a supported StoryForge collection shape.');
      continue;
    }

    for (const [storeName, records] of Object.entries(collections)) {
      for (const legacyRecord of records) {
        const record = legacyRecord && typeof legacyRecord === 'object' && !Array.isArray(legacyRecord)
          ? { ...legacyRecord }
          : legacyRecord;
        if (record && typeof record === 'object' && (typeof record.id !== 'string' || !record.id.trim())) {
          record.id = createId(cryptoRef);
        }
        const validation = validateRecord(storeName, record);
        if (!validation.valid) {
          await quarantine(key, legacyRecord, validation.errors.join(' '));
          continue;
        }
        const repository = storage.repository(storeName);
        if (await repository.get(record.id)) {
          skipped += 1;
          continue;
        }
        try {
          await repository.put(record);
          imported[storeName] += 1;
        } catch (error) {
          await quarantine(key, legacyRecord, `Could not migrate record: ${error.message}`);
        }
      }
    }
  }

  await storage.setMetadata(MIGRATION_KEY, {
    completedAt: new Date().toISOString(),
    imported,
    skipped,
    recovered,
  });
  return { migrated: true, skipped, imported, recovered, warnings };
}
