import { createId } from '../../storage/idb-utils.js';
import {
  countManuscriptWords,
  getChapterPlainText,
  sortChapterRecords,
} from '../writing/writing-module.js?v=20270102-module09-audit-1';

const IDLE_TIMEOUT_MS = 5 * 60 * 1000;
const DEFAULT_GOALS = Object.freeze({ dailyWordGoal: 500, weeklyWordGoal: 3000 });
const GOAL_KEY = bookId => 'writingGoals:' + bookId;
const nowDate = () => new Date();

const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

function wordTokens(value) {
  const source = String(value ?? '');
  if (!source) return [];
  if (typeof Intl.Segmenter === 'function') {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'word' });
    return Array.from(segmenter.segment(source))
      .filter(item => item.isWordLike)
      .map(item => item.segment.toLocaleLowerCase());
  }
  return source.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)?.map(item => item.toLocaleLowerCase()) ?? [];
}

/**
 * Count token insertions/deletions between two saved manuscript snapshots.
 * For normal chapter sizes this uses an LCS diff. Very large manuscripts use
 * a bounded prefix/suffix diff to avoid an unbounded quadratic CPU spike.
 */
export function diffManuscriptWords(previousText, nextText, maxCells = 4_000_000) {
  const before = wordTokens(previousText);
  const after = wordTokens(nextText);
  if (!before.length && !after.length) return { added: 0, removed: 0 };
  if (before.length === after.length && before.every((word, index) => word === after[index])) {
    return { added: 0, removed: 0 };
  }

  let common = 0;
  if (before.length * after.length <= maxCells) {
    let previousRow = new Uint32Array(after.length + 1);
    for (let i = 1; i <= before.length; i += 1) {
      const currentRow = new Uint32Array(after.length + 1);
      for (let j = 1; j <= after.length; j += 1) {
        currentRow[j] = before[i - 1] === after[j - 1]
          ? previousRow[j - 1] + 1
          : Math.max(previousRow[j], currentRow[j - 1]);
      }
      previousRow = currentRow;
    }
    common = previousRow[after.length];
  } else {
    let prefix = 0;
    while (prefix < before.length && prefix < after.length && before[prefix] === after[prefix]) prefix += 1;
    let suffix = 0;
    while (suffix < before.length - prefix && suffix < after.length - prefix &&
      before[before.length - 1 - suffix] === after[after.length - 1 - suffix]) suffix += 1;
    common = prefix + suffix;
  }

  return {
    added: Math.max(0, after.length - common),
    removed: Math.max(0, before.length - common),
  };
}

function dateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return year + '-' + month + '-' + day;
}

function startOfWeek(date) {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const weekday = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - weekday);
  return start;
}

function weekKey(date) {
  return dateKey(startOfWeek(date));
}

function validDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function durationSeconds(startedAt, endedAt) {
  const start = validDate(startedAt);
  const end = validDate(endedAt);
  if (!start || !end) return 0;
  return Math.max(0, Math.floor((end.getTime() - start.getTime()) / 1000));
}

function formatDuration(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (hours) return hours + 'h ' + minutes + 'm';
  if (minutes) return minutes + 'm';
  return total + 's';
}

function formatDate(value) {
  const date = validDate(value);
  if (!date) return 'Date unavailable';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  }).format(date);
}

function localDayLabel(date) {
  return new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(date);
}

function clampGoal(value, label) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric < 0 || numeric > 1000000) {
    throw new TypeError(label + ' must be between 0 and 1,000,000 words.');
  }
  return Math.floor(numeric);
}

