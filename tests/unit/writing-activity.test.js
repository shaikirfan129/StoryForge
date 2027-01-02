import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createWritingActivityModule,
  deriveWritingActivityStats,
  formatSessionDuration,
} from '../../src/modules/writing-activity/writing-activity-module.js';

test('derives book, edition and chapter counts from manuscript text, not stale caches', () => {
  const stats = deriveWritingActivityStats({
    books: [{ id: 'book-1', title: 'The Book' }],
    editions: [
      { id: 'edition-1', bookId: 'book-1', title: 'Standard' },
      { id: 'edition-2', bookId: 'book-1', title: 'Telugu' },
    ],
    chapters: [
      { id: 'chapter-1', bookId: 'book-1', editionId: 'edition-1', title: 'Opening', order: 1, content: 'One two three.', wordCount: 900 },
      { id: 'chapter-2', bookId: 'book-1', editionId: 'edition-2', title: 'Translation', order: 1, content: '<p>Four five.</p>', wordCount: 1 },
      { id: 'chapter-3', bookId: 'book-1', editionId: 'edition-1', title: 'Empty', order: 2, content: '', text: 'Stale legacy words', wordCount: 12 },
    ],
    activeBookId: 'book-1',
    activeEditionId: 'edition-1',
    now: new Date(2027, 0, 2, 12, 0, 0),
  });

  assert.equal(stats.bookWords, 5);
  assert.equal(stats.editionWords, 3);
  assert.equal(stats.chapterCount, 2);
  assert.equal(stats.chaptersWithText, 1);
  assert.equal(stats.progressPercent, 50);
  assert.deepEqual(stats.chapterWordCounts.map(chapter => [chapter.title, chapter.words]), [
    ['Opening', 3],
    ['Empty', 0],
    ['Translation', 2],
  ]);
});

test('groups daily and weekly session additions by local calendar periods and calculates trends', () => {
  const dateAt = (year, month, day, hour = 8, minute = 0) => new Date(year, month, day, hour, minute).toISOString();
  const now = new Date(2027, 0, 2, 12, 0, 0);
  const stats = deriveWritingActivityStats({
    sessions: [
      { id: 'today', startedAt: dateAt(2027, 0, 2), lastActivityAt: dateAt(2027, 0, 2, 8, 5), endedAt: dateAt(2027, 0, 2, 8, 5), wordsWritten: 120, durationMs: 300000 },
      { id: 'this-week', startedAt: dateAt(2026, 11, 30), lastActivityAt: dateAt(2026, 11, 30, 8, 5), endedAt: dateAt(2026, 11, 30, 8, 5), wordsWritten: 80, durationMs: 300000 },
      { id: 'last-week', startedAt: dateAt(2026, 11, 23), lastActivityAt: dateAt(2026, 11, 23, 8, 5), endedAt: dateAt(2026, 11, 23, 8, 5), wordsWritten: 100, durationMs: 300000 },
    ],
    now,
  });

  assert.equal(stats.todayWords, 120);
  assert.equal(stats.thisWeekWords, 200);
  assert.equal(stats.previousWeekWords, 100);
  assert.equal(stats.trend, 100);
  assert.equal(stats.sessionCount, 3);
  assert.equal(stats.averageWordsPerSession, 100);
  assert.equal(stats.averageSessionDurationMs, 300000);
  assert.equal(stats.writingStreak, 1);
  assert.equal(stats.dailySeries.length, 7);
  assert.equal(stats.dailySeries.at(-1).words, 120);
  assert.equal(stats.weeklySeries.length, 4);
  assert.equal(stats.weeklySeries.at(-1).words, 200);
});

test('deleting a chapter removes current manuscript words but does not erase its writing history', () => {
  const stats = deriveWritingActivityStats({
    books: [{ id: 'book-1', title: 'Retained history' }],
    editions: [{ id: 'edition-1', bookId: 'book-1', title: 'Standard' }],
    chapters: [],
    sessions: [{
      id: 'old-session',
      bookId: 'book-1',
      editionId: 'edition-1',
      chapterId: 'deleted-chapter',
      chapterTitle: 'Deleted chapter',
      startedAt: '2027-01-01T09:00:00.000Z',
      lastActivityAt: '2027-01-01T09:10:00.000Z',
      endedAt: '2027-01-01T09:10:00.000Z',
      wordsWritten: 75,
      durationMs: 600000,
    }],
    activeBookId: 'book-1',
    activeEditionId: 'edition-1',
    now: new Date(2027, 0, 2, 12, 0, 0),
  });

  assert.equal(stats.bookWords, 0);
  assert.equal(stats.editionWords, 0);
  assert.equal(stats.chapterWordCounts.length, 0);
  assert.equal(stats.sessionCount, 1);
  assert.equal(stats.totalSessionWords, 75);
  assert.equal(stats.recentSessions[0].chapterTitle, 'Deleted chapter');
});

test('formats writing session durations for compact history rows', () => {
  assert.equal(formatSessionDuration(0), 'Under 1 min');
  assert.equal(formatSessionDuration(125000), '2 min');
  assert.equal(formatSessionDuration(3660000), '1 hr 1 min');
});

test('records net manuscript word growth and finalizes the session at a boundary', async () => {
  const storedSessions = new Map();
  const repositories = {
    books: { getAll: async () => [{ id: 'book-1', title: 'Session Book' }] },
    editions: { getAll: async () => [{ id: 'edition-1', bookId: 'book-1', title: 'Standard' }] },
    chapters: { getAll: async () => [] },
    writingSessions: {
      getAll: async () => [...storedSessions.values()].map(record => structuredClone(record)),
      put: async record => { storedSessions.set(record.id, structuredClone(record)); },
    },
  };
  const book = { id: 'book-1', title: 'Session Book' };
  const edition = { id: 'edition-1', bookId: book.id, title: 'Standard' };
  const library = {
    getActiveBookId: () => book.id,
    subscribe: () => () => {},
  };
  const editionManagement = {
    getActiveEditionId: () => edition.id,
    subscribe: () => () => {},
  };
  const activity = createWritingActivityModule({
    storage: { repository: name => repositories[name] },
    library,
    editionManagement,
    windowRef: null,
    idleTimeoutMs: 60000,
  });

  await activity.initialize();
  const chapter = {
    id: 'chapter-1',
    bookId: book.id,
    editionId: edition.id,
    title: 'First chapter',
    content: 'one two',
  };
  await activity.recordEditorInput({
    book,
    edition,
    chapter,
    content: 'one two three four five',
  });
  await activity.finishSession({ reason: 'test-boundary' });

  const [session] = activity.state.sessions;
  assert.equal(session.startWordCount, 2);
  assert.equal(session.endWordCount, 5);
  assert.equal(session.wordsWritten, 3);
  assert.equal(session.status, 'completed');
  assert.equal(session.endReason, 'test-boundary');
  assert.ok(session.endedAt);
  await activity.destroy();
});
