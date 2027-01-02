import { createId } from '../../storage/idb-utils.js';

export const NOTE_TYPES = Object.freeze([
  { id: 'general', title: 'General' },
  { id: 'character', title: 'Character' },
  { id: 'location', title: 'Location' },
  { id: 'plot', title: 'Plot idea' },
  { id: 'research', title: 'Research' },
]);
const typeIds = new Set(NOTE_TYPES.map(item => item.id));
const now = () => new Date().toISOString();
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}));

function clean(value, label, max, required = false) {
  const result = String(value ?? '').trim();
  if (required && !result) throw new TypeError(label + ' is required.');
  if (result.length > max) throw new TypeError(label + ' must be ' + max + ' characters or fewer.');
  return result;
}

export function parseNoteTags(value) {
  const result = [];
  const seen = new Set();
  const values = Array.isArray(value) ? value : String(value ?? '').split(/[,\n]/);
  for (const raw of values) {
    const tag = String(raw ?? '').trim().replace(/\s+/g, ' ');
    if (!tag) continue;
    if (tag.length > 40) throw new TypeError('Tags must be 40 characters or fewer.');
    const key = tag.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(tag);
    if (result.length > 30) throw new TypeError('A note can have up to 30 tags.');
  }
  return result;
}

export function validateNoteDraft(input, { bookId = null, chapters = [], storyBible = [] } = {}) {
  const scope = input?.scope === 'general' ? 'general' : input?.scope === 'book' ? 'book' : '';
  if (!scope) throw new TypeError('Choose whether this note is general or belongs to a book.');
  const type = String(input?.type ?? 'general');
  if (!typeIds.has(type)) throw new TypeError('Choose a supported note category.');
  const title = clean(input?.title, 'Note title', 160, true);
  const content = clean(input?.content, 'Note content', 50000);
  const tags = parseNoteTags(input?.tags ?? []);
  const pinned = input?.pinned === true || input?.pinned === 'true' || input?.pinned === 'on' || input?.pinned === 1;
  const sortOrder = input?.sortOrder === undefined ? 0 : Number(input.sortOrder);
  if (!Number.isFinite(sortOrder)) throw new TypeError('Note order must be finite.');
  if (scope === 'book' && (typeof bookId !== 'string' || !bookId.trim())) {
    throw new TypeError('Choose a book before saving a book-level note.');
  }
  const requested = Array.isArray(input?.links) ? input.links : [];
  if (requested.length > 12) throw new TypeError('A note can link to up to 12 story items.');
  if (scope === 'general' && requested.length) {
    throw new TypeError('General notes cannot link to book-specific story material.');
  }
  const links = [];
  const seen = new Set();
  for (const link of requested) {
    const kind = String(link?.type ?? '');
    const targetId = String(link?.targetId ?? '');
    if (!['chapter', 'storyBible'].includes(kind) || !targetId.trim()) {
      throw new TypeError('A note link must point to a chapter or Story Bible entry.');
    }
    const key = kind + ':' + targetId;
    if (seen.has(key)) continue;
    seen.add(key);
    const target = (kind === 'chapter' ? chapters : storyBible).find(item => item.id === targetId);
    if (!target || target.bookId !== bookId) {
      throw new TypeError('A linked chapter or Story Bible entry must belong to the selected book.');
    }
    links.push({ type: kind, targetId });
  }
  return { scope, type, title, content, tags, pinned, sortOrder, links };
}

function targetTitle(link, chapters, storyBible) {
  const target = (link.type === 'chapter' ? chapters : storyBible).find(item => item.id === link.targetId);
  return target?.title || target?.name || (link.type === 'chapter' ? 'Missing linked chapter' : 'Missing linked Story Bible entry');
}

export function filterNotes(notes, {
  query = '', type = 'all', bookId = null, generalOnly = false, pinnedOnly = false,
  chapters = [], storyBible = [],
} = {}) {
  const needle = String(query ?? '').trim().toLocaleLowerCase();
  return (Array.isArray(notes) ? notes : [])
    .filter(note => note.scope === 'general' || (!generalOnly && !!bookId && note.bookId === bookId))
    .filter(note => type === 'all' || note.type === type)
    .filter(note => !pinnedOnly || note.pinned)
    .filter(note => {
      if (!needle) return true;
      const linked = (note.links ?? []).map(link => targetTitle(link, chapters, storyBible)).join(' ');
      return [note.title, note.content, ...(note.tags ?? []), linked].join(' ').toLocaleLowerCase().includes(needle);
    })
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned)
      || Number(a.sortOrder || 0) - Number(b.sortOrder || 0)
      || String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? '')));
}

