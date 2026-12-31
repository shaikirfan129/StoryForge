import { LEGACY_STORAGE_KEYS } from './constants.js';
import { requestToPromise, transactionToPromise } from './idb-utils.js';
import { validateRecord } from './validation.js';

const MIGRATION_KEY = 'legacy-data-v2';
const LEGACY_LIBRARY_KEY = 'storyforge.library.v1';
const LEGACY_LIBRARY_UPDATED_AT_KEY = 'storyforge.library.updated-at.v1';
const LEGACY_LIBRARY_RECORD_KEY = 'library';
const ENTITY_STORES = ['books', 'series', 'chapters', 'editions', 'storyBible'];

function stableHash(value) {
  const source = typeof value === 'string' ? value : JSON.stringify(value);
  let hash = 2166136261;
  for (let index = 0; index < source.length; index += 1) {
    hash ^= source.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function stableId(prefix, value) {
  return `legacy-${prefix}-${stableHash(value)}`;
}

function normaliseDateFields(record) {
  for (const field of ['createdAt', 'updatedAt']) {
    const value = record[field];
    if (typeof value === 'number' || (typeof value === 'string' && /^\\d{10,13}$/.test(value))) {
      const timestamp = Number(value);
      const date = new Date(timestamp);
      if (!Number.isNaN(date.getTime())) record[field] = date.toISOString();
    }
  }
  return record;
}

function collectionsFromLegacy(key, parsed) {
  if (Array.isArray(parsed)) {
    const keyStore = ({
      'storyforge.books.v1': 'books',
      'storyforge.series.v1': 'series',
      'storyforge.chapters.v1': 'chapters',
      'storyforge.editions.v1': 'editions',
      'storyforge.storyBible.v1': 'storyBible',
    })[key];
    return key === LEGACY_LIBRARY_KEY ? { books: parsed } : (keyStore ? { [keyStore]: parsed } : {});
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const result = {};
  for (const storeName of ENTITY_STORES) {
    const candidate = parsed[storeName] ?? (
      storeName === 'storyBible' ? parsed.story_bible : undefined
    );
    if (candidate !== undefined) {
      if (!Array.isArray(candidate)) return null;
      result[storeName] = candidate;
    }
  }
  return Object.keys(result).length > 0 ? result : null;
}

function normaliseLegacyCollections(collections, sourceKey) {
  const result = Object.fromEntries(ENTITY_STORES.map(name => [name, []]));

  for (const [storeName, records] of Object.entries(collections)) {
    if (storeName !== 'books') {
      result[storeName].push(...records);
      continue;
    }

    records.forEach((legacyBook, bookIndex) => {
      if (!legacyBook || typeof legacyBook !== 'object' || Array.isArray(legacyBook)) {
        result.books.push(legacyBook);
        return;
      }

      const book = { ...legacyBook };
      const originalBookId = typeof book.id === 'string' && book.id.trim()
        ? book.id
        : stableId('book', [sourceKey, bookIndex, book]);
      book.id = originalBookId;

      const chapters = Array.isArray(book.chapters) ? book.chapters : [];
      const editions = Array.isArray(book.editions) ? book.editions : [];
      const bible = book.bible ?? book.storyBible ?? null;

      delete book.chapters;
      delete book.editions;
      delete book.bible;
      delete book.storyBible;
      normaliseDateFields(book);
      result.books.push(book);

      const appendChapter = (legacyChapter, chapterIndex, editionId = undefined) => {
        if (!legacyChapter || typeof legacyChapter !== 'object' || Array.isArray(legacyChapter)) {
          result.chapters.push(legacyChapter);
          return;
        }
        const chapter = { ...legacyChapter };
        if (typeof chapter.id !== 'string' || !chapter.id.trim()) {
          chapter.id = stableId('chapter', [sourceKey, originalBookId, editionId ?? 'main', chapterIndex, chapter]);
        }
        chapter.bookId = originalBookId;
        if (editionId) chapter.editionId = editionId;
        normaliseDateFields(chapter);
        result.chapters.push(chapter);
      };

      if (editions.length > 0) {
        let editionChapterCount = 0;
        editions.forEach((legacyEdition, editionIndex) => {
          if (!legacyEdition || typeof legacyEdition !== 'object' || Array.isArray(legacyEdition)) {
            result.editions.push(legacyEdition);
            return;
          }
          const edition = { ...legacyEdition };
          const editionId = typeof edition.id === 'string' && edition.id.trim()
            ? edition.id
            : stableId('edition', [sourceKey, originalBookId, editionIndex, edition]);
          edition.id = editionId;
          edition.bookId = originalBookId;
          edition.title = typeof edition.title === 'string' && edition.title.trim()
            ? edition.title
            : (typeof edition.name === 'string' && edition.name.trim() ? edition.name : `Edition ${editionIndex + 1}`);
          const editionChapters = Array.isArray(edition.chapters) ? edition.chapters : [];
          delete edition.chapters;
          normaliseDateFields(edition);
          result.editions.push(edition);
          editionChapterCount += editionChapters.length;
          editionChapters.forEach((chapter, chapterIndex) =>
            appendChapter(chapter, chapterIndex, editionId),
          );
        });

        // Some older records kept their first-edition chapters on book.chapters as
        // a compatibility mirror. Only use that copy when no edition has chapters.
        if (editionChapterCount === 0) {
          chapters.forEach((chapter, chapterIndex) => appendChapter(chapter, chapterIndex));
        }
      } else {
        chapters.forEach((chapter, chapterIndex) => appendChapter(chapter, chapterIndex));
      }

      if (bible && typeof bible === 'object' && !Array.isArray(bible)) {
        result.storyBible.push({
          id: stableId('story-bible', [sourceKey, originalBookId]),
          bookId: originalBookId,
          sections: bible,
        });
      }
    });
  }

  return result;
}

async function readLegacyIndexedDbLibrary(storage) {
  const database = await storage.open();
  if (!database.objectStoreNames.contains('records')) {
    return { status: 'missing', record: null };
  }

  const transaction = database.transaction('records', 'readonly');
  const completion = transactionToPromise(transaction);
  const record = await requestToPromise(
    transaction.objectStore('records').get(LEGACY_LIBRARY_RECORD_KEY),
  );
  await completion;

  if (record === undefined) return { status: 'missing', record: null };
  if (
    !record ||
    typeof record !== 'object' ||
    record.version !== 1 ||
    !Number.isFinite(Number(record.updatedAt)) ||
    !record.data ||
    !Array.isArray(record.data.books)
  ) {
    return { status: 'invalid', record };
  }
  return { status: 'valid', record };
}

function readLegacyLocalLibrary(storageRef) {
  if (!storageRef) return { status: 'unavailable', raw: null, data: null, updatedAt: 0 };
  let raw;
  try { raw = storageRef.getItem(LEGACY_LIBRARY_KEY); }
  catch (error) { return { status: 'unavailable', raw: null, data: null, updatedAt: 0, error }; }
  if (raw === null) return { status: 'missing', raw: null, data: null, updatedAt: 0 };

  try {
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || !Array.isArray(data.books)) {
      return { status: 'invalid', raw, data: null, updatedAt: 0 };
    }
    let updatedAt = 0;
    try { updatedAt = Number(storageRef.getItem(LEGACY_LIBRARY_UPDATED_AT_KEY)) || 0; } catch {}
    return { status: 'valid', raw, data, updatedAt };
  } catch (error) {
    return { status: 'invalid', raw, data: null, updatedAt: 0, error };
  }
}

function chooseLegacyLibrary(local, indexedDb) {
  if (local.status === 'valid' && indexedDb.status === 'valid') {
    // Match the prior StoryForge loader: a missing local timestamp means the
    // local copy is the preferred legacy copy; otherwise use the newer one.
    return local.updatedAt === 0 || local.updatedAt >= Number(indexedDb.record.updatedAt)
      ? { sourceKey: LEGACY_LIBRARY_KEY, data: local.data }
      : { sourceKey: 'storyforge-data/records:library', data: indexedDb.record.data };
  }
  if (local.status === 'valid') return { sourceKey: LEGACY_LIBRARY_KEY, data: local.data };
  if (indexedDb.status === 'valid') {
    return { sourceKey: 'storyforge-data/records:library', data: indexedDb.record.data };
  }
  return null;
}

export async function migrateLegacyLocalStorage({
  storage,
  storageRef = globalThis.localStorage,
  keys = LEGACY_STORAGE_KEYS,
} = {}) {
  if (!storage?.getMetadata || !storage?.setMetadata || !storage?.repositories) {
    throw new TypeError('Legacy migration requires the Module 02 storage service.');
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
    const id = stableId('recovery', [legacyKey, reason, payload]);
    if (await recovery.get(id)) return;
    await recovery.put({
      id,
      createdAt: new Date().toISOString(),
      legacyKey,
      reason,
      payload,
    });
    recovered += 1;
    warnings.push(`${legacyKey}: ${reason}`);
  }

  async function importCollections(collections, sourceKey) {
    const normalised = normaliseLegacyCollections(collections, sourceKey);
    for (const storeName of ENTITY_STORES) {
      const repository = storage.repository(storeName);
      for (const legacyRecord of normalised[storeName]) {
        const record = legacyRecord && typeof legacyRecord === 'object' && !Array.isArray(legacyRecord)
          ? { ...legacyRecord }
          : legacyRecord;
        if (record && typeof record === 'object' && (typeof record.id !== 'string' || !record.id.trim())) {
          record.id = stableId(storeName, [sourceKey, record]);
        }
        if (record && typeof record === 'object') normaliseDateFields(record);
        const validation = validateRecord(storeName, record);
        if (!validation.valid) {
          await quarantine(sourceKey, legacyRecord, validation.errors.join(' '));
          continue;
        }
        if (await repository.get(record.id)) {
          skipped += 1;
          continue;
        }
        try {
          await repository.put(record);
          imported[storeName] += 1;
        } catch (error) {
          await quarantine(sourceKey, legacyRecord, `Could not migrate record: ${error.message}`);
        }
      }
    }
  }

  let indexedDbLibrary;
  try {
    indexedDbLibrary = await readLegacyIndexedDbLibrary(storage);
  } catch (error) {
    indexedDbLibrary = { status: 'unavailable', record: null, error };
    warnings.push(`Legacy IndexedDB library could not be read: ${error.message}`);
  }
  const localLibrary = readLegacyLocalLibrary(storageRef);

  if (localLibrary.status === 'invalid') {
    await quarantine(LEGACY_LIBRARY_KEY, localLibrary.raw, 'Malformed or unsupported legacy library JSON was preserved for recovery.');
  }
  if (indexedDbLibrary.status === 'invalid') {
    await quarantine(
      'storyforge-data/records:library',
      indexedDbLibrary.record,
      'The legacy IndexedDB library record had an unsupported or incomplete shape.',
    );
  }
  if (localLibrary.status === 'unavailable' && localLibrary.error) {
    warnings.push(`Legacy localStorage library could not be read: ${localLibrary.error.message}`);
  }

  const chosenLibrary = chooseLegacyLibrary(localLibrary, indexedDbLibrary);
  if (chosenLibrary) {
    const libraryCollections = collectionsFromLegacy(LEGACY_LIBRARY_KEY, chosenLibrary.data);
    if (libraryCollections) {
      await importCollections(libraryCollections, chosenLibrary.sourceKey);
    } else {
      await quarantine(
        chosenLibrary.sourceKey,
        chosenLibrary.data,
        'The selected legacy library did not contain supported entity collections.',
      );
    }
  }

  for (const key of keys) {
    if (key === LEGACY_LIBRARY_KEY) continue;
    let raw;
    try {
      if (!storageRef) continue;
      raw = storageRef.getItem(key);
    } catch (error) {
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
    await importCollections(collections, key);
  }

  await storage.setMetadata(MIGRATION_KEY, {
    completedAt: new Date().toISOString(),
    imported,
    skipped,
    recovered,
    legacyLibrarySource: chosenLibrary?.sourceKey ?? null,
  });
  return { migrated: true, skipped, imported, recovered, warnings, legacyLibrarySource: chosenLibrary?.sourceKey ?? null };
}
