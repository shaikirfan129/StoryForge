import { BACKUP_FORMAT, BACKUP_STORES, BACKUP_VERSION } from './constants.js?v=20270102-module11-notes-1';
import { createId, requestToPromise, transactionToPromise } from './idb-utils.js';
import { assertValidRecord, validateBackupShape } from './validation.js?v=20270102-module11-notes-1';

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

function prepareImport(source, existing, duplicateIds, cryptoRef) {
  const idMaps = {};
  const skipped = [];
  const remapped = [];
  const writes = {};

  for (const storeName of BACKUP_STORES) {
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
    if (record.defaultEditionId) record.defaultEditionId = mapReference('editions', record.defaultEditionId);
  }
  for (const storeName of ['chapters', 'editions', 'storyBible', 'storyBibleProposals', 'storyBibleRevisions', 'writingSessions']) {
    for (const record of writes[storeName]) record.bookId = mapReference('books', record.bookId);
  }
  for (const record of writes.storyBibleProposals) {
    record.sourceChapterId = mapReference('chapters', record.sourceChapterId);
    for (const evidence of record.evidence ?? []) {
      if (evidence.chapterId) evidence.chapterId = mapReference('chapters', evidence.chapterId);
    }
    if (record.targetEntryId) record.targetEntryId = mapReference('storyBible', record.targetEntryId);
    for (const field of ['baseSnapshot', 'proposedRecord']) {
      const snapshot = record[field];
      if (!snapshot || typeof snapshot !== 'object') continue;
      if (snapshot.id) snapshot.id = mapReference('storyBible', snapshot.id);
      snapshot.bookId = record.bookId;
      if (Array.isArray(snapshot.relationships)) {
        snapshot.relationships = snapshot.relationships.map(link => ({
          ...link, targetId: mapReference('storyBible', link.targetId),
        }));
      }
    }
  }
  for (const record of writes.storyBibleRevisions) {
    record.targetEntryId = mapReference('storyBible', record.targetEntryId);
    if (record.sourceChapterId) record.sourceChapterId = mapReference('chapters', record.sourceChapterId);
    if (record.proposalId) record.proposalId = mapReference('storyBibleProposals', record.proposalId);
    if (record.revertsRevisionId) record.revertsRevisionId = mapReference('storyBibleRevisions', record.revertsRevisionId);
    for (const evidence of record.evidence ?? []) {
      if (evidence.chapterId) evidence.chapterId = mapReference('chapters', evidence.chapterId);
    }
    for (const field of ['beforeSnapshot', 'afterSnapshot']) {
      const snapshot = record[field];
      if (!snapshot || typeof snapshot !== 'object') continue;
      snapshot.id = mapReference('storyBible', snapshot.id);
      snapshot.bookId = record.bookId;
      if (Array.isArray(snapshot.relationships)) {
        snapshot.relationships = snapshot.relationships.map(link => ({
          ...link, targetId: mapReference('storyBible', link.targetId),
        }));
      }
    }
  }
  for (const record of writes.chapters) {
    if (record.editionId) record.editionId = mapReference('editions', record.editionId);
  }
  for (const record of writes.writingSessions) {
    record.editionId = mapReference('editions', record.editionId);
    record.chapterId = mapReference('chapters', record.chapterId);
  }
  for (const record of writes.notes) {
    if (record.bookId) record.bookId = mapReference('books', record.bookId);
    record.links = (record.links ?? []).map(link => ({ ...link, targetId: mapReference(link.type === 'chapter' ? 'chapters' : 'storyBible', link.targetId) }));
  }

  // Story Bible records can link to other canon records. Keep those links
  // intact when duplicate record IDs are remapped during restore.
  for (const record of writes.storyBible) {
    if (record.relationships === undefined) continue;
    if (!Array.isArray(record.relationships)) {
      throw new TypeError(`Story Bible record "${record.id}" has an invalid relationships collection.`);
    }
    const targets = new Set();
    record.relationships = record.relationships.map(relationship => {
      if (!relationship || typeof relationship.targetId !== 'string' || !relationship.targetId.trim()) {
        throw new TypeError(`Story Bible record "${record.id}" contains an invalid relationship target.`);
      }
      if (typeof relationship.type !== 'string' || !relationship.type.trim()) {
        throw new TypeError(`Story Bible record "${record.id}" contains a relationship without a type.`);
      }
      const targetId = mapReference('storyBible', relationship.targetId);
      if (targets.has(targetId)) {
        throw new TypeError(`Story Bible record "${record.id}" contains a duplicate relationship target "${targetId}".`);
      }
      targets.add(targetId);
      return { ...relationship, targetId };
    });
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
  for (const storeName of ['chapters', 'editions', 'storyBible', 'storyBibleProposals', 'storyBibleRevisions']) {
    for (const record of writes[storeName]) {
      if (!knownBooks.has(record.bookId)) {
        throw new TypeError(`Record "${record.id}" in "${storeName}" refers to missing book "${record.bookId}".`);
      }
    }
  }

  const knownEditions = new Map([
    ...existing.editions.map(record => [record.id, record]),
    ...writes.editions.map(record => [record.id, record]),
  ]);
  for (const record of writes.books) {
    if (!record.defaultEditionId) continue;
    const edition = knownEditions.get(record.defaultEditionId);
    if (!edition || edition.bookId !== record.id) {
      throw new TypeError(`Book "${record.id}" refers to an edition that does not belong to it.`);
    }
  }
  for (const record of writes.chapters) {
    if (!record.editionId) continue;
    const edition = knownEditions.get(record.editionId);
    if (!edition || edition.bookId !== record.bookId) {
      throw new TypeError(`Chapter "${record.id}" refers to an edition that does not belong to its book.`);
    }
  }

  const knownStoryBible = new Map([
    ...existing.storyBible.map(record => [record.id, record]),
    ...writes.storyBible.map(record => [record.id, record]),
  ]);
  const knownChapters = new Map([
    ...existing.chapters.map(record => [record.id, record]),
    ...writes.chapters.map(record => [record.id, record]),
  ]);
  for (const record of writes.storyBible) {
    for (const relationship of record.relationships ?? []) {
      const target = knownStoryBible.get(relationship.targetId);
      if (!target || target.bookId !== record.bookId || target.id === record.id) {
        throw new TypeError(`Story Bible record "${record.id}" refers to a missing, cross-book or self relationship target "${relationship.targetId}".`);
      }
    }
  }

  for (const record of writes.notes) {
    if (record.scope === 'book' && !knownBooks.has(record.bookId)) throw new TypeError(`Note "${record.id}" refers to a missing book.`);
    const seen = new Set();
    for (const link of record.links ?? []) {
      const target = (link.type === 'chapter' ? knownChapters : knownStoryBible).get(link.targetId);
      if (!target || record.scope !== 'book' || target.bookId !== record.bookId) throw new TypeError(`Note "${record.id}" contains a missing or cross-book link.`);
      const key = link.type + ':' + link.targetId;
      if (seen.has(key)) throw new TypeError(`Note "${record.id}" contains a duplicate link.`);
      seen.add(key);
    }
  }

  return {
    writes,
    report: {
      imported: Object.fromEntries(BACKUP_STORES.map(name => [name, writes[name].length])),
      skipped,
      remapped,
    },
  };
}

export function createBackupService(storage, options = {}) {
  if (!storage?.open || !storage?.repositories) {
    throw new TypeError('Backup service requires the Module 02 storage service.');
  }
  const cryptoRef = options.cryptoRef ?? globalThis.crypto;

  async function exportBackup() {
    const database = await storage.open();
    const transaction = database.transaction([...BACKUP_STORES], 'readonly');
    const completion = transactionToPromise(transaction);
    try {
      const collections = await Promise.all(
        BACKUP_STORES.map(storeName =>
          requestToPromise(transaction.objectStore(storeName).getAll()),
        ),
      );
      await completion;
      const data = Object.fromEntries(BACKUP_STORES.map((name, index) => [name, collections[index]]));
      return {
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        exportedAt: new Date().toISOString(),
        data,
      };
    } catch (error) {
      await completion.catch(() => {});
      throw error;
    }
  }

  async function importBackup(input, { duplicateIds = 'remap' } = {}) {
    if (!['remap', 'skip', 'overwrite'].includes(duplicateIds)) {
      throw new TypeError('duplicateIds must be "remap", "skip" or "overwrite".');
    }
    const backup = parseBackup(input);
    const source = Object.fromEntries(BACKUP_STORES.map(name => [name, backup.data[name] ?? []]));

    // Validate every row and reject ambiguous duplicate IDs before opening a write transaction.
    for (const storeName of BACKUP_STORES) {
      const seen = new Set();
      for (const record of source[storeName]) {
        assertValidRecord(storeName, record);
        if (seen.has(record.id)) throw new TypeError(`Backup contains duplicate id "${record.id}" in "${storeName}".`);
        seen.add(record.id);
      }
    }

    // Read collision state and enqueue all writes in one read/write transaction. IndexedDB
    // serialises competing writers, avoiding a check-then-write race across open tabs.
    const database = await storage.open();
    const transaction = database.transaction([...BACKUP_STORES], 'readwrite');
    const completion = transactionToPromise(transaction);

    return new Promise((resolve, reject) => {
      const existing = {};
      let pending = BACKUP_STORES.length;
      let planError = null;
      let report = null;

      completion.then(
        () => resolve(report),
        error => reject(planError ?? error),
      );

      for (const storeName of BACKUP_STORES) {
        const request = transaction.objectStore(storeName).getAll();
        request.onerror = () => {
          planError = request.error ?? new Error(`Could not inspect existing "${storeName}" records.`);
        };
        request.onsuccess = () => {
          existing[storeName] = request.result;
          pending -= 1;
          if (pending !== 0) return;

          try {
            const plan = prepareImport(source, existing, duplicateIds, cryptoRef);
            report = plan.report;
            for (const name of BACKUP_STORES) {
              const store = transaction.objectStore(name);
              for (const record of plan.writes[name]) store.put(record);
            }
          } catch (error) {
            planError = error;
            try { transaction.abort(); } catch {}
          }
        };
      }
    });
  }

  return Object.freeze({
    exportBackup,
    stringifyBackup: async () => JSON.stringify(await exportBackup(), null, 2),
    parseBackup,
    importBackup,
  });
}
