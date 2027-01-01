import { createId } from '../../storage/idb-utils.js';

const ACTIVE_EDITION_KEY = bookId => 'editions.active:' + bookId;
const TEXT_FIELDS = ['content', 'text', 'body', 'manuscript', 'html', 'markdown', 'plainText'];
const timestamp = () => new Date().toISOString();

const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

function stableHash(value, seed = 2166136261) {
  let hash = seed;
  for (const character of String(value)) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function standardEditionId(bookId) {
  return 'edition-standard-' + stableHash(bookId) + stableHash(bookId, 2246822519);
}

export function isEditionArchived(edition) {
  return Boolean(edition?.archivedAt) || edition?.status === 'archived';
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
    .replace(/\s+/g, ' ')
    .trim();
}

function chapterWordCount(chapter) {
  if (Number.isFinite(Number(chapter?.wordCount)) && Number(chapter?.wordCount) > 0) {
    return Math.floor(Number(chapter.wordCount));
  }
  for (const field of TEXT_FIELDS) {
    if (typeof chapter?.[field] === 'string' && chapter[field].trim()) {
      const text = stripMarkup(chapter[field]);
      return (text.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu) ?? []).length;
    }
  }
  return 0;
}

export function calculateEditionChapterStats(chapters = []) {
  return Object.freeze({
    chapters: chapters.length,
    words: chapters.reduce((sum, chapter) => sum + chapterWordCount(chapter), 0),
  });
}

export function chooseDefaultEdition(book, editions = []) {
  const available = editions.filter(edition => !isEditionArchived(edition));
  if (!available.length) return null;
  return available.find(edition => edition.id === book?.defaultEditionId)
    ?? available.find(edition => edition.isDefault)
    ?? available[0];
}

