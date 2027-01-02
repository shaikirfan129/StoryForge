import { DATA_STORES, DATABASE_NAME, DATABASE_VERSION } from './constants.js?v=20270102-module11-notes-1';

const INDEXES = Object.freeze({
  books: [['seriesId', 'seriesId', false], ['updatedAt', 'updatedAt', false]],
  series: [['updatedAt', 'updatedAt', false]],
  chapters: [['bookId', 'bookId', false], ['editionId', 'editionId', false], ['updatedAt', 'updatedAt', false]],
  editions: [['bookId', 'bookId', false], ['updatedAt', 'updatedAt', false]],
  storyBible: [['bookId', 'bookId', false], ['updatedAt', 'updatedAt', false]],
  storyBibleProposals: [['bookId', 'bookId', false], ['status', 'status', false], ['sourceChapterId', 'sourceChapterId', false], ['createdAt', 'createdAt', false]],
  storyBibleRevisions: [['bookId', 'bookId', false], ['targetEntryId', 'targetEntryId', false], ['createdAt', 'createdAt', false]],
  writingSessions: [['bookId', 'bookId', false], ['editionId', 'editionId', false], ['chapterId', 'chapterId', false], ['startedAt', 'startedAt', false], ['status', 'status', false]],
  notes: [['bookId', 'bookId', false], ['scope', 'scope', false], ['type', 'type', false], ['pinned', 'pinned', false], ['updatedAt', 'updatedAt', false]],
  recovery: [['createdAt', 'createdAt', false]],
});

function ensureIndex(store, name, keyPath, unique) {
  if (!store.indexNames.contains(name)) store.createIndex(name, keyPath, { unique });
}

export function openDatabase({
  indexedDBRef = globalThis.indexedDB,
  name = DATABASE_NAME,
  version = DATABASE_VERSION,
} = {}) {
  if (!indexedDBRef) return Promise.reject(new Error('IndexedDB is not available in this browser.'));
  return new Promise((resolve, reject) => {
    const request = indexedDBRef.open(name, version);
    request.onupgradeneeded = () => {
      const database = request.result;
      // Keep the legacy "records" object store intact. Older StoryForge releases
      // used it to store the complete library under the key "library".
      for (const storeName of DATA_STORES) {
        const store = database.objectStoreNames.contains(storeName)
          ? request.transaction.objectStore(storeName)
          : database.createObjectStore(storeName, { keyPath: storeName === 'metadata' ? 'key' : 'id' });
        for (const [indexName, keyPath, unique] of INDEXES[storeName] ?? []) {
          ensureIndex(store, indexName, keyPath, unique);
        }
      }
    };
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => database.close();
      resolve(database);
    };
    request.onerror = () => reject(request.error ?? new Error('Could not open the StoryForge database.'));
    request.onblocked = () => reject(new Error('The StoryForge database upgrade is blocked by another open tab. Close other StoryForge tabs and retry.'));
  });
}
