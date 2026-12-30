import { DATA_STORES, DATABASE_NAME } from './constants.js';
import { openDatabase } from './database.js';
import { createRepository } from './repository.js';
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

  return Object.freeze({
    databaseName,
    open: getDatabase,
    repository(storeName) {
      const repository = repositories[storeName];
      if (!repository) throw new TypeError(`Unknown repository: ${storeName}`);
      return repository;
    },
    repositories: Object.freeze(repositories),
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
