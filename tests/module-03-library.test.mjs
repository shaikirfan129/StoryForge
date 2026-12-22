import test from 'node:test';
import assert from 'node:assert/strict';

import {
  LIBRARY_STATUSES,
  filterLibraryBooks,
  sortLibraryBooks,
  countLibraryBooksByStatus
} from '../src/modules/library/catalog.js';

const books = [
  {
    id: 'book-1',
    title: 'The Last Star',
    author: 'A. Writer',
    synopsis: 'A space adventure',
    kind: 'standalone',
    status: 'priority-2'
  },
  {
    id: 'book-2',
    title: 'Another Dawn',
    author: 'B. Writer',
    synopsis: 'A quiet fantasy',
    kind: 'standalone',
    status: 'priority-1'
  },
  {
    id: 'series-1',
    title: 'The Dawn Cycle',
    author: 'B. Writer',
    synopsis: 'A connected fantasy series',
    kind: 'series',
    status: 'idea-stage'
  },
  {
    id: 'book-3',
    title: 'Finished Story',
    author: 'C. Writer',
    synopsis: 'Complete',
    kind: 'standalone',
    status: 'completed'
  }
];

test('library search matches title, author and synopsis without changing source data', () => {
  assert.deepEqual(
    filterLibraryBooks(books, { kind: 'standalone', search: 'last star' }).map(book => book.id),
    ['book-1']
  );
  assert.deepEqual(
    filterLibraryBooks(books, { kind: 'standalone', search: 'b. writer' }).map(book => book.id),
    ['book-2']
  );
  assert.deepEqual(
    filterLibraryBooks(books, { kind: 'standalone', search: 'space adventure' }).map(book => book.id),
    ['book-1']
  );
  assert.equal(books.length, 4);
});

test('library filters keep standalone books and series separate', () => {
  assert.deepEqual(
    filterLibraryBooks(books, { kind: 'series' }).map(book => book.id),
    ['series-1']
  );
  assert.deepEqual(
    filterLibraryBooks(books, { kind: 'standalone' }).map(book => book.id),
    ['book-1', 'book-2', 'book-3']
  );
});

test('status filter returns only the requested workflow group', () => {
  assert.deepEqual(
    filterLibraryBooks(books, {
      kind: 'standalone',
      status: 'completed'
    }).map(book => book.id),
    ['book-3']
  );
});

test('priority sort orders by status and then title', () => {
  assert.deepEqual(
    sortLibraryBooks(books.filter(book => book.kind === 'standalone')).map(book => book.id),
    ['book-2', 'book-1', 'book-3']
  );
});

test('title sorting supports ascending and descending order', () => {
  const standalone = books.filter(book => book.kind === 'standalone');

  assert.deepEqual(
    sortLibraryBooks(standalone, 'title-ascending').map(book => book.title),
    ['Another Dawn', 'Finished Story', 'The Last Star']
  );
  assert.deepEqual(
    sortLibraryBooks(standalone, 'title-descending').map(book => book.title),
    ['The Last Star', 'Finished Story', 'Another Dawn']
  );
});

test('status counts include empty groups and use the default priority safely', () => {
  const counts = countLibraryBooksByStatus([
    { id: 'legacy-book', title: 'Legacy book', kind: 'standalone' },
    { id: 'done', title: 'Done', status: 'completed' }
  ]);

  assert.deepEqual(
    LIBRARY_STATUSES.map(status => counts[status.value]),
    [1, 0, 0, 0, 1]
  );
});
