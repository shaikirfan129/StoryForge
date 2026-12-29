import {
  LIBRARY_STATUSES,
  filterLibraryBooks,
  sortLibraryBooks
} from './catalog.js';

export function initLibraryViews({
  data,
  $,
  esc,
  coverMarkup,
  setSection,
  openBook,
  getKind
}) {
  function drawHome() {
    const books = [...data.books].reverse();
    const chapters = books.reduce((total, book) => total + (book.chapters?.length || 0), 0);
    const words = books.reduce((total, book) => {
      return total + (book.chapters || []).reduce((chapterTotal, chapter) => {
        const text = String(chapter.text || '').replace(/<[^>]*>/g, ' ').trim();
        return chapterTotal + (text.match(/\S+/g) || []).length;
      }, 0);
    }, 0);

    $('homeBookCount').textContent = books.length;
    $('homeChapterCount').textContent = chapters;
    $('homeWordCount').textContent = words.toLocaleString();

    $('homeRecent').innerHTML = books.length
      ? books.slice(0, 4).map(book => {
        const cover = book.cover ? coverMarkup(book.cover, esc) : esc(book.title);
        return `
          <div class="home-book" data-home-open="${esc(book.id)}">
            <div class="home-book-cover">${cover}</div>
            <div style="min-width:0;flex:1">
              <strong>${esc(book.title)}</strong>
              <div class="muted small">${book.chapters?.length || 0} chapter(s) · ${esc(book.author || '')}</div>
            </div>
            <span class="muted">›</span>
          </div>
        `;
      }).join('')
      : '<div class="empty">Your stories will appear here. Create your first story to get started.</div>';

    document.querySelectorAll('[data-home-open]').forEach(element => {
      element.onclick = () => {
        setSection('library');
        openBook(element.dataset.homeOpen);
      };
    });
  }

  function getLibraryControls() {
    return {
      search: $('librarySearch')?.value || '',
      status: $('libraryStatusFilter')?.value || 'all',
      sort: $('librarySort')?.value || 'priority'
    };
  }

  function drawLibrary() {
    const kind = getKind();
    const booksOfKind = data.books.filter(book => (book.kind || 'standalone') === kind);
    const controls = getLibraryControls();
    const matchingBooks = filterLibraryBooks(booksOfKind, {
      kind,
      search: controls.search,
      status: controls.status
    });
    const sortedBooks = sortLibraryBooks(matchingBooks, controls.sort);

    $('libraryTitle').textContent = kind === 'series' ? 'Series' : 'Standalone books';

    document.querySelectorAll('[data-kind]').forEach(button => {
      button.classList.toggle('active', button.dataset.kind === kind);
      button.setAttribute('aria-pressed', String(button.dataset.kind === kind));
    });

    const totalLabel = booksOfKind.length === 1 ? 'item' : 'items';
    $('libraryResultSummary').textContent =
      controls.search || controls.status !== 'all'
        ? 'Showing ' + sortedBooks.length + ' of ' + booksOfKind.length + ' ' + totalLabel
        : booksOfKind.length + ' ' + totalLabel;

    const groups = controls.status === 'all' && controls.sort === 'priority'
      ? LIBRARY_STATUSES
      : [{
        value: controls.status,
        label: controls.status === 'all'
          ? 'Matching stories'
          : LIBRARY_STATUSES.find(status => status.value === controls.status)?.label || 'Filtered stories'
      }];

    if (!sortedBooks.length) {
      const hasFilters = Boolean(controls.search) || controls.status !== 'all';
      $('bookGrid').innerHTML = hasFilters
        ? '<div class="empty library-empty">No matching stories. Try another search or clear the filters.</div>'
        : '<div class="empty library-empty">No ' + (kind === 'series' ? 'series' : 'books') + ' yet. Create one to get started.</div>';
      return;
    }

    $('bookGrid').innerHTML = groups.map(status => {
      const rows = status.value === 'all'
        ? sortedBooks
        : sortedBooks.filter(book => (book.status || 'priority-1') === status.value);
      if (!rows.length) return '';

      const cards = rows.map(book => {
        const cover = book.cover ? coverMarkup(book.cover, esc) : esc(book.title);
        const chapterCount = book.chapters?.length || 0;
        const chapterLabel = chapterCount === 1 ? 'chapter' : 'chapters';

        return `
          <article class="book" data-open="${esc(book.id)}" role="button"
            tabindex="0" aria-label="Open ${esc(book.title)}">
            <div class="cover">${cover}</div>
            <div class="bookinfo">
              <strong>${esc(book.title)}</strong>
              <span class="muted small">${esc(book.author || '')}</span>
              <div class="muted small">${chapterCount} ${chapterLabel}</div>
            </div>
          </article>
        `;
      }).join('');

      return `
        <section class="library-status-group" aria-labelledby="status-${status.value}">
          <div class="library-status-heading">
            <h3 id="status-${status.value}">${status.label}</h3>
            <span class="muted small">${rows.length}</span>
          </div>
          <div class="grid">${cards}</div>
        </section>
      `;
    }).join('');
  }

  $('homeLibraryBtn').onclick = () => setSection('library');
  $('homeAiBtn').onclick = () => setSection('ai');
  $('aiKeyBtn').onclick = () => $('apiKeyBtn').click();
  $('accountKeyBtn').onclick = () => $('apiKeyBtn').click();
  $('accountBackupBtn').onclick = () => $('exportBtn').click();
  $('accountImportBtn').onclick = () => {
    setSection('library');
    $('importBtn').click();
  };

  $('bookGrid').addEventListener('click', event => {
    const card = event.target.closest('[data-open]');
    if (!card || !$('bookGrid').contains(card)) return;
    event.preventDefault();
    openBook(card.dataset.open);
  });

  $('bookGrid').addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const card = event.target.closest('[data-open]');
    if (!card || !$('bookGrid').contains(card)) return;
    event.preventDefault();
    openBook(card.dataset.open);
  });

  $('librarySearch')?.addEventListener('input', drawLibrary);
  $('libraryStatusFilter')?.addEventListener('change', drawLibrary);
  $('librarySort')?.addEventListener('change', drawLibrary);

  return { drawHome, drawLibrary };
}
