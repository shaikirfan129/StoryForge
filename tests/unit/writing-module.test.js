import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import {
  chapterContentField,
  countManuscriptWords,
  getChapterPlainText,
  readChapterUpload,
  sortChapterRecords,
  createWritingModule,
} from '../../src/modules/writing/writing-module.js';

test('counts Unicode manuscript words and handles empty text', () => {
  assert.equal(countManuscriptWords('Hello world — नमस्ते తెలుగు café.'), 5);
  assert.equal(countManuscriptWords('   '), 0);
});

test('reads legacy rich-text chapters as safe plain text without executing markup', () => {
  assert.equal(
    getChapterPlainText({ text: '<p>First paragraph.</p><p>Second <strong>paragraph</strong>.</p><script>discard this</script>' }),
    'First paragraph.\nSecond paragraph.',
  );
});

test('uses the canonical content field when editing legacy chapters', () => {
  assert.equal(chapterContentField({ text: 'legacy text', body: 'other' }), 'content');
  assert.equal(chapterContentField({ content: '', text: 'legacy text' }), 'content');
  assert.equal(chapterContentField({ title: 'Outline only' }), 'content');
});

test('an explicitly empty canonical field remains empty instead of reviving legacy text', () => {
  assert.equal(getChapterPlainText({ content: '', text: 'Old legacy manuscript' }), '');
  assert.equal(getChapterPlainText({ content: 'New canonical text', text: 'Old legacy manuscript' }), 'New canonical text');
  assert.equal(getChapterPlainText({ text: 'Legacy manuscript without a canonical field' }), 'Legacy manuscript without a canonical field');
});

test('reads supported chapter uploads and converts HTML safely to plain text', async () => {
  const markdown = await readChapterUpload({
    name: 'chapter-4.md',
    size: 38,
    type: 'text/markdown',
    text: async () => '# Chapter Four\r\n\r\nA new beginning.',
  });
  assert.equal(markdown.fileName, 'chapter-4.md');
  assert.equal(markdown.content, '# Chapter Four\n\nA new beginning.');
  assert.equal(markdown.wordCount, 5);

  const html = await readChapterUpload({
    name: 'chapter-5.html',
    size: 90,
    type: 'text/html',
    text: async () => '<h1>Chapter Five</h1><p>Uploaded <strong>story</strong>.</p><script>ignore()</script>',
  });
  assert.equal(html.content, 'Chapter Five\nUploaded story.');
  assert.equal(html.wordCount, 4);
});


test('reads a real OpenDocument Text archive and converts its paragraphs to plain text', async () => {
  const fixture = readFileSync(new URL('../fixtures/sample-chapter.odt', import.meta.url));
  const result = await readChapterUpload({
    name: 'Chapter_Six.odt',
    size: fixture.byteLength,
    arrayBuffer: async () => fixture.buffer.slice(fixture.byteOffset, fixture.byteOffset + fixture.byteLength),
  });
  assert.equal(result.fileName, 'Chapter_Six.odt');
  assert.equal(
    result.content,
    'Chapter Six\n\nA new beginning.\n\nShe said:   “Hello.”\nThen left.\n\nFinal paragraph.',
  );
  assert.equal(result.wordCount, 12);
});

test('rejects malformed ODT uploads without interpreting them as text', async () => {
  const malformed = new Uint8Array([0x50, 0x4b, 0x03, 0x04]);
  await assert.rejects(
    () => readChapterUpload({
      name: 'broken.odt',
      size: malformed.byteLength,
      arrayBuffer: async () => malformed.buffer,
    }),
    /valid OpenDocument archive/i,
  );
});

test('rejects unsupported, oversized and empty chapter uploads', async () => {
  await assert.rejects(
    () => readChapterUpload({ name: 'chapter.pdf', size: 10, text: async () => 'binary' }),
    /Unsupported chapter file/i,
  );
  await assert.rejects(
    () => readChapterUpload({ name: 'chapter.txt', size: 5 * 1024 * 1024 + 1, text: async () => 'too large' }),
    /5 MB or smaller/i,
  );
  await assert.rejects(
    () => readChapterUpload({ name: 'empty.txt', size: 0, text: async () => '  \n ' }),
    /file is empty/i,
  );
});

test('sorts chapters by saved order and applies stable fallbacks to legacy records', () => {
  const sorted = sortChapterRecords([
    { id: 'third', order: 3 },
    { id: 'legacy-b', title: 'Legacy B' },
    { id: 'first', order: 1 },
    { id: 'legacy-a', title: 'Legacy A' },
  ]);
  assert.deepEqual(sorted.map(chapter => chapter.id), ['first', 'third', 'legacy-a', 'legacy-b']);
});

test('registers an edition-change guard that saves pending manuscript text before switching', async () => {
  const book = { id: 'guard-book', title: 'Guard Book' };
  const edition = { id: 'guard-edition-a', bookId: book.id, title: 'Standard Edition' };
  const chapter = {
    id: 'guard-chapter',
    bookId: book.id,
    editionId: edition.id,
    title: 'Guarded Chapter',
    text: 'Original legacy manuscript',
    wordCount: 3,
    order: 1,
  };
  const records = new Map([[chapter.id, structuredClone(chapter)]]);
  const metadata = new Map([['chapters.active:' + book.id + ':' + edition.id, chapter.id]]);
  const chapterRepository = {
    get: async id => structuredClone(records.get(id) ?? null),
    getAll: async () => [...records.values()].map(record => structuredClone(record)),
    put: async record => { records.set(record.id, structuredClone(record)); },
  };
  const storage = {
    repository(name) {
      if (name !== 'chapters') throw new TypeError('Unexpected repository: ' + name);
      return chapterRepository;
    },
    getMetadata: async key => metadata.get(key) ?? null,
    setMetadata: async (key, value) => { metadata.set(key, value); },
  };
  const library = {
    getActiveBookId: () => book.id,
    getActiveBook: async () => book,
    state: { books: [book] },
    subscribe: () => () => {},
  };
  const guards = new Set();
  let activeEditionId = edition.id;
  const editionManagement = {
    getActiveEditionId: () => activeEditionId,
    getActiveEdition: () => edition,
    subscribe: () => () => {},
    registerEditionChangeGuard(callback) {
      guards.add(callback);
      return () => guards.delete(callback);
    },
  };

  const writing = createWritingModule({ storage, library, editionManagement });
  await writing.initialize();
  const statusElement = { textContent: '' };
  const root = { querySelector: () => statusElement };
  const editor = {
    value: 'Unsaved manuscript draft',
    closest(selector) { return selector === '[data-writing-editor]' ? this : null; },
  };
  writing.handleInput({ target: editor }, { root });

  let switchCompleted = false;
  for (const guard of guards) await guard();
  const savedBeforeSwitch = records.get(chapter.id).content === 'Unsaved manuscript draft';
  activeEditionId = 'guard-edition-b';
  switchCompleted = true;

  assert.equal(savedBeforeSwitch, true);
  assert.equal(switchCompleted, true);
  assert.equal(records.get(chapter.id).content, 'Unsaved manuscript draft');
  assert.equal(records.get(chapter.id).text, 'Original legacy manuscript');
  assert.equal(records.get(chapter.id).wordCount, 3);
  assert.equal(writing.state.dirty, false);
  assert.equal(statusElement.textContent, 'Saved');
  writing.destroy();
});