function sessionRecord(session) {
  return {
    id: session.id,
    bookId: session.bookId,
    editionId: session.editionId,
    chapterId: session.chapterId,
    chapterTitle: session.chapterTitle,
    startedAt: session.startedAt,
    lastActivityAt: session.lastActivityAt,
    endedAt: session.endedAt ?? null,
    durationSeconds: durationSeconds(session.startedAt, session.endedAt ?? session.lastActivityAt),
    wordsAdded: session.wordsAdded,
    wordsRemoved: session.wordsRemoved,
    netWords: session.wordsAdded - session.wordsRemoved,
    editCount: session.editCount,
    activityEntries: (session.activityEntries ?? []).map(entry => ({
      recordedAt: entry.recordedAt,
      wordsAdded: entry.wordsAdded,
      wordsRemoved: entry.wordsRemoved,
    })),
    status: session.status,
    endReason: session.endReason ?? null,
    createdAt: session.createdAt,
    updatedAt: nowDate().toISOString(),
  };
}

export function calculateManuscriptStatistics({ chapters = [], editions = [], activeEditionId = null, bookId = null } = {}) {
  const scopedChapters = bookId ? chapters.filter(chapter => chapter.bookId === bookId) : chapters;
  const scopedEditions = bookId ? editions.filter(edition => edition.bookId === bookId) : editions;
  const chapterRows = sortChapterRecords(scopedChapters).map(chapter => ({
    id: chapter.id,
    title: chapter.title || 'Untitled chapter',
    editionId: chapter.editionId ?? null,
    words: countManuscriptWords(getChapterPlainText(chapter)),
    updatedAt: chapter.updatedAt ?? null,
  }));
  const editionRows = scopedEditions.map(edition => {
    const editionChapters = chapterRows.filter(chapter => chapter.editionId === edition.id);
    return {
      id: edition.id,
      title: edition.title || edition.name || 'Untitled edition',
      words: editionChapters.reduce((sum, chapter) => sum + chapter.words, 0),
      chapters: editionChapters.length,
      writtenChapters: editionChapters.filter(chapter => chapter.words > 0).length,
    };
  });
  const activeChapters = chapterRows.filter(chapter => !activeEditionId || chapter.editionId === activeEditionId);
  const totalWords = activeChapters.reduce((sum, chapter) => sum + chapter.words, 0);
  const writtenChapters = activeChapters.filter(chapter => chapter.words > 0).length;

  return Object.freeze({
    totalWords,
    chapterCount: activeChapters.length,
    writtenChapters,
    chapterProgress: activeChapters.length ? Math.round((writtenChapters / activeChapters.length) * 100) : 0,
    chapters: activeChapters,
    editions: editionRows,
  });
}

export function aggregateWritingActivity(sessions = [], referenceDate = nowDate()) {
  const today = dateKey(referenceDate);
  const thisWeek = weekKey(referenceDate);
  const daily = new Map();
  const weekly = new Map();
  for (const session of sessions) {
    // New sessions retain the timestamp of every saved word delta. Older
    // records have no activityEntries and keep their historical start-date
    // attribution so existing activity remains visible after this upgrade.
    const entries = Array.isArray(session.activityEntries) && session.activityEntries.length
      ? session.activityEntries
      : [{ recordedAt: session.startedAt, wordsAdded: session.wordsAdded }];
    for (const entry of entries) {
      const date = validDate(entry.recordedAt);
      if (!date) continue;
      const addedWords = Math.max(0, Number(entry.wordsAdded) || 0);
      const day = dateKey(date);
      const week = weekKey(date);
      daily.set(day, (daily.get(day) ?? 0) + addedWords);
      weekly.set(week, (weekly.get(week) ?? 0) + addedWords);
    }
  }
  const dailyBars = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate() - offset);
    const key = dateKey(date);
    dailyBars.push({ key, label: localDayLabel(date), words: daily.get(key) ?? 0, isToday: key === today });
  }
  const weeklyBars = [];
  for (let offset = 7; offset >= 0; offset -= 1) {
    const date = startOfWeek(new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate() - (offset * 7)));
    const key = dateKey(date);
    weeklyBars.push({ key, label: new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(date), words: weekly.get(key) ?? 0, isCurrent: key === thisWeek });
  }
  return Object.freeze({
    todayWords: daily.get(today) ?? 0,
    thisWeekWords: weekly.get(thisWeek) ?? 0,
    dailyBars,
    weeklyBars,
  });
}

