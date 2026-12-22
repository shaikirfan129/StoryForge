import test from 'node:test';
import assert from 'node:assert/strict';
import { validBackupBook } from '../src/modules/editor/content.js';

import {
  createLibraryStore,
  LIBRARY_KEY
} from '../src/modules/library/store.js';
import {
  createBackup,
  remapConflictingIds,
  validateBackupPayload
} from '../src/modules/import-export/backup-manager.js';

function createMemoryStorage(initialValues = {}) {
  const values = new Map(Object.entries(initialValues));

  return {
    values,
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
    removeItem(key) {
      values.delete(key);
    }
  };
}

function createMemoryDatabase(initialRecords = {}) {
  const records = new Map(Object.entries(initialRecords));

  return {
    records,
    async get(key) {
      return records.get(key);
    },
    async set(key, value) {
      records.set(key, value);
    },
    async remove(key) {
      records.delete(key);
    }
  };
}

function createLibraryFixture(title = 'Saved story') {
  return {
    books: [{
      id: 'book-1',
      title,
      chapters: [{
        id: 'chapter-1',
        title: 'Chapter 1',
        text: '<p>Keep this manuscript.</p>'
      }]
    }]
  };
}

test('legacy localStorage data migrates to IndexedDB without changing its key', async () => {
  const library = createLibraryFixture();
  const localStorage = createMemoryStorage({
    [LIBRARY_KEY]: JSON.stringify(library)
  });
  const indexedDb = createMemoryDatabase();
  const store = createLibraryStore({
    localStorageRef: () => localStorage,
    indexedDb,
    now: () => 100
  });

  assert.deepEqual(await store.load(), library);
  assert.equal(indexedDb.records.get('library').data.books[0].title, 'Saved story');
  assert.equal(localStorage.getItem(LIBRARY_KEY), JSON.stringify(library));
  assert.equal(localStorage.getItem('storyforge.library.updated-at.v1'), '100');
});

test('newer IndexedDB data restores the compatibility copy', async () => {
  const olderLibrary = createLibraryFixture('Older browser copy');
  const newerLibrary = createLibraryFixture('Newer IndexedDB copy');
  const localStorage = createMemoryStorage({
    [LIBRARY_KEY]: JSON.stringify(olderLibrary),
    'storyforge.library.updated-at.v1': '100'
  });
  const indexedDb = createMemoryDatabase({
    library: {
      version: 1,
      updatedAt: 200,
      data: newerLibrary
    }
  });
  const store = createLibraryStore({
    localStorageRef: () => localStorage,
    indexedDb,
    now: () => 300
  });

  assert.deepEqual(await store.load(), newerLibrary);
  assert.deepEqual(JSON.parse(localStorage.getItem(LIBRARY_KEY)), newerLibrary);
  assert.equal(localStorage.getItem('storyforge.library.updated-at.v1'), '200');
});

test('saving writes IndexedDB and preserves the legacy library key', async () => {
  const localStorage = createMemoryStorage();
  const indexedDb = createMemoryDatabase();
  const store = createLibraryStore({
    localStorageRef: () => localStorage,
    indexedDb,
    now: () => 400
  });
  const library = createLibraryFixture();
  const messages = [];

  assert.equal(await store.save(library, message => messages.push(message)), true);
  assert.deepEqual(JSON.parse(localStorage.getItem(LIBRARY_KEY)), library);
  assert.deepEqual(indexedDb.records.get('library').data, library);
  assert.match(messages[0], /Saved/);
});

test('browser storage remains a working fallback when IndexedDB is unavailable', async () => {
  const localStorage = createMemoryStorage();
  const indexedDb = {
    async get() {
      throw new Error('IndexedDB unavailable');
    },
    async set() {
      throw new Error('IndexedDB unavailable');
    },
    async remove() {}
  };
  const store = createLibraryStore({
    localStorageRef: () => localStorage,
    indexedDb
  });
  const library = createLibraryFixture();

  assert.equal(await store.save(library), true);
  assert.deepEqual(JSON.parse(localStorage.getItem(LIBRARY_KEY)), library);
});

test('corrupt browser data is archived before restoring a valid IndexedDB copy', async () => {
  const recoveredLibrary = createLibraryFixture('Recovered story');
  const localStorage = createMemoryStorage({
    [LIBRARY_KEY]: '{not valid json'
  });
  const indexedDb = createMemoryDatabase({
    library: {
      version: 1,
      updatedAt: 500,
      data: recoveredLibrary
    }
  });
  const store = createLibraryStore({
    localStorageRef: () => localStorage,
    indexedDb,
    now: () => 600
  });

  assert.deepEqual(await store.load(), recoveredLibrary);
  assert.deepEqual(JSON.parse(localStorage.getItem(LIBRARY_KEY)), recoveredLibrary);
  assert.equal(localStorage.getItem('storyforge.library.recovery.500'), '{not valid json');
});

test('corrupt browser data remains untouched when no valid IndexedDB copy exists', async () => {
  const originalData = '{not valid json';
  const localStorage = createMemoryStorage({
    [LIBRARY_KEY]: originalData
  });
  const messages = [];
  const store = createLibraryStore({
    localStorageRef: () => localStorage,
    indexedDb: createMemoryDatabase()
  });

  assert.deepEqual(await store.load(message => messages.push(message)), { books: [] });
  assert.equal(localStorage.getItem(LIBRARY_KEY), originalData);
  assert.match(messages[0], /original data was left untouched/);
});