function dateLabel(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date unavailable'
    : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
}

function renderCard(note, state) {
  const category = NOTE_TYPES.find(item => item.id === note.type)?.title ?? 'General';
  const tags = (note.tags ?? []).map(tag => '<span class="notes-tag">' + esc(tag) + '</span>').join('');
  const links = (note.links ?? []).map(link => {
    const title = targetTitle(link, state.chapters, state.storyBible);
    if (title.startsWith('Missing linked ')) return '<span class="notes-link notes-link--missing">' + esc(title) + '</span>';
    return '<button class="notes-link" type="button" data-notes-action="open-link" data-link-type="' + esc(link.type) + '">' +
      esc(link.type === 'chapter' ? 'Chapter · ' : 'Story Bible · ') + esc(title) + '</button>';
  }).join('');
  return [
    '<article class="notes-card' + (note.pinned ? ' notes-card--pinned' : '') + '" data-note-id="' + esc(note.id) + '">',
    '<div class="notes-card__meta"><span class="notes-kind">' + esc(category) + '</span><span class="notes-scope">' +
      (note.scope === 'book' ? 'Book note' : 'General note') + '</span>' + (note.pinned ? '<span class="notes-pinned-label">Pinned</span>' : '') + '</div>',
    '<h2>' + esc(note.title) + '</h2><p class="notes-card__content">' + esc(note.content || 'No details added yet.') + '</p>',
    tags ? '<div class="notes-card__tags">' + tags + '</div>' : '',
    links ? '<div class="notes-card__links"><span>Linked to</span>' + links + '</div>' : '',
    '<div class="notes-card__footer"><time datetime="' + esc(note.updatedAt ?? '') + '">Updated ' + esc(dateLabel(note.updatedAt)) + '</time><div class="notes-card__actions">',
    '<button class="button button--quiet" type="button" data-notes-action="pin" data-note-id="' + esc(note.id) + '" aria-label="' + (note.pinned ? 'Unpin ' : 'Pin ') + esc(note.title) + '">' + (note.pinned ? 'Unpin' : 'Pin') + '</button>',
    '<button class="button button--quiet" type="button" data-notes-action="edit" data-note-id="' + esc(note.id) + '">Edit</button>',
    '<button class="button button--quiet" type="button" data-notes-action="delete" data-note-id="' + esc(note.id) + '">Delete</button>',
    '</div></div></article>',
  ].join('');
}

function renderOptions(items, selected, label) {
  const ids = new Set(selected);
  return items.map(item => '<option value="' + esc(item.id) + '"' + (ids.has(item.id) ? ' selected' : '') + '>' +
    esc(label(item)) + '</option>').join('');
}

