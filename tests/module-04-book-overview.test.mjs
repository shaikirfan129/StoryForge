import test from 'node:test';
import assert from 'node:assert/strict';
import { getBookOverviewStats } from '../src/modules/library/book-overview.js';
import { normalizeBook, addBookDefaults, normalizeGenres } from '../src/modules/library/book-model.js';

test('book overview counts chapters and words across editions', () => {
  const book = {
    chapters: [{ id: 'legacy', text: 'Legacy chapter' }],
    editions: [
      { name: 'Standard', chapters: [{ text: '<p>First edition chapter</p>' }] },
      { name: 'Alternate', chapters: [{ text: 'Another chapter with four words' }] }
    ]
  };

  const stats = getBookOverviewStats(book, value => value.replace(/<[^>]*>/g, ' '));

  assert.equal(stats.editionCount, 2);
  assert.equal(stats.chapterCount, 2);
  assert.equal(stats.wordCount, 8);
});

test('book overview handles missing optional book data safely', () => {
  assert.deepEqual(getBookOverviewStats({}), {
    editionCount: 1,
    chapterCount: 0,
    wordCount: 0,
    bibleSheetsCompleted: 0,
    bibleSheetCount: 0,
    noteCount: 0,
    plannerTaskCount: 0,
    completedPlannerTaskCount: 0
  });
});

test('book overview counts populated Bible sheets and completed planner tasks', () => {
  const stats = getBookOverviewStats({
    bible: { Characters: 'Vihaan', Timeline: '  ', Lore: 'World history' },
    notes: [{ id: 'note-1' }],
    planner: { items: [
      { status: 'completed' },
      { status: 'planned' },
      { status: 'completed' }
    ] }
  });

  assert.equal(stats.bibleSheetsCompleted, 2);
  assert.equal(stats.noteCount, 1);
  assert.equal(stats.plannerTaskCount, 3);
  assert.equal(stats.completedPlannerTaskCount, 2);
});


test('book genres normalize legacy and multiple genre values without duplicates', () => {
  const legacyBook = normalizeBook({ id: 'legacy', title: 'Legacy', genre: 'Fantasy' });
  assert.deepEqual(legacyBook.genres, ['Fantasy']);

  const multiGenreBook = addBookDefaults({
    id: 'multi', title: 'Multi-genre', genres: ['Fantasy', 'Mystery', ' fantasy ']
  });
  assert.deepEqual(multiGenreBook.genres, ['Fantasy', 'Mystery']);
});

test('genre normalization preserves the first spelling when removing duplicates', () => {
  assert.deepEqual(
    normalizeGenres([' Fantasy ', 'Mystery', 'fantasy', '', ' Mystery ']),
    ['Fantasy', 'Mystery']
  );
});
