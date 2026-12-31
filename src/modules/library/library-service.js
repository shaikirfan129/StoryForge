import { createId } from '../../storage/idb-utils.js';
import { validateRecord } from '../../storage/validation.js';

const timestamp = () => new Date().toISOString();

function cleanText(value, field, { required = false, max = 20000 } = {}) {
  const text = String(value ?? '').trim();
  if (required && !text) throw new TypeError(`${field} is required.`);
  if (text.length > max) throw new TypeError(`${field} must be ${max} characters or fewer.`);
  return text;
}

function normaliseGenres(value) {
  const values = Array.isArray(value) ? value : String(value ?? '').split(',');
  return [...new Set(values.map(item => String(item).trim()).filter(Boolean))].slice(0, 20);
}

function assertValidSeries(record) {
  const result = validateRecord('series', record);
  if (!result.valid) throw new TypeError(result.errors.join(' '));
}

function assertValidBook(record) {
  const result = validateRecord('books', record);
  if (!result.valid) throw new TypeError(result.errors.join(' '));
}

function withTimestamp(record, date = timestamp()) {
  return { ...record, updatedAt: date };
}

export function createLibraryService({ storage, cryptoRef = globalThis.crypto, now = timestamp } = {}) {
  if (!storage?.open || typeof storage.repository !== 'function') {
    throw new TypeError('Library service requires the Module 02 storage service.');
  }

  const books = storage.repository('books');
  const series = storage.repository('series');

  async function listBooks({ includeTrash = false } = {}) {
    const records = await books.getAll();
    return records.filter(book => includeTrash || !book.deletedAt);
  }

  async function getBook(id) {
    if (typeof id !== 'string' || !id) throw new TypeError('Book id is required.');
    return books.get(id);
  }

  async function listSeries() {
    return series.getAll();
  }

  async function saveBook(input = {}) {
    const id = input.id || createId(cryptoRef);
    const previous = input.id ? await books.get(input.id) : null;
    if (input.id && !previous) throw new Error('This book no longer exists. Refresh your library and try again.');

    const title = cleanText(input.title, 'Book title', { required: true, max: 240 });
    const author = cleanText(input.author, 'Author', { max: 240 });
    const description = cleanText(input.description ?? input.synopsis, 'Description', { max: 12000 });
    const cover = cleanText(input.cover, 'Cover URL', { max: 2_000_000 });
    const status = cleanText(input.status || 'in-progress', 'Status', { required: true, max: 80 });
    const genreList = normaliseGenres(input.genres ?? input.genre);
    const seriesId = cleanText(input.seriesId, 'Series id', { max: 200 });

    if (seriesId && !(await series.get(seriesId))) {
      throw new Error('The selected series no longer exists. Refresh the library and choose another series.');
    }

    const date = now();
    const record = {
      ...(previous ?? {}),
      ...input,
      id,
      title,
      author,
      description,
      synopsis: description,
      cover,
      status,
      genres: genreList,
      ...(seriesId ? { seriesId } : {}),
      ...(!seriesId ? { seriesId: undefined } : {}),
      createdAt: previous?.createdAt ?? date,
      updatedAt: date,
    };

    if (previous?.deletedAt) delete record.deletedAt;
    if (!seriesId) delete record.seriesId;
    assertValidBook(record);

    // Validate the relationship and save while holding both stores in one
    // read/write transaction. A simultaneous series deletion cannot leave a
    // newly saved book pointing at a missing series.
    const database = await storage.open();
    const transaction = database.transaction(['books', 'series'], 'readwrite');
    const completion = new Promise((resolve, reject) => {
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(transaction.error ?? new Error('Book save was aborted.'));
      transaction.onerror = () => reject(transaction.error ?? new Error('Book save failed.'));
    });

    if (seriesId) {
      const request = transaction.objectStore('series').get(seriesId);
      request.onsuccess = () => {
        if (!request.result) {
          try { transaction.abort(); } catch {}
          return;
        }
        transaction.objectStore('books').put(record);
      };
      request.onerror = () => {
        try { transaction.abort(); } catch {}
      };
    } else {
      transaction.objectStore('books').put(record);
    }

    try {
      await completion;
    } catch (error) {
      if (seriesId && !(await series.get(seriesId))) {
        throw new Error('The selected series no longer exists. The book was not saved.');
      }
      throw error;
    }
    return record;
  }

  async function saveSeries(input = {}) {
    const id = input.id || createId(cryptoRef);
    const previous = input.id ? await series.get(input.id) : null;
    if (input.id && !previous) throw new Error('This series no longer exists. Refresh your library and try again.');
    const record = {
      ...(previous ?? {}),
      ...input,
      id,
      title: cleanText(input.title, 'Series title', { required: true, max: 240 }),
      description: cleanText(input.description, 'Series description', { max: 12000 }),
      createdAt: previous?.createdAt ?? now(),
      updatedAt: now(),
    };
    assertValidSeries(record);
    await series.put(record);
    return record;
  }

  async function moveBookToTrash(id) {
    const record = await books.get(id);
    if (!record) throw new Error('This book no longer exists.');
    if (record.deletedAt) return record;
    const updated = withTimestamp({ ...record, deletedAt: now() }, now());
    await books.put(updated);
    return updated;
  }

  async function restoreBook(id) {
    const record = await books.get(id);
    if (!record) throw new Error('This book no longer exists.');
    if (!record.deletedAt) return record;
    const updated = { ...record, updatedAt: now() };
    delete updated.deletedAt;
    await books.put(updated);
    return updated;
  }

  async function deleteSeries(id) {
    if (typeof id !== 'string' || !id) throw new TypeError('Series id is required.');
    const database = await storage.open();
    const transaction = database.transaction(['books', 'series'], 'readwrite');
    const completion = new Promise((resolve, reject) => {
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(transaction.error ?? new Error('Series deletion was aborted.'));
      transaction.onerror = () => reject(transaction.error ?? new Error('Series deletion failed.'));
    });
    const bookStore = transaction.objectStore('books');
    const seriesStore = transaction.objectStore('series');
    const seriesRequest = seriesStore.get(id);

    seriesRequest.onsuccess = () => {
      if (!seriesRequest.result) {
        try { transaction.abort(); } catch {}
        return;
      }
      const booksRequest = bookStore.getAll();
      booksRequest.onsuccess = () => {
        const detached = booksRequest.result.filter(book => book.seriesId === id);
        for (const book of detached) {
          const updated = { ...book, updatedAt: now() };
          delete updated.seriesId;
          bookStore.put(updated);
        }
        seriesStore.delete(id);
      };
      booksRequest.onerror = () => {
        try { transaction.abort(); } catch {}
      };
    };
    seriesRequest.onerror = () => {
      try { transaction.abort(); } catch {}
    };

    try {
      await completion;
    } catch (error) {
      if (!(await series.get(id))) throw new Error('This series no longer exists.');
      throw error;
    }
    return true;
  }

  return Object.freeze({
    listBooks,
    getBook,
    listSeries,
    saveBook,
    saveSeries,
    moveBookToTrash,
    restoreBook,
    deleteSeries,
  });
}
