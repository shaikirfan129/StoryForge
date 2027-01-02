const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

const STATUS_LABELS = Object.freeze({
  idea: 'Idea',
  planned: 'Planned',
  'priority-1': 'Priority 1',
  'priority-2': 'Priority 2',
  'priority-3': 'Priority 3',
  'in-progress': 'In progress',
  'idea-stage': 'Idea stage',
  'on-hold': 'On hold',
  completed: 'Completed',
});

const TEXT_FIELDS = ['content', 'text', 'body', 'manuscript', 'html', 'markdown', 'plainText'];

function safeCover(value) {
  const source = String(value ?? '').trim();
  if (!source) return '';
  if (/^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(source) && source.length <= 8_000_000) return source;
  try {
    const url = new URL(source);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
  } catch {
    return '';
  }
}

function stripMarkup(value) {
  return String(value ?? '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;|&#34;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function countWords(value) {
  const text = stripMarkup(value);
  if (!text) return 0;
  return (text.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu) ?? []).length;
}

export function getChapterWordCount(chapter = {}) {
  // Manuscript text is authoritative. A cached count can be stale after
  // imports, legacy migrations, edits or chapter removal.
  if (typeof chapter.content === 'string') return countWords(chapter.content);
  const field = TEXT_FIELDS.find(key => typeof chapter[key] === 'string' && chapter[key].trim()) ??
    TEXT_FIELDS.find(key => typeof chapter[key] === 'string');
  return field ? countWords(chapter[field]) : 0;
}

export function calculateWritingProgress(chapters = []) {
  const total = chapters.length;
  const wordCount = chapters.reduce((sum, chapter) => sum + getChapterWordCount(chapter), 0);
  const written = chapters.filter(chapter => getChapterWordCount(chapter) > 0).length;
  return Object.freeze({
    chapters: total,
    writtenChapters: written,
    words: wordCount,
    percent: total ? Math.round((written / total) * 100) : 0,
  });
}