function progressMarkup(label, words, goal) {
  const percentage = goal > 0 ? Math.min(100, Math.round((words / goal) * 100)) : 0;
  const remaining = goal > 0 ? Math.max(0, goal - words) : 0;
  return [
    '<div class="writing-activity-goal">',
    '<div class="writing-activity-goal__head"><strong>' + esc(label) + '</strong><span>' +
      (goal > 0 ? words.toLocaleString() + ' / ' + goal.toLocaleString() + ' words' : 'No target set') + '</span></div>',
    '<div class="writing-activity-goal__track" role="progressbar" aria-label="' + esc(label) +
      '" aria-valuemin="0" aria-valuemax="' + (goal || 1) + '" aria-valuenow="' + Math.min(words, goal) + '"><span style="width:' + percentage + '%"></span></div>',
    '<small>' + (goal > 0 ? (remaining > 0 ? remaining.toLocaleString() + ' words to go' : 'Goal reached') : 'Set a target below to track progress.') + '</small>',
    '</div>',
  ].join('');
}

function renderEmptyBookPicker(state) {
  const books = (state.availableBooks ?? []).filter(book => !book.deletedAt);
  return [
    '<section class="page-heading"><p class="eyebrow">MODULE 10 · WRITING ACTIVITY</p><h1>Writing progress</h1>',
    '<p class="page-description">Choose a book to see its manuscript totals and writing history.</p></section>',
    books.length
      ? '<section class="writing-activity-picker" aria-label="Choose a book">' +
        books.map(book => '<button type="button" class="writing-activity-picker__item" data-activity-action="open-book" data-book-id="' + esc(book.id) + '">' +
          '<span class="writing-activity-picker__icon" aria-hidden="true">✒</span><span><strong>' + esc(book.title) +
          '</strong><small>' + esc(book.author || 'Author not set') + '</small></span><span aria-hidden="true">›</span></button>').join('') +
        '</section>'
      : '<section class="empty-state"><h2>No books in your library yet.</h2><p>Create a book before tracking writing progress.</p><button class="button button--primary" type="button" data-route="library">Open Library</button></section>',
  ].join('');
}

function renderBars(title, bars, suffix = 'words') {
  const maximum = Math.max(1, ...bars.map(item => item.words));
  return [
    '<section class="writing-activity-panel"><div class="writing-activity-panel__heading"><h2>' + esc(title) + '</h2></div>',
    '<div class="writing-activity-bars" style="grid-template-columns:repeat(' + bars.length + ',minmax(0,1fr))">' + bars.map(item => {
      const height = item.words ? Math.max(4, Math.round((item.words / maximum) * 100)) : 0;
      return '<div class="writing-activity-bars__item' + (item.isToday || item.isCurrent ? ' is-current' : '') + '">' +
        '<div class="writing-activity-bars__track"><span style="height:' + height + '%" title="' + item.words.toLocaleString() + ' ' + suffix + '"></span></div>' +
        '<strong>' + item.words.toLocaleString() + '</strong><small>' + esc(item.label) + '</small></div>';
    }).join('') + '</div></section>',
  ].join('');
}

