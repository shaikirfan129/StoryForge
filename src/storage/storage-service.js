import { DATA_STORES, DATABASE_NAME } from './constants.js?v=20270102-module09-story-bible-maintenance-1';
import { assertValidRecord } from './validation.js?v=20270102-module09-story-bible-maintenance-1';
import { openDatabase } from './database.js?v=20270102-module09-story-bible-maintenance-1';
import { createRepository } from './repository.js?v=20270102-module09-story-bible-maintenance-1';
import { requestToPromise, transactionToPromise } from './idb-utils.js';

export function createStorageService(options = {}) {
  const databaseName = options.databaseName ?? DATABASE_NAME;
  let databasePromise = null;
  let closed = false;

  function getDatabase() {
    if (closed) throw new Error('This storage service has been closed.');
    if (!databasePromise) {
      databasePromise = openDatabase({
        indexedDBRef: options.indexedDBRef ?? globalThis.indexedDB,
        name: databaseName,
        version: options.version,
      }).catch(error => {
        databasePromise = null;
        throw error;
      });
    }
    return databasePromise;
  }

  const repositories = Object.fromEntries(
    DATA_STORES.filter(name => name !== 'metadata').map(storeName => [
      storeName,
      createRepository({ getDatabase, storeName }),
    ]),
  );

  async function getMetadata(key) {
    const database = await getDatabase();
    const transaction = database.transaction('metadata', 'readonly');
    const completion = transactionToPromise(transaction);
    const value = await requestToPromise(transaction.objectStore('metadata').get(key));
    await completion;
    return value?.value ?? null;
  }

  async function setMetadata(key, value) {
    if (typeof key !== 'string' || !key) throw new TypeError('Metadata key must be a non-empty string.');
    const database = await getDatabase();
    const transaction = database.transaction('metadata', 'readwrite');
    const completion = transactionToPromise(transaction);
    transaction.objectStore('metadata').put({ key, value, updatedAt: new Date().toISOString() });
    await completion;
    return value;
  }

  async function batchWrite({ puts = [], deletes = [] } = {}) {
    if (!Array.isArray(puts) || !Array.isArray(deletes)) {
      throw new TypeError('Storage batch writes require puts and deletes arrays.');
    }
    const operations = [];
    const storeNames = new Set();
    const touched = new Set();
    for (const item of puts) {
      if (!item || !repositories[item.storeName] || !item.record) {
        throw new TypeError('Every batch put needs a known storeName and record.');
      }
      assertValidRecord(item.storeName, item.record);
      const key = item.storeName + ':' + item.record.id;
      if (touched.has(key)) throw new TypeError('A storage batch cannot write the same record more than once.');
      touched.add(key);
      storeNames.add(item.storeName);
      operations.push({ type: 'put', storeName: item.storeName, record: structuredClone(item.record) });
    }
    for (const item of deletes) {
      if (!item || !repositories[item.storeName] || typeof item.id !== 'string' || !item.id.trim()) {
        throw new TypeError('Every batch delete needs a known storeName and non-empty id.');
      }
      const key = item.storeName + ':' + item.id;
      if (touched.has(key)) throw new TypeError('A storage batch cannot modify the same record more than once.');
      touched.add(key);
      storeNames.add(item.storeName);
      operations.push({ type: 'delete', storeName: item.storeName, id: item.id });
    }
    if (!operations.length) return true;

    const database = await getDatabase();
    const transaction = database.transaction([...storeNames], 'readwrite');
    const completion = transactionToPromise(transaction);
    try {
      for (const operation of operations) {
        const store = transaction.objectStore(operation.storeName);
        if (operation.type === 'put') store.put(operation.record);
        else store.delete(operation.id);
      }
      await completion;
      return true;
    } catch (error) {
      try { transaction.abort(); } catch {}
      await completion.catch(() => {});
      throw error;
    }
  }

  return Object.freeze({
    databaseName,
    open: getDatabase,
    repository(storeName) {
      const repository = repositories[storeName];
      if (!repository) throw new TypeError(`Unknown repository: ${storeName}`);
      return repository;
    },
    repositories: Object.freeze(repositories),
    batchWrite,
    getMetadata,
    setMetadata,
    async close() {
      if (!databasePromise) { closed = true; return; }
      const database = await databasePromise.catch(() => null);
      database?.close();
      databasePromise = null;
      closed = true;
    },
  });
}
