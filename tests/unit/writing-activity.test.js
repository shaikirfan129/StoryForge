import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateWritingActivity,
  calculateManuscriptStatistics,
  createWritingActivityModule,
  diffManuscriptWords,
} from '../../src/modules/writing-activity/writing-activity-module.js';

const chapters = [
  {
    id: 'chapter-1',
    bookId: 'book-1',
    editionId: 'edition-en',
    title: 'First',
    content: 'The archive opened at midnight.',
    wordCount: 999,
  },
  {
    id: 'chapter-2',
    bookId: 'book-1',
    editionId: 'edition-en',
    title: 'Second',
    text: '<p>The map was hidden under the old desk.</p>',
    wordCount: 0,
  },
  {
    id: 'chapter-te',
    bookId: 'book-1',
    editionId: 'edition-te',
    title: 'Telugu',
    content: 'ఇది తెలుగు కథ.',
    wordCount: 1,
  },
  {
    id: 'other-book',
    bookId: 'book-2',
    editionId: 'edition-en',
    title: 'Other book',
    content: 'This must not be included.',
  },
];

test('calculates current book and edition totals from saved manuscript text, not cached counters', () => {
  const stats = calculateManuscriptStatistics({
    bookId: 'book-1',
    chapters,
    editions: [
      { id: 'edition-en', bookId: 'book-1', title: 'English' },
      { id: 'edition-te', bookId: 'book-1', title: 'Telugu' },
    ],
    activeEditionId: 'edition-en',
  });

  assert.equal(stats.totalWords, 13);
  assert.equal(stats.chapterCount, 2);
  assert.equal(stats.writtenChapters, 2);
  assert.deepEqual(stats.chapters.map(item => item.words), [5, 8]);
  assert.deepEqual(stats.editions.map(item => item.words), [13, 3]);
  assert.equal(stats.editions[0].chapters, 2);
  assert.equal(stats.editions[1].chapters, 1);
});

test('calculates inserted and removed words across saved manuscript snapshots', () => {
  assert.deepEqual(diffManuscriptWords('', 'The old gate stood.'), { added: 4, removed: 0 });
  assert.deepEqual(
    diffManuscriptWords('The old gate stood.', 'The new gate stands open.'),
    { added: 3, removed: 2 },
  );
  assert.deepEqual(diffManuscriptWords('One two three', 'One two three'), { added: 0, removed: 0 });
});

test('aggregates daily and weekly activity using the local calendar', () => {
  const reference = new Date(2027, 0, 6, 12, 0, 0);
  const sessions = [
    { startedAt: new Date(2027, 0, 6, 9, 0, 0).toISOString(), wordsAdded: 120 },
    { startedAt: new Date(2027, 0, 6, 10, 0, 0).toISOString(), wordsAdded: 30 },
    { startedAt: new Date(2027, 0, 5, 9, 0, 0).toISOString(), wordsAdded: 50 },
    { startedAt: new Date(2026, 11, 25, 9, 0, 0).toISOString(), wordsAdded: 900 },
  ];
  const result = aggregateWritingActivity(sessions, reference);
  assert.equal(result.todayWords, 150);
  assert.equal(result.thisWeekWords, 200);
  assert.equal(result.dailyBars.length, 7);
  assert.equal(result.dailyBars.at(-1).words, 150);
  assert.equal(result.weeklyBars.length, 8);
});

test('attributes words to saved edit timestamps across midnight and Monday week boundaries', () => {
  const sessions = [
    {
      startedAt: new Date(2027, 0, 10, 23, 55, 0).toISOString(),
      wordsAdded: 100,
      activityEntries: [
        { recordedAt: new Date(2027, 0, 10, 23, 58, 0).toISOString(), wordsAdded: 60, wordsRemoved: 0 },
        { recordedAt: new Date(2027, 0, 11, 0, 2, 0).toISOString(), wordsAdded: 40, wordsRemoved: 3 },
      ],
    },
    // Older sessions have no per-edit data and retain their start-date bucket.
    { startedAt: new Date(2027, 0, 4, 9, 0, 0).toISOString(), wordsAdded: 15 },
  ];
  const result = aggregateWritingActivity(sessions, new Date(2027, 0, 11, 12, 0, 0));
  assert.equal(result.todayWords, 40);
  assert.equal(result.thisWeekWords, 40);
  assert.equal(result.dailyBars.find(item => item.key === '2027-01-10').words, 60);
  assert.equal(result.dailyBars.find(item => item.key === '2027-01-11').words, 40);
  assert.equal(result.weeklyBars.find(item => item.key === '2027-01-04').words, 75);
  assert.equal(result.weeklyBars.find(item => item.key === '2027-01-11').words, 40);
});