function renderEditor(state) {
  const record = state.editor?.record ?? null;
  const type = record?.type ?? 'general';
  const scope = record?.scope ?? (state.book ? 'book' : 'general');
  const types = NOTE_TYPES.map(item => '<option value="' + item.id + '"' + (type === item.id ? ' selected' : '') + '>' + esc(item.title) + '</option>').join('');
  const scopes = '<option value="general"' + (scope === 'general' ? ' selected' : '') + '>General — not tied to a book</option>' +
    '<option value="book"' + (scope === 'book' ? ' selected' : '') + (state.book ? '' : ' disabled') + '>Book-level — belongs to the selected book</option>';
  const links = state.book
    ? '<div class="notes-editor__links"><p class="notes-editor__hint">Links use stable IDs and stay attached when titles change.</p>' +
      '<label>Chapters <select name="chapterLinks" multiple size="4">' +
      renderOptions(state.chapters, (record?.links ?? []).filter(x => x.type === 'chapter').map(x => x.targetId), x => x.title || 'Untitled chapter') + '</select></label>' +
      '<label>Story Bible entries <select name="storyBibleLinks" multiple size="4">' +
      renderOptions(state.storyBible, (record?.links ?? []).filter(x => x.type === 'storyBible').map(x => x.targetId), x => x.title || x.name || 'Untitled entry') + '</select></label></div>'
    : '<p class="notes-editor__hint">Choose a book workspace to link this note to story material.</p>';
  return [
    '<section class="notes-editor-panel"><p class="eyebrow">' + (record ? 'UPDATE YOUR IDEA' : 'CAPTURE A THOUGHT') + '</p><h2>' + (record ? 'Edit note' : 'New note') + '</h2>',
    '<form data-module-form="notes-editor" class="notes-editor-form">',
    '<label>Title <input name="title" maxlength="160" required value="' + esc(record?.title ?? '') + '" placeholder="Give this note a clear title" /></label>',
    '<div class="notes-editor-form__row"><label>Category <select name="type">' + types + '</select></label><label>Organisation <select name="scope">' + scopes + '</select></label></div>',
    '<label>Idea, details or reminders <textarea name="content" rows="7" maxlength="50000">' + esc(record?.content ?? '') + '</textarea></label>',
    '<label>Tags <input name="tags" value="' + esc((record?.tags ?? []).join(', ')) + '" placeholder="e.g. reveal, Mira, chapter 4" /><small>Separate tags with commas or new lines.</small></label>',
    links,
    '<label class="notes-pin-control"><input type="checkbox" name="pinned" value="true"' + (record?.pinned ? ' checked' : '') + ' /> Pin this note near the top</label>',
    '<div class="notes-editor-form__actions"><button class="button button--primary" type="submit">' + (record ? 'Save changes' : 'Save note') + '</button><button class="button button--secondary" type="button" data-notes-action="cancel">Cancel</button></div>',
    '</form></section>',
  ].join('');
}

function renderNotes(state) {
  if (state.loading) return '<section class="feature-page notes-page"><p class="eyebrow">MODULE 11 · NOTES</p><h1>Notes.</h1><p class="page-description">Loading your notes…</p></section>';
  const rows = filterNotes(state.notes, {
    query: state.searchQuery, type: state.typeFilter, bookId: state.book?.id ?? null,
    generalOnly: state.generalOnly, pinnedOnly: state.pinnedOnly, chapters: state.chapters, storyBible: state.storyBible,
  });
  const filters = [{ id: 'all', title: 'All' }, ...NOTE_TYPES].map(item =>
    '<button class="notes-filter' + (state.typeFilter === item.id ? ' is-active' : '') + '" type="button" data-notes-action="filter" data-type="' +
      item.id + '" aria-pressed="' + (state.typeFilter === item.id) + '">' + esc(item.title) + '</button>',
  ).join('');
  const books = state.books.filter(book => !book.deletedAt).map(book =>
    '<option value="' + esc(book.id) + '"' + (!state.generalOnly && state.book?.id === book.id ? ' selected' : '') + '>' + esc(book.title) + '</option>',
  ).join('');
  const picker = '<label class="notes-book-picker"><span>Workspace</span><select data-notes-book-picker aria-label="Notes workspace"><option value="__general__"' +
    (state.generalOnly ? ' selected' : '') + '>General notes only</option>' + books + '</select></label>';
  const empty = '<div class="notes-empty"><h2>' + (state.searchQuery ? 'No matching notes.' : 'Nothing captured yet.') + '</h2><p>' +
    (state.searchQuery ? 'Try a different search.' : 'Save an idea, character detail, location, plot turn or research reminder.') +
    '</p><button class="button button--primary" type="button" data-notes-action="new">Create a note</button></div>';
  return [
    '<section class="feature-page notes-page"><div class="page-heading"><p class="eyebrow">MODULE 11 · CAPTURE WITHOUT LOSING YOUR FLOW</p><h1>Notes.</h1><p class="page-description">Keep ideas close, organise them later, and connect them to the right part of your story.</p></div>',
    '<div class="notes-toolbar">' + picker + '<button class="button button--primary" type="button" data-notes-action="new">＋ New note</button></div>',
    '<p class="notes-context">' + esc(state.book && !state.generalOnly ? state.book.title : 'General notes') + '</p>',
    '<form data-module-form="notes-search" class="notes-search"><label class="sr-only" for="notes-search-input">Search notes</label><input id="notes-search-input" name="query" type="search" value="' +
      esc(state.searchQuery) + '" placeholder="Search titles, ideas, tags and linked story material" /><button class="button button--secondary" type="submit">Search</button>' +
      (state.searchQuery ? '<button class="button button--quiet" type="button" data-notes-action="clear-search">Clear</button>' : '') + '</form>',
    '<div class="notes-filters" role="group" aria-label="Filter notes">' + filters + '<button class="notes-filter' + (state.pinnedOnly ? ' is-active' : '') +
      '" type="button" data-notes-action="pinned" aria-pressed="' + state.pinnedOnly + '">Pinned</button></div>',
    state.notice ? '<p class="notes-notice" role="status">' + esc(state.notice) + '</p>' : '',
    state.error ? '<p role="alert">' + esc(state.error) + '</p>' : '',
    state.editor ? renderEditor(state) : '<div class="notes-results"><div class="notes-results__heading"><h2>' + (state.pinnedOnly ? 'Pinned notes' : 'Your notes') +
      '</h2><span>' + rows.length + ' note' + (rows.length === 1 ? '' : 's') + '</span></div>' + (rows.map(note => renderCard(note, state)).join('') || empty) + '</div>',
    '</section>',
  ].join('');
}