function validDate(value) {
  if (value === undefined || value === null || value === '') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDate(value) {
  const date = validDate(value);
  if (!date) return 'Date unavailable';
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

function dateValue(record) {
  return validDate(record?.updatedAt)?.toISOString()
    ?? validDate(record?.createdAt)?.toISOString()
    ?? null;
}

function activityFor(record, type, title) {
  const date = dateValue(record);
  if (!date) return null;
  return { id: type + ':' + record.id, type, title, date };
}

function buildRecentActivity(book, chapters, editions, storyBible) {
  const items = [
    activityFor(book, 'book', 'Book details updated'),
    ...chapters.map(chapter => activityFor(chapter, 'chapter', 'Chapter · ' + (chapter.title || 'Untitled chapter'))),
    ...editions.map(edition => activityFor(edition, 'edition', 'Edition · ' + (edition.title || edition.name || 'Untitled edition'))),
    ...storyBible.map(record => activityFor(record, 'bible', 'Story Bible updated')),
  ].filter(Boolean);

  return items.sort((left, right) => right.date.localeCompare(left.date)).slice(0, 6);
}

function statusLabel(status) {
  return STATUS_LABELS[status] ?? (status || 'Status not set');
}

function genreList(book) {
  if (Array.isArray(book.genres)) return book.genres;
  return book.genre ? [book.genre] : [];
}

function storyBibleSectionCount(record) {
  if (!record || typeof record !== 'object') return 0;
  const sections = record.sections ?? record.entries ?? record.data;
  if (Array.isArray(sections)) return sections.length;
  if (sections && typeof sections === 'object') return Object.keys(sections).length;
  return record.section ? 1 : 0;
}

function renderHeading(eyebrow, title, description = '') {
  return '<div class="page-heading"><p class="eyebrow">' + esc(eyebrow) + '</p><h1>' +
    esc(title) + '</h1>' + (description ? '<p class="page-description">' + esc(description) + '</p>' : '') + '</div>';
}

function renderEmpty(state) {
  if (state.loading) {
    return renderHeading('BOOK WORKSPACE', 'Opening your book…', 'Loading saved writing and planning data.') +
      '<section class="empty-state empty-state--compact"><span class="app-state-spinner" aria-hidden="true"></span><p>Gathering your book overview.</p></section>';
  }

  if (state.error) {
    return renderHeading('BOOK WORKSPACE', 'Overview unavailable.', 'Your saved records have not been changed.') +
      '<section class="empty-state empty-state--compact"><p>' + esc(state.error) + '</p><button class="button button--primary" type="button" data-book-overview-action="retry">Try again</button></section>';
  }

  const books = state.availableBooks.filter(book => !book.deletedAt);
  if (!books.length) {
    return renderHeading('BOOK WORKSPACE', 'Your book workspace.', 'Create a book before opening its central overview.') +
      '<section class="empty-state"><span class="empty-state__icon" aria-hidden="true">✒</span><h2>No books in your library yet.</h2><p>Create your first book in Library. Its writing, editions and planning will connect here.</p><button class="button button--primary" type="button" data-route="library">Open Library</button></section>';
  }

  return [
    renderHeading('BOOK WORKSPACE', 'Choose a book.', 'Select a story to see its writing, editions, progress and planning links.'),
    '<section class="book-overview-picker" aria-label="Choose a book">',
    books.map(book => {
      const cover = safeCover(book.cover);
      return '<button class="book-overview-picker__item" type="button" data-book-overview-action="select-book" data-book-id="' + esc(book.id) + '">' +
        (cover ? '<img src="' + esc(cover) + '" alt="" loading="lazy">' : '<span class="book-overview-picker__cover" aria-hidden="true">✒</span>') +
        '<span><strong>' + esc(book.title) + '</strong><small>' + esc(book.author || 'Author not set') + '</small></span><span aria-hidden="true">›</span></button>';
    }).join(''),
    '</section>',
    '<button class="button button--quiet" type="button" data-route="library">Manage your library</button>',
  ].join('');
}

function renderChapterRow(chapter, index, wordCount) {
  const title = chapter.title || ('Chapter ' + (index + 1));
  const secondary = wordCount > 0 ? wordCount.toLocaleString() + ' words' : 'No manuscript text yet';
  return '<div class="book-overview-list-row"><span class="book-overview-list-row__number">' +
    String(index + 1).padStart(2, '0') + '</span><span class="book-overview-list-row__copy"><strong>' +
    esc(title) + '</strong><small>' + esc(secondary) + '</small></span>' +
    '<span class="book-overview-list-row__status">' + (wordCount > 0 ? 'Written' : 'Outline') + '</span></div>';
}

function renderEditionRow(edition, activeEditionId) {
  const title = edition.title || edition.name || 'Untitled edition';
  const language = edition.languageName || edition.language || edition.locale || '';
  const isActive = edition.id === activeEditionId;
  const isArchived = Boolean(edition.archivedAt) || edition.status === 'archived';
  const marker = isArchived ? 'Archived' : isActive ? 'Active edition' : edition.isDefault ? 'Default' : 'Saved';
  return '<div class="book-overview-list-row"><span class="book-overview-list-row__number">▧</span>' +
    '<span class="book-overview-list-row__copy"><strong>' + esc(title) + '</strong><small>' +
    esc(language || edition.status || 'Edition') + '</small></span><span class="book-overview-list-row__status">' + esc(marker) + '</span></div>';
}

function renderRecentActivity(items) {
  if (!items.length) {
    return '<div class="book-overview-empty-note">No dated updates yet. Saved chapter, edition and Story Bible changes will appear here.</div>';
  }
  return '<div class="book-overview-activity">' + items.map(item =>
    '<div class="book-overview-activity__item"><span class="book-overview-activity__dot book-overview-activity__dot--' + esc(item.type) + '" aria-hidden="true"></span>' +
    '<span><strong>' + esc(item.title) + '</strong><small>' + esc(formatDate(item.date)) + '</small></span></div>',
  ).join('') + '</div>';
}

function renderBookOverview(state, activeBookId) {
  if (activeBookId && !state.loading && (!state.book || state.book.id !== activeBookId)) {
    return renderHeading('BOOK WORKSPACE', 'Opening your book…', 'Loading the selected book overview.');
  }
  if (state.loading || state.error || !state.book) return renderEmpty(state);

  const { book, series, chapters, editions, storyBible, progress, recentActivity, activeEdition } = state;
  const cover = safeCover(book.cover);
  const genres = genreList(book);
  const chapterRows = chapters.length
    ? chapters.slice(0, 6).map((chapter, index) =>
      renderChapterRow(chapter, index, getChapterWordCount(chapter)),
    ).join('')
    : '<div class="book-overview-empty-note">No chapters saved yet. Open Chapters to start organising this manuscript.</div>';
  const editionRows = editions.length
    ? editions.slice(0, 4).map(edition => renderEditionRow(edition, activeEdition?.id)).join('')
    : '<div class="book-overview-empty-note">No editions yet. Your original book can be developed before adding translations or alternate versions.</div>';
  const bibleCount = storyBible.reduce((sum, record) => sum + storyBibleSectionCount(record), 0);
  const bibleSummary = storyBible.length
    ? storyBible.length + ' Story Bible record(s) · ' + bibleCount + ' section(s)'
    : 'No Story Bible records yet';

  return [
    renderHeading('BOOK WORKSPACE', book.title, book.author || 'Your central book overview.'),
    '<section class="book-overview-identity">',
    cover ? '<img class="book-overview-cover" src="' + esc(cover) + '" alt="" loading="lazy">' :
      '<div class="book-overview-cover book-overview-cover--empty" aria-hidden="true">✒</div>',
    '<div class="book-overview-identity__copy"><span class="book-overview-status">' + esc(statusLabel(book.status)) + '</span>',
    '<h2>' + esc(book.title) + '</h2>',
    book.author ? '<p class="book-overview-author">by ' + esc(book.author) + '</p>' : '',
    '<p class="book-overview-description">' + esc(book.description || book.synopsis || 'Add a description from Library to capture what this story is about.') + '</p>',
    activeEdition ? '<p class="book-overview-current-edition">Current manuscript edition: <strong>' + esc(activeEdition.title) + '</strong></p>' : '',
    '<div class="book-overview-tags">' + genres.map(genre => '<span class="library-tag">' + esc(genre) + '</span>').join('') +
      (series ? '<span class="library-tag library-tag--series">' + esc(series.title) + '</span>' : '') + '</div>',
    '<button type="button" class="text-button" data-library-action="edit-active-book">Edit book information</button>',
    '</div></section>',
    '<section class="book-overview-progress" aria-labelledby="book-progress-title">',
    '<div class="book-overview-section-heading"><div><p class="eyebrow">WRITING PROGRESS</p><h2 id="book-progress-title">Your manuscript</h2></div>',
    '<span class="book-overview-progress__percent">' + progress.percent + '%</span></div>',
    '<div class="book-overview-progress__track" role="progressbar" aria-label="Chapters with manuscript text" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + progress.percent + '"><span style="width:' + progress.percent + '%"></span></div>',
    '<div class="book-overview-progress__summary"><strong>' + progress.writtenChapters + ' of ' + progress.chapters + ' chapters have text</strong><span>' + progress.words.toLocaleString() + ' words written</span></div>',
    '<div class="book-overview-stats"><div><strong>' + progress.chapters + '</strong><span>Chapters</span></div><div><strong>' + progress.words.toLocaleString() + '</strong><span>Words</span></div><div><strong>' + editions.length + '</strong><span>Editions</span></div></div>',
    '</section>',
    '<section class="book-overview-panel"><div class="book-overview-section-heading"><div><p class="eyebrow">MANUSCRIPT</p><h2>Chapter overview</h2></div><button type="button" class="text-button" data-route="chapters">Chapters</button></div>',
    chapterRows, chapters.length > 6 ? '<p class="book-overview-more">Showing 6 of ' + chapters.length + ' chapters.</p>' : '',
    '</section>',
    '<section class="book-overview-panel"><div class="book-overview-section-heading"><div><p class="eyebrow">VERSIONS</p><h2>Edition overview</h2></div><button type="button" class="text-button" data-route="editions">Editions</button></div>',
    editionRows, editions.length > 4 ? '<p class="book-overview-more">Showing 4 of ' + editions.length + ' editions.</p>' : '',
    '</section>',
    '<section class="book-overview-links"><div class="book-overview-section-heading"><div><p class="eyebrow">STORY DEVELOPMENT</p><h2>Planning & story intelligence</h2></div></div>',
    '<button class="book-overview-link" type="button" data-route="story-bible"><span class="book-overview-link__icon">◈</span><span><strong>Story Bible</strong><small>' + esc(bibleSummary) + '</small></span><span>›</span></button>',
    '<button class="book-overview-link" type="button" data-route="notes"><span class="book-overview-link__icon">✎</span><span><strong>Notes</strong><small>Capture ideas, reminders and references for this book.</small></span><span>›</span></button>',
    '<button class="book-overview-link" type="button" data-route="planner"><span class="book-overview-link__icon">▦</span><span><strong>Book planner</strong><small>Organise acts, arcs, scenes and milestones.</small></span><span>›</span></button>',
    '<button class="book-overview-link" type="button" data-route="activity"><span class="book-overview-link__icon">▥</span><span><strong>Writing activity</strong><small>Word counts, daily and weekly progress, and writing sessions.</small></span><span>›</span></button>',
    '</section>',
    '<section class="book-overview-panel"><div class="book-overview-section-heading"><div><p class="eyebrow">YOUR WORK</p><h2>Recent activity</h2></div><span class="book-overview-subtle">From saved record dates</span></div>',
    renderRecentActivity(recentActivity),
    '</section>',
    '<div class="book-overview-footer"><button class="button button--quiet" type="button" data-route="library">Back to Library</button>',
    '<button class="text-button" type="button" data-book-overview-action="refresh" data-book-id="' + esc(activeBookId) + '">Refresh overview</button></div>',
  ].join('');
}

export function createBookOverviewModule({
  storage,
  library,
  appState = null,
  editionManagement = null,
  migration = Promise.resolve(),
} = {}) {
  if (!storage?.repository || !library?.getActiveBookId || !library?.getActiveBook) {
    throw new TypeError('Book Overview requires Module 02 storage and the Module 03 library contract.');
  }

  const subscribers = new Set();
  const state = {
    loading: true,
    error: null,
    book: null,
    series: null,
    chapters: [],
    editions: [],
    storyBible: [],
    activeEdition: null,
    availableBooks: [],
    progress: calculateWritingProgress([]),
    recentActivity: [],
  };

  let initialized = false;
  let destroyed = false;
  let generation = 0;
  let unsubscribeLibrary = null;
  let unsubscribeAppState = null;
  let lastRoute = appState?.getSnapshot?.().route ?? null;

  function emit() {
    for (const subscriber of subscribers) subscriber();
  }

  function snapshotAvailableBooks() {
    state.availableBooks = library.state.books.filter(book => !book.deletedAt);
  }

  async function refresh() {
    if (destroyed) return;
    const currentGeneration = ++generation;
    state.loading = true;
    state.error = null;
    emit();

    try {
      const activeBookId = library.getActiveBookId();
      snapshotAvailableBooks();

      if (!activeBookId) {
        state.book = null;
        state.series = null;
        state.chapters = [];
        state.editions = [];
        state.storyBible = [];
        state.activeEdition = null;
        state.progress = calculateWritingProgress([]);
        state.recentActivity = [];
        state.loading = false;
        emit();
        return;
      }

      await editionManagement?.refresh?.();
      const activeEditionId = editionManagement?.getActiveEditionId?.() ?? null;
      const [book, allChapters, allEditions, allStoryBible] = await Promise.all([
        library.getActiveBook(),
        storage.repository('chapters').getAll(),
        storage.repository('editions').getAll(),
        storage.repository('storyBible').getAll(),
      ]);

      if (currentGeneration !== generation) return;

      if (!book || book.deletedAt) {
        state.book = null;
        state.series = null;
        state.chapters = [];
        state.editions = [];
        state.storyBible = [];
        state.activeEdition = null;
        state.progress = calculateWritingProgress([]);
        state.recentActivity = [];
        state.loading = false;
        snapshotAvailableBooks();
        emit();
        return;
      }

      const chapters = allChapters.filter(record =>
        record.bookId === activeBookId && (!activeEditionId || record.editionId === activeEditionId),
      );
      const editions = allEditions.filter(record => record.bookId === activeBookId);
      const storyBible = allStoryBible.filter(record => record.bookId === activeBookId);
      const series = book.seriesId ? await storage.repository('series').get(book.seriesId) : null;

      if (currentGeneration !== generation) return;

      state.book = book;
      state.series = series;
      state.chapters = chapters;
      state.editions = editions;
      state.storyBible = storyBible;
      state.activeEdition = editionManagement?.getActiveEdition?.() ?? null;
      state.progress = calculateWritingProgress(chapters);
      state.recentActivity = buildRecentActivity(book, chapters, editions, storyBible);
      state.loading = false;
      emit();
    } catch (error) {
      if (currentGeneration !== generation) return;
      state.loading = false;
      state.error = error.message || String(error);
      emit();
    }
  }

  async function initialize() {
    if (initialized) return;
    initialized = true;
    await Promise.resolve(migration).catch(() => {});
    if (destroyed) return;
    if (!unsubscribeLibrary) unsubscribeLibrary = library.subscribe(() => { void refresh(); });
    if (!unsubscribeAppState && typeof appState?.subscribe === 'function') {
      unsubscribeAppState = appState.subscribe(() => {
        const nextRoute = appState.getSnapshot().route;
        const enteredOverview = nextRoute === 'book-overview' && lastRoute !== 'book-overview';
        lastRoute = nextRoute;
        if (enteredOverview) void refresh();
      });
    }
    await refresh();
  }

  async function handleClick(event) {
    const button = event.target.closest?.('[data-book-overview-action]');
    if (!button) return;
    event.preventDefault();

    const action = button.dataset.bookOverviewAction;
    try {
      if (action === 'select-book') {
        const selected = library.openBook(button.dataset.bookId);
        if (!selected) throw new Error('That book is no longer available. Refresh your library and choose another.');
        await refresh();
      } else if (action === 'refresh' || action === 'retry') {
        await refresh();
      }
    } catch (error) {
      state.error = error.message || String(error);
      state.loading = false;
      emit();
    }
  }

  const descriptor = Object.freeze({
    id: 'module-04-book-overview',
    name: 'Book Overview',
    version: '1.0.0',
    screens: {
      'book-overview': () => renderBookOverview(state, library.getActiveBookId()),
    },
  });

  return Object.freeze({
    descriptor,
    initialize,
    refresh,
    subscribe(callback) { subscribers.add(callback); return () => subscribers.delete(callback); },
    handleClick,
    destroy() {
      destroyed = true;
      generation += 1;
      unsubscribeLibrary?.();
      unsubscribeLibrary = null;
      unsubscribeAppState?.();
      unsubscribeAppState = null;
      subscribers.clear();
    },
    get state() {
      return {
        loading: state.loading,
        error: state.error,
        book: state.book ? structuredClone(state.book) : null,
        chapters: state.chapters.map(record => structuredClone(record)),
        editions: state.editions.map(record => structuredClone(record)),
        storyBible: state.storyBible.map(record => structuredClone(record)),
        progress: { ...state.progress },
        activeEdition: state.activeEdition ? structuredClone(state.activeEdition) : null,
      };
    },
  });
}
