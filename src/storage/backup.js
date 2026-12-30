import { BACKUP_FORMAT, BACKUP_STORES, BACKUP_VERSION } from './constants.js';
import { createId } from './idb-utils.js';
import { requestToPromise, transactionToPromise } from './idb-utils.js';
import { assertValidRecord, validateBackupShape } from './validation.js';

function parseBackup(input) {
  let backup = input;
  if (typeof input === 'string') {
    try { backup = JSON.parse(input); }
    catch (error) { throw new TypeError(`Backup is not valid JSON: ${error.message}`); }
  }
  const result = validateBackupShape(backup);
  if (!result.valid) throw new TypeError(result.errors.join(' '));
  return backup;
}

export function createBackupService(storage, options = {}) {
  if (!storage?.open || !storage?.repositories) {
    throw new TypeError('Backup service requires the Module 02 storage service.');
  }
  const cryptoRef = options.cryptoRef ?? globalThis.crypto;

  async function exportBackup() {
    const data = {};
    for (const storeName of BACKUP_STORES) {
      data[storeName] = await storage.repository(storeName).getAll();
    }
    return {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      data,
    };
  }

  async function importBackup(input, { duplicateIds = 'remap' } = {}) {
    if (!['remap', 'skip', 'overwrite'].includes(duplicateIds)) {
      throw new TypeError('duplicateIds must be "remap", "skip" or "overwrite".');
    }
    const backup = parseBackup(input);
    const source = Object.fromEntries(BACKUP_STORES.map(name => [name, backup.data[name] ?? []]));
    const sourceIds = new Map();

    for (const storeName of BACKUP_STORES) {
      const seen = new Set();
      for (const record of source[storeName]) {
        assertValidRecord(storeName, record);
        if (seen.has(record.id)) throw new TypeError(`Backup contains duplicate id "${record.id}" in "${storeName}".`);
        seen.add(record.id);
      }
      sourceIds.set(storeName, seen);
    }

    const existing = {};
    const idMaps = {};
    const skipped = [];
    const remapped = [];
    const writes = {};

    for (const storeName of BACKUP_STORES) {
      existing[storeName] = await storage.repository(storeName).getAll();
      const existingIds = new Set(existing[storeName].map(record => record.id));
      idMaps[storeName] = new Map();
      writes[storeName] = [];

      for (const record of source[storeName]) {
        let id = record.id;
        if (existingIds.has(id)) {
          if (duplicateIds === 'skip') {
            idMaps[storeName].set(record.id, id);
            skipped.push({ store: storeName, id });
            continue;
          }
          if (duplicateIds === 'remap') {
            const originalId = id;
            do { id = createId(cryptoRef); } while (existingIds.has(id));
            remapped.push({ store: storeName, from: originalId, to: id });
          }
        }
        idMaps[storeName].set(record.id, id);
        existingIds.add(id);
        writes[storeName].push({ ...structuredClone(record), id });
      }
    }

    const mapReference = (storeName, id) => idMaps[storeName].get(id) ?? id;
    for (const record of writes.books) {
      if (record.seriesId) record.seriesId = mapReference('series', record.seriesId);
    }
    for (const storeName of ['chapters', 'editions', 'storyBible']) {
      for (const record of writes[storeName]) record.bookId = mapReference('books', record.bookId);
    }

    const knownSeries = new Set([
      ...existing.series.map(record => record.id),
      ...writes.series.map(record => record.id),
    ]);
    const knownBooks = new Set([
      ...existing.books.map(record => record.id),
      ...writes.books.map(record => record.id),
    ]);
    for (const record of writes.books) {
      if (record.seriesId && !knownSeries.has(record.seriesId)) {
        throw new TypeError(`Book "${record.id}" refers to missing series "${record.seriesId}".`);
      }
    }
    for (const storeName of ['chapters', 'editions', 'storyBible']) {
      for (const record of writes[storeName]) {
        if (!knownBooks.has(record.bookId)) {
          throw new TypeError(`Record "${record.id}" in "${storeName}" refers to missing book "${record.bookId}".`);
        }
      }
    }

    const database = await storage.open();
    const transaction = database.transaction([...BACKUP_STORES], 'readwrite');
    const completion = transactionToPromise(transaction);
    for (const storeName of BACKUP_STORES) {
      const store = transaction.objectStore(storeName);
      for (const record of writes[storeName]) store.put(record);
    }
    try {
      await completion;
    } catch (error) {
      try { transaction.abort(); } catch {}
      throw error;
    }

    return {
      imported: Object.fromEntries(BACKUP_STORES.map(name => [name, writes[name].length])),
      skipped,
      remapped,
    };
  }

  return Object.freeze({
    exportBackup,
    stringifyBackup: async () => JSON.stringify(await exportBackup(), null, 2),
    parseBackup,
    importBackup,
  });
}
