import { createLibraryService } from './library-service.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

const STATUS_OPTIONS = [
  ['idea', 'Idea'],
  ['planned', 'Planned'],
  ['priority-1', 'Priority 1'],
  ['priority-2', 'Priority 2'],
  ['priority-3', 'Priority 3'],
  ['in-progress', 'In progress'],
  ['idea-stage', 'Idea stage'],
  ['on-hold', 'On hold'],
  ['completed', 'Completed'],
];

function statusLabel(status) {
  return STATUS_OPTIONS.find(option => option[0] === status)?.[1] ?? (status || 'Uncategorised');
}

function statusClass(status) {
  return String(status || 'idea').toLowerCase().replace(/[^a-z0-9-]/g, '-');
}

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

function bookDescription(book) {
  return book.description || book.synopsis || 'No description added yet.';
}

function genresOf(book) {
  if (Array.isArray(book.genres)) return book.genres;
  return book.genre ? [book.genre] : [];
}

function optionRows(options, selected, emptyLabel = null) {
  return [
    emptyLabel === null ? '' : '<option value="">' + esc(emptyLabel) + '</option>',
    ...options.map(option => '<option value="' + esc(option[0]) + '"' +
      (String(option[0]) === String(selected ?? '') ? ' selected' : '') + '>' +
      esc(option[1]) + '</option>'),
  ].join('');
}

function pageHeading(eyebrow, title, description = '') {
  return '<div class="page-heading"><p class="eyebrow">' + esc(eyebrow) + '</p><h1>' +
    esc(title) + '</h1>' + (description ? '<p class="page-description">' + esc(description) + '</p>' : '') + '</div>';
}

function renderNotice(notice, error = false) {
  if (!notice) return '';
  return '<p class="library-notice' + (error ? ' library-notice--error' : '') + '" role="status">' +
    esc(notice) + '</p>';
}

function renderBookForm(editor, series) {
  if (!editor || editor.type !== 'book') return '';
  const book = editor.record ?? {};
  const coverSource = safeCover(book.cover);
  const coverUrl = /^https?:\/\//i.test(String(book.cover ?? '')) ? book.cover : '';
  const seriesOptions = series.map(item => [item.id, item.title]);
  return [
    '<section class="library-editor" aria-labelledby="library-book-form-title">',
    '<div class="library-editor__heading"><div><p class="eyebrow">BOOK DETAILS</p><h2 id="library-book-form-title">',
    editor.record ? 'Edit book' : 'Create a book', '</h2></div>',
    '<button class="library-icon-button" type="button" data-library-action="close-editor" aria-label="Close form">×</button></div>',
    '<form data-module-form="library-book" class="library-form">',
    '<input type="hidden" name="id" value="' + esc(book.id ?? '') + '">',
    '<label>Book title <input name="title" required maxlength="240" value="' + esc(book.title ?? '') + '" placeholder="Enter your book title"></label>',
    '<div class="library-form__split"><label>Author <input name="author" maxlength="240" value="' + esc(book.author ?? '') + '" placeholder="Author name"></label>',
    '<label>Status <select name="status">' + optionRows(STATUS_OPTIONS, book.status || 'in-progress') + '</select></label></div>',
    '<label>Description <textarea name="description" rows="3" maxlength="12000" placeholder="A short description of the story">' + esc(book.description ?? book.synopsis ?? '') + '</textarea></label>',
    '<label>Cover image URL (optional) <input name="cover" type="url" maxlength="2000" value="' + esc(coverUrl) + '" placeholder="https://…"></label>',
    '<label class="library-upload-field">Or upload a cover from this device <input name="coverFile" type="file" accept="image/jpeg,image/png,image/webp"></label>',
    '<p class="library-field-hint">JPG, PNG or WebP. Images are resized and saved on this device. A selected file takes priority over the URL.</p>',
    '<div class="library-cover-preview" data-cover-preview' + (coverSource ? '' : ' hidden') + '><img data-cover-preview-image src="' + esc(coverSource) + '" alt="Book cover preview"><span data-cover-filename>' + (coverSource ? 'Current cover' : '') + '</span></div>',
    coverSource ? '<label class="library-remove-cover"><input type="checkbox" name="removeCover" value="true"> Remove current cover</label>' : '',
    '<label>Genres <input name="genres" maxlength="500" value="' + esc(genresOf(book).join(', ')) + '" placeholder="Fantasy, Romance, Science fiction"></label>',
    '<label>Series <select name="seriesId">' + optionRows(seriesOptions, book.seriesId, 'Standalone book') + '</select></label>',
    '<div class="library-form__actions"><button class="button button--quiet" type="button" data-library-action="close-editor">Cancel</button>',
    '<button class="button button--primary" type="submit">' + (editor.record ? 'Save changes' : 'Create book') + '</button></div>',
    '</form></section>',
  ].join('');
}

