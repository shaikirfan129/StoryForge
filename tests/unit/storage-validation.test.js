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
    data: { books: [], series: [], chapters: [], editions: [], storyBible: [], storyBibleProposals: [], storyBibleRevisions: [], writingSessions: [], notes: [] },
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
});


test('validates persisted writing activity sessions', () => {
  const session = {
    id: 'session-1',
    bookId: 'book-1',
    editionId: 'edition-1',
    chapterId: 'chapter-1',
    startedAt: '2027-01-02T09:00:00.000Z',
    status: 'completed',
    wordsAdded: 140,
    wordsRemoved: 12,
    netWords: 128,
    editCount: 4,
    durationSeconds: 900,
  };
  assert.equal(validateRecord('writingSessions', session).valid, true);
  assert.equal(validateRecord('writingSessions', {
    ...session,
    activityEntries: [{ recordedAt: '2027-01-02T09:05:00.000Z', wordsAdded: 12, wordsRemoved: 3 }],
  }).valid, true);
  assert.equal(validateRecord('writingSessions', { ...session, activityEntries: 'invalid' }).valid, false);
  assert.equal(validateRecord('writingSessions', {
    ...session,
    activityEntries: [{ recordedAt: 'not-a-date', wordsAdded: 1, wordsRemoved: 0 }],
  }).valid, false);
  assert.equal(validateRecord('writingSessions', {
    ...session,
    activityEntries: [{ recordedAt: '2027-01-02T09:05:00.000Z', wordsAdded: -1, wordsRemoved: 0 }],
  }).valid, false);
  assert.equal(validateRecord('writingSessions', { ...session, netWords: -128 }).valid, true);
  assert.equal(validateRecord('writingSessions', { ...session, status: 'open' }).valid, false);
  assert.equal(validateRecord('writingSessions', { ...session, wordsAdded: -1 }).valid, false);
  assert.equal(validateRecord('writingSessions', { ...session, durationSeconds: -1 }).valid, false);
});