function stableHash(value) {
  let hash = 2166136261;
  for (const char of String(value ?? '')) { hash ^= char.charCodeAt(0); hash = Math.imul(hash, 16777619); }
  return (hash >>> 0).toString(36);
}
function legacyNote(book, value, index) {
  const item = typeof value === 'string' ? { text: value } : (value && typeof value === 'object' ? value : {});
  const stamp = typeof item.createdAt === 'string' && !Number.isNaN(Date.parse(item.createdAt)) ? item.createdAt : (book.updatedAt || now());
  return {
    id: 'legacy-embedded-note-' + stableHash(book.id + ':' + (item.id ?? index)),
    bookId: book.id, scope: 'book', type: typeIds.has(item.type) ? item.type : 'general',
    title: clean(item.title ?? item.name ?? '', 'Note title', 160) || ('Imported note ' + (index + 1)),
    content: clean(item.content ?? item.text ?? item.body ?? '', 'Note content', 50000),
    tags: parseNoteTags(item.tags ?? []), pinned: Boolean(item.pinned),
    sortOrder: Number.isFinite(Number(item.sortOrder)) ? Number(item.sortOrder) : 0, links: [],
    createdAt: stamp,
    updatedAt: typeof item.updatedAt === 'string' && !Number.isNaN(Date.parse(item.updatedAt)) ? item.updatedAt : stamp,
  };
}

