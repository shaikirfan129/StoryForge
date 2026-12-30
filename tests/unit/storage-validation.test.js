import test from 'node:test';
import assert from 'node:assert/strict';
import { validateBackupShape, validateRecord } from '../../src/storage/validation.js';

test('validates the shared entity contracts without discarding module-owned fields', () => {
  const record = {
    id: 'book-1',
    title: 'The Book',
    authorNotes: { mood: 'quiet' },
    createdAt: '2026-12-31T00:00:00.000Z',
  };
  assert.deepEqual(validateRecord('books', record), { valid: true, errors: [] });
  assert.equal(record.authorNotes.mood, 'quiet');
});

test('rejects incomplete entities and unknown repositories', () => {
  assert.equal(validateRecord('chapters', { id: 'chapter-1', title: 'Chapter 1' }).valid, false);
  assert.equal(validateRecord('unknown', { id: 'record-1' }).valid, false);
  assert.equal(validateRecord('books', { id: '', title: 'No id' }).valid, false);
});

test('accepts the supported backup envelope and rejects unsupported versions', () => {
  const backup = {
    format: 'storyforge-backup',
    version: 1,
    exportedAt: '2026-12-31T00:00:00.000Z',
    data: { books: [], series: [], chapters: [], editions: [], storyBible: [] },
  };
  assert.equal(validateBackupShape(backup).valid, true);
  assert.equal(validateBackupShape({ ...backup, version: 99 }).valid, false);
  assert.equal(validateBackupShape({ ...backup, data: { books: {} } }).valid, false);
});
