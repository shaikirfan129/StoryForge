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

test('derives chapter word counts from manuscript text and ignores stale cached counters', () => {
  assert.equal(getChapterWordCount({ wordCount: 42, text: 'one two' }), 2);
  assert.equal(getChapterWordCount({ wordCount: 999, content: 'fresh saved manuscript text' }), 4);
  assert.equal(getChapterWordCount({ content: '', text: 'Old legacy manuscript' }), 0);
  assert.equal(getChapterWordCount({ wordCount: 0, text: 'one two three' }), 3);
  assert.equal(getChapterWordCount({ text: '<p>One two three.</p>' }), 3);
  assert.equal(getChapterWordCount({ content: 'A saved draft.' }), 3);
  assert.equal(getChapterWordCount({ title: 'Outline only' }), 0);
});

test('calculates progress from chapters with manuscript text without inventing a target', () => {
  assert.deepEqual(calculateWritingProgress([
    { id: 'one', text: 'A short beginning.' },
    { id: 'two', wordCount: 10, text: 'one two three four five six seven eight nine ten' },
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