export function createNotesModule({ storage, library, appState = null, migration = Promise.resolve(), cryptoRef = globalThis.crypto } = {}) {
  if (!storage?.repository || !library?.getActiveBookId || !library?.getActiveBook || !library?.openBook || !library?.subscribe) {
    throw new TypeError('Notes requires Module 02 storage and the Module 03 Library contract.');
  }
  const repository = storage.repository('notes');
  const subscribers = new Set();
  const state = {
    loading: true, error: null, notice: '', book: null, books: [], notes: [], chapters: [], storyBible: [],
    editor: null, searchQuery: '', typeFilter: 'all', pinnedOnly: false, generalOnly: false,
  };
  let initialized = false, destroyed = false, generation = 0;
  let lastBookId = library.getActiveBookId();
  let unsubscribeLibrary = null, unsubscribeAppState = null;
  let lastRoute = appState?.getSnapshot?.().route ?? null;
  const emit = () => subscribers.forEach(callback => callback());

  async function migrateEmbeddedNotes() {
    if (typeof storage.getMetadata !== 'function' || typeof storage.setMetadata !== 'function') return;
    const marker = 'module11.embedded-notes-v1';
    if (await storage.getMetadata(marker)) return;
    const books = await storage.repository('books').getAll();
    const ids = new Set((await repository.getAll()).map(note => note.id));
    const puts = [];
    for (const book of books) {
      if (!Array.isArray(book.notes)) continue;
      book.notes.forEach((value, index) => {
        const note = legacyNote(book, value, index);
        if (ids.has(note.id)) return;
        ids.add(note.id);
        puts.push({ storeName: 'notes', record: note });
      });
    }
    if (puts.length) await storage.batchWrite({ puts });
    await storage.setMetadata(marker, { completedAt: now(), migrated: puts.length });
  }

  async function refresh() {
    if (destroyed) return;
    const token = ++generation;
    state.loading = true; state.error = null; emit();
    try {
      const activeId = library.getActiveBookId();
      if (!state.generalOnly && activeId !== lastBookId) {
        lastBookId = activeId; state.editor = null; state.searchQuery = '';
      }
      state.books = library.state.books.filter(book => !book.deletedAt);
      const book = state.generalOnly ? null : await library.getActiveBook();
      const [notes, chapters, entries] = await Promise.all([
        repository.getAll(), storage.repository('chapters').getAll(), storage.repository('storyBible').getAll(),
      ]);
      if (token !== generation || destroyed) return;
      state.book = book && !book.deletedAt ? book : null;
      state.notes = notes;
      state.chapters = state.book ? chapters.filter(item => item.bookId === state.book.id) : [];
      state.storyBible = state.book ? entries.filter(item => item.bookId === state.book.id) : [];
      state.loading = false;
      if (state.editor?.record?.id) {
        const updated = notes.find(note => note.id === state.editor.record.id);
        state.editor = updated ? { record: structuredClone(updated) } : null;
      }
      emit();
    } catch (error) {
      if (token !== generation || destroyed) return;
      state.error = error.message || String(error); state.loading = false; emit();
    }
  }

  async function initialize() {
    if (initialized) return;
    initialized = true;
    await Promise.resolve(migration).catch(() => {});
    if (destroyed) return;
    await migrateEmbeddedNotes();
    if (!unsubscribeLibrary) unsubscribeLibrary = library.subscribe(() => {
      if (!state.generalOnly) lastBookId = library.getActiveBookId();
      void refresh();
    });
    if (!unsubscribeAppState && typeof appState?.subscribe === 'function') unsubscribeAppState = appState.subscribe(() => {
      const route = appState.getSnapshot().route;
      const entered = route === 'notes' && lastRoute !== 'notes';
      lastRoute = route;
      if (entered) void refresh();
    });
    await refresh();
  }

  async function saveNote(form) {
    const data = new FormData(form);
    const scope = String(data.get('scope') ?? '');
    const book = state.book;
    if (scope === 'book' && (!book || library.getActiveBookId() !== book.id)) {
      throw new Error('The selected book changed. Reopen its Notes workspace before saving.');
    }
    const current = state.editor?.record ?? null;
    const id = current?.id ?? createId(cryptoRef);
    const links = scope === 'book' ? [
      ...data.getAll('chapterLinks').map(targetId => ({ type: 'chapter', targetId })),
      ...data.getAll('storyBibleLinks').map(targetId => ({ type: 'storyBible', targetId })),
    ] : [];
    const draft = validateNoteDraft({
      scope, type: data.get('type'), title: data.get('title'), content: data.get('content'),
      tags: data.get('tags'), pinned: data.get('pinned'), sortOrder: current?.sortOrder ?? Date.now(), links,
    }, { bookId: book?.id ?? null, chapters: state.chapters, storyBible: state.storyBible });
    const existing = current ? await repository.get(id) : null;
    if (current && !existing) throw new Error('This note no longer exists.');
    if (current && existing.scope === 'book' && existing.bookId !== book?.id && scope === 'book') {
      throw new Error('Switch to the book that owns this note before editing it.');
    }
    await repository.put({
      ...(existing ?? {}), ...draft, id, bookId: draft.scope === 'book' ? book.id : null,
      createdAt: existing?.createdAt ?? now(), updatedAt: now(),
    });
    state.editor = null; state.notice = existing ? 'Note updated.' : 'Note saved.';
    state.searchQuery = ''; state.pinnedOnly = false; state.typeFilter = 'all';
    await refresh();
  }

  async function handleClick(event, context = {}) {
    const button = event.target.closest?.('[data-notes-action]');
    if (!button) return;
    event.preventDefault();
    const action = button.dataset.notesAction;
    try {
      if (action === 'new') { state.editor = { record: null }; state.notice = ''; emit(); }
      else if (action === 'edit') {
        const note = await repository.get(button.dataset.noteId);
        if (!note) throw new Error('This note is no longer available.');
        if (note.scope === 'book' && note.bookId !== state.book?.id) throw new Error('Switch to the book that owns this note before editing it.');
        state.editor = { record: structuredClone(note) }; state.notice = ''; emit();
      } else if (action === 'cancel') { state.editor = null; state.notice = ''; emit(); }
      else if (action === 'delete') {
        if (globalThis.confirm && !globalThis.confirm('Delete this note? This cannot be undone.')) return;
        if (!await repository.get(button.dataset.noteId)) throw new Error('This note has already been deleted.');
        await repository.delete(button.dataset.noteId); state.notice = 'Note deleted.'; await refresh();
      } else if (action === 'pin') {
        const note = await repository.get(button.dataset.noteId);
        if (!note) throw new Error('This note is no longer available.');
        await repository.put({ ...note, pinned: !note.pinned, updatedAt: now() });
        state.notice = note.pinned ? 'Note unpinned.' : 'Note pinned.'; await refresh();
      } else if (action === 'filter') { state.typeFilter = button.dataset.type || 'all'; state.pinnedOnly = false; emit(); }
      else if (action === 'pinned') { state.pinnedOnly = !state.pinnedOnly; emit(); }
      else if (action === 'clear-search') { state.searchQuery = ''; emit(); }
      else if (action === 'open-link') context.navigation?.navigate?.(button.dataset.linkType === 'chapter' ? 'chapters' : 'story-bible');
      else if (action === 'retry') await refresh();
    } catch (error) { state.notice = error.message || String(error); emit(); }
  }

  async function handleChange(event) {
    const picker = event.target.closest?.('[data-notes-book-picker]');
    if (!picker) return;
    const value = picker.value;
    state.editor = null; state.searchQuery = ''; state.typeFilter = 'all'; state.pinnedOnly = false; state.notice = '';
    if (value === '__general__') { state.generalOnly = true; await refresh(); return; }
    if (!library.openBook(value)) throw new Error('That book is no longer available.');
    state.generalOnly = false; lastBookId = value;
    await refresh();
  }

  async function handleSubmit(event) {
    const form = event.target.closest?.('form[data-module-form]');
    if (!form) return;
    if (form.dataset.moduleForm === 'notes-editor') {
      event.preventDefault();
      try { await saveNote(form); } catch (error) { state.notice = error.message || String(error); emit(); }
    } else if (form.dataset.moduleForm === 'notes-search') {
      event.preventDefault(); state.searchQuery = String(new FormData(form).get('query') ?? '').trim(); state.notice = ''; emit();
    }
  }

  const descriptor = Object.freeze({
    id: 'module-11-notes', name: 'Notes Management', version: '1.0.0',
    screens: { notes: () => renderNotes(state) },
  });
  return Object.freeze({
    descriptor, initialize, refresh,
    subscribe(callback) { subscribers.add(callback); return () => subscribers.delete(callback); },
    handleClick, handleChange, handleSubmit,
    get state() {
      return {
        loading: state.loading, error: state.error, book: state.book ? structuredClone(state.book) : null,
        books: state.books.map(item => structuredClone(item)), notes: state.notes.map(item => structuredClone(item)),
        chapters: state.chapters.map(item => structuredClone(item)), storyBible: state.storyBible.map(item => structuredClone(item)),
        generalOnly: state.generalOnly, searchQuery: state.searchQuery, typeFilter: state.typeFilter,
        pinnedOnly: state.pinnedOnly, editingNoteId: state.editor?.record?.id ?? null,
      };
    },
    destroy() {
      destroyed = true; generation += 1; unsubscribeLibrary?.(); unsubscribeAppState?.();
      unsubscribeLibrary = null; unsubscribeAppState = null; subscribers.clear();
    },
  });
}
