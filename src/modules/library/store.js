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
  now = () => Date.now()
} = {}) {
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
      return { status: 'missing', data: null, updatedAt: 0, raw: null };
    }

    try {
      const data = JSON.parse(raw);

      if (!isLibrary(data)) {
        return { status: 'invalid', data: null, updatedAt: 0, raw };
      }

      let updatedAt = 0;

      try {
        updatedAt = Number(storage.getItem(LIBRARY_UPDATED_AT_KEY)) || 0;
      } catch {
        // The timestamp is optional; legacy library data remains valid.
      }

      return { status: 'valid', data, updatedAt, raw };
    } catch (error) {
      return { status: 'invalid', data: null, updatedAt: 0, raw, error };
    }
  }

