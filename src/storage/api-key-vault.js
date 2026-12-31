import { requestToPromise, transactionToPromise } from './idb-utils.js';

const VAULT_DATABASE = 'storyforge-secrets';
const VAULT_VERSION = 1;
const KEY_ID = 'primary-aes-gcm';

function openVaultDatabase(indexedDBRef, name) {
  if (!indexedDBRef) return Promise.reject(new Error('IndexedDB is not available in this browser.'));
  return new Promise((resolve, reject) => {
    const request = indexedDBRef.open(name, VAULT_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains('keyring')) {
        database.createObjectStore('keyring', { keyPath: 'id' });
      }
      if (!database.objectStoreNames.contains('secrets')) {
        database.createObjectStore('secrets', { keyPath: 'id' });
      }
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(request.error ?? new Error('Could not open the encrypted credential vault.'));
    request.onblocked = () => reject(new Error('The credential vault upgrade is blocked by another open tab.'));
  });
}

function providerId(provider) {
  if (typeof provider !== 'string' || !/^[a-z][a-z0-9-]{1,63}$/.test(provider)) {
    throw new TypeError('Provider id must be a lowercase slug.');
  }
  return provider;
}

export function createApiKeyVault({
  indexedDBRef = globalThis.indexedDB,
  cryptoRef = globalThis.crypto,
  databaseName = VAULT_DATABASE,
} = {}) {
  let databasePromise;
  let keyPromise;

  function getDatabase() {
    if (!databasePromise) databasePromise = openVaultDatabase(indexedDBRef, databaseName);
    return databasePromise;
  }

  async function getEncryptionKey() {
    if (!cryptoRef?.subtle || !cryptoRef?.getRandomValues) {
      throw new Error('Web Crypto is required for encrypted local API-key storage.');
    }
    if (!keyPromise) {
      keyPromise = (async () => {
        const database = await getDatabase();
        const read = database.transaction('keyring', 'readonly');
        const readComplete = transactionToPromise(read);
        const saved = await requestToPromise(read.objectStore('keyring').get(KEY_ID));
        await readComplete;
        if (saved?.cryptoKey) return saved.cryptoKey;

        const cryptoKey = await cryptoRef.subtle.generateKey(
          { name: 'AES-GCM', length: 256 },
          false,
          ['encrypt', 'decrypt'],
        );
        const write = database.transaction('keyring', 'readwrite');
        const writeComplete = transactionToPromise(write);
        try {
          // add() is intentional: across tabs, the first writer wins. A later
          // writer must read that key instead of replacing it with another key.
          await requestToPromise(
            write.objectStore('keyring').add({ id: KEY_ID, cryptoKey, extractable: false }),
          );
          await writeComplete;
          return cryptoKey;
        } catch (error) {
          await writeComplete.catch(() => {});
          const retry = database.transaction('keyring', 'readonly');
          const retryComplete = transactionToPromise(retry);
          const winner = await requestToPromise(retry.objectStore('keyring').get(KEY_ID));
          await retryComplete;
          if (winner?.cryptoKey) return winner.cryptoKey;
          throw error;
        }
      })().catch(error => {
        keyPromise = null;
        throw error;
      });
    }
    return keyPromise;
  }

  return Object.freeze({
    databaseName,
    async save(provider, secret) {
      const id = providerId(provider);
      if (typeof secret !== 'string' || secret.length === 0) {
        throw new TypeError('API key must be a non-empty string.');
      }
      const key = await getEncryptionKey();
      const iv = cryptoRef.getRandomValues(new Uint8Array(12));
      const encrypted = await cryptoRef.subtle.encrypt(
        { name: 'AES-GCM', iv },
        key,
        new TextEncoder().encode(secret),
      );
      const database = await getDatabase();
      const transaction = database.transaction('secrets', 'readwrite');
      const completion = transactionToPromise(transaction);
      transaction.objectStore('secrets').put({
        id,
        iv: Array.from(iv),
        ciphertext: Array.from(new Uint8Array(encrypted)),
        updatedAt: new Date().toISOString(),
      });
      await completion;
      return true;
    },
    async get(provider) {
      const id = providerId(provider);
      const database = await getDatabase();
      const read = database.transaction('secrets', 'readonly');
      const readComplete = transactionToPromise(read);
      const saved = await requestToPromise(read.objectStore('secrets').get(id));
      await readComplete;
      if (!saved) return null;
      const key = await getEncryptionKey();
      try {
        const decrypted = await cryptoRef.subtle.decrypt(
          { name: 'AES-GCM', iv: new Uint8Array(saved.iv) },
          key,
          new Uint8Array(saved.ciphertext),
        );
        return new TextDecoder().decode(decrypted);
      } catch {
        throw new Error(`The saved API key for "${id}" could not be decrypted. Re-enter the key to repair the vault.`);
      }
    },
    async remove(provider) {
      const id = providerId(provider);
      const database = await getDatabase();
      const transaction = database.transaction('secrets', 'readwrite');
      const completion = transactionToPromise(transaction);
      transaction.objectStore('secrets').delete(id);
      await completion;
      return true;
    },
    async listProviders() {
      const database = await getDatabase();
      const transaction = database.transaction('secrets', 'readonly');
      const completion = transactionToPromise(transaction);
      const ids = await requestToPromise(transaction.objectStore('secrets').getAllKeys());
      await completion;
      return ids;
    },
    async close() {
      const database = await databasePromise?.catch(() => null);
      database?.close();
      databasePromise = null;
      keyPromise = null;
    },
  });
}


