import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { countWords } from '../src/modules/editor/word-count.js';

test('word counting handles empty and whitespace-only text', () => {
  assert.equal(countWords(''), 0);
  assert.equal(countWords('   \n\t  '), 0);
});

test('word counting handles spaces, line breaks, punctuation, and Unicode', () => {
  assert.equal(countWords('One   two.\nनमस्ते — four'), 4);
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
});