function renderSeriesForm(editor) {
  if (!editor || editor.type !== 'series') return '';
  const record = editor.record ?? {};
  return [
    '<section class="library-editor" aria-labelledby="library-series-form-title">',
    '<div class="library-editor__heading"><div><p class="eyebrow">COLLECTION</p><h2 id="library-series-form-title">',
    record.id ? 'Edit series' : 'Create a series', '</h2></div>',
    '<button class="library-icon-button" type="button" data-library-action="close-editor" aria-label="Close form">×</button></div>',
    '<form data-module-form="library-series" class="library-form">',
    '<input type="hidden" name="id" value="' + esc(record.id ?? '') + '">',
    '<label>Series title <input name="title" required maxlength="240" value="' + esc(record.title ?? '') + '" placeholder="Enter a series name"></label>',
    '<label>Description <textarea name="description" rows="2" maxlength="12000" placeholder="What connects these books?">' + esc(record.description ?? '') + '</textarea></label>',
    '<div class="library-form__actions"><button class="button button--quiet" type="button" data-library-action="close-editor">Cancel</button>',
    '<button class="button button--primary" type="submit">' + (record.id ? 'Save series' : 'Create series') + '</button></div>',
    '</form></section>',
  ].join('');
}

function renderBookCard(book, seriesById, trash = false) {
  const cover = safeCover(book.cover);
  const series = book.seriesId ? seriesById.get(book.seriesId)?.title : '';
  return [
    '<article class="library-book-card">',
    '<button class="library-book-card__main" type="button" data-library-action="open-book" data-book-id="' + esc(book.id) + '" aria-label="Open ' + esc(book.title) + '">',
    cover
      ? '<span class="library-book-card__cover"><img src="' + esc(cover) + '" alt="" loading="lazy"></span>'
      : '<span class="library-book-card__cover library-book-card__cover--empty"><span>✒</span></span>',
    '<span class="library-book-card__copy"><strong>' + esc(book.title) + '</strong>',
    '<small>' + esc(book.author || 'Author not set') + '</small>',
    '<span class="library-book-card__description">' + esc(bookDescription(book)) + '</span>',
    '<span class="library-book-card__meta"><span class="library-status library-status--' + statusClass(book.status) + '">' + esc(statusLabel(book.status)) + '</span>' +
      genresOf(book).slice(0, 2).map(genre => '<span class="library-tag">' + esc(genre) + '</span>').join('') +
      (series ? '<span class="library-tag library-tag--series">' + esc(series) + '</span>' : '') +
    '</span></span><span class="library-book-card__chevron" aria-hidden="true">›</span></button>',
    '<div class="library-book-card__actions">',
    trash
      ? '<button type="button" class="text-button" data-library-action="restore-book" data-book-id="' + esc(book.id) + '">Restore</button>'
      : '<button type="button" class="text-button" data-library-action="edit-book" data-book-id="' + esc(book.id) + '">Edit</button>' +
        '<button type="button" class="text-button text-button--danger" data-library-action="trash-book" data-book-id="' + esc(book.id) + '">Move to Trash</button>',
    '</div></article>',
  ].join('');
}