function createHarness() {
  const book = { id: 'book-1', title: 'Activity Book' };
  const edition = { id: 'edition-1', bookId: book.id, title: 'English' };
  const chapter = {
    id: 'chapter-1',
    bookId: book.id,
    editionId: edition.id,
    title: 'Opening',
    content: '',
    updatedAt: '2027-01-05T09:00:00.000Z',
  };
  const data = {
    writingSessions: new Map(),
    chapters: new Map([[chapter.id, structuredClone(chapter)]]),
    editions: new Map([[edition.id, structuredClone(edition)]]),
  };
  const repositories = Object.fromEntries(Object.entries(data).map(([name, records]) => [name, {
    get: async id => structuredClone(records.get(id) ?? null),
    getAll: async () => [...records.values()].map(record => structuredClone(record)),
    put: async record => { records.set(record.id, structuredClone(record)); },
    delete: async id => records.delete(id),
  }]));
  const metadata = new Map();
  const storage = {
    repository(name) {
      if (!repositories[name]) throw new TypeError('Unexpected repository ' + name);
      return repositories[name];
    },
    getMetadata: async key => metadata.get(key) ?? null,
    setMetadata: async (key, value) => { metadata.set(key, structuredClone(value)); return value; },
  };
  const listeners = new Set();
  const library = {
    state: { books: [book] },
    getActiveBookId: () => book.id,
    getActiveBook: async () => structuredClone(book),
    subscribe(callback) { listeners.add(callback); return () => listeners.delete(callback); },
    openBook: () => true,
  };
  const editionManagement = {
    getActiveEditionId: () => edition.id,
    getActiveEdition: () => structuredClone(edition),
    subscribe: () => () => {},
  };
  let milliseconds = new Date('2027-01-05T09:00:00.000Z').getTime();
  const clock = () => new Date(milliseconds);
  const module = createWritingActivityModule({
    storage,
    library,
    editionManagement,
    migration: Promise.resolve(),
    clock,
    idleTimeoutMs: 60 * 60 * 1000,
    cryptoRef: { randomUUID: (() => { let value = 0; return () => 'session-' + (++value); })() },
  });
  return {
    module,
    data,
    metadata,
    advance(minutes) { milliseconds += minutes * 60 * 1000; },
    async updateChapter(content) {
      const current = data.chapters.get(chapter.id);
      data.chapters.set(chapter.id, { ...current, content, updatedAt: clock().toISOString() });
    },
  };
}

test('records saved-session additions and removals, duration and editable daily/weekly goals', async () => {
  const harness = createHarness();
  await harness.module.initialize();
  await harness.module.noteInput({
    bookId: 'book-1',
    editionId: 'edition-1',
    chapterId: 'chapter-1',
    chapterTitle: 'Opening',
    previousContent: '',
  });
  await harness.updateChapter('The old gate stood.');
  await harness.module.recordSavedEdit({
    bookId: 'book-1',
    editionId: 'edition-1',
    chapterId: 'chapter-1',
    chapterTitle: 'Opening',
    previousContent: '',
    content: 'The old gate stood.',
  });

  harness.advance(4);
  await harness.module.noteInput({
    bookId: 'book-1',
    editionId: 'edition-1',
    chapterId: 'chapter-1',
    chapterTitle: 'Opening',
    previousContent: 'The old gate stood.',
  });
  await harness.updateChapter('The new gate stands open.');
  await harness.module.recordSavedEdit({
    bookId: 'book-1',
    editionId: 'edition-1',
    chapterId: 'chapter-1',
    chapterTitle: 'Opening',
    previousContent: 'The old gate stood.',
    content: 'The new gate stands open.',
  });
  const finished = await harness.module.endSession();

  assert.equal(finished.status, 'completed');
  assert.equal(finished.wordsAdded, 7);
  assert.equal(finished.wordsRemoved, 2);
  assert.equal(finished.netWords, 5);
  assert.equal(finished.editCount, 2);
  assert.equal(finished.activityEntries.length, 2);
  assert.equal(finished.activityEntries[0].wordsAdded, 4);
  assert.equal(finished.activityEntries[1].wordsAdded, 3);
  assert.equal(finished.durationSeconds, 240);
  assert.equal(harness.data.writingSessions.size, 1);

  const goals = await harness.module.saveGoals({ dailyWordGoal: 750, weeklyWordGoal: 4500 });
  assert.deepEqual(goals, { dailyWordGoal: 750, weeklyWordGoal: 4500 });
  assert.deepEqual(await harness.module.state.goals, goals);
  harness.module.destroy();
});

test('marks persisted active sessions interrupted after a fresh app starts', async () => {
  const harness = createHarness();
  harness.data.writingSessions.set('old-session', {
    id: 'old-session',
    bookId: 'book-1',
    editionId: 'edition-1',
    chapterId: 'chapter-1',
    chapterTitle: 'Opening',
    startedAt: '2027-01-05T08:00:00.000Z',
    lastActivityAt: '2027-01-05T08:20:00.000Z',
    durationSeconds: 1200,
    wordsAdded: 40,
    wordsRemoved: 2,
    netWords: 38,
    editCount: 3,
    status: 'active',
  });
  await harness.module.initialize();
  const saved = harness.data.writingSessions.get('old-session');
  assert.equal(saved.status, 'interrupted');
  assert.equal(saved.endedAt, '2027-01-05T08:20:00.000Z');
  assert.equal(saved.durationSeconds, 1200);
  harness.module.destroy();
});