function renderSession(session) {
  const added = Math.max(0, Number(session.wordsAdded) || 0);
  const removed = Math.max(0, Number(session.wordsRemoved) || 0);
  const net = added - removed;
  const status = session.status === 'interrupted' ? 'Interrupted' : session.status === 'active' ? 'Active' : 'Completed';
  return [
    '<article class="writing-activity-session" data-session-id="' + esc(session.id) + '">',
    '<div class="writing-activity-session__main"><strong>' + esc(session.chapterTitle || 'Untitled chapter') + '</strong>',
    '<small>' + esc(formatDate(session.startedAt)) + ' · ' + esc(formatDuration(session.durationSeconds)) + ' · ' + esc(status) + '</small></div>',
    '<div class="writing-activity-session__numbers"><span class="is-positive">+' + added.toLocaleString() + '</span>' +
      (removed ? '<span class="is-negative">−' + removed.toLocaleString() + '</span>' : '') +
      '<small>net ' + (net > 0 ? '+' : '') + net.toLocaleString() + '</small></div>',
    '</article>',
  ].join('');
}

function renderActivity(state) {
  if (state.loading) {
    return '<section class="empty-state"><span class="app-state-spinner" aria-hidden="true"></span><h2>Calculating writing progress…</h2></section>';
  }
  if (state.error) {
    return '<section class="empty-state" role="alert"><h2>Writing activity unavailable.</h2><p>' + esc(state.error) + '</p>' +
      '<button type="button" class="button button--primary" data-activity-action="retry">Try again</button></section>';
  }
  if (!state.book) return renderEmptyBookPicker(state);

  const stats = state.statistics;
  const activity = state.activity;
  const goals = state.goals;
  const sessions = state.sessions.slice().sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)));
  const activeSession = state.activeSession;
  const daily = activity.todayWords;
  const weekly = activity.thisWeekWords;

  return [
    '<section class="page-heading"><p class="eyebrow">MODULE 10 · WORD COUNT & WRITING ACTIVITY</p>',
    '<h1>' + esc(state.book.title) + '</h1>',
    '<p class="page-description">' + esc(state.activeEdition?.title || 'Current edition') + ' · Progress is recalculated from saved manuscript text.</p></section>',
    state.notice ? '<p class="story-bible-notice" role="status">' + esc(state.notice) + '</p>' : '',
    '<section class="writing-activity-rule"><strong>Live manuscript totals</strong><span>These counts come from chapter text, not cached chapter counters. Other editions are counted separately.</span></section>',
    '<section class="writing-activity-summary"><div class="writing-activity-summary__primary"><small>BOOK WORD COUNT · ACTIVE EDITION</small><strong>' + stats.totalWords.toLocaleString() + '</strong><span>words across ' + stats.chapterCount + ' chapters</span></div>',
    '<div class="writing-activity-summary__secondary"><div><strong>' + stats.writtenChapters + ' / ' + stats.chapterCount + '</strong><span>chapters with text</span></div>',
    '<div><strong>' + stats.chapterProgress + '%</strong><span>chapter progress</span></div></div></section>',
    '<section class="writing-activity-panel"><div class="writing-activity-panel__heading"><h2>Chapter word counts</h2><span>' + stats.chapters.length + ' chapter(s)</span></div>',
    stats.chapters.length ? '<div class="writing-activity-chapters">' + stats.chapters.map(chapter =>
      '<div class="writing-activity-chapter"><span><strong>' + esc(chapter.title) + '</strong><small>' + esc(chapter.updatedAt ? formatDate(chapter.updatedAt) : 'No saved update date') + '</small></span><b>' + chapter.words.toLocaleString() + '</b></div>',
    ).join('') + '</div>' : '<div class="empty-state empty-state--compact"><p>No chapters in this edition yet. Open Chapters to start writing.</p><button type="button" class="button button--quiet" data-route="chapters">Open Chapters</button></div>',
    '</section>',
    '<section class="writing-activity-panel"><div class="writing-activity-panel__heading"><h2>Edition word counts</h2><span>Each version counted independently</span></div>',
    state.statistics.editions.map(edition =>
      '<div class="writing-activity-edition"><span><strong>' + esc(edition.title) + '</strong><small>' + edition.writtenChapters + ' of ' + edition.chapters + ' chapters with text' + (edition.id === state.activeEdition?.id ? ' · Active' : '') + '</small></span><b>' + edition.words.toLocaleString() + ' words</b></div>',
    ).join('') || '<p class="writing-activity-muted">No editions are available.</p>',
    '</section>',
    '<section class="writing-activity-panel"><div class="writing-activity-panel__heading"><h2>Planning & productivity</h2><span>Targets for this book</span></div>',
    progressMarkup('Daily word goal', daily, goals.dailyWordGoal),
    progressMarkup('Weekly word goal', weekly, goals.weeklyWordGoal),
    '<form class="writing-activity-goal-form" data-module-form="writing-goals">',
    '<label>Daily target (words)<input type="number" name="dailyWordGoal" min="0" max="1000000" step="1" value="' + goals.dailyWordGoal + '" required></label>',
    '<label>Weekly target (words)<input type="number" name="weeklyWordGoal" min="0" max="1000000" step="1" value="' + goals.weeklyWordGoal + '" required></label>',
    '<button type="submit" class="button button--quiet">Save writing targets</button></form>',
    '</section>',
    renderBars('Daily writing activity · last 7 days', activity.dailyBars),
    renderBars('Weekly writing trend · last 8 weeks', activity.weeklyBars),
    '<section class="writing-activity-panel"><div class="writing-activity-panel__heading"><h2>Writing sessions</h2><span>' + sessions.length + ' saved</span></div>',
    activeSession
      ? '<div class="writing-activity-active"><div><strong>Session in progress</strong><small>' + esc(activeSession.chapterTitle) + ' · started ' + esc(formatDate(activeSession.startedAt)) + '</small></div>' +
        '<button type="button" class="button button--quiet" data-activity-action="finish-session">Finish session</button></div>'
      : '<p class="writing-activity-muted">Sessions start automatically when you edit a manuscript and close after five minutes without typing.</p>',
    sessions.length ? '<div class="writing-activity-sessions">' + sessions.slice(0, 15).map(renderSession).join('') + '</div>' :
      '<div class="empty-state empty-state--compact"><p>Your saved writing sessions will appear here. Open a chapter and start writing.</p></div>',
    '</section>',
    '<div class="book-overview-footer"><button type="button" class="button button--quiet" data-route="book-overview">Back to Book Overview</button><button type="button" class="text-button" data-activity-action="refresh">Refresh</button></div>',
  ].join('');
}