test('version 2 backups are created and version 1 backups remain importable', () => {
  const library = createLibraryFixture();
  const backup = createBackup(library);
  const validateBook = book => Boolean(book?.id && book?.title && Array.isArray(book.chapters));

  assert.equal(backup.format, 'storyforge-backup');
  assert.equal(backup.version, 2);
  assert.deepEqual(validateBackupPayload(backup, validateBook), library.books);
  assert.deepEqual(
    validateBackupPayload({
      format: 'storyforge-backup',
      version: 1,
      data: library
    }, validateBook),
    library.books
  );
  assert.equal(validateBackupPayload({
    format: 'storyforge-backup',
    version: 99,
    data: library
  }, validateBook), null);
});

test('backup import remaps book, edition and chapter IDs without changing source data', () => {
  const incoming = {
    id: 'book-1',
    title: 'Imported story',
    chapters: [{ id: 'chapter-1', title: 'Chapter 1', text: 'First edition text' }],
    editions: [
      {
        id: 'edition-1',
        name: 'First Edition',
        chapters: [{ id: 'chapter-1', title: 'Chapter 1', text: 'First edition text' }]
      },
      {
        id: 'edition-2',
        name: 'Second Edition',
        chapters: [{ id: 'chapter-2', title: 'Chapter 1', text: 'Second edition text' }]
      }
    ]
  };
  let nextId = 0;
  const remapped = remapConflictingIds(
    [incoming],
    [{
      id: 'book-1',
      chapters: [{ id: 'chapter-1' }, { id: 'chapter-2' }],
      editions: [{ id: 'edition-1', chapters: [{ id: 'chapter-1' }, { id: 'chapter-2' }] }]
    }],
    () => 'new-' + (++nextId)
  );

  assert.notEqual(remapped[0].id, 'book-1');
  assert.notEqual(remapped[0].editions[0].id, 'edition-1');
  assert.notEqual(remapped[0].editions[0].chapters[0].id, 'chapter-1');
  assert.notEqual(remapped[0].editions[1].chapters[0].id, 'chapter-2');
  assert.equal(remapped[0].chapters, remapped[0].editions[0].chapters);
  assert.equal(remapped[0].editions[1].chapters[0].text, 'Second edition text');
  assert.equal(incoming.editions[0].chapters[0].id, 'chapter-1');
});

test('backup validation rejects malformed edition data before import', () => {
  const valid = createLibraryFixture().books[0];
  valid.editions = [{
    id: 'edition-1',
    name: 'Standard Edition',
    chapters: valid.chapters
  }];

  assert.equal(validBackupBook(valid), true);
  assert.equal(validBackupBook({
    ...valid,
    editions: [{ id: 'edition-2', name: 'Broken Edition', chapters: 'not-an-array' }]
  }), false);
});

test('a failed recovery archive prevents replacing the original browser data', async () => {
  const originalData = '{not valid json';
  const values = new Map([[LIBRARY_KEY, originalData]]);
  const localStorage = {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      if (key.startsWith('storyforge.library.recovery.')) {
        throw new Error('Storage quota exceeded');
      }

      values.set(key, String(value));
    }
  };
  const indexedDb = {
    async get() {
      throw new Error('IndexedDB unavailable');
    },
    async set() {
      throw new Error('IndexedDB unavailable');
    },
    async remove() {}
  };
  const store = createLibraryStore({
    localStorageRef: () => localStorage,
    indexedDb
  });

  assert.equal(await store.save(createLibraryFixture()), false);
  assert.equal(localStorage.getItem(LIBRARY_KEY), originalData);
});

test('rapid editor saves are coalesced into one IndexedDB write', async () => {
  const localStorage = createMemoryStorage();
  const records = new Map();
  let writeCount = 0;
  let timestamp = 0;
  const indexedDb = {
    async get(key) {
      return records.get(key);
    },
    async set(key, value) {
      writeCount += 1;
      records.set(key, value);
    },
    async remove(key) {
      records.delete(key);
    }
  };
  const store = createLibraryStore({
    localStorageRef: () => localStorage,
    indexedDb,
    now: () => ++timestamp,
    saveDelayMs: 20
  });

  const first = createLibraryFixture('First edit');
  const second = createLibraryFixture('Second edit');
  const latest = createLibraryFixture('Latest edit');

  const results = await Promise.all([
    store.save(first),
    store.save(second),
    store.save(latest)
  ]);

  assert.deepEqual(results, [true, true, true]);
  assert.equal(writeCount, 1);
  assert.equal(records.get('library').data.books[0].title, 'Latest edit');
  assert.equal(JSON.parse(localStorage.getItem(LIBRARY_KEY)).books[0].title, 'Latest edit');
});

test('IndexedDB wins when the legacy compatibility copy cannot be updated', async () => {
  const oldLibrary = createLibraryFixture('Older local copy');
  const newLibrary = createLibraryFixture('Newer IndexedDB copy');
  const values = new Map([[LIBRARY_KEY, JSON.stringify(oldLibrary)]]);
  const localStorage = {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      if (key === LIBRARY_KEY) {
        throw new Error('Browser storage quota exceeded');
      }

      values.set(key, String(value));
    }
  };
  const indexedDb = createMemoryDatabase();
  const store = createLibraryStore({
    localStorageRef: () => localStorage,
    indexedDb,
    now: () => 1000
  });

  assert.equal(await store.save(newLibrary), true);
  assert.equal(localStorage.getItem('storyforge.library.updated-at.v1'), '999');
  assert.deepEqual(await store.load(), newLibrary);
  assert.equal(localStorage.getItem(LIBRARY_KEY), JSON.stringify(oldLibrary));
});