const LEGACY_KEY_DATABASE = 'storyforge-secure-settings';
const LEGACY_KEY_STORE = 'secrets';
const LEGACY_KEY_NAME = 'openrouter_api_key';

async function openLegacyKeyDatabase(indexedDBRef) {
  if (typeof indexedDBRef.databases === 'function') {
    const databases = await indexedDBRef.databases();
    if (!databases.some(database => database.name === LEGACY_KEY_DATABASE)) return null;
  }

  return new Promise((resolve, reject) => {
    let createdDuringLookup = false;
    const request = indexedDBRef.open(LEGACY_KEY_DATABASE, 1);
    request.onupgradeneeded = () => { createdDuringLookup = true; };
    request.onsuccess = async () => {
      const database = request.result;
      if (createdDuringLookup) {
        database.close();
        // Avoid leaving an empty database behind when the old app was never used.
        const deletion = indexedDBRef.deleteDatabase(LEGACY_KEY_DATABASE);
        deletion.onsuccess = () => resolve(null);
        deletion.onerror = () => resolve(null);
        deletion.onblocked = () => resolve(null);
        return;
      }
      if (!database.objectStoreNames.contains(LEGACY_KEY_STORE)) {
        database.close();
        resolve(null);
        return;
      }
      resolve(database);
    };
    request.onerror = () => {
      if (request.error?.name === 'NotFoundError') resolve(null);
      else reject(request.error ?? new Error('Could not inspect the previous API-key store.'));
    };
    request.onblocked = () => reject(new Error('The previous API-key store is blocked by another open tab.'));
  });
}

async function removeLegacyKeyRecord(database) {
  const transaction = database.transaction(LEGACY_KEY_STORE, 'readwrite');
  const completion = transactionToPromise(transaction);
  transaction.objectStore(LEGACY_KEY_STORE).delete(LEGACY_KEY_NAME);
  await completion;
}

export async function migrateLegacyApiKey({
  vault,
  indexedDBRef = globalThis.indexedDB,
} = {}) {
  if (!vault || typeof vault.get !== 'function' || typeof vault.save !== 'function') {
    throw new TypeError('Legacy API-key migration requires the Module 02 credential vault.');
  }
  if (!indexedDBRef) {
    return { migrated: false, found: false, removedLegacyCopy: false, warning: 'IndexedDB is unavailable.' };
  }

  const legacyDatabase = await openLegacyKeyDatabase(indexedDBRef);
  if (!legacyDatabase) {
    return { migrated: false, found: false, removedLegacyCopy: false };
  }

  let legacyValue;
  try {
    const transaction = legacyDatabase.transaction(LEGACY_KEY_STORE, 'readonly');
    const completion = transactionToPromise(transaction);
    legacyValue = await requestToPromise(
      transaction.objectStore(LEGACY_KEY_STORE).get(LEGACY_KEY_NAME),
    );
    await completion;

    if (typeof legacyValue !== 'string' || !legacyValue.trim()) {
      legacyDatabase.close();
      return { migrated: false, found: false, removedLegacyCopy: false };
    }

    const existing = await vault.get('openrouter');
    if (existing !== null && existing !== legacyValue.trim()) {
      legacyDatabase.close();
      return {
        migrated: false,
        found: true,
        conflict: true,
        removedLegacyCopy: false,
        warning: 'A different OpenRouter key is already saved in the new vault; the previous key was left untouched.',
      };
    }

    if (existing === null) {
      await vault.save('openrouter', legacyValue.trim());
    }
    const verified = await vault.get('openrouter');
    if (verified !== legacyValue.trim()) {
      throw new Error('The encrypted vault did not verify the migrated API key.');
    }

    let removedLegacyCopy = false;
    try {
      await removeLegacyKeyRecord(legacyDatabase);
      removedLegacyCopy = true;
    } catch {
      // Keep the readable legacy copy if its cleanup fails; the encrypted copy is verified.
    }
    legacyDatabase.close();
    return {
      migrated: existing === null,
      found: true,
      removedLegacyCopy,
      warning: removedLegacyCopy ? null : 'The key was encrypted and verified, but the old plaintext copy could not be removed.',
    };
  } catch (error) {
    try { legacyDatabase.close(); } catch {}
    return {
      migrated: false,
      found: typeof legacyValue === 'string' && legacyValue.length > 0,
      removedLegacyCopy: false,
      warning: `Legacy API-key migration failed; the original value was left untouched: ${error.message}`,
    };
  }
}
