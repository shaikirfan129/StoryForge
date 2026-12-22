/**
 * Small IndexedDB wrapper for StoryForge application data.
 *
 * The wrapper keeps database setup and transaction handling out of feature
 * modules. Callers work with simple get, set, and remove methods.
 */

const DATABASE_NAME = 'storyforge-data';
const DATABASE_VERSION = 1;
const OBJECT_STORE_NAME = 'records';

export function createIndexedDbStore({
  indexedDBRef = () => globalThis.indexedDB
} = {}) {
  let databasePromise = null;

  function openDatabase() {
    if (databasePromise) return databasePromise;

    databasePromise = new Promise((resolve, reject) => {
      let indexedDB;

      try {
        indexedDB = indexedDBRef();
      } catch (error) {
        reject(error);
        return;
      }

      if (!indexedDB) {
        reject(new Error('IndexedDB is not available in this browser.'));
        return;
      }

      let request;

      try {
        request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
      } catch (error) {
        reject(error);
        return;
      }

      request.onupgradeneeded = () => {
        const database = request.result;

        if (!database.objectStoreNames.contains(OBJECT_STORE_NAME)) {
          database.createObjectStore(OBJECT_STORE_NAME);
        }
      };

      request.onsuccess = () => {
        const database = request.result;

        database.onversionchange = () => {
          database.close();
          databasePromise = null;
        };

        resolve(database);
      };

      request.onerror = () => {
        reject(request.error || new Error('Could not open StoryForge storage.'));
      };

      request.onblocked = () => {
        reject(new Error('StoryForge storage is blocked by another open tab.'));
      };
    }).catch(error => {
      databasePromise = null;
      throw error;
    });

    return databasePromise;
  }

  async function runRequest(mode, createRequest) {
    const database = await openDatabase();

    return new Promise((resolve, reject) => {
      let result;
      let settled = false;
      const transaction = database.transaction(OBJECT_STORE_NAME, mode);
      const store = transaction.objectStore(OBJECT_STORE_NAME);
      const request = createRequest(store);

      request.onsuccess = () => {
        result = request.result;
      };

      request.onerror = () => {
        if (settled) return;
        settled = true;
        reject(request.error || new Error('StoryForge storage request failed.'));
      };

      transaction.oncomplete = () => {
        if (settled) return;
        settled = true;
        resolve(result);
      };

      transaction.onerror = () => {
        if (settled) return;
        settled = true;
        reject(transaction.error || new Error('StoryForge storage transaction failed.'));
      };

      transaction.onabort = () => {
        if (settled) return;
        settled = true;
        reject(transaction.error || new Error('StoryForge storage transaction was aborted.'));
      };
    });
  }

  function get(key) {
    return runRequest('readonly', store => store.get(key));
  }

  function set(key, value) {
    return runRequest('readwrite', store => store.put(value, key));
  }

  function remove(key) {
    return runRequest('readwrite', store => store.delete(key));
  }

  return Object.freeze({ get, set, remove });
}

export const appDataStore = createIndexedDbStore();
