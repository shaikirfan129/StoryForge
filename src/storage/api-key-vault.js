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
