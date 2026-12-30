import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeBook } from '../src/modules/library/book-model.js';
import {
  archiveEdition,
  createEdition,
  deleteEdition,
  getActiveEdition,
  getDefaultEdition,
  getEditionSummary,
  renameEdition,
  restoreEdition,
  setDefaultEdition,
  switchEdition,
  validateEditionName
} from '../src/modules/library/edition-manager.js';

function makeBook() {
  return normalizeBook({
    id: 'book-1',
    title: 'Edition test',
    chapters: [
      { id: 'chapter-standard', title: 'Chapter 1', text: 'Original Standard manuscript.' }
    ]
  });
}

let idCounter = 0;
const makeId = prefix => prefix + '-' + (++idCounter);

test('legacy chapters migrate into Standard Edition without changing chapter content or IDs', () => {
  const chapter = { id: 'legacy-chapter', title: 'Opening', text: '<p>Original formatted text.</p>' };
  const book = normalizeBook({ id: 'legacy', title: 'Legacy book', chapters: [chapter] });

  assert.equal(book.editions.length, 1);
  assert.equal(book.editions[0].name, 'Standard Edition');
  assert.equal(book.editions[0].chapters[0].id, 'legacy-chapter');
  assert.equal(book.editions[0].chapters[0].text, '<p>Original formatted text.</p>');
  assert.equal(book.chapters, book.editions[0].chapters);
  assert.equal(book.defaultEditionId, book.editions[0].id);
  assert.equal(book.activeEditionId, book.editions[0].id);
});

test('existing editions and their chapters survive normalization', () => {
  const book = normalizeBook({
    id: 'multi',
    title: 'Multi edition',
    editions: [
      { id: 'standard', name: 'Standard Edition', chapters: [{ id: 'one', text: 'One' }] },
      { id: 'revised', name: 'Revised Edition', chapters: [{ id: 'two', text: 'Two' }] }
    ],
    defaultEditionId: 'revised',
    activeEditionId: 'revised'
  });

  assert.equal(book.editions.length, 2);
  assert.equal(book.chapters[0].text, 'Two');
  assert.equal(book.defaultEditionId, 'revised');
  assert.equal(book.activeEditionId, 'revised');
  assert.equal(book.editions[0].chapters[0].text, 'One');
});

test('edition names are required, trimmed and unique without case sensitivity', () => {
  const book = makeBook();
  assert.equal(validateEditionName(book, '  '), 'Enter an edition name.');
  assert.equal(validateEditionName(book, ' standard edition '), 'An edition with this name already exists.');
  assert.equal(validateEditionName(book, 'Revised Edition'), '');
});

test('new edition starts with isolated chapters and becomes active without replacing Standard', () => {
  const book = makeBook();
  const originalChapters = book.editions[0].chapters;
  const result = createEdition(book, { name: 'Revised Edition', description: 'A clean revision.' }, makeId);

  assert.equal(result.error, '');
  assert.equal(book.editions.length, 2);
  assert.equal(result.edition.chapters.length, 0);
  assert.equal(book.activeEditionId, result.edition.id);
  assert.equal(book.chapters, result.edition.chapters);
  assert.equal(book.editions[0].chapters, originalChapters);
  assert.equal(originalChapters[0].text, 'Original Standard manuscript.');
});

test('rename updates edition metadata without touching manuscript content', () => {
  const book = makeBook();
  const edition = createEdition(book, { name: 'Draft' }, makeId).edition;
  edition.chapters.push({ id: 'draft-chapter', title: 'Draft', text: 'Draft content.' });

  const result = renameEdition(book, edition.id, { name: 'Revised', description: 'Edited notes.' });

  assert.equal(result.error, '');
  assert.equal(edition.name, 'Revised');
  assert.equal(edition.description, 'Edited notes.');
  assert.equal(edition.chapters[0].text, 'Draft content.');
});

