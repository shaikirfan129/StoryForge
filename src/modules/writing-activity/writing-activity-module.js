import { createId } from '../../storage/idb-utils.js';
import { countManuscriptWords, getChapterPlainText } from '../writing/writing-module.js?v=20270102-module10-writing-activity-1';

const DEFAULT_IDLE_TIMEOUT_MS = 120000;
const PERSIST_DELAY_MS = 600;
const nowIso = () => new Date().toISOString();
const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

function validDate(value) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
}

function localDateKey(value) {
  const date = validDate(value);
  if (!date) return null;
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

function startOfDay(value) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

function startOfWeek(value) {
  const date = startOfDay(value);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return date;
}

function addDays(value, count) {
  const date = new Date(value);
  date.setDate(date.getDate() + count);
  return date;
}

function manuscriptWords(chapters) {
  return chapters.reduce((total, chapter) =>
    total + countManuscriptWords(getChapterPlainText(chapter)), 0);
}

function formatDate(value, options = { day: 'numeric', month: 'short', year: 'numeric' }) {
  const date = validDate(value);
  return date ? new Intl.DateTimeFormat(undefined, options).format(date) : 'Date unavailable';
}

export function formatSessionDuration(milliseconds = 0) {
  const minutes = Math.max(0, Math.round(Number(milliseconds || 0) / 60000));
  if (minutes < 1) return 'Under 1 min';
  if (minutes < 60) return minutes + ' min';
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder ? hours + ' hr ' + remainder + ' min' : hours + ' hr';
}

function buildDailySeries(sessions, now) {
  const firstDay = addDays(startOfDay(now), -6);
  const byDate = new Map();
  for (const session of sessions) {
    const key = localDateKey(session.startedAt);
    if (!key) continue;
    byDate.set(key, (byDate.get(key) ?? 0) + Math.max(0, Number(session.wordsWritten) || 0));
  }
  return Array.from({ length: 7 }, (_, index) => {
    const date = addDays(firstDay, index);
    return {
      key: localDateKey(date),
      label: new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(date),
      dateLabel: formatDate(date, { day: 'numeric', month: 'short' }),
      words: byDate.get(localDateKey(date)) ?? 0,
    };
  });
}

function buildWeeklySeries(sessions, now) {
  const currentWeek = startOfWeek(now);
  const firstWeek = addDays(currentWeek, -21);
  const byWeek = new Map();
  for (const session of sessions) {
    const date = validDate(session.startedAt);
    if (!date) continue;
    const key = localDateKey(startOfWeek(date));
    byWeek.set(key, (byWeek.get(key) ?? 0) + Math.max(0, Number(session.wordsWritten) || 0));
  }
  return Array.from({ length: 4 }, (_, index) => {
    const date = addDays(firstWeek, index * 7);
    return {
      key: localDateKey(date),
      label: index === 3 ? 'This week' : formatDate(date, { day: 'numeric', month: 'short' }),
      words: byWeek.get(localDateKey(date)) ?? 0,
    };
  });
}

export function deriveWritingActivityStats({
  books = [],
  editions = [],
  chapters = [],
  sessions = [],
  activeBookId = null,
  activeEditionId = null,
  showAllBooks = false,
  now = new Date(),
} = {}) {
  const selectedBook = !showAllBooks && activeBookId
    ? books.find(book => book.id === activeBookId) ?? null
    : null;
  const scopedChapters = selectedBook
    ? chapters.filter(chapter => chapter.bookId === selectedBook.id)
    : chapters;
  const selectedEdition = selectedBook && activeEditionId
    ? editions.find(edition => edition.id === activeEditionId && edition.bookId === selectedBook.id) ?? null
    : null;
  const progressChapters = selectedEdition
    ? scopedChapters.filter(chapter => chapter.editionId === selectedEdition.id)
    : scopedChapters;
  const scopedSessions = selectedBook
    ? sessions.filter(session => session.bookId === selectedBook.id)
    : sessions;

  const bookWords = manuscriptWords(scopedChapters);
  const bookTitles = new Map(books.map(book => [book.id, book.title || 'Untitled book']));
  const editionTitles = new Map(editions.map(edition => [edition.id, edition.title || 'Untitled edition']));
  const chapterWordCounts = scopedChapters.map(chapter => ({
    id: chapter.id,
    title: chapter.title || 'Untitled chapter',
    bookTitle: bookTitles.get(chapter.bookId) || 'Book unavailable',
    editionTitle: editionTitles.get(chapter.editionId) || 'Edition unavailable',
    order: Number(chapter.order) || 0,
    words: countManuscriptWords(getChapterPlainText(chapter)),
  })).sort((left, right) => left.bookTitle.localeCompare(right.bookTitle) ||
    left.editionTitle.localeCompare(right.editionTitle) || left.order - right.order);
  const editionWords = selectedEdition
    ? manuscriptWords(progressChapters)
    : null;
  const chaptersWithText = progressChapters.filter(chapter =>
    countManuscriptWords(getChapterPlainText(chapter)) > 0,
  ).length;
  const chapterCount = progressChapters.length;
  const progressPercent = chapterCount ? Math.round(chaptersWithText / chapterCount * 100) : 0;

  const today = localDateKey(now);
  const todayWords = scopedSessions
    .filter(session => localDateKey(session.startedAt) === today)
    .reduce((total, session) => total + Math.max(0, Number(session.wordsWritten) || 0), 0);

  const thisWeekStart = startOfWeek(now);
  const nextWeekStart = addDays(thisWeekStart, 7);
  const previousWeekStart = addDays(thisWeekStart, -7);
  const startsInRange = (session, start, end) => {
    const date = validDate(session.startedAt);
    return date && date >= start && date < end;
  };
  const thisWeekWords = scopedSessions
    .filter(session => startsInRange(session, thisWeekStart, nextWeekStart))
    .reduce((total, session) => total + Math.max(0, Number(session.wordsWritten) || 0), 0);
  const previousWeekWords = scopedSessions
    .filter(session => startsInRange(session, previousWeekStart, thisWeekStart))
    .reduce((total, session) => total + Math.max(0, Number(session.wordsWritten) || 0), 0);
  const trend = previousWeekWords
    ? Math.round((thisWeekWords - previousWeekWords) / previousWeekWords * 100)
    : (thisWeekWords ? 100 : 0);

  const writingDays = new Set(scopedSessions
    .filter(session => Number(session.wordsWritten) > 0)
    .map(session => localDateKey(session.startedAt))
    .filter(Boolean));
  let streakDate = startOfDay(now);
  if (!writingDays.has(localDateKey(streakDate))) streakDate = addDays(streakDate, -1);
  let writingStreak = 0;
  while (writingDays.has(localDateKey(streakDate))) {
    writingStreak += 1;
    streakDate = addDays(streakDate, -1);
  }

  const completedSessions = scopedSessions.filter(session => session.endedAt || session.status === 'completed');
  const totalSessionWords = scopedSessions.reduce((total, session) =>
    total + Math.max(0, Number(session.wordsWritten) || 0), 0);
  const totalDuration = completedSessions.reduce((total, session) =>
    total + Math.max(0, Number(session.durationMs) || 0), 0);
  const recentSessions = [...scopedSessions].sort((left, right) =>
    String(right.lastActivityAt ?? right.startedAt).localeCompare(String(left.lastActivityAt ?? left.startedAt)),
  );

  return Object.freeze({
    scopeTitle: selectedBook?.title ?? 'All books',
    bookWords,
    editionWords,
    chapterWordCounts,
    editionTitle: selectedEdition?.title ?? null,
    chapterCount,
    chaptersWithText,
    progressPercent,
    todayWords,
    thisWeekWords,
    previousWeekWords,
    trend,
    sessionCount: scopedSessions.length,
    totalSessionWords,
    averageWordsPerSession: scopedSessions.length ? Math.round(totalSessionWords / scopedSessions.length) : 0,
    averageSessionDurationMs: completedSessions.length ? Math.round(totalDuration / completedSessions.length) : 0,
    writingStreak,
    dailySeries: buildDailySeries(scopedSessions, now),
    weeklySeries: buildWeeklySeries(scopedSessions, now),
    recentSessions: recentSessions.slice(0, 12),
  });
}

function renderBarSeries(items, maximum) {
  return items.map(item => {
    const height = maximum > 0 && item.words > 0
      ? Math.max(5, Math.round(item.words / maximum * 100))
      : 2;
    return '<div class="activity-chart__item" title="' + esc(item.dateLabel ?? item.label) +
      ': ' + item.words.toLocaleString() + ' words">' +
      '<div class="activity-chart__bar-wrap"><span class="activity-chart__bar" style="height:' + height + '%"></span></div>' +
      '<span class="activity-chart__label">' + esc(item.label) + '</span>' +
      '<strong class="activity-chart__value">' + item.words.toLocaleString() + '</strong></div>';
  }).join('');
}

function renderChapterCount(chapter) {
  const context = [chapter.bookTitle, chapter.editionTitle].filter(Boolean).join(' · ');
  return '<article class="activity-chapter"><div class="activity-chapter__main"><strong>' +
    esc(chapter.title) + '</strong><small>' + esc(context) + '</small></div><strong class="activity-chapter__words">' +
    chapter.words.toLocaleString() + '<span> words</span></strong></article>';
}

function renderSession(session) {
  const context = [session.bookTitle, session.editionTitle].filter(Boolean).join(' · ');
  const started = formatDate(session.startedAt, {
    day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit',
  });
  const status = session.endedAt ? '' : '<span class="activity-session__status">Active</span>';
  return '<article class="activity-session">' +
    '<div class="activity-session__main"><div class="activity-session__title-row"><strong>' +
    esc(session.chapterTitle || 'Untitled chapter') + '</strong>' + status + '</div>' +
    '<span>' + esc(context || 'Book unavailable') + '</span><small>' + esc(started) + '</small></div>' +
    '<div class="activity-session__metrics"><strong>' +
    Math.max(0, Number(session.wordsWritten) || 0).toLocaleString() +
    '</strong><span>words</span><small>' + esc(formatSessionDuration(session.durationMs)) +
    '</small></div></article>';
}

function renderWritingActivity(state, stats) {
  if (state.loading) {
    return '<section class="activity-page"><div class="page-heading"><p class="eyebrow">MODULE 10 · PRODUCTIVITY</p>' +
      '<h1>Writing activity</h1><p class="page-description">Loading your manuscript and session history…</p></div>' +
      '<section class="empty-state empty-state--compact"><span class="app-state-spinner" aria-hidden="true"></span></section></section>';
  }
  if (state.error) {
    return '<section class="activity-page"><div class="page-heading"><p class="eyebrow">MODULE 10 · PRODUCTIVITY</p>' +
      '<h1>Writing activity</h1></div><section class="empty-state"><p>' + esc(state.error) +
      '</p><button class="button button--primary" data-activity-action="refresh" type="button">Try again</button></section></section>';
  }

  const dailyMaximum = Math.max(0, ...stats.dailySeries.map(item => item.words));
  const weeklyMaximum = Math.max(0, ...stats.weeklySeries.map(item => item.words));
  const sessionRows = stats.recentSessions.length
    ? stats.recentSessions.map(renderSession).join('')
    : '<div class="activity-empty"><span aria-hidden="true">✎</span><strong>No writing sessions yet</strong>' +
      '<p>Switch to Writing Mode and edit a chapter. StoryForge will record the session automatically.</p></div>';
  const chapterRows = stats.chapterWordCounts.length
    ? stats.chapterWordCounts.map(renderChapterCount).join('')
    : '<div class="activity-empty"><strong>No chapters yet</strong><p>Add a chapter to see its live word count here.</p></div>';
  const trendText = stats.previousWeekWords
    ? (stats.trend > 0 ? '+' : '') + stats.trend + '% vs last week'
    : (stats.thisWeekWords > 0 ? 'First writing week' : 'No prior-week baseline');

  return [
    '<section class="activity-page">',
    '<div class="page-heading"><p class="eyebrow">MODULE 10 · PLANNING AND PRODUCTIVITY</p><h1>Writing activity</h1>',
    '<p class="page-description">Live manuscript totals, writing sessions and progress over time.</p></div>',
    '<div class="activity-toolbar"><div><span class="eyebrow">SCOPE</span><strong>' + esc(stats.scopeTitle) + '</strong></div>',
    '<button class="button button--quiet" type="button" data-activity-action="toggle-scope">' +
      (state.showAllBooks ? 'Current book' : 'All books') + '</button>' +
    '<button class="text-button" type="button" data-activity-action="refresh">Refresh</button></div>',
    '<section class="activity-stat-grid" aria-label="Writing statistics">',
    '<article class="activity-stat activity-stat--primary"><span>' +
      (state.showAllBooks || !state.activeBookId ? 'Library words' : 'Book words · all editions') +
      '</span><strong data-activity-value="book-words">' + stats.bookWords.toLocaleString() +
      '</strong><small>Calculated from saved manuscript text</small></article>',
    '<article class="activity-stat"><span>' + esc(stats.editionTitle || 'Active edition') +
      '</span><strong data-activity-value="edition-words">' +
      (stats.editionWords === null ? '—' : stats.editionWords.toLocaleString()) +
      '</strong><small>Current edition manuscript</small></article>',
    '<article class="activity-stat"><span>Today</span><strong data-activity-value="today-words">' +
      stats.todayWords.toLocaleString() + '</strong><small>Net words added in sessions</small></article>',
    '<article class="activity-stat"><span>This week</span><strong data-activity-value="week-words">' +
      stats.thisWeekWords.toLocaleString() + '</strong><small>' + esc(trendText) + '</small></article>',
    '</section>',
    '<section class="activity-panel"><div class="activity-section-heading"><div><p class="eyebrow">CHAPTER WORD COUNTS</p>' +
      '<h2>Words per chapter</h2></div><span class="activity-section-note">' + stats.chapterWordCounts.length + ' chapters</span></div>' +
      '<div class="activity-chapter-list">' + chapterRows + '</div></section>',
    '<section class="activity-panel"><div class="activity-section-heading"><div><p class="eyebrow">MANUSCRIPT PROGRESS</p>' +
      '<h2>Chapter coverage</h2></div><strong class="activity-percent">' + stats.progressPercent +
      '%</strong></div><div class="activity-progress-track" role="progressbar" ' +
      'aria-label="Chapters with manuscript text" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' +
      stats.progressPercent + '"><span style="width:' + stats.progressPercent + '%"></span></div>' +
      '<div class="activity-progress-caption"><strong>' + stats.chaptersWithText + ' of ' + stats.chapterCount +
      ' chapters contain text</strong><span>' + stats.bookWords.toLocaleString() +
      ' current words across the selected scope</span></div></section>',
    '<section class="activity-panel"><div class="activity-section-heading"><div><p class="eyebrow">DAILY ACTIVITY</p>' +
      '<h2>Last seven days</h2></div><span class="activity-section-note">Words added per session</span></div>' +
      '<div class="activity-chart activity-chart--daily">' + renderBarSeries(stats.dailySeries, dailyMaximum) +
      '</div></section>',
    '<section class="activity-panel"><div class="activity-section-heading"><div><p class="eyebrow">HISTORICAL PROGRESS</p>' +
      '<h2>Weekly trend</h2></div><span class="activity-section-note">Last four weeks · Monday start</span></div>' +
      '<div class="activity-chart activity-chart--weekly">' + renderBarSeries(stats.weeklySeries, weeklyMaximum) +
      '</div></section>',
    '<section class="activity-stat-grid activity-stat-grid--compact">',
    '<article class="activity-stat"><span>Writing streak</span><strong>' + stats.writingStreak +
      ' days</strong><small>Consecutive days with words added</small></article>',
    '<article class="activity-stat"><span>Average session</span><strong>' +
      stats.averageWordsPerSession.toLocaleString() + ' words</strong><small>Across ' + stats.sessionCount +
      ' recorded sessions</small></article>',
    '<article class="activity-stat"><span>Average duration</span><strong>' +
      esc(formatSessionDuration(stats.averageSessionDurationMs)) + '</strong><small>Completed sessions</small></article>',
    '<article class="activity-stat"><span>Words in sessions</span><strong>' +
      stats.totalSessionWords.toLocaleString() + '</strong><small>Historical net additions</small></article>',
    '</section>',
    '<section class="activity-panel"><div class="activity-section-heading"><div><p class="eyebrow">SESSION HISTORY</p>' +
      '<h2>Recent writing sessions</h2></div><span class="activity-section-note">' +
      stats.sessionCount + ' total</span></div><div class="activity-session-list">' + sessionRows +
      '</div></section>',
    '<p class="activity-footnote">Current manuscript totals always come from saved chapter text. Session history is retained when a chapter is deleted; historical writing is not mistaken for current manuscript content.</p>',
    '</section>',
  ].join('');
}

export function createWritingActivityModule({
  storage,
  library,
  editionManagement,
  migration = Promise.resolve(),
  cryptoRef = globalThis.crypto,
  idleTimeoutMs = DEFAULT_IDLE_TIMEOUT_MS,
  windowRef = globalThis.window ?? null,
} = {}) {
  if (!storage?.repository || !library?.getActiveBookId ||
      !editionManagement?.getActiveEditionId) {
    throw new TypeError('Writing Activity requires Module 02 storage, Module 03 Library and Module 05 Edition Management.');
  }

  const booksRepository = storage.repository('books');
  const editionsRepository = storage.repository('editions');
  const chaptersRepository = storage.repository('chapters');
  const sessionsRepository = storage.repository('writingSessions');
  const subscribers = new Set();
  const state = {
    loading: true,
    error: null,
    books: [],
    editions: [],
    chapters: [],
    sessions: [],
    activeBookId: null,
    activeEditionId: null,
    showAllBooks: false,
  };

  let initialized = false;
  let destroyed = false;
  let activeSession = null;
  let writeChain = Promise.resolve();
  let persistTimer = null;
  let idleTimer = null;
  let unsubscribeLibrary = null;
  let unsubscribeEdition = null;

  function emit() {
    if (destroyed) return;
    for (const subscriber of subscribers) subscriber();
  }

  function queueSessionWrite(record) {
    const snapshot = structuredClone(record);
    const task = writeChain.catch(() => {}).then(async () => {
      await sessionsRepository.put(snapshot);
      state.sessions = [
        ...state.sessions.filter(item => item.id !== snapshot.id),
        snapshot,
      ];
      return snapshot;
    });
    writeChain = task;
    return task;
  }

  function clearPersistTimer() {
    if (persistTimer !== null) clearTimeout(persistTimer);
    persistTimer = null;
  }

  function clearIdleTimer() {
    if (idleTimer !== null) clearTimeout(idleTimer);
    idleTimer = null;
  }

  function schedulePersist() {
    clearPersistTimer();
    persistTimer = setTimeout(() => {
      persistTimer = null;
      if (!activeSession) return;
      const elapsed = Date.parse(activeSession.lastActivityAt) - Date.parse(activeSession.startedAt);
      activeSession.durationMs = Math.max(0, elapsed);
      void queueSessionWrite(activeSession).catch(() => {});
    }, PERSIST_DELAY_MS);
  }

  function scheduleIdleFinish() {
    clearIdleTimer();
    idleTimer = setTimeout(() => {
      idleTimer = null;
      void finishSession({ reason: 'idle' }).catch(() => {});
    }, Math.max(1000, Number(idleTimeoutMs) || DEFAULT_IDLE_TIMEOUT_MS));
  }

  async function finishSession({ reason = 'manual' } = {}) {
    clearPersistTimer();
    clearIdleTimer();
    const session = activeSession;
    if (!session) {
      await writeChain.catch(() => {});
      return false;
    }

    activeSession = null;
    const endedAt = reason === 'idle' ? session.lastActivityAt : nowIso();
    session.endedAt = endedAt;
    session.status = 'completed';
    session.endReason = reason;
    session.durationMs = Math.max(0, Date.parse(endedAt) - Date.parse(session.startedAt));
    session.updatedAt = nowIso();
    session.wordsWritten = Math.max(0, Number(session.endWordCount) - Number(session.startWordCount));
    await queueSessionWrite(session);
    return true;
  }

  async function recoverInterruptedSessions(records) {
    const interrupted = records.filter(record => !record.endedAt);
    if (!interrupted.length) return records;
    const recoveredById = new Map();
    for (const record of interrupted) {
      const endedAt = record.lastActivityAt || record.startedAt;
      const recovered = {
        ...record,
        endedAt,
        status: 'completed',
        endReason: 'recovered',
        durationMs: Math.max(0, Date.parse(endedAt) - Date.parse(record.startedAt)),
        updatedAt: nowIso(),
      };
      await sessionsRepository.put(recovered);
      recoveredById.set(record.id, recovered);
    }
    return records.map(record => recoveredById.get(record.id) ?? record);
  }

  async function refresh() {
    if (destroyed) return;
    state.loading = true;
    state.error = null;
    emit();
    try {
      const [books, editions, chapters, storedSessions] = await Promise.all([
        booksRepository.getAll(),
        editionsRepository.getAll(),
        chaptersRepository.getAll(),
        sessionsRepository.getAll(),
      ]);
      const sessions = await recoverInterruptedSessions(storedSessions);
      state.books = books.filter(book => !book.deletedAt);
      state.editions = editions;
      state.chapters = chapters;
      state.sessions = sessions;
      state.activeBookId = library.getActiveBookId();
      state.activeEditionId = state.activeBookId
        ? editionManagement.getActiveEditionId()
        : null;
      state.loading = false;
      state.error = null;
      emit();
    } catch (error) {
      state.loading = false;
      state.error = error?.message || String(error);
      emit();
    }
  }

  async function initialize() {
    if (initialized) return;
    initialized = true;
    await Promise.resolve(migration).catch(() => {});
    if (destroyed) return;
    if (typeof library.subscribe === 'function') {
      unsubscribeLibrary = library.subscribe(() => { void refresh(); });
    }
    if (typeof editionManagement.subscribe === 'function') {
      unsubscribeEdition = editionManagement.subscribe(() => { void refresh(); });
    }
    windowRef?.addEventListener?.('pagehide', handlePageHide);
    await refresh();
  }

  async function recordEditorInput({ book, edition, chapter, content } = {}) {
    if (!book?.id || !edition?.id || !chapter?.id) return false;
    const sameContext = activeSession &&
      activeSession.bookId === book.id &&
      activeSession.editionId === edition.id &&
      activeSession.chapterId === chapter.id;
    if (activeSession && !sameContext) {
      await finishSession({ reason: 'context-change' });
    }

    const timestamp = nowIso();
    if (!activeSession) {
      const initialWords = countManuscriptWords(getChapterPlainText(chapter));
      activeSession = {
        id: createId(cryptoRef),
        bookId: book.id,
        editionId: edition.id,
        chapterId: chapter.id,
        bookTitle: book.title || 'Untitled book',
        editionTitle: edition.title || 'Untitled edition',
        chapterTitle: chapter.title || 'Untitled chapter',
        startedAt: timestamp,
        lastActivityAt: timestamp,
        endedAt: null,
        startWordCount: initialWords,
        endWordCount: initialWords,
        wordsWritten: 0,
        durationMs: 0,
        status: 'active',
        endReason: null,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
    }
    activeSession.endWordCount = countManuscriptWords(content);
    activeSession.wordsWritten = Math.max(
      0,
      activeSession.endWordCount - activeSession.startWordCount,
    );
    activeSession.lastActivityAt = timestamp;
    activeSession.updatedAt = timestamp;
    activeSession.durationMs = Math.max(
      0,
      Date.parse(timestamp) - Date.parse(activeSession.startedAt),
    );
    schedulePersist();
    scheduleIdleFinish();
    return structuredClone(activeSession);
  }

  async function recordEditorSave({ book, edition, chapter } = {}) {
    if (!activeSession || !chapter?.id ||
        activeSession.chapterId !== chapter.id ||
        activeSession.bookId !== book?.id ||
        activeSession.editionId !== edition?.id) return false;
    activeSession.endWordCount = countManuscriptWords(getChapterPlainText(chapter));
    activeSession.wordsWritten = Math.max(
      0,
      activeSession.endWordCount - activeSession.startWordCount,
    );
    activeSession.updatedAt = nowIso();
    activeSession.durationMs = Math.max(
      0,
      Date.parse(activeSession.lastActivityAt) - Date.parse(activeSession.startedAt),
    );
    schedulePersist();
    return true;
  }

  function getStats() {
    const sessions = activeSession
      ? [...state.sessions.filter(item => item.id !== activeSession.id), structuredClone(activeSession)]
      : state.sessions;
    return deriveWritingActivityStats({
      books: state.books,
      editions: state.editions,
      chapters: state.chapters,
      sessions,
      activeBookId: state.activeBookId,
      activeEditionId: state.activeEditionId,
      showAllBooks: state.showAllBooks,
    });
  }

  function handleClick(event) {
    const button = event.target.closest?.('[data-activity-action]');
    if (!button) return;
    event.preventDefault();
    if (button.dataset.activityAction === 'toggle-scope') {
      state.showAllBooks = !state.showAllBooks;
      emit();
    } else if (button.dataset.activityAction === 'refresh') {
      void refresh();
    }
  }

  function handlePageHide() {
    void finishSession({ reason: 'page-hide' }).catch(() => {});
  }

  async function beforeNavigate(nextRoute) {
    if (nextRoute === 'activity') await refresh();
  }

  const descriptor = Object.freeze({
    id: 'module-10-writing-activity',
    name: 'Writing Activity',
    version: '1.0.0',
    screens: {
      activity: () => renderWritingActivity(state, getStats()),
    },
  });

  return Object.freeze({
    descriptor,
    initialize,
    refresh,
    handleClick,
    beforeNavigate,
    recordEditorInput,
    recordEditorSave,
    finishSession,
    subscribe(callback) {
      if (typeof callback !== 'function') throw new TypeError('Activity subscriber must be a function.');
      subscribers.add(callback);
      return () => subscribers.delete(callback);
    },
    get state() {
      return {
        loading: state.loading,
        error: state.error,
        activeBookId: state.activeBookId,
        activeEditionId: state.activeEditionId,
        showAllBooks: state.showAllBooks,
        activeSession: activeSession ? structuredClone(activeSession) : null,
        books: state.books.map(item => structuredClone(item)),
        editions: state.editions.map(item => structuredClone(item)),
        chapters: state.chapters.map(item => structuredClone(item)),
        sessions: state.sessions.map(item => structuredClone(item)),
        stats: getStats(),
      };
    },
    async destroy() {
      await finishSession({ reason: 'app-close' }).catch(() => {});
      destroyed = true;
      clearPersistTimer();
      clearIdleTimer();
      windowRef?.removeEventListener?.('pagehide', handlePageHide);
      unsubscribeLibrary?.();
      unsubscribeEdition?.();
      subscribers.clear();
    },
  });
}
