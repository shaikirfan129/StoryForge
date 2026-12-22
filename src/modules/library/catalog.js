export const LIBRARY_STATUSES = [
  { value: 'priority-1', label: 'Priority 1' },
  { value: 'priority-2', label: 'Priority 2' },
  { value: 'priority-3', label: 'Priority 3' },
  { value: 'idea-stage', label: 'Idea Stage' },
  { value: 'completed', label: 'Completed' }
];

const STATUS_ORDER = new Map(
  LIBRARY_STATUSES.map((status, index) => [status.value, index])
);

const titleCollator = new Intl.Collator(undefined, {
  sensitivity: 'base',
  numeric: true
});

export function filterLibraryBooks(books, {
  kind = 'standalone',
  search = '',
  status = 'all'
} = {}) {
  const query = String(search).trim().toLocaleLowerCase();

  return books.filter(book => {
    if ((book.kind || 'standalone') !== kind) return false;

    const bookStatus = book.status || 'priority-1';
    if (status !== 'all' && bookStatus !== status) return false;
    if (!query) return true;

    const searchableText = [
      book.title,
      book.author,
      book.synopsis
    ].join(' ').toLocaleLowerCase();

    return searchableText.includes(query);
  });
}

export function sortLibraryBooks(books, sortBy = 'priority') {
  const sortedBooks = [...books];

  sortedBooks.sort((first, second) => {
    const titleOrder = titleCollator.compare(
      String(first.title || ''),
      String(second.title || '')
    );

    if (sortBy === 'title-ascending') return titleOrder;
    if (sortBy === 'title-descending') return -titleOrder;

    const firstStatus = STATUS_ORDER.get(first.status || 'priority-1') ?? 0;
    const secondStatus = STATUS_ORDER.get(second.status || 'priority-1') ?? 0;

    return firstStatus - secondStatus || titleOrder;
  });

  return sortedBooks;
}

export function countLibraryBooksByStatus(books) {
  return LIBRARY_STATUSES.reduce((counts, status) => {
    counts[status.value] = books.filter(
      book => (book.status || 'priority-1') === status.value
    ).length;

    return counts;
  }, {});
}