export function createWritingActivityModule({
  storage,
  library,
  editionManagement,
  appState = null,
  migration = Promise.resolve(),
  cryptoRef = globalThis.crypto,
  clock = () => nowDate(),
  idleTimeoutMs = IDLE_TIMEOUT_MS,
} = {}) {
  if (!storage?.repository || !storage?.getMetadata || !storage?.setMetadata ||
      !library?.getActiveBookId || !library?.getActiveBook || !library?.subscribe ||
      !editionManagement?.getActiveEditionId) {
    throw new TypeError('Module 10 requires Module 02 storage, Module 03 Library and Module 05 Edition Management.');
  }

  const sessionsRepository = storage.repository('writingSessions');
  const subscribers = new Set();
  const state = {
    loading: true,
    error: null,
    notice: '',
    book: null,
    activeEdition: null,
    activeEditionId: null,
    availableBooks: [],
    allChapters: [],
    editions: [],
    sessions: [],
    statistics: calculateManuscriptStatistics(),
    activity: aggregateWritingActivity([], clock()),
    goals: { ...DEFAULT_GOALS },
    activeSession: null,
  };

  let initialized = false;
  let destroyed = false;
  let generation = 0;
  let unsubscribeLibrary = null;
  let unsubscribeEdition = null;
  let unsubscribeAppState = null;
  let idleTimer = null;
  let lastRoute = appState?.getSnapshot?.().route ?? null;
  let activeSession = null;
  let savedContent = '';
  let writeQueue = Promise.resolve();

  function emit() {
    // Avoid replacing the writing editor DOM while the author is typing.
    // Module 10 only needs to repaint while its own route is visible.
    const route = appState?.getSnapshot?.().route;
    if (route && route !== 'activity') return;
    for (const subscriber of subscribers) subscriber();
  }

  function enqueue(operation) {
    const task = writeQueue.catch(() => {}).then(operation);
    writeQueue = task;
    return task;
  }

  function clearIdleTimer() {
    if (idleTimer !== null) clearTimeout(idleTimer);
    idleTimer = null;
  }

  function updateSessionState() {
    state.activeSession = activeSession ? {
      id: activeSession.id,
      bookId: activeSession.bookId,
      editionId: activeSession.editionId,
      chapterId: activeSession.chapterId,
      chapterTitle: activeSession.chapterTitle,
      startedAt: activeSession.startedAt,
      lastActivityAt: activeSession.lastActivityAt,
      wordsAdded: activeSession.wordsAdded,
      wordsRemoved: activeSession.wordsRemoved,
      editCount: activeSession.editCount,
    } : null;
  }

  async function refresh() {
    if (destroyed) return;
    const currentGeneration = ++generation;
    state.loading = true;
    state.error = null;
    emit();
    try {
      const bookId = library.getActiveBookId();
      state.availableBooks = (library.state?.books ?? []).filter(book => !book.deletedAt);
      if (!bookId) {
        state.book = null;
        state.activeEdition = null;
        state.activeEditionId = null;
        state.allChapters = [];
        state.editions = [];
        state.sessions = [];
        state.statistics = calculateManuscriptStatistics();
        state.activity = aggregateWritingActivity([], clock());
        state.loading = false;
        emit();
        return;
      }

      const activeEditionId = editionManagement.getActiveEditionId() ?? null;
      const [book, chapters, editions, sessions, goalSettings] = await Promise.all([
        library.getActiveBook(),
        storage.repository('chapters').getAll(),
        storage.repository('editions').getAll(),
        sessionsRepository.getAll(),
        storage.getMetadata(GOAL_KEY(bookId)).catch(() => null),
      ]);
      if (currentGeneration !== generation || destroyed) return;
      if (!book || book.deletedAt) throw new Error('The selected book is no longer available.');

      const bookChapters = chapters.filter(item => item.bookId === bookId);
      const bookEditions = editions.filter(item => item.bookId === bookId);
      const bookSessions = sessions.filter(item => item.bookId === bookId);
      state.book = book;
      state.activeEditionId = activeEditionId;
      state.activeEdition = bookEditions.find(item => item.id === activeEditionId) ??
        editionManagement.getActiveEdition?.() ?? null;
      state.allChapters = bookChapters;
      state.editions = bookEditions;
      state.sessions = bookSessions.sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)));
      state.statistics = calculateManuscriptStatistics({
        chapters: bookChapters,
        editions: bookEditions,
        activeEditionId,
      });
      state.activity = aggregateWritingActivity(bookSessions, clock());
      state.goals = {
        dailyWordGoal: clampGoal(goalSettings?.dailyWordGoal ?? DEFAULT_GOALS.dailyWordGoal, 'Daily goal'),
        weeklyWordGoal: clampGoal(goalSettings?.weeklyWordGoal ?? DEFAULT_GOALS.weeklyWordGoal, 'Weekly goal'),
      };
      state.loading = false;
      emit();
    } catch (error) {
      if (currentGeneration !== generation || destroyed) return;
      state.error = error.message || String(error);
      state.loading = false;
      emit();
    }
  }

  async function finishCurrentSession(reason = 'manual', { endedAt = null } = {}) {
    clearIdleTimer();
    if (!activeSession) return null;
    const session = activeSession;
    activeSession = null;
    savedContent = '';
    updateSessionState();
    emit();
    if (!session.editCount) return null;
    const end = endedAt ?? session.lastActivityAt;
    const status = reason === 'interrupted' ? 'interrupted' : 'completed';
    const record = {
      ...sessionRecord({ ...session, status, endedAt: end, endReason: reason }),
      status,
      endReason: reason,
    };
    await enqueue(() => sessionsRepository.put(record));
    await refresh();
    return record;
  }

  function scheduleIdleFinish() {
    clearIdleTimer();
    idleTimer = setTimeout(() => {
      idleTimer = null;
      void finishCurrentSession('idle').catch(error => {
        state.notice = 'The previous writing session could not be closed: ' + (error.message || String(error));
        emit();
      });
    }, idleTimeoutMs);
  }

  async function ensureSession(details) {
    const time = clock();
    const timestamp = time.toISOString();
    const sameSession = activeSession &&
      activeSession.bookId === details.bookId &&
      activeSession.editionId === details.editionId &&
      activeSession.chapterId === details.chapterId &&
      time.getTime() - Date.parse(activeSession.lastActivityAt) <= idleTimeoutMs;
    if (!sameSession) {
      if (activeSession) await finishCurrentSession('switch');
      activeSession = {
        id: createId(cryptoRef),
        bookId: details.bookId,
        editionId: details.editionId,
        chapterId: details.chapterId,
        chapterTitle: details.chapterTitle || 'Untitled chapter',
        startedAt: timestamp,
        lastActivityAt: timestamp,
        endedAt: null,
        wordsAdded: 0,
        wordsRemoved: 0,
        editCount: 0,
        activityEntries: [],
        status: 'active',
        createdAt: timestamp,
      };
      savedContent = String(details.previousContent ?? '');
    }
    activeSession.lastActivityAt = timestamp;
    activeSession.chapterTitle = details.chapterTitle || activeSession.chapterTitle;
    updateSessionState();
    scheduleIdleFinish();
    return activeSession;
  }

  async function noteInput(details) {
    if (destroyed || !details?.bookId || !details?.editionId || !details?.chapterId) return null;
    return ensureSession(details);
  }

  async function recordSavedEdit(details) {
    if (destroyed || !details?.bookId || !details?.editionId || !details?.chapterId) return null;
    await ensureSession({
      ...details,
      previousContent: details.previousContent ?? savedContent,
    });
    const change = diffManuscriptWords(savedContent, details.content);
    const recordedAt = clock().toISOString();
    savedContent = String(details.content ?? '');
    activeSession.wordsAdded += change.added;
    activeSession.wordsRemoved += change.removed;
    activeSession.editCount += 1;
    if (change.added || change.removed) {
      activeSession.activityEntries.push({
        recordedAt,
        wordsAdded: change.added,
        wordsRemoved: change.removed,
      });
    }
    activeSession.lastActivityAt = recordedAt;
    const record = sessionRecord(activeSession);
    await enqueue(() => sessionsRepository.put(record));
    updateSessionState();
    await refresh();
    return record;
  }

  async function endChapterSession(chapterId) {
    if (activeSession?.chapterId !== chapterId) return null;
    return finishCurrentSession('chapter-change');
  }

  async function endSession() {
    return finishCurrentSession('manual');
  }

  function reportError(error) {
    state.notice = 'Writing activity could not be recorded: ' + (error?.message || String(error));
    emit();
  }

  async function saveGoals(input) {
    const bookId = library.getActiveBookId();
    if (!bookId || state.book?.id !== bookId) throw new Error('Open a book before changing its writing targets.');
    const goals = {
      dailyWordGoal: clampGoal(input.dailyWordGoal, 'Daily goal'),
      weeklyWordGoal: clampGoal(input.weeklyWordGoal, 'Weekly goal'),
    };
    await storage.setMetadata(GOAL_KEY(bookId), { ...goals, updatedAt: clock().toISOString() });
    state.goals = goals;
    state.notice = 'Writing targets saved for ' + state.book.title + '.';
    emit();
    return goals;
  }

  async function initialize() {
    if (initialized) return;
    initialized = true;
    await Promise.resolve(migration).catch(() => {});
    if (destroyed) return;

    // A tab/process restart cannot continue an in-memory timer. Close any
    // persisted active session at its last real input timestamp.
    const existing = await sessionsRepository.getAll();
    const active = existing.filter(session => session.status === 'active');
    for (const session of active) {
      const endedAt = session.lastActivityAt ?? session.startedAt;
      await sessionsRepository.put({
        ...session,
        status: 'interrupted',
        endedAt,
        endReason: 'app-restarted',
        durationSeconds: durationSeconds(session.startedAt, endedAt),
        updatedAt: clock().toISOString(),
      });
    }

    if (!unsubscribeLibrary) unsubscribeLibrary = library.subscribe(() => { void refresh(); });
    if (!unsubscribeEdition && editionManagement.subscribe) unsubscribeEdition = editionManagement.subscribe(() => { void refresh(); });
    if (!unsubscribeAppState && typeof appState?.subscribe === 'function') {
      unsubscribeAppState = appState.subscribe(() => {
        const nextRoute = appState.getSnapshot().route;
        const entered = nextRoute === 'activity' && lastRoute !== 'activity';
        lastRoute = nextRoute;
        if (entered) void refresh();
      });
    }
    await refresh();
  }

  async function handleClick(event) {
    const button = event.target.closest?.('[data-activity-action]');
    if (!button) return;
    event.preventDefault();
    const action = button.dataset.activityAction;
    try {
      if (action === 'open-book') {
        if (!library.openBook(button.dataset.bookId)) throw new Error('That book is no longer available.');
        await refresh();
      } else if (action === 'finish-session') {
        await endSession();
        state.notice = 'Writing session finished and saved to your history.';
        emit();
      } else if (action === 'refresh' || action === 'retry') {
        await refresh();
      }
    } catch (error) {
      state.notice = error.message || String(error);
      emit();
    }
  }

  async function handleSubmit(event) {
    const form = event.target.closest?.('form[data-module-form="writing-goals"]');
    if (!form) return;
    event.preventDefault();
    const data = new FormData(form);
    try {
      await saveGoals({
        dailyWordGoal: data.get('dailyWordGoal'),
        weeklyWordGoal: data.get('weeklyWordGoal'),
      });
    } catch (error) {
      state.notice = error.message || String(error);
      emit();
    }
  }

  const descriptor = Object.freeze({
    id: 'module-10-writing-activity',
    name: 'Word Count and Writing Activity',
    version: '1.0.0',
    screens: { activity: () => renderActivity(state) },
  });

  return Object.freeze({
    descriptor,
    initialize,
    refresh,
    noteInput,
    recordSavedEdit,
    endChapterSession,
    endSession,
    saveGoals,
    reportError,
    subscribe(callback) { subscribers.add(callback); return () => subscribers.delete(callback); },
    handleClick,
    handleSubmit,
    get state() {
      return {
        loading: state.loading,
        error: state.error,
        book: state.book ? structuredClone(state.book) : null,
        activeEdition: state.activeEdition ? structuredClone(state.activeEdition) : null,
        statistics: structuredClone(state.statistics),
        editions: structuredClone(state.statistics.editions),
        activity: structuredClone(state.activity),
        goals: structuredClone(state.goals),
        sessions: state.sessions.map(session => structuredClone(session)),
        activeSession: state.activeSession ? structuredClone(state.activeSession) : null,
        notice: state.notice,
      };
    },
    destroy() {
      destroyed = true;
      generation += 1;
      clearIdleTimer();
      if (activeSession?.editCount) void finishCurrentSession('interrupted');
      unsubscribeLibrary?.();
      unsubscribeEdition?.();
      unsubscribeAppState?.();
      subscribers.clear();
    },
  });
}