test('switching editions only changes the active chapter collection', () => {
  const book = makeBook();
  const standard = book.editions[0];
  const revised = createEdition(book, { name: 'Revised' }, makeId).edition;
  revised.chapters.push({ id: 'revised-chapter', title: 'Chapter 1', text: 'Revised text.' });

  switchEdition(book, standard.id);
  assert.equal(book.chapters[0].text, 'Original Standard manuscript.');
  switchEdition(book, revised.id);
  assert.equal(book.chapters[0].text, 'Revised text.');
  assert.equal(standard.chapters[0].text, 'Original Standard manuscript.');
});

test('default edition controls opening selection independently of current selection', () => {
  const book = makeBook();
  const revised = createEdition(book, { name: 'Revised' }, makeId).edition;
  assert.equal(setDefaultEdition(book, revised.id).error, '');
  switchEdition(book, book.editions[0].id);
  assert.equal(getDefaultEdition(book).id, revised.id);
  assert.equal(getActiveEdition(book).id, book.editions[0].id);
});

test('archived editions remain stored but cannot be selected and can be restored', () => {
  const book = makeBook();
  const revised = createEdition(book, { name: 'Revised' }, makeId).edition;
  revised.chapters.push({ id: 'revised-chapter', title: 'Chapter 1', text: 'Keep this text.' });

  assert.equal(archiveEdition(book, revised.id).error, '');
  assert.ok(revised.archivedAt);
  assert.equal(switchEdition(book, revised.id).error, 'Restore this edition before opening it.');
  assert.equal(restoreEdition(book, revised.id).error, '');
  assert.equal(revised.archivedAt, undefined);
  assert.equal(revised.chapters[0].text, 'Keep this text.');
});

test('the final available edition cannot be archived or deleted', () => {
  const book = makeBook();
  const onlyEditionId = book.editions[0].id;
  assert.match(archiveEdition(book, onlyEditionId).error, /final available edition/);
  assert.match(deleteEdition(book, onlyEditionId).error, /at least one edition/);
});

test('archiving or deleting active/default edition selects a valid replacement', () => {
  const book = makeBook();
  const standard = book.editions[0];
  const revised = createEdition(book, { name: 'Revised' }, makeId).edition;

  assert.equal(setDefaultEdition(book, revised.id).error, '');
  assert.equal(archiveEdition(book, revised.id).error, '');
  assert.equal(book.defaultEditionId, standard.id);
  assert.equal(book.activeEditionId, standard.id);
  assert.equal(deleteEdition(book, revised.id).error, '');
  assert.equal(book.editions.length, 1);
  assert.equal(book.editions[0].id, standard.id);
});

test('edition summary counts words and chapters separately per edition', () => {
  const book = makeBook();
  const revised = createEdition(book, { name: 'Revised' }, makeId).edition;
  revised.chapters.push({ id: 'r1', text: 'One two three.' });

  assert.deepEqual(getEditionSummary(book), [
    { id: book.editions[0].id, name: 'Standard Edition', description: '', archived: false, chapterCount: 1, wordCount: 3 },
    { id: revised.id, name: 'Revised', description: '', archived: false, chapterCount: 1, wordCount: 3 }
  ]);
});

test('backup ID remapping preserves default and active edition references', async () => {
  const { remapConflictingIds } = await import('../src/modules/import-export/backup-manager.js');
  const existingBooks = [{
    id: 'existing-book',
    editions: [{ id: 'shared-edition', chapters: [{ id: 'shared-chapter', text: 'Existing' }] }]
  }];
  const incoming = [{
    id: 'incoming-book',
    defaultEditionId: 'shared-edition',
    activeEditionId: 'shared-edition',
    editions: [{
      id: 'shared-edition',
      name: 'Imported Edition',
      chapters: [{ id: 'shared-chapter', text: 'Imported manuscript' }]
    }]
  }];
  let nextId = 0;

  const [imported] = remapConflictingIds(incoming, existingBooks, () => 'remapped-' + (++nextId));

  assert.notEqual(imported.editions[0].id, 'shared-edition');
  assert.equal(imported.defaultEditionId, imported.editions[0].id);
  assert.equal(imported.activeEditionId, imported.editions[0].id);
  assert.notEqual(imported.editions[0].chapters[0].id, 'shared-chapter');
  assert.equal(imported.editions[0].chapters[0].text, 'Imported manuscript');
});