function renderLibrary(state) {
  if (state.loading) {
    return pageHeading('YOUR STORIES', 'Your library.', 'Preparing your local collection…') +
      '<section class="empty-state empty-state--compact"><span class="app-state-spinner" aria-hidden="true"></span><p>Reading your books and series.</p></section>';
  }
  if (state.loadError) {
    return pageHeading('YOUR STORIES', 'Your collection could not be opened.') +
      '<section class="empty-state empty-state--compact"><p>' + esc(state.loadError) + '</p><button class="button button--primary" type="button" data-library-action="retry">Try again</button></section>';
  }

  const seriesById = new Map(state.series.map(item => [item.id, item]));
  const activeBooks = state.books.filter(book => Boolean(book.deletedAt) === state.showTrash);
  const query = state.filters.query.trim().toLowerCase();
  let filtered = activeBooks.filter(book => {
    const seriesName = book.seriesId ? (seriesById.get(book.seriesId)?.title ?? '') : '';
    const searchable = [book.title, book.author, bookDescription(book), ...genresOf(book), seriesName].join(' ').toLowerCase();
    if (query && !searchable.includes(query)) return false;
    if (state.filters.status !== 'all' && book.status !== state.filters.status) return false;
    if (state.filters.genre !== 'all' && !genresOf(book).includes(state.filters.genre)) return false;
    if (state.filters.series !== 'all' && (book.seriesId ?? '') !== state.filters.series) return false;
    return true;
  });

  const sorters = {
    updated: (a, b) => String(b.updatedAt ?? b.createdAt ?? '').localeCompare(String(a.updatedAt ?? a.createdAt ?? '')),
    title: (a, b) => String(a.title).localeCompare(String(b.title)),
    author: (a, b) => String(a.author ?? '').localeCompare(String(b.author ?? '')),
    created: (a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')),
  };
  filtered.sort(sorters[state.filters.sort] ?? sorters.updated);

  const genres = [...new Set(activeBooks.flatMap(genresOf))].sort((a, b) => a.localeCompare(b));
  const bookRows = filtered.length
    ? filtered.map(book => renderBookCard(book, seriesById, state.showTrash)).join('')
    : '<section class="library-empty"><span class="empty-state__icon">▤</span><h2>' +
      (state.showTrash ? 'Trash is empty.' : query || state.filters.status !== 'all' || state.filters.genre !== 'all' || state.filters.series !== 'all' ? 'No books match these filters.' : 'Your library starts here.') +
      '</h2><p>' + (state.showTrash ? 'Books you move here stay recoverable until you restore them.' : 'Create your first book, or add a series to organise related stories.') + '</p>' +
      (!state.showTrash ? '<button class="button button--primary" type="button" data-library-action="new-book">Create your first book</button>' : '') +
      '</section>';

  const seriesRows = state.series.length ? state.series.map(item => {
    const linkedCount = state.books.filter(book => !book.deletedAt && book.seriesId === item.id).length;
    return '<article class="library-series-row"><span class="library-series-row__mark">▤</span><span class="library-series-row__copy"><strong>' +
      esc(item.title) + '</strong><small>' + linkedCount + ' book(s) · ' + esc(item.description || 'No description') +
      '</small></span><button type="button" class="text-button" data-library-action="edit-series" data-series-id="' + esc(item.id) + '">Edit</button>' +
      '<button type="button" class="text-button text-button--danger" data-library-action="delete-series" data-series-id="' + esc(item.id) + '">Delete</button></article>';
  }).join('') : '<p class="library-muted">Create a series to group related books. Deleting a series never deletes its books.</p>';

  return [
    pageHeading('Your library', state.showTrash ? 'Trash.' : 'Your library.', state.showTrash ? 'Restore a book to return it to your collection. Its manuscripts remain intact.' : 'Create books, organise series and keep every story easy to find.'),
    renderNotice(state.notice, state.noticeError),
    '<div class="library-toolbar"><div><strong>' + (state.showTrash ? filtered.length + ' in Trash' : state.books.filter(book => !book.deletedAt).length + ' book(s)') +
      '</strong><small>' + state.series.length + ' series · stored on this device</small></div>',
    '<div class="library-toolbar__actions">',
    '<button class="button button--quiet" type="button" data-library-action="toggle-trash">' + (state.showTrash ? 'Back to Library' : 'Trash (' + state.books.filter(book => book.deletedAt).length + ')') + '</button>',
    state.showTrash ? '' : '<button class="button button--primary" type="button" data-library-action="new-book">＋ New book</button>',
    '</div></div>',
    state.showTrash ? '' : renderBookForm(state.editor, state.series),
    state.showTrash ? '' : renderSeriesForm(state.editor),
    state.showTrash ? '' : '<section class="library-series-section"><div class="section-heading"><div><h2>Your series</h2><p class="library-muted">Group books without moving their manuscripts.</p></div><button class="text-button" type="button" data-library-action="new-series">＋ New series</button></div>' + seriesRows + '</section>',
    '<form class="library-filters" data-module-form="library-filters">',
    '<label class="search-field library-search"><span aria-hidden="true">⌕</span><span class="sr-only">Search books and series</span><input name="query" type="search" value="' + esc(state.filters.query) + '" placeholder="Search title, author, genre…" autocomplete="off"></label>',
    '<div class="library-filters__row"><label>Status<select name="status">' + optionRows([['all', 'All statuses'], ...STATUS_OPTIONS], state.filters.status) + '</select></label>',
    '<label>Genre<select name="genre">' + optionRows([['all', 'All genres'], ...genres.map(genre => [genre, genre])], state.filters.genre) + '</select></label>',
    '<label>Series<select name="series">' + optionRows([['all', 'All series'], ...state.series.map(item => [item.id, item.title])], state.filters.series) + '</select></label>',
    '<label>Sort<select name="sort">' + optionRows([['updated', 'Recently updated'], ['created', 'Recently created'], ['title', 'Title'], ['author', 'Author']], state.filters.sort) + '</select></label></div>',
    '<div class="library-filters__actions"><button class="button button--quiet" type="reset" data-library-action="reset-filters">Reset filters</button><button class="button button--primary" type="submit">Apply filters</button></div>',
    '</form>',
    '<section class="library-book-list" aria-label="' + (state.showTrash ? 'Books in Trash' : 'Books') + '">' + bookRows + '</section>',
    state.showTrash ? '' : '<section class="library-detail-links"><button class="feature-row" type="button" data-route="book-overview"><span class="feature-icon">▤</span><span class="feature-copy"><strong>Book workspace</strong><span>Open the reserved book overview destination.</span></span><span class="feature-chevron">›</span></button></section>',
  ].join('');
}

function renderBookDetail(state) {
  if (state.loading) return pageHeading('BOOK WORKSPACE', 'Loading book…');
  const book = state.books.find(item => item.id === state.activeBookId);
  if (!book || book.deletedAt) {
    return pageHeading('BOOK WORKSPACE', 'Book not found.', 'Return to your library and choose a book.');
  }
  const seriesName = state.series.find(item => item.id === book.seriesId)?.title;
  const cover = safeCover(book.cover);
  return [
    pageHeading('BOOK WORKSPACE', book.title, book.author || 'Author not set'),
    renderNotice(state.notice, state.noticeError),
    '<section class="library-detail-hero">',
    cover ? '<img class="library-detail-cover" src="' + esc(cover) + '" alt="" loading="lazy">' : '<div class="library-detail-cover library-detail-cover--empty">✒</div>',
    '<div class="library-detail-copy"><span class="library-status library-status--' + statusClass(book.status) + '">' + esc(statusLabel(book.status)) + '</span>',
    '<h2>' + esc(book.title) + '</h2><p>' + esc(bookDescription(book)) + '</p>',
    '<div class="library-tag-row">' + genresOf(book).map(genre => '<span class="library-tag">' + esc(genre) + '</span>').join('') +
      (seriesName ? '<span class="library-tag library-tag--series">' + esc(seriesName) + '</span>' : '') + '</div>',
    '<button class="button button--quiet" type="button" data-library-action="edit-active-book">Edit book details</button></div></section>',
    '<section class="library-detail-links"><div class="section-heading"><div><h2>Continue with this book</h2><p class="library-muted">These workspaces will use this selected book.</p></div></div>',
    '<button class="feature-row" type="button" data-route="chapters"><span class="feature-icon">☷</span><span class="feature-copy"><strong>Chapters & manuscript</strong><span>Open the writing workspace for this book.</span></span><span class="feature-chevron">›</span></button>',
    '<button class="feature-row" type="button" data-route="editions"><span class="feature-icon">▧</span><span class="feature-copy"><strong>Editions</strong><span>Manage translations and alternate versions.</span></span><span class="feature-chevron">›</span></button>',
    '<button class="feature-row" type="button" data-route="story-bible"><span class="feature-icon">◈</span><span class="feature-copy"><strong>Story Bible</strong><span>Characters, world details and established canon.</span></span><span class="feature-chevron">›</span></button>',
    '<button class="feature-row" type="button" data-route="notes"><span class="feature-icon">✎</span><span class="feature-copy"><strong>Notes & planning</strong><span>Collect ideas and plan the next steps.</span></span><span class="feature-chevron">›</span></button>',
    '</section>',
    '<button class="text-button text-button--danger library-detail-trash" type="button" data-library-action="trash-active-book">Move book to Trash</button>',
  ].join('');
}

function splitGenres(value) {
  return [...new Set(String(value ?? '').split(',').map(item => item.trim()).filter(Boolean))];
}

const MAX_COVER_UPLOAD_BYTES = 12 * 1024 * 1024;
const MAX_COVER_OUTPUT_BYTES = 1_400_000;
const COVER_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

async function imageFileToCoverDataUrl(file) {
  if (!COVER_IMAGE_TYPES.has(file?.type)) throw new TypeError('Choose a JPG, PNG or WebP image for the book cover.');
  if (file.size > MAX_COVER_UPLOAD_BYTES) throw new TypeError('The cover image must be 12 MB or smaller. Choose a smaller image.');
  if (!file.size) throw new TypeError('The selected cover image is empty.');

  let image;
  let releaseImage = () => {};
  if (typeof globalThis.createImageBitmap === 'function') {
    image = await globalThis.createImageBitmap(file);
    releaseImage = () => image.close?.();
  } else {
    const objectUrl = URL.createObjectURL(file);
    try {
      image = await new Promise((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = () => reject(new Error('The selected cover image could not be opened.'));
        element.src = objectUrl;
      });
    } catch (error) {
      URL.revokeObjectURL(objectUrl);
      throw error;
    }
    releaseImage = () => URL.revokeObjectURL(objectUrl);
  }

  try {
    const width = image.width || image.naturalWidth;
    const height = image.height || image.naturalHeight;
    if (!width || !height) throw new Error('The selected cover image has invalid dimensions.');
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser cannot process the selected cover image.');

    let blob = null;
    for (const attempt of [
      { maxDimension: 1400, quality: 0.84 },
      { maxDimension: 1200, quality: 0.78 },
      { maxDimension: 1000, quality: 0.72 },
      { maxDimension: 800, quality: 0.66 },
    ]) {
      const scale = Math.min(1, attempt.maxDimension / Math.max(width, height));
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', attempt.quality));
      if (blob && blob.size <= MAX_COVER_OUTPUT_BYTES) break;
    }
    if (!blob || blob.size > MAX_COVER_OUTPUT_BYTES) throw new Error('This cover image could not be reduced to a suitable size. Choose a smaller image.');

    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(new Error('The cover image could not be read.'));
      reader.readAsDataURL(blob);
    });
    if (dataUrl.length > 1_900_000) throw new Error('The processed cover image is too large. Choose a smaller image.');
    return dataUrl;
  } finally {
    releaseImage();
  }
}

