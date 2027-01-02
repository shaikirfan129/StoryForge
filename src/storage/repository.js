import { assertValidRecord } from './validation.js?v=20270102-module11-notes-1';
import { requestToPromise, transactionToPromise } from './idb-utils.js';

export function createRepository({ getDatabase, storeName }) {
  if (typeof getDatabase !== 'function') throw new TypeError('Repository requires a database provider.');
  if (typeof storeName !== 'string' || !storeName) throw new TypeError('Repository requires a store name.');

  async function request(mode, action) {
    const database = await getDatabase();
    const transaction = database.transaction(storeName, mode);
    const completion = transactionToPromise(transaction);
    try {
      const result = await requestToPromise(action(transaction.objectStore(storeName)));
      await completion;
      return result;
    } catch (error) {
      try { transaction.abort(); } catch {}
      await completion.catch(() => {});
      throw error;
    }
  }

  return Object.freeze({
    storeName,
    async get(id) {
      if (typeof id !== 'string' || !id) throw new TypeError('Record id must be a non-empty string.');
      return request('readonly', store => store.get(id));
    },
    async getAll() {
      return request('readonly', store => store.getAll());
    },
    async put(record) {
      assertValidRecord(storeName, record);
      return request('readwrite', store => store.put(structuredClone(record)));
    },
    async delete(id) {
      if (typeof id !== 'string' || !id) throw new TypeError('Record id must be a non-empty string.');
      await request('readwrite', store => store.delete(id));
      return true;
    },
    async count() {
      return request('readonly', store => store.count());
    },
  });
}
