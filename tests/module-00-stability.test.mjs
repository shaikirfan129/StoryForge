import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { countWords } from '../src/modules/editor/word-count.js';
import { normalizeLibrary, STORY_BIBLE_SHEETS } from '../src/modules/library/book-model.js';
import { createBookContextManager } from '../src/modules/ai/context-manager.js';
import { createLibraryStore, LIBRARY_KEY } from '../src/modules/library/store.js';
import { remapConflictingIds, validateBackupPayload } from '../src/modules/import-export/backup-manager.js';

test('word counting handles empty and whitespace-only text', () => {
  assert.equal(countWords(''), 0);
  assert.equal(countWords('   \n\t  '), 0);
});

test('word counting handles spaces, line breaks, punctuation, and Unicode', () => {
  assert.equal(countWords('One   two.\nनमस्ते four'), 4);
});

test('Create a Story overlay has a valid CSS selector separator', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /\.story-form-overlay\s*\{/);
  assert.doesNotMatch(html, /\\n\.story-form-overlay/);
});

test('service worker caches the word-count module and uses a versioned shell cache', async () => {
  const source = await readFile(new URL('../service-worker.js', import.meta.url), 'utf8');
  assert.match(source, /storyforge-shell-v\d+/);
  assert.match(source, /\.\/src\/modules\/editor\/word-count\.js/);
  assert.match(source, /\.\/src\/modules\/storage\/indexed-db\.js/);
});


test('legacy books normalize without losing manuscript chapters or Bible notes', () => {
  const book = {
    id: 'book-1',
    title: 'Legacy story',
    chapters: [{ id: 'chapter-1', title: 'Chapter 1', text: '<p>Saved text</p>' }],
    bible: { Identity: 'A hero story', Characters: 'Mira is the lead' }
  };
  const library = normalizeLibrary({ books: [book] });
  assert.equal(library.books[0].chapters[0].text, '<p>Saved text</p>');
  assert.equal(library.books[0].bible['Story Overview'], 'A hero story');
  assert.equal(library.books[0].bible.Characters, 'Mira is the lead');
  assert.deepEqual(Object.keys(library.books[0].bible).sort(), [...STORY_BIBLE_SHEETS].sort());
  assert.equal(library.books[0].editions[0].chapters, library.books[0].chapters);
  assert.deepEqual(library.books[0].notes, []);
  assert.deepEqual(library.books[0].planner, { items: [] });
});

test('book context is unloaded when switching books and when leaving', () => {
  const unloaded = [];
  const manager = createBookContextManager({ onUnload: context => unloaded.push(context) });
  manager.enter({ id: 'book-a' }, { id: 'edition-a' }, { id: 'chapter-a' });
  assert.equal(manager.current().bookId, 'book-a');
  manager.enter({ id: 'book-b' }, { id: 'edition-b' }, { id: 'chapter-b' });
  assert.equal(unloaded.length, 1);
  assert.equal(unloaded[0].bookId, 'book-a');
  assert.equal(manager.current().bookId, 'book-b');
  manager.leave();
  assert.equal(manager.current(), null);
  assert.equal(unloaded.length, 2);
});

test('library storage round-trips data using the existing storage key', async () => {
  const values = new Map();
  const localStorage = {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value))
  };
  const records = new Map();
  const indexedDb = {
    get: async key => records.get(key),
    set: async (key, value) => records.set(key, value),
    remove: async key => records.delete(key)
  };
  const store = createLibraryStore({
    localStorageRef: () => localStorage,
    indexedDb,
    now: () => 123
  });
  const library = { books: [{ id: 'book-1', title: 'Saved story', chapters: [] }] };

  assert.equal(await store.save(library), true);
  assert.equal(values.has(LIBRARY_KEY), true);
  assert.deepEqual(await store.load(), library);
});

test('backup validation rejects malformed data and ID remapping preserves imported text', () => {
  const valid = { id: 'book-1', title: 'Imported', chapters: [{ id: 'chapter-1', title: 'One', text: 'Keep me' }] };
  assert.deepEqual(validateBackupPayload({ data: { books: [valid] } }, book => !!book?.id), [valid]);
  assert.equal(validateBackupPayload({ data: { books: [{ title: 'Broken' }] } }, book => !!book?.id), null);
  let next = 0;
  const remapped = remapConflictingIds([valid], [{ id: 'book-1', chapters: [{ id: 'chapter-1' }] }], () => 'new-' + (++next));
  assert.notEqual(remapped[0].id, 'book-1');
  assert.notEqual(remapped[0].chapters[0].id, 'chapter-1');
  assert.equal(remapped[0].chapters[0].text, 'Keep me');
  assert.equal(valid.id, 'book-1');
});