export function createLibraryModule({ storage, migration = Promise.resolve() } = {}) {
  const service = createLibraryService({ storage });
  const subscribers = new Set();
  let navigation = null;
  let coverPreviewUrl = null;
  function clearCoverPreview() {
    if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
    coverPreviewUrl = null;
  }
  const state = {
    books: [],
    series: [],
    loading: true,
    loadError: null,
    editor: null,
    activeBookId: null,
    showTrash: false,
    notice: '',
    noticeError: false,
    filters: { query: '', status: 'all', genre: 'all', series: 'all', sort: 'updated' },
  };

  function emit() {
    for (const subscriber of subscribers) subscriber();
  }

  function setNotice(message, error = false) {
    state.notice = message;
    state.noticeError = error;
  }

  async function refresh() {
    try {
      const [books, series] = await Promise.all([
        service.listBooks({ includeTrash: true }),
        service.listSeries(),
      ]);
      state.books = books;
      state.series = series;
      state.loading = false;
      state.loadError = null;
    } catch (error) {
      state.loading = false;
      state.loadError = error.message || String(error);
    }
    emit();
  }

  async function initialize() {
    state.loading = true;
    emit();
    await Promise.resolve(migration).catch(() => {});
    await refresh();
    const savedActiveBookId = await storage.getMetadata('library.activeBookId').catch(() => null);
    if (savedActiveBookId && state.books.some(book => book.id === savedActiveBookId && !book.deletedAt)) {
      state.activeBookId = savedActiveBookId;
      emit();
    } else if (savedActiveBookId) {
      await storage.setMetadata('library.activeBookId', null).catch(() => {});
    }
  }

  function openBook(id) {
    if (!state.books.some(book => book.id === id && !book.deletedAt)) return false;
    state.activeBookId = id;
    state.editor = null;
    void storage.setMetadata('library.activeBookId', id).catch(error => {
      setNotice('Book opened, but the selected-book preference could not be saved: ' + error.message, true);
      emit();
    });
    navigation?.navigate('book-overview');
    emit();
    return true;
  }

  function clearActiveBook() {
    state.activeBookId = null;
    void storage.setMetadata('library.activeBookId', null).catch(() => {});
    emit();
  }

  async function submitBook(form) {
    const data = new FormData(form);
    const selectedCoverFile = data.get('coverFile');
    const coverUrl = String(data.get('cover') ?? '').trim();
    const removeCover = data.get('removeCover') === 'true';
    const currentCover = state.editor?.record?.cover ?? '';
    const cover = selectedCoverFile && selectedCoverFile.size > 0
      ? await imageFileToCoverDataUrl(selectedCoverFile)
      : removeCover ? '' : coverUrl || currentCover;
    await service.saveBook({
      id: data.get('id') || undefined,
      title: data.get('title'),
      author: data.get('author'),
      description: data.get('description'),
      cover,
      genres: splitGenres(data.get('genres')),
      status: data.get('status'),
      seriesId: data.get('seriesId'),
    });
    clearCoverPreview();
    state.editor = null;
    setNotice(data.get('id') ? 'Book details saved. Manuscript content was left untouched.' : 'Book created.');
    await refresh();
  }

  async function submitSeries(form) {
    const data = new FormData(form);
    await service.saveSeries({
      id: data.get('id') || undefined,
      title: data.get('title'),
      description: data.get('description'),
    });
    state.editor = null;
    setNotice(data.get('id') ? 'Series details saved.' : 'Series created.');
    await refresh();
  }

  async function submitFilters(form) {
    const data = new FormData(form);
    state.filters = {
      query: String(data.get('query') ?? ''),
      status: String(data.get('status') ?? 'all'),
      genre: String(data.get('genre') ?? 'all'),
      series: String(data.get('series') ?? 'all'),
      sort: String(data.get('sort') ?? 'updated'),
    };
    state.notice = '';
    emit();
  }

  function handleChange(event) {
    const input = event.target;
    if (!input?.matches?.('input[name="coverFile"]')) return;
    const file = input.files?.[0];
    const form = input.closest('form[data-module-form="library-book"]');
    if (!file || !form) return;
    if (!COVER_IMAGE_TYPES.has(file.type)) {
      clearCoverPreview();
      setNotice('Choose a JPG, PNG or WebP image for the book cover.', true);
      emit();
      return;
    }
    if (file.size > MAX_COVER_UPLOAD_BYTES) {
      clearCoverPreview();
      setNotice('The cover image must be 12 MB or smaller. Choose a smaller image.', true);
      emit();
      return;
    }
    clearCoverPreview();
    coverPreviewUrl = URL.createObjectURL(file);
    const preview = form.querySelector('[data-cover-preview]');
    const image = preview?.querySelector('[data-cover-preview-image]');
    const filename = preview?.querySelector('[data-cover-filename]');
    if (image && preview) {
      image.src = coverPreviewUrl;
      if (filename) filename.textContent = file.name;
      preview.hidden = false;
    }
  }

  async function handleClick(event, context = {}) {
    const button = event.target.closest?.('[data-library-action]');
    if (!button) return;
    const action = button.dataset.libraryAction;
    const bookId = button.dataset.bookId;
    const seriesId = button.dataset.seriesId;
    event.preventDefault();

    try {
      switch (action) {
        case 'new-book':
          clearCoverPreview();
          state.editor = { type: 'book', record: null };
          break;
        case 'edit-book':
          clearCoverPreview();
          state.editor = { type: 'book', record: state.books.find(book => book.id === bookId) ?? null };
          break;
        case 'edit-active-book':
          clearCoverPreview();
          state.editor = { type: 'book', record: state.books.find(book => book.id === state.activeBookId) ?? null };
          navigation?.navigate('library');
          break;
        case 'new-series':
          clearCoverPreview();
          state.editor = { type: 'series', record: null };
          break;
        case 'edit-series':
          clearCoverPreview();
          state.editor = { type: 'series', record: state.series.find(item => item.id === seriesId) ?? null };
          break;
        case 'close-editor':
          clearCoverPreview();
          state.editor = null;
          break;
        case 'open-book':
          openBook(bookId);
          return;
        case 'trash-book':
        case 'trash-active-book':
          const trashedId = action === 'trash-active-book' ? state.activeBookId : bookId;
          await service.moveBookToTrash(trashedId);
          setNotice('Moved to Trash. Chapters, editions and Story Bible records were preserved.');
          state.editor = null;
          if (state.activeBookId === trashedId) clearActiveBook();
          if (action === 'trash-active-book') navigation?.navigate('library');
          await refresh();
          return;
        case 'restore-book':
          await service.restoreBook(bookId);
          setNotice('Book restored to your library.');
          await refresh();
          return;
        case 'delete-series': {
          const linked = state.books.filter(book => !book.deletedAt && book.seriesId === seriesId).length;
          await service.deleteSeries(seriesId);
          setNotice(linked
            ? 'Series deleted. ' + linked + (linked === 1 ? ' book remains' : ' books remain') + ' in your library as standalone books.'
            : 'Series deleted. No books or manuscripts were removed.');
          await refresh();
          return;
        }
        case 'toggle-trash':
          state.showTrash = !state.showTrash;
          state.editor = null;
          state.notice = '';
          break;
        case 'reset-filters':
          state.filters = { query: '', status: 'all', genre: 'all', series: 'all', sort: 'updated' };
          break;
        case 'retry':
          await refresh();
          return;
        default:
          return;
      }
      emit();
    } catch (error) {
      setNotice(error.message || String(error), true);
      emit();
    }
  }

  async function handleSubmit(event) {
    const form = event.target.closest?.('form[data-module-form]');
    if (!form) return;
    const type = form.dataset.moduleForm;
    event.preventDefault();
    try {
      if (type === 'library-book') await submitBook(form);
      else if (type === 'library-series') await submitSeries(form);
      else if (type === 'library-filters') await submitFilters(form);
    } catch (error) {
      if (type === 'library-book') clearCoverPreview();
      setNotice(error.message || String(error), true);
      emit();
    }
  }

  const descriptor = Object.freeze({
    id: 'module-03-library',
    name: 'Library Management',
    version: '1.0.0',
    routes: [
      {
        id: 'library-book',
        title: 'Book details',
        module: '03',
        kind: 'library-book',
        backTo: 'library',
        description: 'Book metadata, series and module navigation.',
      },
    ],
    screens: {
      library: () => renderLibrary(state),
      'library-book': () => renderBookDetail(state),
    },
  });

  return Object.freeze({
    descriptor,
    initialize,
    refresh,
    setNavigation(controller) { navigation = controller; },
    subscribe(callback) { subscribers.add(callback); return () => subscribers.delete(callback); },
    handleClick,
    handleChange,
    handleSubmit,
    destroy: clearCoverPreview,
    getActiveBookId: () => state.activeBookId,
    openBook,
    clearActiveBook,
    async getActiveBook() {
      if (!state.activeBookId) return null;
      return service.getBook(state.activeBookId);
    },
    get state() {
      return {
        books: state.books.map(book => structuredClone(book)),
        series: state.series.map(item => structuredClone(item)),
        activeBookId: state.activeBookId,
      };
    },
  });
}
