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
    data: { books: [], series: [], chapters: [], editions: [], storyBible: [], storyBibleProposals: [], storyBibleRevisions: [] },
  };
  assert.equal(validateBackupShape(backup).valid, true);
  assert.equal(validateBackupShape({ ...backup, version: 99 }).valid, false);
  assert.equal(validateBackupShape({ ...backup, data: { books: {} } }).valid, false);
});


test('validates Module 09 proposal and revision records without treating proposals as canon', () => {
  const proposal = {
    id: 'proposal-1',
    bookId: 'book-1',
    sourceChapterId: 'chapter-1',
    kind: 'new-entry',
    title: 'Mira Khan',
    status: 'pending',
  };
  const revision = {
    id: 'revision-1',
    bookId: 'book-1',
    targetEntryId: 'entry-1',
    action: 'created',
  };
  assert.equal(validateRecord('storyBibleProposals', proposal).valid, true);
  assert.equal(validateRecord('storyBibleRevisions', revision).valid, true);
  assert.equal(validateRecord('storyBibleProposals', { ...proposal, status: 'auto-applied' }).valid, false);
  assert.equal(validateRecord('storyBibleRevisions', { ...revision, action: 'changed' }).valid, false);
  assert.equal(validateRecord('writingSessions', {
    id: 'session-1', bookId: 'book-1', editionId: 'edition-1', chapterId: 'chapter-1',
    startedAt: '2027-01-02T10:00:00.000Z', lastActivityAt: '2027-01-02T10:05:00.000Z',
    endedAt: null, wordsWritten: 12, durationMs: 300000, status: 'active',
  }).valid, true);
  assert.equal(validateRecord('writingSessions', {
    id: 'session-2', bookId: 'book-1', editionId: 'edition-1', chapterId: 'chapter-1',
    startedAt: 'not-a-date', lastActivityAt: '2027-01-02T10:05:00.000Z', wordsWritten: -1,
  }).valid, false);
});
