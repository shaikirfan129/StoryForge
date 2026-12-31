import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateWritingProgress,
  countWords,
  getChapterWordCount,
} from '../../src/modules/book-overview/book-overview-module.js';

test('counts Unicode words from rich-text chapter content while ignoring markup and scripts', () => {
  assert.equal(
    countWords('<p>Hello <strong>world</strong>.</p><script>ignored words</script><p>Olá, café!</p>'),
    4,
  );
});

test('prefers a stored word count and falls back to saved chapter text', () => {
  assert.equal(getChapterWordCount({ wordCount: 42, text: 'one two' }), 42);
  assert.equal(getChapterWordCount({ wordCount: 0, text: 'one two three' }), 3);
  assert.equal(getChapterWordCount({ text: '<p>One two three.</p>' }), 3);
  assert.equal(getChapterWordCount({ content: 'A saved draft.' }), 3);
  assert.equal(getChapterWordCount({ title: 'Outline only' }), 0);
});

test('calculates progress from chapters with manuscript text without inventing a target', () => {
  assert.deepEqual(calculateWritingProgress([
    { id: 'one', text: 'A short beginning.' },
    { id: 'two', wordCount: 10 },
    { id: 'three', title: 'Outline only' },
  ]), {
    chapters: 3,
    writtenChapters: 2,
    words: 13,
    percent: 67,
  });
  assert.deepEqual(calculateWritingProgress([]), {
    chapters: 0,
    writtenChapters: 0,
    words: 0,
    percent: 0,
  });
});