function newStandardEdition(book, existingEditions, now) {
  let id = standardEditionId(book.id);
  if (existingEditions.some(edition => edition.id === id && edition.bookId !== book.id)) {
    id = id + '-' + stableHash(book.id + ':fallback', 3266489917);
  }
  return {
    id,
    bookId: book.id,
    title: 'Standard Edition',
    description: 'Original manuscript edition.',
    status: 'active',
    isDefault: true,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Atomically establishes a default edition for each book and links only legacy
 * chapters that do not already carry an editionId. Existing edition assignments
 * and manuscript fields are never copied or rewritten.
 */
async function ensureEditionAssignments(storage, bookIds = null) {
  const database = await storage.open();
  return new Promise((resolve, reject) => {
    let transaction;
    try {
      transaction = database.transaction(['books', 'editions', 'chapters'], 'readwrite');
    } catch (error) {
      reject(error);
      return;
    }

    let failure = null;
    const records = {};
    let remaining = 3;
    const report = { created: 0, assigned: 0, restored: 0, warnings: [] };

    transaction.oncomplete = () => resolve(report);
    transaction.onabort = () => reject(failure ?? transaction.error ?? new Error('Edition setup was rolled back.'));
    transaction.onerror = () => {
      failure = transaction.error ?? new Error('Edition setup failed.');
    };

    for (const storeName of ['books', 'editions', 'chapters']) {
      const request = transaction.objectStore(storeName).getAll();
      request.onerror = () => {
        failure = request.error ?? new Error('Could not inspect ' + storeName + ' during edition setup.');
        try { transaction.abort(); } catch {}
      };
      request.onsuccess = () => {
        records[storeName] = request.result;
        remaining -= 1;
        if (remaining !== 0) return;

        try {
          const booksToProcess = bookIds
            ? records.books.filter(book => bookIds.includes(book.id))
            : records.books;
          const editionsStore = transaction.objectStore('editions');
          const chaptersStore = transaction.objectStore('chapters');
          const booksStore = transaction.objectStore('books');

          for (const book of booksToProcess) {
            let editions = records.editions.filter(edition => edition.bookId === book.id);
            if (!editions.length) {
              const edition = newStandardEdition(book, records.editions, timestamp());
              editionsStore.put(edition);
              records.editions.push(edition);
              editions = [edition];
              report.created += 1;
            }

            let available = editions.filter(edition => !isEditionArchived(edition));
            if (!available.length) {
              const restore = editions[0];
              restore.status = 'active';
              restore.archivedAt = null;
              restore.updatedAt = timestamp();
              editionsStore.put(restore);
              available = [restore];
              report.restored += 1;
            }

            const defaultEdition = chooseDefaultEdition(book, editions) ?? available[0];
            for (const edition of editions) {
              const shouldBeDefault = edition.id === defaultEdition.id;
              if (Boolean(edition.isDefault) !== shouldBeDefault) {
                edition.isDefault = shouldBeDefault;
                edition.updatedAt = timestamp();
                editionsStore.put(edition);
              }
            }

            if (book.defaultEditionId !== defaultEdition.id) {
              book.defaultEditionId = defaultEdition.id;
              booksStore.put(book);
            }

            for (const chapter of records.chapters) {
              if (chapter.bookId !== book.id || chapter.editionId) continue;
              chapter.editionId = defaultEdition.id;
              chaptersStore.put(chapter);
              report.assigned += 1;
            }
          }
        } catch (error) {
          failure = error;
          try { transaction.abort(); } catch {}
        }
      };
    }
  });
}

function cleanText(value, field, { required = false, max = 12000 } = {}) {
  const result = String(value ?? '').trim();
  if (required && !result) throw new TypeError(field + ' is required.');
  if (result.length > max) throw new TypeError(field + ' must be ' + max + ' characters or fewer.');
  return result;
}

function renderHeading(eyebrow, title, description = '') {
  return '<div class="page-heading"><p class="eyebrow">' + esc(eyebrow) + '</p><h1>' +
    esc(title) + '</h1>' + (description ? '<p class="page-description">' + esc(description) + '</p>' : '') + '</div>';
}

function renderForm(editor) {
  if (!editor) return '';
  const record = editor.record ?? {};
  const creating = editor.type === 'create';
  return [
    '<form class="edition-editor" data-module-form="edition-editor">',
    '<input type="hidden" name="id" value="' + esc(record.id || '') + '">',
    '<div class="edition-card__top"><strong>' + (creating ? 'Create edition' : 'Edit edition details') + '</strong><button class="text-button" type="button" data-edition-action="cancel">Cancel</button></div>',
    '<label>Edition name<input name="title" required maxlength="120" value="' + esc(record.title || '') + '" placeholder="e.g. Telugu Edition"></label>',
    '<label>Description<textarea name="description" maxlength="12000" placeholder="Describe this version of the story">' + esc(record.description || '') + '</textarea></label>',
    '<div class="edition-editor__grid"><label>Language<input name="language" maxlength="100" value="' + esc(record.language || '') + '" placeholder="e.g. Telugu"></label>',
    '<label>Locale / language code<input name="locale" maxlength="40" value="' + esc(record.locale || '') + '" placeholder="e.g. te-IN"></label></div>',
    '<div class="edition-card__actions"><button class="button button--primary" type="submit">' + (creating ? 'Create edition' : 'Save edition') + '</button></div>',
    '</form>',
  ].join('');
}

function renderPicker(state) {
  if (!state.books.length) {
    return renderHeading('EDITION MANAGEMENT', 'No book selected.', 'Create a book in Library before managing editions.') +
      '<section class="empty-state"><h2>Your library is empty.</h2><p>Each book has its own set of manuscript editions.</p><button class="button button--primary" type="button" data-route="library">Open Library</button></section>';
  }
  return [
    renderHeading('EDITION MANAGEMENT', 'Choose a book.', 'Select a book to manage its independent manuscript editions.'),
    '<section class="book-overview-picker" aria-label="Choose a book for edition management">',
    state.books.map(book =>
      '<button class="book-overview-picker__item" type="button" data-edition-action="open-book" data-book-id="' + esc(book.id) + '">' +
      '<span class="book-overview-picker__cover" aria-hidden="true">▧</span><span><strong>' + esc(book.title) + '</strong><small>' +
      esc(book.author || 'Author not set') + '</small></span><span aria-hidden="true">›</span></button>',
    ).join(''),
    '</section>',
  ].join('');
}

function renderEditionCard(edition, state) {
  const stats = calculateEditionChapterStats(state.allChapters.filter(chapter =>
    chapter.bookId === edition.bookId && chapter.editionId === edition.id,
  ));
  const archived = isEditionArchived(edition);
  const active = edition.id === state.activeEditionId;
  const badges = [
    active ? '<span class="edition-management__badge edition-management__badge--active">Active</span>' : '',
    edition.isDefault ? '<span class="edition-management__badge edition-management__badge--default">Default opening edition</span>' : '',
    archived ? '<span class="edition-management__badge">Archived</span>' : '',
  ].join('');
  return [
    '<article class="edition-card' + (active ? ' is-active' : '') + '" data-edition-id="' + esc(edition.id) + '">',
    '<div class="edition-card__top"><div class="edition-card__copy"><h3>' + esc(edition.title) + '</h3>',
    '<div class="edition-management__badges">' + badges + '</div>',
    '<p>' + esc(edition.description || 'No description added.') + '</p>',
    '<p class="edition-card__stats">' + stats.chapters + ' chapter(s) · ' + stats.words.toLocaleString() + ' words' +
      (edition.language ? ' · ' + esc(edition.language) : '') + '</p></div></div>',
    '<div class="edition-card__actions">',
    !archived && !active ? '<button class="button button--quiet" type="button" data-edition-action="switch" data-edition-id="' + esc(edition.id) + '">Switch to ' + esc(edition.title) + '</button>' : '',
    '<button class="button button--quiet" type="button" data-edition-action="edit" data-edition-id="' + esc(edition.id) + '">Edit details</button>',
    archived
      ? '<button class="button button--quiet" type="button" data-edition-action="restore" data-edition-id="' + esc(edition.id) + '">Restore</button>'
      : (!edition.isDefault ? '<button class="button button--quiet" type="button" data-edition-action="default" data-edition-id="' + esc(edition.id) + '">Set as default</button>' : ''),
    !archived ? '<button class="text-button text-button--danger" type="button" data-edition-action="archive" data-edition-id="' + esc(edition.id) + '"' +
      (state.availableEditionCount <= 1 ? ' disabled title="At least one available edition must remain."' : '') + '>Archive</button>' : '',
    '</div></article>',
  ].join('');
}

function renderEditionManagement(state) {
  if (state.loading) {
    return renderHeading('EDITION MANAGEMENT', 'Loading editions…', 'Preparing this book’s manuscript versions.') +
      '<section class="empty-state empty-state--compact"><span class="app-state-spinner" aria-hidden="true"></span><p>Reading edition and chapter records.</p></section>';
  }
  if (state.error) {
    return renderHeading('EDITION MANAGEMENT', 'Editions unavailable.', 'Your manuscripts have not been changed.') +
      '<section class="empty-state empty-state--compact"><p>' + esc(state.error) + '</p><button class="button button--primary" type="button" data-edition-action="retry">Try again</button></section>';
  }
  if (!state.book) return renderPicker(state);

  const active = state.editions.find(edition => edition.id === state.activeEditionId) ?? null;
  const currentStats = calculateEditionChapterStats(state.chapters);
  const chapterRows = state.chapters.length
    ? state.chapters.slice(0, 6).map((chapter, index) =>
      '<div class="edition-current-chapters__row">' + (index + 1) + '. ' + esc(chapter.title || 'Untitled chapter') + '</div>',
    ).join('')
    : '<p class="edition-management__subtle">No chapters in this edition yet. New chapters must be saved with this edition’s ID.</p>';
  const count = state.availableEditionCount;
  const availableCount = count + ' available edition(s) · ' + state.editions.length + ' total';
  return [
    renderHeading('EDITION MANAGEMENT', state.book.title + ' · Editions', 'Create independent manuscripts for translations, revisions and alternate versions.'),
    state.notice ? '<p class="edition-management__notice' + (state.noticeError ? ' edition-management__notice--error' : '') + '" role="status">' + esc(state.notice) + '</p>' : '',
    '<div class="edition-management-toolbar"><span class="edition-management__subtle">' + availableCount + '</span><button class="button button--primary" type="button" data-edition-action="new">＋ New edition</button></div>',
    renderForm(state.editor),
    active ? [
      '<section class="edition-current-panel"><p class="eyebrow">CURRENT MANUSCRIPT</p><h2>' + esc(active.title) + '</h2>',
      '<p>' + esc(active.description || 'No description added.') + '</p>',
      '<div class="edition-management__badges">' +
        (active.isDefault ? '<span class="edition-management__badge edition-management__badge--default">Default opening edition</span>' : '') +
        '<span class="edition-management__badge edition-management__badge--active">' + currentStats.chapters + ' chapters · ' + currentStats.words.toLocaleString() + ' words</span></div>',
      '<div class="edition-current-chapters">' + chapterRows + '</div></section>',
    ].join('') : '<section class="empty-state"><p>No available edition. Restore an archived edition to continue.</p></section>',
    '<section class="edition-management-panel"><div class="section-heading"><div><h2>All editions</h2><p class="library-muted">Each edition owns a separate chapter collection.</p></div></div>',
    '<div class="edition-card-list">' + state.editions.map(edition => renderEditionCard(edition, state)).join('') + '</div></section>',
    '<section class="edition-shared-data"><strong>Shared book information:</strong> Story Bible, Notes and Book Planner stay attached to the book, not to an edition. Switching editions changes only the active chapter collection; it does not copy, overwrite, merge or delete manuscript text.</section>',
    '<div class="book-overview-footer"><button class="button button--quiet" type="button" data-route="book-overview">Back to Book Overview</button></div>',
  ].join('');
}

export function createEditionManagementModule({
  storage,
  library,
  migration = Promise.resolve(),
  cryptoRef = globalThis.crypto,
} = {}) {
  if (!storage?.open || !storage?.repository || !library?.getActiveBookId || !library?.getActiveBook) {
    throw new TypeError('Edition Management requires Module 02 storage and the Module 03 library contract.');
  }

  const editionsRepository = storage.repository('editions');
  const booksRepository = storage.repository('books');
  const chaptersRepository = storage.repository('chapters');
  const subscribers = new Set();
  const editionChangeGuards = new Set();
  const state = {
    loading: true,
    error: null,
    notice: '',
    noticeError: false,
    book: null,
    books: [],
    editions: [],
    allChapters: [],
    chapters: [],
    activeEditionId: null,
    availableEditionCount: 0,
    editor: null,
  };

  let initialized = false;
  let destroyed = false;
  let generation = 0;
  let unsubscribeLibrary = null;

  function emit() {
    for (const subscriber of subscribers) subscriber();
  }

  function snapshotBooks() {
    state.books = library.state.books.filter(book => !book.deletedAt);
  }

  async function putRecordsAtomically(groupedRecords) {
    const database = await storage.open();
    const storeNames = Object.keys(groupedRecords);
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(storeNames, 'readwrite');
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error('Could not save edition settings.'));
      transaction.onabort = () => reject(transaction.error ?? new Error('Edition settings were rolled back.'));
      for (const [storeName, records] of Object.entries(groupedRecords)) {
        for (const record of records) transaction.objectStore(storeName).put(structuredClone(record));
      }
    });
  }

  async function refresh() {
    if (destroyed) return;
    const currentGeneration = ++generation;
    const bookId = library.getActiveBookId();
    state.loading = true;
    state.error = null;
    emit();

    try {
      snapshotBooks();
      if (!bookId) {
        state.book = null;
        state.editions = [];
        state.allChapters = [];
        state.chapters = [];
        state.activeEditionId = null;
        state.availableEditionCount = 0;
        state.loading = false;
        emit();
        return;
      }

      await ensureEditionAssignments(storage, [bookId]);
      if (currentGeneration !== generation || destroyed) return;

      const [book, allEditions, allChapters] = await Promise.all([
        booksRepository.get(bookId),
        editionsRepository.getAll(),
        chaptersRepository.getAll(),
      ]);
      if (currentGeneration !== generation || destroyed) return;

      if (!book || book.deletedAt) {
        state.book = null;
        state.editions = [];
        state.allChapters = [];
        state.chapters = [];
        state.activeEditionId = null;
        state.availableEditionCount = 0;
        state.loading = false;
        emit();
        return;
      }

      const editions = allEditions.filter(edition => edition.bookId === bookId)
        .sort((left, right) => String(left.createdAt ?? '').localeCompare(String(right.createdAt ?? '')));
      const available = editions.filter(edition => !isEditionArchived(edition));
      const savedActiveId = await storage.getMetadata(ACTIVE_EDITION_KEY(bookId)).catch(() => null);
      const active = available.find(edition => edition.id === savedActiveId)
        ?? chooseDefaultEdition(book, editions)
        ?? available[0]
        ?? null;
      if (!active) throw new Error('This book has no available edition. Restore an edition to continue.');
      if (savedActiveId !== active.id) {
        await storage.setMetadata(ACTIVE_EDITION_KEY(bookId), active.id);
      }

      state.book = book;
      state.editions = editions;
      state.allChapters = allChapters.filter(chapter => chapter.bookId === bookId);
      state.chapters = state.allChapters.filter(chapter => chapter.editionId === active.id);
      state.activeEditionId = active.id;
      state.availableEditionCount = available.length;
      state.loading = false;
      emit();
    } catch (error) {
      if (currentGeneration !== generation) return;
      state.loading = false;
      state.error = error.message || String(error);
      emit();
    }
  }

  async function setActiveEdition(id) {
    const bookId = library.getActiveBookId();
    if (!bookId) throw new Error('Open a book before switching editions.');
    const edition = await editionsRepository.get(id);
    if (!edition || edition.bookId !== bookId) throw new Error('That edition does not belong to the selected book.');
    if (isEditionArchived(edition)) throw new Error('Restore this edition before selecting it.');
    const previousEditionId = state.activeEditionId;
    for (const guard of editionChangeGuards) {
      await guard({ bookId, fromEditionId: previousEditionId, toEditionId: id });
    }
    await storage.setMetadata(ACTIVE_EDITION_KEY(bookId), id);
    state.notice = 'Switched to ' + edition.title + '. Other editions were left unchanged.';
    state.noticeError = false;
    await refresh();
  }

  async function setDefaultEdition(id) {
    const bookId = library.getActiveBookId();
    const edition = await editionsRepository.get(id);
    if (!bookId || !edition || edition.bookId !== bookId || isEditionArchived(edition)) {
      throw new Error('Choose an available edition belonging to this book.');
    }
    const [book, editions] = await Promise.all([
      booksRepository.get(bookId),
      editionsRepository.getAll(),
    ]);
    if (!book) throw new Error('The selected book no longer exists.');
    book.defaultEditionId = id;
    const editionUpdates = editions.filter(item => item.bookId === bookId).map(item => ({
      ...item,
      isDefault: item.id === id,
      updatedAt: item.id === id ? timestamp() : item.updatedAt,
    }));
    await putRecordsAtomically({ books: [book], editions: editionUpdates });
    state.notice = edition.title + ' will be the default when no edition has been selected on this device.';
    state.noticeError = false;
    await refresh();
  }

  async function saveEdition(input) {
    const bookId = library.getActiveBookId();
    if (!bookId) throw new Error('Open a book before creating an edition.');
    const title = cleanText(input.title, 'Edition name', { required: true, max: 120 });
    const description = cleanText(input.description, 'Description');
    const language = cleanText(input.language, 'Language', { max: 100 });
    const locale = cleanText(input.locale, 'Locale', { max: 40 });
    const id = input.id || createId(cryptoRef);
    const current = input.id ? await editionsRepository.get(id) : null;
    if (input.id && (!current || current.bookId !== bookId)) {
      throw new Error('This edition no longer belongs to the selected book.');
    }

    const existing = (await editionsRepository.getAll()).filter(edition =>
      edition.bookId === bookId && edition.id !== id,
    );
    if (existing.some(edition => String(edition.title).trim().toLocaleLowerCase() === title.toLocaleLowerCase())) {
      throw new TypeError('An edition with this name already exists in this book.');
    }

    const record = {
      ...(current ?? {}),
      id,
      bookId,
      title,
      description,
      language,
      locale,
      status: current?.status === 'archived' ? 'archived' : 'active',
      createdAt: current?.createdAt ?? timestamp(),
      updatedAt: timestamp(),
    };
    await editionsRepository.put(record);
    state.editor = null;
    state.notice = current ? 'Edition details saved. Its manuscript was left unchanged.' : 'Edition created with an empty chapter collection.';
    state.noticeError = false;
    if (!current) await storage.setMetadata(ACTIVE_EDITION_KEY(bookId), id);
    await refresh();
  }

  async function archiveEdition(id) {
    const bookId = library.getActiveBookId();
    const edition = await editionsRepository.get(id);
    if (!bookId || !edition || edition.bookId !== bookId) throw new Error('That edition is no longer available.');
    if (isEditionArchived(edition)) return;
    const editions = state.editions;
    const available = editions.filter(item => item.id !== id && !isEditionArchived(item));
    if (!available.length) throw new Error('At least one available edition must remain for each book.');

    const book = await booksRepository.get(bookId);
    if (!book) throw new Error('The selected book no longer exists.');
    const replacementDefault = available.find(item => item.id === book.defaultEditionId)
      ?? available[0];
    const archived = { ...edition, status: 'archived', archivedAt: timestamp(), isDefault: false, updatedAt: timestamp() };
    const updates = editions.filter(item => item.id !== id).map(item => ({
      ...item,
      isDefault: item.id === replacementDefault.id,
      ...(item.id === replacementDefault.id ? { updatedAt: timestamp() } : {}),
    }));
    const bookUpdates = book.defaultEditionId === id ? [{ ...book, defaultEditionId: replacementDefault.id }] : [];
    await putRecordsAtomically({
      editions: [archived, ...updates],
      ...(bookUpdates.length ? { books: bookUpdates } : {}),
    });

    if (state.activeEditionId === id) {
      await storage.setMetadata(ACTIVE_EDITION_KEY(bookId), replacementDefault.id);
    }
    state.notice = edition.title + ' was archived. Its chapters remain saved and can be restored.';
    state.noticeError = false;
    await refresh();
  }

  async function restoreEdition(id) {
    const bookId = library.getActiveBookId();
    const edition = await editionsRepository.get(id);
    if (!bookId || !edition || edition.bookId !== bookId) throw new Error('That edition is no longer available.');
    if (!isEditionArchived(edition)) return;
    await editionsRepository.put({
      ...edition,
      status: 'active',
      archivedAt: null,
      isDefault: false,
      updatedAt: timestamp(),
    });
    state.notice = edition.title + ' was restored. Its original chapters are still attached.';
    state.noticeError = false;
    await refresh();
  }

  async function initialize() {
    if (initialized) return;
    initialized = true;
    await Promise.resolve(migration).catch(() => {});
    if (destroyed) return;
    await ensureEditionAssignments(storage);
    if (destroyed) return;
    if (!unsubscribeLibrary) unsubscribeLibrary = library.subscribe(() => { void refresh(); });
    await refresh();
  }

  async function handleClick(event) {
    const button = event.target.closest?.('[data-edition-action]');
    if (!button) return;
    event.preventDefault();
    const action = button.dataset.editionAction;
    const id = button.dataset.editionId;
    try {
      switch (action) {
        case 'new':
          state.editor = { type: 'create', record: null };
          break;
        case 'edit': {
          const record = await editionsRepository.get(id);
          if (!record || record.bookId !== library.getActiveBookId()) throw new Error('That edition is no longer available.');
          state.editor = { type: 'edit', record };
          break;
        }
        case 'cancel':
          state.editor = null;
          break;
        case 'switch':
          await setActiveEdition(id);
          return;
        case 'default':
          await setDefaultEdition(id);
          return;
        case 'archive':
          await archiveEdition(id);
          return;
        case 'restore':
          await restoreEdition(id);
          return;
        case 'retry':
          await refresh();
          return;
        case 'open-book':
          library.openBook(button.dataset.bookId);
          return;
        default:
          return;
      }
      emit();
    } catch (error) {
      state.notice = error.message || String(error);
      state.noticeError = true;
      emit();
    }
  }

  async function handleSubmit(event) {
    const form = event.target.closest?.('form[data-module-form="edition-editor"]');
    if (!form) return;
    event.preventDefault();
    const data = new FormData(form);
    try {
      await saveEdition({
        id: data.get('id') || undefined,
        title: data.get('title'),
        description: data.get('description'),
        language: data.get('language'),
        locale: data.get('locale'),
      });
    } catch (error) {
      state.notice = error.message || String(error);
      state.noticeError = true;
      emit();
    }
  }

  const descriptor = Object.freeze({
    id: 'module-05-editions',
    name: 'Edition Management',
    version: '1.0.0',
    screens: {
      editions: () => renderEditionManagement(state),
    },
  });

  return Object.freeze({
    descriptor,
    initialize,
    refresh,
    subscribe(callback) { subscribers.add(callback); return () => subscribers.delete(callback); },
    handleClick,
    handleSubmit,
    setActiveEdition,
    setDefaultEdition,
    registerEditionChangeGuard(callback) {
      if (typeof callback !== 'function') throw new TypeError('Edition-change guard must be a function.');
      editionChangeGuards.add(callback);
      return () => editionChangeGuards.delete(callback);
    },
    getActiveEditionId() {
      return library.getActiveBookId() === state.book?.id ? state.activeEditionId : null;
    },
    getActiveEdition() {
      if (library.getActiveBookId() !== state.book?.id) return null;
      const edition = state.editions.find(item => item.id === state.activeEditionId);
      return edition ? structuredClone(edition) : null;
    },
    getChapters() {
      return state.chapters.map(chapter => structuredClone(chapter));
    },
    get state() {
      return {
        loading: state.loading,
        error: state.error,
        book: state.book ? structuredClone(state.book) : null,
        books: state.books.map(book => structuredClone(book)),
        editions: state.editions.map(edition => structuredClone(edition)),
        allChapters: state.allChapters.map(chapter => structuredClone(chapter)),
        chapters: state.chapters.map(chapter => structuredClone(chapter)),
        activeEditionId: state.activeEditionId,
        availableEditionCount: state.availableEditionCount,
      };
    },
    destroy() {
      destroyed = true;
      generation += 1;
      unsubscribeLibrary?.();
      unsubscribeLibrary = null;
      subscribers.clear();
      editionChangeGuards.clear();
    },
  });
}
