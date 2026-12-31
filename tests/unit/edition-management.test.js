import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateEditionChapterStats,
  chooseDefaultEdition,
  isEditionArchived,
  standardEditionId,
} from '../../src/modules/edition-management/edition-management-module.js';

test('standard edition ids are deterministic and scoped to each book', () => {
  assert.equal(standardEditionId('book-a'), standardEditionId('book-a'));
  assert.notEqual(standardEditionId('book-a'), standardEditionId('book-b'));
});

test('default selection respects the book default and excludes archived editions', () => {
  const editions = [
    { id: 'archived', isDefault: true, status: 'archived' },
    { id: 'active-first', status: 'active' },
    { id: 'active-default', status: 'active' },
  ];
  assert.equal(chooseDefaultEdition({ defaultEditionId: 'active-default' }, editions).id, 'active-default');
  assert.equal(chooseDefaultEdition({ defaultEditionId: 'archived' }, editions).id, 'active-first');
  assert.equal(isEditionArchived(editions[0]), true);
});

test('edition statistics count only the supplied edition chapter collection', () => {
  assert.deepEqual(calculateEditionChapterStats([
    { wordCount: 12 },
    { text: '<p>Hello world.</p>' },
    { title: 'Outline only' },
  ]), { chapters: 3, words: 14 });
});
