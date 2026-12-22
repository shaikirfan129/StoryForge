import { appDataStore } from '../storage/indexed-db.js';

export const LIBRARY_KEY = 'storyforge.library.v1';

const LIBRARY_RECORD_KEY = 'library';
const LIBRARY_UPDATED_AT_KEY = 'storyforge.library.updated-at.v1';
const RECOVERY_KEY_PREFIX = 'storyforge.library.recovery.';
const STORAGE_RECORD_VERSION = 1;

function isLibrary(value) {
  return Boolean(value && typeof value === 'object' && Array.isArray(value.books));
}

export function createLibraryStore({
  localStorageRef = () => globalThis.localStorage,
  indexedDb = appDataStore,
  now = () => Date.now(),
  saveDelayMs = 150
} = {}) {
  let localLibraryStateKnown = false;
  let localLibraryNeedsRecovery = false;

  function getLocalStorage() {
    try {
      return localStorageRef();
    } catch {
      return null;
    }
  }

  function readLocalLibrary() {
    const storage = getLocalStorage();

    if (!storage) {
      return { status: 'unavailable', data: null, updatedAt: 0, raw: null };
    }

    let raw;

    try {
      raw = storage.getItem(LIBRARY_KEY);
    } catch (error) {
      return { status: 'unavailable', data: null, updatedAt: 0, raw: null, error };
    }

    if (raw === null) {
      localLibraryStateKnown = true;
      localLibraryNeedsRecovery = false;
      return { status: 'missing', data: null, updatedAt: 0, raw: null };
    }

    try {
      const data = JSON.parse(raw);

      if (!isLibrary(data)) {
        localLibraryStateKnown = true;
        localLibraryNeedsRecovery = true;
        return { status: 'invalid', data: null, updatedAt: 0, raw };
      }

      localLibraryStateKnown = true;
      localLibraryNeedsRecovery = false;

      let updatedAt = 0;

      try {
        updatedAt = Number(storage.getItem(LIBRARY_UPDATED_AT_KEY)) || 0;
      } catch {
        // The timestamp is optional; legacy library data remains valid.
      }

      return { status: 'valid', data, updatedAt, raw };
    } catch (error) {
      localLibraryStateKnown = true;
      localLibraryNeedsRecovery = true;
      return { status: 'invalid', data: null, updatedAt: 0, raw, error };
    }
  }

  function archiveInvalidData(storage, raw, timestamp) {
    if (!storage || typeof raw !== 'string') return false;

    try {
      storage.setItem(RECOVERY_KEY_PREFIX + timestamp, raw);
      return true;
    } catch {
      return false;
    }
  }

  function writeLocalLibrary(data, updatedAt) {
    const storage = getLocalStorage();

    if (!storage) return false;

    if (!localLibraryStateKnown || localLibraryNeedsRecovery) {
      const existing = readLocalLibrary();

      if (existing.status === 'unavailable') return false;

      if (existing.status === 'invalid') {
        const archived = archiveInvalidData(storage, existing.raw, updatedAt);

        if (!archived) return false;
      }
    }

    try {
      storage.setItem(LIBRARY_KEY, JSON.stringify(data));
      localLibraryStateKnown = true;
      localLibraryNeedsRecovery = false;

      try {
        storage.setItem(LIBRARY_UPDATED_AT_KEY, String(updatedAt));
      } catch {
        // The library data is saved; this timestamp is only a sync hint.
      }

      return true;
    } catch {
      return false;
    }
  }

  function isValidIndexedRecord(record) {
    return Boolean(
      record &&
      record.version === STORAGE_RECORD_VERSION &&
      Number.isFinite(Number(record.updatedAt)) &&
      isLibrary(record.data)
    );
  }

  let pendingWriteTimer = null;
  let pendingRecord = null;
  let pendingWriteWaiters = [];

  function scheduleIndexedDbWrite(record) {
    pendingRecord = record;

    if (pendingWriteTimer) {
      clearTimeout(pendingWriteTimer);
    }

    const result = new Promise(resolve => {
      pendingWriteWaiters.push(resolve);
    });

    pendingWriteTimer = setTimeout(async () => {
      const recordToWrite = pendingRecord;
      const waiters = pendingWriteWaiters;

      pendingRecord = null;
      pendingWriteWaiters = [];
      pendingWriteTimer = null;

      let saved = false;

      try {
        await indexedDb.set(LIBRARY_RECORD_KEY, recordToWrite);
        saved = true;
      } catch (error) {
        console.warn('StoryForge IndexedDB library save failed:', error);
      }

      waiters.forEach(resolve => resolve(saved));
    }, Math.max(0, Number(saveDelayMs) || 0));

    return result;
  }

  async function load(onStatus = () => {}) {
    const local = readLocalLibrary();
    let indexedRecord = null;

    try {
      indexedRecord = await indexedDb.get(LIBRARY_RECORD_KEY);
    } catch (error) {
      console.warn('StoryForge IndexedDB library could not be read:', error);
    }

    if (!isValidIndexedRecord(indexedRecord)) {
      indexedRecord = null;
    }

    const localIsPreferred = local.status === 'valid' && (
      !indexedRecord ||
      local.updatedAt === 0 ||
      local.updatedAt >= Number(indexedRecord.updatedAt)
    );

    if (localIsPreferred) {
      const updatedAt = local.updatedAt || now();

      try {
        await indexedDb.set(LIBRARY_RECORD_KEY, {
          version: STORAGE_RECORD_VERSION,
          updatedAt,
          data: local.data
        });

        const storage = getLocalStorage();

        if (storage && local.updatedAt === 0) {
          try {
            storage.setItem(LIBRARY_UPDATED_AT_KEY, String(updatedAt));
          } catch {
            // The original library remains readable without this sync hint.
          }
        }

        onStatus('Existing library is now backed by IndexedDB.');
      } catch (error) {
        console.warn('StoryForge library migration to IndexedDB was deferred:', error);
      }

      return local.data;
    }

    if (indexedRecord) {
      writeLocalLibrary(indexedRecord.data, Number(indexedRecord.updatedAt));
      onStatus('Library restored from IndexedDB.');
      return indexedRecord.data;
    }

    if (local.status === 'invalid') {
      onStatus(
        'Saved library could not be read. The original data was left untouched; import a JSON backup to recover your stories.'
      );
    }

    return { books: [] };
  }

  async function save(data, onStatus = () => {}) {
    if (!isLibrary(data)) {
      onStatus('Could not save: library data is invalid.');
      return false;
    }

    const updatedAt = now();
    const localSaved = writeLocalLibrary(data, updatedAt);
    const indexedDbSaved = await scheduleIndexedDbWrite({
      version: STORAGE_RECORD_VERSION,
      updatedAt,
      data
    });

    if (indexedDbSaved && localSaved) {
      onStatus('Saved · ' + new Date(updatedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit'
      }));
      return true;
    }

    if (indexedDbSaved) {
      const storage = getLocalStorage();

      if (storage) {
        try {
          storage.setItem(
            LIBRARY_UPDATED_AT_KEY,
            String(Math.max(0, updatedAt - 1))
          );
        } catch {
          // If the hint cannot be written, the IndexedDB copy is still safe.
        }
      }

      onStatus('Saved in IndexedDB. Browser compatibility copy could not be updated.');
      return true;
    }

    if (localSaved) {
      onStatus('Saved in browser storage. IndexedDB backup could not be updated.');
      return true;
    }

    onStatus('Could not save. Export a backup and check device storage permissions.');
    return false;
  }

  return Object.freeze({ load, save });
}

const libraryStore = createLibraryStore();

export function loadLibrary(onStatus) {
  return libraryStore.load(onStatus);
}

export function saveLibrary(data, onStatus) {
  return libraryStore.save(data, onStatus);
}

export function countLibraryStats(books, plainText) {
  return books.reduce((stats, book) => {
    const chapters = book.chapters || [];

    stats.books += 1;
    stats.chapters += chapters.length;
    stats.words += chapters.reduce((total, chapter) => {
      return total + ((plainText(chapter.text).match(/\S+/g) || []).length);
    }, 0);

    return stats;
  }, { books: 0, chapters: 0, words: 0 });
}
