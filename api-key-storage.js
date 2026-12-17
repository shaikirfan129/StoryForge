/* StoryForge API-key storage adapter.
 * PWA: IndexedDB (origin-scoped; not equivalent to OS secure storage).
 * Android: delegates to a native Capacitor bridge named StoryForgeSecureStorage.
 * The native bridge must use Android Keystore-backed encryption and must never
 * expose the encryption key to JavaScript.
 */
(function (global) {
  'use strict';
  const DB_NAME = 'storyforge-secure-settings';
  const STORE = 'secrets';
  const KEY_NAME = 'openrouter_api_key';
  const NATIVE_BRIDGE = 'StoryForgeSecureStorage';

  function openDb() {
    if (!global.indexedDB) return Promise.reject(new Error('This browser does not support IndexedDB. Open StoryForge in Chrome or another full browser, not an in-app preview.'));
    return new Promise((resolve, reject) => {
      let request;
      try { request = global.indexedDB.open(DB_NAME, 1); }
      catch (error) { reject(new Error('Browser storage could not be opened: ' + error.message)); return; }
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(new Error('Could not open StoryForge key storage: ' + (request.error?.message || 'browser storage error')));
      request.onblocked = () => reject(new Error('StoryForge key storage is blocked by another tab. Close other StoryForge tabs and try again.'));
    });
  }

  async function browserRequest(mode, action, value) {
    const db = await openDb();
    try {
      return await new Promise((resolve, reject) => {
        let result;
        let settled = false;
        const tx = db.transaction(STORE, mode);
        const store = tx.objectStore(STORE);
        const request = action === 'get' ? store.get(KEY_NAME)
          : action === 'set' ? store.put(value, KEY_NAME)
          : store.delete(KEY_NAME);
        request.onsuccess = () => { result = request.result; };
        request.onerror = () => {
          if (!settled) { settled = true; reject(new Error('Key storage request failed: ' + (request.error?.message || 'unknown browser error'))); }
        };
        tx.oncomplete = () => {
          if (!settled) { settled = true; resolve(result); }
        };
        tx.onerror = () => {
          if (!settled) { settled = true; reject(new Error('Key storage transaction failed: ' + (tx.error?.message || 'browser storage error'))); }
        };
        tx.onabort = () => {
          if (!settled) { settled = true; reject(new Error('Key storage was aborted: ' + (tx.error?.message || 'browser storage unavailable or full'))); }
        };
      });
    } finally { db.close(); }
  }

  function nativeBridge() {
    const bridge = global.StoryForgeSecureStorage;
    if (!bridge || typeof bridge.get !== 'function' || typeof bridge.set !== 'function' || typeof bridge.remove !== 'function') return null;
    return bridge;
  }

  function isNative() {
    return !!(global.Capacitor && global.Capacitor.isNativePlatform && global.Capacitor.isNativePlatform());
  }

  async function get() {
    if (isNative()) {
      const bridge = nativeBridge();
      if (!bridge) throw new Error('Secure Android storage is not installed in this APK build yet.');
      return await bridge.get(KEY_NAME);
    }
    return (await browserRequest('readonly', 'get')) || '';
  }

  async function set(value) {
    if (typeof value !== 'string' || !value.trim()) throw new Error('Enter a valid OpenRouter API key.');
    if (isNative()) {
      const bridge = nativeBridge();
      if (!bridge) throw new Error('Secure Android storage is not installed in this APK build yet.');
      await bridge.set(KEY_NAME, value.trim());
      return;
    }
    await browserRequest('readwrite', 'set', value.trim());
  }

  async function remove() {
    if (isNative()) {
      const bridge = nativeBridge();
      if (!bridge) throw new Error('Secure Android storage is not installed in this APK build yet.');
      await bridge.remove(KEY_NAME);
      return;
    }
    await browserRequest('readwrite', 'remove');
  }

  global.StoryForgeApiKeyStorage = Object.freeze({ get, set, remove, isNative });
})(window);
