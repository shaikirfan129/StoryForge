import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chapterContentField,
  countManuscriptWords,
  getChapterPlainText,
  sortChapterRecords,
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

test('prefers the first existing manuscript field when saving legacy chapters', () => {
  assert.equal(chapterContentField({ text: 'legacy text', body: 'other' }), 'content');
  assert.equal(chapterContentField({ content: '', text: 'legacy text' }), 'content');
  assert.equal(chapterContentField({ title: 'Outline only' }), 'content');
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
